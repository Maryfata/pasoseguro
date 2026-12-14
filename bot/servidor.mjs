// Servidor del bot de WhatsApp de PasoSeguro. Sin dependencias: Node 20 o más nuevo.
// Recibe los mensajes de WhatsApp Cloud API, pide el permiso, guarda cifrado y la app jala el avance.
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { conversa, purga, limpia, interpreta, respuestaWA, textoPermiso, avisoTutor, en48, AYUDA, VERSION_AVISO } from "./nucleo.mjs";
import { bajaAudio, transcribe, vozLista } from "./voz.mjs";
import * as piloto from "./piloto.mjs";
import { readFileSync } from "node:fs";

export function config(e = process.env) {
  const c = {
    puerto: +e.PUERTO || 8787,
    // Solo escucha dentro del servidor: desde internet se entra por Caddy, con HTTPS. HOST=0.0.0.0 lo abre a todos (no se recomienda).
    host: e.HOST || "127.0.0.1",
    // Detrás de Caddy, la IP real de quien llama viene en X-Forwarded-For. CONFIAR_PROXY=0 si no hay proxy.
    confiarProxy: e.CONFIAR_PROXY !== "0",
    // Códigos para conectar la app que pueden estar vigentes al mismo tiempo (vencen a los 10 minutos).
    maxCodigos: +e.MAX_CODIGOS || 500,
    // Un token de la app que no se usa en estos días deja de servir (la app pide conectar otra vez).
    tokenDias: +e.TOKEN_DIAS || 90,
    token: e.WHATSAPP_TOKEN || "", telId: e.WHATSAPP_PHONE_ID || "", secreto: e.WHATSAPP_APP_SECRET || "", verifica: e.WHATSAPP_VERIFY_TOKEN || "",
    graph: (e.GRAPH_URL || "https://graph.facebook.com").replace(/\/$/, ""), version: e.GRAPH_VERSION || "v27.0",
    clave: Buffer.from(e.CLAVE_DATOS || "", "base64"), archivo: e.ARCHIVO_DATOS || "datos.enc",
    origen: e.APP_ORIGEN || "", meses: +e.RETENCION_MESES || 24, aviso: e.AVISO_URL || "", correo: e.CORREO_CONTACTO || "",
    // Notas de voz (opcional): whisper.cpp y ffmpeg en este mismo servidor. Sin WHISPER_CLI el bot pide que le escriban.
    whisper: e.WHISPER_CLI || "", modelo: e.WHISPER_MODELO || "", ffmpeg: e.FFMPEG || "ffmpeg", hilos: +e.WHISPER_HILOS || 1,
    audioMaxSeg: +e.AUDIO_MAX_SEGUNDOS || 60, audioMaxBytes: 2_000_000, tmp: e.AUDIO_TMP || "",
    // Recordatorios: fuera de las 24 horas Meta solo deja mandar una plantilla aprobada (ver README).
    // Panel del piloto 2027 (/panel). Sin PANEL_CLAVE (o con menos de 24 caracteres) el panel está apagado.
    panelClave: (e.PANEL_CLAVE || "").length >= 24 ? e.PANEL_CLAVE : "",
    plantilla: e.PLANTILLA_RECORDATORIO || "", plantillaIdioma: e.PLANTILLA_IDIOMA || "es_MX", zona: e.ZONA_HORARIA || "America/Mexico_City",
  };
  const faltan = ["token", "telId", "secreto", "verifica"].filter(k => !c[k]);
  if (faltan.length) throw new Error(`Faltan variables de entorno: ${faltan.join(", ")}`);
  if (c.clave.length !== 32) throw new Error("CLAVE_DATOS debe ser de 32 bytes en base64. Genérala con: openssl rand -base64 32");
  if (c.verifica.length < 16) console.warn("Aviso: WHATSAPP_VERIFY_TOKEN es corto. Usa uno largo y al azar: openssl rand -hex 24");
  return c;
}

const hash = t => crypto.createHash("sha256").update(String(t)).digest("hex");
// Compara secretos sin dar pistas por el tiempo que tarda (también si miden distinto).
export const igual = (a, b) => crypto.timingSafeEqual(crypto.createHash("sha256").update(String(a)).digest(), crypto.createHash("sha256").update(String(b)).digest());

