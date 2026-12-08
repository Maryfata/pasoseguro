// Arma la carpeta www que Capacitor mete en las apps de Android e iPhone.
// No cambia la app web: copia app/ y fuentes/ tal cual y, solo en la copia, quita lo que sirve
// únicamente en el navegador (el manifest, el ícono de Apple y el service worker) y agrega
// capacitor.js, el archivo que conecta la app con el teléfono (recordatorios y guardado).
// Úsalo antes de compilar:   npm run arma   (o npm run sync, que además copia a android/ e ios/)
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const www = join(aqui, "www");
const nucleo = join(aqui, "node_modules/@capacitor/core/dist/capacitor.js");
if (!existsSync(nucleo)) { console.error("✗ Falta @capacitor/core. Corre primero: npm ci"); process.exit(1); }

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
// La app queda en www/app y las letras en www/fuentes, igual que en el sitio, así ../fuentes/fuentes.css sigue funcionando.
cpSync(join(raiz, "app"), join(www, "app"), { recursive: true, filter: f => !/[\\/](sw\.js|manifest\.webmanifest)$/.test(f) });
cpSync(join(raiz, "fuentes"), join(www, "fuentes"), { recursive: true });
cpSync(nucleo, join(www, "app/capacitor.js"));
// Capacitor pide un index.html en la raíz; la app abre directo en app/index.html (appStartPath en capacitor.config.json).
writeFileSync(join(www, "index.html"), '<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8"><title>PasoSeguro</title><meta http-equiv="refresh" content="0; url=app/index.html"></head><body><a href="app/index.html">Abrir PasoSeguro</a></body></html>\n');

const ruta = join(www, "app/index.html");
let html = readFileSync(ruta, "utf8");
const antes = html.length;
html = html.replace(/<link rel="manifest"[^>]*>\n?/, "").replace(/<link rel="apple-touch-icon"[^>]*>\n?/, "");
const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/);
if (!csp || !/script-src[^;]*'self'/.test(csp[1])) { console.error("✗ La política de seguridad de app/index.html no deja cargar archivos propios ('self'): capacitor.js no correría."); process.exit(1); }
const i = html.indexOf("<script>");
if (i < 0) { console.error("✗ No encontré el primer <script> de app/index.html."); process.exit(1); }
html = html.slice(0, i) + '<script src="capacitor.js"></script>\n' + html.slice(i);
if (/<link rel="manifest"/.test(html) || html.length === antes) { console.error("✗ No se pudo preparar la copia para el teléfono."); process.exit(1); }
writeFileSync(ruta, html);
console.log("✓ www listo: app, letras y capacitor.js, sin manifest ni service worker.");
