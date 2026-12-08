// Notas de voz: baja el audio de WhatsApp y lo pasa a texto en este mismo servidor con whisper.cpp.
// El audio no sale a ninguna otra empresa y se borra en cuanto termina, salga bien o mal.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const corre = (bin, args, ms) => new Promise((ok, mal) => {
  execFile(bin, args, { timeout: ms, maxBuffer: 1 << 20, windowsHide: true }, (e, stdout, stderr) => {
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

// Meta da un id; con él se pide la dirección del archivo (dura 5 minutos) y se baja con el mismo token.
export async function bajaAudio(cfg, mediaId) {
  if (!/^\d{1,30}$/.test(String(mediaId))) throw new Error("id de audio raro");
  const auth = { headers: { Authorization: `Bearer ${cfg.token}` } };
  const r1 = await fetch(`${cfg.graph}/${cfg.version}/${mediaId}`, auth);
  if (!r1.ok) throw new Error(`Meta respondió ${r1.status} al pedir el audio`);
  const info = await r1.json();
  if (!/^https:\/\//.test(info?.url || "")) throw new Error("Meta no mandó la dirección del audio");
  if (+info.file_size > cfg.audioMaxBytes) throw Object.assign(new Error("audio muy largo"), { largo: true });
  const r2 = await fetch(info.url, auth);
  if (!r2.ok) throw new Error(`Meta respondió ${r2.status} al bajar el audio`);
  const buf = Buffer.from(await r2.arrayBuffer());
  if (buf.length > cfg.audioMaxBytes) throw Object.assign(new Error("audio muy largo"), { largo: true });
  if (info.sha256) {
    const h = crypto.createHash("sha256").update(buf);
    const d = h.digest();
    if (info.sha256 !== d.toString("hex") && info.sha256 !== d.toString("base64")) throw new Error("el audio no coincide con su huella");
  }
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
export async function transcribe(cfg, buf) {
  const dir = await fs.mkdtemp(path.join(await carpetaTemporal(cfg.tmp), "ps-voz-"));
  try {
    const nota = path.join(dir, "nota"), wav = path.join(dir, "nota.wav");
    await fs.writeFile(nota, buf, { mode: 0o600 });
    await corre(cfg.ffmpeg, ["-nostdin", "-hide_banner", "-loglevel", "error", "-i", nota, "-t", String(cfg.audioMaxSeg), "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav], 30_000);
    const salida = await corre(cfg.whisper, ["-m", cfg.modelo, "-f", wav, "-l", "es", "-nt", "-np", "-t", String(cfg.hilos)], 180_000);
    return limpiaTranscripcion(salida);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export const vozLista = cfg => !!(cfg.whisper && cfg.modelo);