// Límite de peticiones en memoria: cuántas veces se permite algo por clave (una IP) en una ventana de tiempo.
export function limitador(reloj = () => Date.now()) {
  const cuentas = new Map();
  const limpia = ahora => { for (const [k, x] of cuentas) if (x.hasta <= ahora && x.fin <= ahora) cuentas.delete(k); };
  return {
    // true si todavía se permite; cuenta el intento.
    permite(clave, max, ventanaMs, bloqueoMs = 0) {
      const ahora = reloj();
      if (cuentas.size > 10_000) limpia(ahora);
      let x = cuentas.get(clave);
      if (x && x.hasta > ahora) return false;
      if (!x || x.fin <= ahora) { x = { n: 0, fin: ahora + ventanaMs, hasta: 0 }; cuentas.set(clave, x); }
      if (++x.n > max) { if (bloqueoMs) x.hasta = ahora + bloqueoMs; return false; }
      return true;
    },
    bloqueado: clave => (cuentas.get(clave)?.hasta || 0) > reloj(),
    espera: clave => { const x = cuentas.get(clave); return Math.max(1, Math.ceil(((x?.hasta > reloj() ? x.hasta : x?.fin) - reloj()) / 1000) || 60); },
  };
}
const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
// Cabeceras de seguridad en todas las respuestas del bot (solo devuelve JSON; nada se dibuja en un navegador).
const SEGURIDAD = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", "X-Frame-Options": "DENY", "Cross-Origin-Resource-Policy": "same-origin" };
const tapa = tel => `…${String(tel).slice(-4)}`; // en los registros del servidor nunca va el número completo ni el texto
// Detección: cada evento de seguridad deja una línea «seguridad: …» en el registro (journalctl), con la IP recortada y sin textos ni números completos.
export const ipCorta = ip => { const v4 = String(ip).replace(/^::ffff:/, ""); return /^\d+\.\d+\.\d+\.\d+$/.test(v4) ? v4.replace(/\.\d+$/, ".x") : String(ip).split(":").slice(0, 3).join(":") + ":x"; };
export const evento = (que, quien) => console.warn(`seguridad: ${que}${quien ? ` (${quien})` : ""}`);
// Texto libre que manda la app (quién firma): sin caracteres de control ni < >, y corto.
const textoLimpio = (t, max) => String(t ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const versionDe = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : VERSION_AVISO);
const fechaDe = d => d.toISOString().slice(0, 10);

// Meta firma cada POST con HMAC-SHA256 del cuerpo crudo usando el secreto de la app.
export function firmaValida(crudo, cabecera, secreto) {
  if (typeof cabecera !== "string" || !cabecera.startsWith("sha256=")) return false;
  const esperada = Buffer.from(crypto.createHmac("sha256", secreto).update(crudo).digest("hex"));
  const llega = Buffer.from(cabecera.slice(7));
  return llega.length === esperada.length && crypto.timingSafeEqual(llega, esperada);
}

