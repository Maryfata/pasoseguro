// Busca llaves y contraseñas que no deberían estar en el repositorio (escaneo de secretos).
// Uso: node herramientas/secretos.mjs      Sale con error si encuentra algo, y nunca imprime el secreto completo.
// GitHub también lo revisa en cada subida (secret scanning con protección al subir); esta es una segunda red.
import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { join, dirname, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const SALTA = new Set([".git", "node_modules", "fuentes", ".jekyll-cache", "_site"]);
const BINARIOS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".woff", ".woff2", ".ttf", ".otf", ".pdf", ".zip", ".enc", ".pptx", ".docx"]);
const REGLAS = [
  ["llave privada", /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY(?: BLOCK)?-----/],
  ["token de GitHub", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/],
  ["token de Meta / WhatsApp", /\bEAA[A-Za-z0-9]{80,}\b/],
  ["llave de AWS", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["llave de Google", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["llave de Stripe", /\b(?:sk|rk)_live_[0-9a-zA-Z]{24,}\b/],
  ["token de Slack", /\bxox[abposr]-[0-9A-Za-z-]{10,}\b/],
  ["llave de OpenAI o Anthropic", /\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-(?:proj-)?[A-Za-z0-9]{32,})\b/],
  // Variables del bot con un valor escrito: deben ir solo en /etc/pasoseguro-bot.env, nunca aquí.
  ["secreto del bot con valor", /^[ \t]*(?:WHATSAPP_TOKEN|WHATSAPP_APP_SECRET|WHATSAPP_VERIFY_TOKEN|CLAVE_DATOS)[ \t]*=[ \t]*[^\s#]{8,}/m],
];

function* archivos(dir) {
  for (const nombre of readdirSync(dir)) {
    if (SALTA.has(nombre)) continue;
    const ruta = join(dir, nombre), st = lstatSync(ruta);
    // Un enlace no es contenido del repositorio y puede apuntar fuera de él (movil/…/capacitor-ios va a node_modules).
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) yield* archivos(ruta);
    else if (st.isFile() && !BINARIOS.has(extname(nombre).toLowerCase()) && st.size < 3_000_000) yield ruta;
  }
}

const tapa = s => s.length <= 8 ? "****" : s.slice(0, 4) + "…" + s.slice(-2) + ` (${s.length} caracteres)`;
let hallazgos = 0, revisados = 0;
for (const ruta of archivos(raiz)) {
  revisados++;
  const texto = readFileSync(ruta, "utf8");
  for (const [que, re] of REGLAS) {
    const m = texto.match(re);
    if (!m) continue;
    const linea = texto.slice(0, m.index).split("\n").length;
    console.log(`✗ ${relative(raiz, ruta)}:${linea}: parece ${que}: ${tapa(m[0].trim())}`);
    hallazgos++;
  }
}
if (hallazgos) {
  console.log(`\n${hallazgos} posible${hallazgos === 1 ? "" : "s"} secreto${hallazgos === 1 ? "" : "s"}. Quítalo del archivo, cámbialo donde se creó (Meta, GitHub…) porque ya pudo verse, y guárdalo solo en el servidor.`);
  process.exit(1);
}
console.log(`✓ Sin secretos en ${revisados} archivos de texto.`);
