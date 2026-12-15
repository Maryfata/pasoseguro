// Notas de voz: baja el audio de WhatsApp y lo pasa a texto en este mismo servidor con whisper.cpp.
// El audio no sale a ninguna otra empresa y se borra en cuanto termina, salga bien o mal.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const corre = (bin, args, ms) => new Promise((ok, mal) => {
  // SIGKILL: si ffmpeg o whisper se cuelgan con un audio raro, un SIGTERM puede no bastar.
  execFile(bin, args, { timeout: ms, killSignal: "SIGKILL", maxBuffer: 1 << 20, windowsHide: true }, (e, stdout, stderr) => {
    if (e) mal(Object.assign(new Error(`${path.basename(bin)} falló: ${e.killed ? "tardó demasiado" : e.code ?? e.message}`), { stderr: String(stderr).slice(0, 300) }));
    else ok(String(stdout));
  });
});

// RAM primero (/dev/shm en Linux), para que el audio ni siquiera toque el disco.
export async function carpetaTemporal(preferida) {
  for (const d of [preferida, "/dev/shm", os.tmpdir()].filter(Boolean)) {
    try { await fs.access(d, fs.constants.W_OK); return d; } catch {}
  }
  return os.tmpdir();
}

// El token de Meta solo viaja a direcciones de Meta (HTTPS). Si la respuesta trae otra, no se baja nada.
const HOSTS_META = /(^|\.)(fbsbx\.com|facebook\.com|fbcdn\.net|whatsapp\.net)$/i;
export function urlDeMeta(u) {
  try { const x = new URL(u); return x.protocol === "https:" && HOSTS_META.test(x.hostname) && !x.username && !x.password && (x.port === "" || x.port === "443"); } catch { return false; }
}
// Ninguna petición a Meta espera para siempre: una conexión colgada trabaría la cola de notas de voz de todos.
export const ESPERA_MS = 15_000;
// Sigue las redirecciones a mano, revisando cada salto antes de ir (y sin pasar el token a un sitio que no sea de Meta).
async function bajaDeMeta(url, auth, saltos = 3) {
  for (let i = 0; i <= saltos; i++) {
    if (!urlDeMeta(url)) throw new Error("el audio llegó de una dirección que no es de Meta");
    const r = await fetch(url, { ...auth, redirect: "manual", signal: AbortSignal.timeout(ESPERA_MS) });
    if (![301, 302, 303, 307, 308].includes(r.status)) return r;
    url = new URL(r.headers.get("location") || "", url).href;
  }
  throw new Error("demasiadas redirecciones al bajar el audio");
}

// Lee la respuesta en pedazos y corta en cuanto pasa del tope, sin cargar todo en memoria.
async function leeConTope(r, max) {
  if (+r.headers.get("content-length") > max) throw Object.assign(new Error("audio muy largo"), { largo: true });
  const partes = []; let n = 0;
  for await (const c of r.body) {
    n += c.length;
    if (n > max) throw Object.assign(new Error("audio muy largo"), { largo: true });
    partes.push(c);
  }
  return Buffer.concat(partes);
}

// Una nota de voz de WhatsApp es OGG con Opus: empieza con «OggS». Lo demás no se escucha (ni la extensión ni el tipo que dice traer cuentan).
export const esOgg = buf => Buffer.isBuffer(buf) && buf.length > 4 && buf.subarray(0, 4).toString("latin1") === "OggS";

// Meta da un id; con él se pide la dirección del archivo (dura 5 minutos) y se baja con el mismo token.
export async function bajaAudio(cfg, mediaId) {
  if (!/^\d{1,30}$/.test(String(mediaId))) throw new Error("id de audio raro");
  const auth = { headers: { Authorization: `Bearer ${cfg.token}` } };
  const r1 = await fetch(`${cfg.graph}/${cfg.version}/${mediaId}`, { ...auth, signal: AbortSignal.timeout(ESPERA_MS) });
  if (!r1.ok) throw new Error(`Meta respondió ${r1.status} al pedir el audio`);
  const info = await r1.json();
  if (!urlDeMeta(info?.url)) throw new Error("la dirección del audio no es de Meta");
  if (info.mime_type && !/^audio\/ogg\b/i.test(String(info.mime_type))) throw Object.assign(new Error("no es una nota de voz"), { formato: true });
  if (+info.file_size > cfg.audioMaxBytes) throw Object.assign(new Error("audio muy largo"), { largo: true });
  const r2 = await bajaDeMeta(info.url, auth);
  if (!r2.ok) throw new Error(`Meta respondió ${r2.status} al bajar el audio`);
  const buf = await leeConTope(r2, cfg.audioMaxBytes);
  if (info.sha256) {
    const h = crypto.createHash("sha256").update(buf);
    const d = h.digest();
    if (info.sha256 !== d.toString("hex") && info.sha256 !== d.toString("base64")) throw new Error("el audio no coincide con su huella");
  }
  if (!esOgg(buf)) throw Object.assign(new Error("no es una nota de voz"), { formato: true });
  return buf;
}

// Frases que whisper inventa cuando solo hay silencio o ruido.
const INVENTOS = /(amara\.org|subt[ií]tulos|gracias por ver|suscr[ií]bete)/i;

// Quita [BLANK_AUDIO], (música) y lo que whisper inventa en el silencio.
export function limpiaTranscripcion(t) {
  const s = String(t || "").replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (!s || (INVENTOS.test(s) && s.length < 80)) return "";
  return s.slice(0, 300);
}

// ffmpeg convierte la nota (ogg/opus) a wav de 16 kHz, que es lo que lee whisper-cli. Se corta a AUDIO_MAX_SEGUNDOS.
// Si no empieza con «OggS», ni siquiera se escribe en disco.
export async function transcribe(cfg, buf) {
  if (!esOgg(buf)) throw Object.assign(new Error("no es una nota de voz"), { formato: true });
  const dir = await fs.mkdtemp(path.join(await carpetaTemporal(cfg.tmp), "ps-voz-"));
  try {
    const nota = path.join(dir, "nota"), wav = path.join(dir, "nota.wav");
    await fs.writeFile(nota, buf, { mode: 0o600 });
    // -f ogg y -protocol_whitelist file: ffmpeg solo lee OGG de este archivo. Así un audio falso (por ejemplo, una lista HLS)
    // no lo hace abrir otras direcciones de internet ni archivos de la máquina.
    await corre(cfg.ffmpeg, ["-nostdin", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file", "-f", "ogg", "-i", nota, "-t", String(cfg.audioMaxSeg), "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav], 30_000);
    const salida = await corre(cfg.whisper, ["-m", cfg.modelo, "-f", wav, "-l", "es", "-nt", "-np", "-t", String(cfg.hilos)], 180_000);
    return limpiaTranscripcion(salida);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export const vozLista = cfg => !!(cfg.whisper && cfg.modelo);

// Al arrancar: si el proceso se cayó a media nota, pudo quedar audio en ps-voz-*. Se borra antes de atender a nadie.
export async function limpiaRestos(preferida) {
  const d = await carpetaTemporal(preferida);
  const restos = (await fs.readdir(d).catch(() => [])).filter(n => n.startsWith("ps-voz-"));
  await Promise.all(restos.map(n => fs.rm(path.join(d, n), { recursive: true, force: true })));
  return restos.length;
}