// AES-256-GCM: 12 bytes de iv, 16 de etiqueta y luego los datos. Si alguien cambia un byte, no abre.
export function cifra(obj, clave) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", clave, iv);
  const datos = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]);
}
export function descifra(buf, clave) {
  const d = crypto.createDecipheriv("aes-256-gcm", clave, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}

// shortcut: un solo archivo cifrado alcanza para el piloto. Con más de ~1,000 personas, pasar a una base de datos cifrada.
export async function abreAlmacen(archivo, clave) {
  let db;
  try { db = descifra(await fs.readFile(archivo), clave); }
  catch (e) {
    if (e.code !== "ENOENT") throw new Error(`No pude abrir ${archivo}. ¿La clave es la correcta? No lo toco para no perder datos.`);
    db = { usuarios: {}, codigos: {}, vistos: [] };
  }
  let cola = Promise.resolve();
  const escribe = async () => { const tmp = `${archivo}.tmp`; await fs.writeFile(tmp, cifra(db, clave), { mode: 0o600 }); await fs.rename(tmp, archivo); };
  const guarda = () => { const p = cola.then(escribe); cola = p.catch(() => {}); return p; };
  return { db, guarda };
}

// Un texto, un mensaje con botones (dentro de las 24 horas) o una plantilla aprobada (fuera de ellas).
export function cuerpoWA(to, msg) {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  if (typeof msg === "string") return { ...base, type: "text", text: { body: msg.slice(0, 4096) } };
  if (msg.tipo === "botones") return { ...base, type: "interactive", interactive: { type: "button", body: { text: msg.texto.slice(0, 1024) }, action: { buttons: msg.botones.slice(0, 3).map(b => ({ type: "reply", reply: { id: b.id, title: b.titulo.slice(0, 20) } })) } } };
  if (msg.tipo === "plantilla") return { ...base, type: "template", template: { name: msg.nombre, language: { code: msg.idioma }, components: [
    { type: "body", parameters: msg.parametros.map(t => ({ type: "text", text: String(t).replace(/\s+/g, " ").slice(0, 120) })) },
    ...msg.payloads.map((p, i) => ({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload: p }] })),
  ] } };
  throw new Error("mensaje desconocido");
}
export const enviaWA = cfg => async (to, msg) => {
  const r = await fetch(`${cfg.graph}/${cfg.version}/${cfg.telId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpoWA(to, msg)),
  });
  if (!r.ok) throw new Error(`WhatsApp respondió ${r.status}`);
};

// Fecha y minuto del día en la zona de la persona (México no cambia de horario desde 2022, pero así no depende del servidor).
export function horaLocal(fecha, zona) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(fecha).map(x => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute };
}
const minutosDe = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const VENTANA = 23.5 * 3600e3; // Meta deja contestar libre 24 horas después del último mensaje de la persona; dejamos margen
const TOMA = "Recordatorios de pastillas por WhatsApp";

// El panel del piloto: una página y su script, servidos por el bot con una política de seguridad estricta.
const PANEL = { html: readFileSync(new URL("./panel/index.html", import.meta.url)), js: readFileSync(new URL("./panel/panel.js", import.meta.url)) };
const PANEL_CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const leeCuerpo = (req, max) => new Promise((ok, mal) => {
  const partes = []; let n = 0;
  req.on("data", c => { n += c.length; if (n > max) { mal(Object.assign(new Error("cuerpo muy grande"), { status: 413 })); req.destroy(); } else partes.push(c); });
  req.on("end", () => ok(Buffer.concat(partes)));
  req.on("error", mal);
});

export function crearServidor(cfg, { db, guarda }, enviar = enviaWA(cfg), extras = {}) {
  const transcribir = extras.transcribir || (vozLista(cfg) ? async id => transcribe(cfg, await bajaAudio(cfg, id)) : null);
  const reloj = extras.reloj || (() => new Date());
  const lim = extras.limitador || limitador();
  const ipDe = req => {
    const directa = req.socket.remoteAddress || "";
    const reenviada = String(req.headers["x-forwarded-for"] || "").split(",").map(x => x.trim()).filter(Boolean).at(-1);
    return cfg.confiarProxy && LOCAL.has(directa) && reenviada ? reenviada : directa;
  };
  const cors = req => (cfg.origen && req.headers.origin === cfg.origen ? { "Access-Control-Allow-Origin": cfg.origen, Vary: "Origin" } : {});
  const json = (res, status, obj, extra = {}) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SEGURIDAD, ...extra });
    res.end(obj === undefined ? "" : JSON.stringify(obj));
  };
  const quien = req => {
    const t = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!/^[a-f0-9]{64}$/.test(t)) return null;
    const h = hash(t), par = Object.entries(db.usuarios).find(([, u]) => u.tokenHash && igual(u.tokenHash, h));
    if (!par) return Object.values(db.codigos).some(c => igual(c.tokenHash, h)) ? { h } : null;
    const [tel, u] = par, hoy = fechaDe(reloj());
    // Sin usarse en TOKEN_DIAS días, el token se borra: un teléfono perdido u olvidado no queda abierto para siempre.
    if (u.tokenUso && Date.parse(hoy) - Date.parse(u.tokenUso) > cfg.tokenDias * 864e5) {
      delete u.tokenHash; delete u.tokenUso; evento("token vencido por desuso", tapa(tel));
      return { vencido: true };
    }
    const usoNuevo = u.tokenUso !== hoy;
    u.tokenUso = hoy;
    return { tel, u, h, usoNuevo };
  };
  const demasiadas = (res, clave, extra = {}) => json(res, 429, { error: "demasiadas peticiones" }, { "Retry-After": String(lim.espera(clave)), ...extra });
  // Cuenta un intento malo de esa IP y lo deja en el registro; al llegar al tope, la IP espera 15 minutos.
  const marcaMal = (ip, que, max) => {
    evento(que, ipCorta(ip));
    lim.permite(`mal:${ip}`, max, 10 * 60e3, 15 * 60e3);
    if (lim.bloqueado(`mal:${ip}`)) evento("IP bloqueada 15 minutos", ipCorta(ip));
  };

  // Cinco códigos equivocados desde un número lo bloquean una hora (enlace con la app y permisos de tutor).
  const bloqueado = (tel, cuando) => (db.intentos?.[tel]?.hasta || "") > cuando;
  // Además, entre todos los números: más de 30 códigos equivocados en 10 minutos pausan los códigos 10 minutos (alguien adivina con muchos teléfonos).
  const PAUSA = "codigos:todos", enPausa = () => lim.bloqueado(PAUSA);
  const falla = (tel, cuando) => {
    const x = ((db.intentos ||= {})[tel] ||= { n: 0, hasta: "", ultimo: cuando });
    x.ultimo = cuando;
    evento("código equivocado", tapa(tel));
    if (++x.n >= 5) { x.hasta = new Date(Date.parse(cuando) + 3600e3).toISOString(); x.n = 0; evento("número bloqueado una hora por códigos equivocados", tapa(tel)); }
    if (!lim.permite(PAUSA, 30, 10 * 60e3, 10 * 60e3) && enPausa()) evento("demasiados códigos equivocados entre todos: códigos en pausa 10 minutos");
  };
  const PAUSA_TXT = "Hay muchos intentos en este momento. Espere unos minutos y vuelva a intentarlo.";
  const nuevoCodigo = () => { let c; do c = String(crypto.randomInt(0, 1e6)).padStart(6, "0"); while (Object.values(db.usuarios).some(u => u.codigoTutor === c)); return c; };

  // Mamá, papá o tutor: PERMISO 123456 Nombre Completo, o BORRAR 123456, desde SU propio WhatsApp.
  function permisoTutor(tel, texto, cuando) {
    const m = limpia(texto).match(/^(permiso|borrar) (\d{6})\b/);
    if (!m) return null;
    const [, que, codigo] = m;
    if (bloqueado(tel, cuando)) return [[tel, "Hubo muchos intentos. Espere una hora y vuelva a intentarlo."]];
    if (enPausa()) return [[tel, PAUSA_TXT]];
    const par = Object.entries(db.usuarios).find(([t, u]) => t !== tel && u.codigoTutor === codigo && (que === "borrar" ? u.tutorTel === tel : u.estado === "tutor" && u.venceTutor >= cuando));
    if (!par) { falla(tel, cuando); return [[tel, "Ese código no existe o ya venció."]]; }
    const [telMenor, menor] = par;
    if (que === "borrar") {
      delete db.usuarios[telMenor];
      return [[tel, "Borramos los datos de PasoSeguro de su hija o hijo, y su permiso."], [telMenor, "Su mamá, papá o tutor retiró su permiso. Borramos sus datos de PasoSeguro."]];
    }
    const nombre = String(texto).trim().replace(/^\S+\s+\d{6}\s*/, "").replace(/\s+/g, " ").slice(0, 80);
    if (nombre.split(" ").length < 2) return [[tel, `Escriba también su nombre completo. Por ejemplo: PERMISO ${codigo} Ana López Ruiz.`]];
    Object.assign(menor, { tutor: nombre, tutorTel: tel, estado: "permiso" });
    menor.consent.push({ que: "Permiso de mamá, papá o tutor", si: true, quien: `${nombre} (WhatsApp …${tel.slice(-4)})`, cuando, version: VERSION_AVISO });
    return [[tel, `Gracias, ${nombre}. Registramos su permiso. Si un día quiere retirarlo y borrar los datos, escriba aquí BORRAR ${codigo}.`], [telMenor, textoPermiso(cfg.aviso, true)]];
  }

  function vincula(tel, u, codigo, cuando) {
    if (bloqueado(tel, cuando)) return "Hubo muchos intentos. Espere una hora y vuelva a intentarlo.";
    if (enPausa()) return PAUSA_TXT;
    const c = db.codigos[codigo];
    if (!c || c.vence < cuando) {
      falla(tel, cuando);
      return "Ese código no existe o ya venció. Pida uno nuevo en la app: Habla con PasoSeguro, Conecta tu WhatsApp.";
    }
    delete db.codigos[codigo];
    // El permiso se dio en la app al pedir el código; se guarda tal cual, con su fecha y versión del aviso.
    const menor = c.menor === true || u.menor === true;
    Object.assign(u, { tokenHash: c.tokenHash, tokenUso: cuando.slice(0, 10), menor, baja: false });
    u.consent.push(...c.consent);
    // Un menor necesita el permiso de su mamá, papá o tutor desde el WhatsApp de ellos: la casilla de la app no basta.
    if (menor && !(u.estado === "activo" && u.tutorTel)) {
      if (u.estado !== "tutor" || !u.codigoTutor || u.venceTutor < cuando) Object.assign(u, { codigoTutor: nuevoCodigo(), venceTutor: en48(cuando) });
      u.estado = "tutor";
      return "Su WhatsApp quedó conectado con su app. " + avisoTutor(u.codigoTutor);
    }
    u.estado = "activo";
    return "Listo, su WhatsApp quedó conectado con su app. " + AYUDA;
  }

  // Los botones del recordatorio: "toma:ID:FECHA" o "luego:ID:FECHA".
  function boton(u, id, cuando, ahora) {
    const m = String(id).match(/^(toma|luego):([\w-]{1,40}):(\d{4}-\d{2}-\d{2})$/);
    if (!m || u.estado !== "activo") return [AYUDA];
    const [, que, rid, fecha] = m, r = (u.recordatorios || []).find(x => x.id === rid);
    if (!r) return ["Ese recordatorio ya no existe. Si se tomó su pastilla, escriba: ya me la tomé."];
    const hoy = horaLocal(ahora, cfg.zona).fecha, ayer = horaLocal(new Date(+ahora - 864e5), cfg.zona).fecha;
    if (fecha !== hoy && fecha !== ayer) return ["Ese recordatorio ya pasó. Si se tomó su pastilla, escriba: ya me la tomé."];
    // La app junta en un solo recordatorio las pastillas de la misma hora: "sus 2 pastillas de las 8:00 de la mañana".
    const varias = /^sus /.test(r.texto);
    if (r.tomado === fecha) return [varias ? "Ya las tenía anotadas. Gracias." : "Ya la tenía anotada. Gracias."];
    if (que === "toma") {
      r.tomado = fecha;
      u.pospuestos = (u.pospuestos || []).filter(p => p.id !== rid);
      u.registros.push({ n: ++u.seq, cuando, accion: { tipo: "toma" }, texto: `Ya me tomé ${varias ? "las pastillas" : "la pastilla"}: ${r.texto.replace(/^sus? /, "")}`.slice(0, 200), med: r.medId || null, origen: "recordatorio" });
      return [`Anoté ${r.texto}. La verá en su app.`];
    }
    const n = r.posp?.fecha === fecha ? r.posp.n : 0;
    if (n >= 2) return ["Va. Hoy ya no le insisto. Cuando se la tome, escriba: ya me la tomé."];
    r.posp = { fecha, n: n + 1 };
    (u.pospuestos ||= []).push({ id: rid, fecha, cuando: new Date(+ahora + 30 * 60e3).toISOString() });
    return ["Va. Le vuelvo a preguntar en 30 minutos."];
  }

  // Cada medio minuto: ¿a quién le toca un recordatorio? Con la conversación abierta va con botones;
  // si ya pasaron 24 horas desde su último mensaje, Meta solo deja la plantilla aprobada (y se cobra).
  function revisa(ahora = new Date()) {
    const salida = [], { fecha, min } = horaLocal(ahora, cfg.zona);
    for (const [tel, u] of Object.entries(db.usuarios)) {
      if (u.estado !== "activo" || u.baja || !(u.recordatorios || []).length) continue;
      const abierta = !!u.ultimo && +ahora - Date.parse(u.ultimo) < VENTANA;
      const manda = (r, otraVez) => {
        const varias = /^sus /.test(r.texto);
        const botones = [{ id: `toma:${r.id}:${fecha}`, titulo: varias ? "Ya me las tomé" : "Ya me la tomé" }, { id: `luego:${r.id}:${fecha}`, titulo: "Más tarde" }];
        if (abierta) salida.push([tel, { tipo: "botones", texto: `${otraVez ? "Le vuelvo a preguntar. " : ""}Es hora de ${r.texto}. ¿Ya se ${varias ? "las" : "la"} tomó?`, botones }]);
        else if (cfg.plantilla) salida.push([tel, { tipo: "plantilla", nombre: cfg.plantilla, idioma: cfg.plantillaIdioma, parametros: [r.texto], payloads: botones.map(b => b.id) }]);
        else u.sinVentana = (u.sinVentana || 0) + 1;
      };
      for (const r of u.recordatorios) {
        const m = minutosDe(r.hora);
        if (r.enviado === fecha || r.tomado === fecha || min < m || min - m > 30) continue;
        r.enviado = fecha; manda(r, false);
      }
      u.pospuestos = (u.pospuestos || []).filter(p => {
        if (Date.parse(p.cuando) > +ahora) return true;
        const r = u.recordatorios.find(x => x.id === p.id);
        if (r && r.tomado !== p.fecha) manda(r, true);
        return false;
      });
    }
    return salida;
  }

  // Las notas de voz se escuchan de una en una, después de contestarle a Meta (que espera respuesta rápida).
  let colaVoz = Promise.resolve();
  function escucha({ tel, id, cuando }) {
    colaVoz = colaVoz.then(async () => {
      let texto = "", fallo = null;
      try { texto = await transcribir(id); } catch (e) { fallo = e; console.error("Nota de voz de", tapa(tel), "sin texto:", e.message); }
      const u = db.usuarios[tel];
      if (!u || u.baja || u.estado !== "activo") return;
      let respuesta;
      if (!texto) respuesta = fallo?.largo ? `Su nota de voz es muy larga. Mándeme una de menos de ${cfg.audioMaxSeg} segundos o escríbamelo.` : fallo?.formato ? "Solo escucho notas de voz grabadas en WhatsApp. ¿Me lo dice en una nota de voz o me lo escribe?" : "No alcancé a escuchar bien su nota de voz. ¿Me la manda otra vez o me lo escribe?";
      else {
        // Por voz solo se anotan cosas: las palabras que borran o dan de baja se escriben, para que un error al escuchar no borre nada.
        const a = interpreta(texto);
        if (!["nada", "raro", "sin-toma"].includes(a.tipo)) u.registros.push({ n: ++u.seq, cuando, accion: a, texto: texto.slice(0, 200), voz: true });
        respuesta = `Escuché: «${texto}».\n` + (a.tipo === "nada" ? "No le entendí. Puede decirme, por ejemplo: «ya me tomé la pastilla» o «mi azúcar salió en 130»." : respuestaWA(a));
      }
      await guarda();
      await enviar(tel, respuesta).catch(e => console.error("No se pudo enviar a", tapa(tel), e.message));
    }).catch(e => console.error("Error con una nota de voz:", e.message));
    return colaVoz;
  }

  function atiende(cuerpo, ahora) {
    const salida = [], audios = [], cuando = ahora.toISOString();
    for (const e of cuerpo?.entry || []) for (const ch of e?.changes || []) for (const m of ch?.value?.messages || []) {
      if (!m?.id || !m?.from || db.vistos.includes(m.id)) continue; // Meta reintenta: cada mensaje cuenta una vez
      db.vistos.push(m.id);
      const tel = String(m.from).replace(/\D/g, "").slice(0, 20);
      if (!tel) continue;
      const texto = m.type === "text" ? String(m.text?.body || "").slice(0, 1000) : null;
      const deTutor = texto !== null && permisoTutor(tel, texto, cuando);
      if (deTutor) { salida.push(...deTutor); continue; } // al tutor no se le abre registro propio
      const u = (db.usuarios[tel] ||= { creado: cuando, estado: "nuevo", registros: [], consent: [], seq: 0 });
      u.ultimo = cuando;
      const idBoton = m.type === "interactive" ? m.interactive?.button_reply?.id : m.type === "button" ? m.button?.payload : null;
      if (idBoton != null) { if (!u.baja) for (const t of boton(u, idBoton, cuando, ahora)) salida.push([tel, t]); continue; }
      if (m.type === "audio") {
        if (u.baja) continue;
        if (u.estado !== "activo") salida.push([tel, "Para escuchar notas de voz primero necesito su permiso. Escriba HOLA y le explico."]);
        else if (!transcribir) salida.push([tel, "Por ahora no puedo escuchar notas de voz. ¿Me lo escribe? Por ejemplo: ya me tomé la pastilla."]);
        else audios.push({ tel, id: String(m.audio?.id || ""), cuando });
        continue;
      }
      if (texto === null) {
        if (!u.baja) salida.push([tel, "Por ahora leo mensajes de texto y notas de voz. Escriba, por ejemplo: glucosa 130."]);
        continue;
      }
      const vin = limpia(texto).match(/^vincular (\d{6})$/);
      if (vin) { salida.push([tel, vincula(tel, u, vin[1], cuando)]); continue; }
      const r = conversa(u, texto, cuando, { aviso: cfg.aviso, correo: cfg.correo, version: VERSION_AVISO, nuevoCodigo });
      if (r.borrar) delete db.usuarios[tel];
      else if (r.registro) u.registros.push({ n: ++u.seq, ...r.registro });
      for (const t of r.textos) salida.push([tel, t]);
    }
    purga(db, ahora, cfg.meses);
    return { salida, audios };
  }

  const srv = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://local");
      const api = url.pathname.startsWith("/api/");
      const ip = ipDe(req);
      // Una IP que se equivoca mucho (firma, código de verificación o token) espera 15 minutos.
      if (lim.bloqueado(`mal:${ip}`)) return demasiadas(res, `mal:${ip}`, cors(req));
      if (api && req.method !== "OPTIONS" && !lim.permite(`api:${ip}`, 120, 60e3)) return demasiadas(res, `api:${ip}`, cors(req));
      if (req.method === "OPTIONS" && api) {
        return json(res, 204, undefined, { ...cors(req), "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "600" });
      }
      if (url.pathname === "/webhook" && req.method === "GET") {
        const q = url.searchParams;
        if (q.get("hub.mode") === "subscribe" && igual(q.get("hub.verify_token") || "", cfg.verifica)) { res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", ...SEGURIDAD }); return res.end(String(q.get("hub.challenge") || "").slice(0, 200)); }
        marcaMal(ip, "verificación del webhook equivocada", 10);
        return json(res, 403, { error: "token de verificación" });
      }
      if (url.pathname === "/webhook" && req.method === "POST") {
        const crudo = await leeCuerpo(req, 1 << 20);
        if (!firmaValida(crudo, req.headers["x-hub-signature-256"], cfg.secreto)) { marcaMal(ip, "firma de Meta inválida", 30); return json(res, 401, { error: "firma" }); }
        let cuerpo;
        try { cuerpo = JSON.parse(crudo); } catch { return json(res, 400, { error: "json" }); }
        const { salida, audios } = atiende(cuerpo, reloj());
        await guarda();
        json(res, 200, { ok: true });
        for (const [to, t] of salida) enviar(to, t).catch(e => console.error("No se pudo enviar a", tapa(to), e.message));
        for (const a of audios) escucha(a);
        return;
      }
      const h = cors(req);
      // ---------- piloto 2027: la app entra con su código y manda sus resultados (sin WhatsApp) ----------
      if (url.pathname.startsWith("/api/piloto")) {
        if (!h["Access-Control-Allow-Origin"]) return json(res, 403, { error: "origen" });
        const ahora = reloj();
        if (url.pathname === "/api/piloto/entrar" && req.method === "POST") {
          if (!lim.permite(`piloto:${ip}`, 10, 10 * 60e3)) return demasiadas(res, `piloto:${ip}`, h);
          let b; try { b = JSON.parse(await leeCuerpo(req, 2048)); } catch { return json(res, 400, { error: "json" }, h); }
          const r = piloto.entra(db, b || {}, ahora);
          if (r.malo) marcaMal(ip, "código del piloto equivocado", 10);
          if (r.error) return json(res, r.status, { error: r.error }, h);
          await guarda(); evento("entró al piloto", r.codigo);
          return json(res, 201, r, h);
        }
        const p = piloto.delToken(db, (req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
        if (!p) { marcaMal(ip, "token del piloto equivocado", 20); return json(res, 401, { error: "token" }, h); }
        if (url.pathname === "/api/piloto/estado" && req.method === "GET") return json(res, 200, { estado: p.x.estado, resultados: (p.x.resultados || []).map(e => e.k) }, h);
        if (url.pathname === "/api/piloto/resultado" && req.method === "POST") {
          let b; try { b = JSON.parse(await leeCuerpo(req, 2048)); } catch { return json(res, 400, { error: "json" }, h); }
          const r = piloto.resultado(p.x, b || {}, horaLocal(ahora, cfg.zona).fecha);
          if (r.error) return json(res, r.status, { error: r.error }, h);
          await guarda();
          return json(res, 200, r, h);
        }
        if (url.pathname === "/api/piloto" && req.method === "DELETE") { piloto.retira(db, p.cod, ahora); await guarda(); return json(res, 204, undefined, h); }
        return json(res, 404, { error: "no existe" }, h);
      }
      // ---------- panel de Mary ----------
      if (url.pathname === "/panel" || url.pathname === "/panel.js" || url.pathname.startsWith("/panel/")) {
        if (!cfg.panelClave) return json(res, 404, { error: "no existe" });
        const sinCache = { "Cache-Control": "no-store", ...SEGURIDAD, "Content-Security-Policy": PANEL_CSP, "Cross-Origin-Opener-Policy": "same-origin" };
        if (url.pathname === "/panel" && req.method === "GET") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", ...sinCache }); return res.end(PANEL.html); }
        if (url.pathname === "/panel.js" && req.method === "GET") { res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", ...sinCache }); return res.end(PANEL.js); }
        if (!lim.permite(`panel:${ip}`, 60, 60e3)) return demasiadas(res, `panel:${ip}`);
        if (!igual((req.headers.authorization || "").replace(/^Bearer\s+/i, ""), cfg.panelClave)) { marcaMal(ip, "clave del panel equivocada", 5); return json(res, 401, { error: "clave" }); }
        if (url.pathname === "/panel/api/resumen" && req.method === "GET") return json(res, 200, piloto.resumen(db));
        if (url.pathname === "/panel/api/csv" && req.method === "GET") { res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=piloto-ddas.csv", ...sinCache }); return res.end(piloto.csv(db)); }
        if (url.pathname === "/panel/api/accion" && req.method === "POST") {
          let b; try { b = JSON.parse(await leeCuerpo(req, 1024)); } catch { return json(res, 400, { error: "json" }); }
          const r = piloto.accion(db, b || {});
          if (r.error) return json(res, r.status, { error: r.error });
          await guarda(); evento(`panel: ${String(b.que).slice(0, 10)}`, piloto.codigoPiloto(b.codigo));
          return json(res, 200, r);
        }
        return json(res, 404, { error: "no existe" });
      }
      if (url.pathname === "/api/vincular" && req.method === "POST") {
        if (!h["Access-Control-Allow-Origin"]) return json(res, 403, { error: "origen" });
        let b;
        try { b = JSON.parse(await leeCuerpo(req, 4096)); } catch { return json(res, 400, { error: "json" }, h); }
        if (!b || typeof b !== "object" || Array.isArray(b)) return json(res, 400, { error: "json" }, h);
        if (b.permiso !== true) return json(res, 400, { error: "falta el permiso" }, h);
        // Cada IP pide pocos códigos, y nunca hay más de MAX_CODIGOS vigentes: así nadie llena el servidor de códigos.
        if (!lim.permite(`vincular:${ip}`, 5, 10 * 60e3)) return demasiadas(res, `vincular:${ip}`, h);
        const ahora = new Date(), token = crypto.randomBytes(32).toString("hex");
        for (const [c, x] of Object.entries(db.codigos)) if (Date.parse(x.vence) < +ahora) delete db.codigos[c];
        if (Object.keys(db.codigos).length >= cfg.maxCodigos) return json(res, 503, { error: "ocupado, intenta en un minuto" }, { ...h, "Retry-After": "60" });
        let codigo;
        do codigo = String(crypto.randomInt(0, 1e6)).padStart(6, "0"); while (db.codigos[codigo]);
        db.codigos[codigo] = {
          tokenHash: hash(token), vence: new Date(+ahora + 10 * 60e3).toISOString(), menor: b.menor === true,
          consent: [{ que: "Conectar WhatsApp y guardar mis mensajes cifrados", si: true, quien: textoLimpio(b.quien, 120) || "titular", cuando: ahora.toISOString(), version: versionDe(b.version) }],
        };
        await guarda();
        return json(res, 201, { codigo, token, vence: db.codigos[codigo].vence }, h);
      }
      if (api) {
        const q = quien(req);
        if (!q) { marcaMal(ip, "token de la app equivocado", 20); return json(res, 401, { error: "token" }, h); }
        if (q.vencido) { await guarda(); return json(res, 401, { error: "token vencido" }, h); }
        if (q.usoNuevo) await guarda();
        if (url.pathname === "/api/avance" && req.method === "GET") {
          if (!q.u) return json(res, 200, { vinculado: false, registros: [], cursor: 0 }, h);
          const desde = +url.searchParams.get("desde") || 0, nuevos = q.u.registros.filter(r => r.n > desde);
          return json(res, 200, { vinculado: true, registros: nuevos, cursor: nuevos.at(-1)?.n || desde }, h);
        }
        // La app manda las horas de sus pastillas. Solo con el permiso de la casilla; con una lista vacía se apagan.
        if (url.pathname === "/api/recordatorios" && req.method === "PUT") {
          if (!q.u) return json(res, 409, { error: "primero conecta tu WhatsApp" }, h);
          let b;
          try { b = JSON.parse(await leeCuerpo(req, 8192)); } catch { return json(res, 400, { error: "json" }, h); }
          const lista = Array.isArray(b?.recordatorios) ? b.recordatorios : null;
          if (!lista || lista.length > 12) return json(res, 400, { error: "lista" }, h);
          const nuevos = [];
          for (const r of lista) {
            const id = String(r?.id ?? ""), hora = String(r?.hora ?? "");
            const texto = String(r?.texto ?? "").replace(/[\u0000-\u001f\u007f<>*_~`]/g, "").replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim().slice(0, 80);
            if (!/^[\w-]{1,40}$/.test(id) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora) || !texto) return json(res, 400, { error: "recordatorio" }, h);
            nuevos.push({ id, hora, texto, medId: id, origen: "app" });
          }
          if (nuevos.length && b.permiso !== true) return json(res, 400, { error: "falta el permiso" }, h);
          const u = q.u, previos = Object.fromEntries((u.recordatorios || []).map(r => [r.id, r])), habia = (u.recordatorios || []).length > 0;
          u.recordatorios = [...(u.recordatorios || []).filter(r => r.origen === "whatsapp"),
            ...nuevos.map(r => (previos[r.id]?.hora === r.hora ? { ...r, enviado: previos[r.id].enviado, tomado: previos[r.id].tomado } : r))];
          u.pospuestos = (u.pospuestos || []).filter(p => u.recordatorios.some(r => r.id === p.id));
          const hay = u.recordatorios.length > 0, quienFirma = textoLimpio(b.quien, 120) || "titular", ahora = reloj().toISOString();
          if (hay !== habia) u.consent.push({ que: TOMA, si: hay, quien: quienFirma, cuando: ahora, version: versionDe(b.version) });
          await guarda();
          return json(res, 200, { ok: true, recordatorios: u.recordatorios.length, plantilla: !!cfg.plantilla }, h);
        }
        if (url.pathname === "/api/mis-datos" && req.method === "GET") {
          if (!q.u) return json(res, 200, { vinculado: false }, h);
          // Lo suyo, sin llaves: ni el token, ni el código del tutor; del tutor, solo los últimos 4 dígitos.
          const { tokenHash, tokenUso, codigoTutor, venceTutor, tutorTel, ...resto } = q.u;
          return json(res, 200, { telefono: q.tel, ...resto, ...(tutorTel ? { tutorTel: tapa(tutorTel) } : {}) }, h);
        }
        if (url.pathname === "/api/cuenta" && req.method === "DELETE") {
          if (q.tel) delete db.usuarios[q.tel];
          for (const [c, x] of Object.entries(db.codigos)) if (x.tokenHash === q.h) delete db.codigos[c];
          await guarda();
          return json(res, 204, undefined, h);
        }
      }
      if (url.pathname === "/salud") return json(res, 200, { ok: true });
      json(res, 404, { error: "no existe" });
    } catch (e) {
      console.error("Error:", e.message);
      if (!res.headersSent) json(res, e.status || 500, { error: "interno" });
    }
  });
  srv.recordatorios = async (ahora = reloj()) => {
    const salida = revisa(ahora);
    if (salida.length) await guarda();
    for (const [to, msg] of salida) await enviar(to, msg).catch(e => console.error("No se pudo enviar un recordatorio a", tapa(to), e.message));
    return salida;
  };
  srv.escuchando = () => colaVoz;
  // Nadie deja una conexión colgada para acaparar el servidor.
  srv.headersTimeout = 10_000; srv.requestTimeout = 20_000; srv.keepAliveTimeout = 5_000;
  return srv;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cfg = config();
  const almacen = await abreAlmacen(cfg.archivo, cfg.clave);
  if (purga(almacen.db, new Date(), cfg.meses)) await almacen.guarda();
  setInterval(() => { if (purga(almacen.db, new Date(), cfg.meses)) almacen.guarda().catch(e => console.error("No se pudo guardar:", e.message)); }, 6 * 3600e3).unref();
  const srv = crearServidor(cfg, almacen);
  setInterval(() => srv.recordatorios().catch(e => console.error("Recordatorios:", e.message)), 30_000).unref();
  srv.listen(cfg.puerto, cfg.host, () => console.log(`Bot de PasoSeguro escuchando en ${cfg.host}:${cfg.puerto}. Notas de voz: ${vozLista(cfg) ? "sí" : "no"}. Plantilla de recordatorio: ${cfg.plantilla || "ninguna"}.`));
}
