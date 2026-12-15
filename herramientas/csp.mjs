// Pone al día la política de seguridad (Content-Security-Policy) de cada página: calcula el sha256
// de cada <script> que corre dentro de la página y lo escribe en script-src. Si la página carga un archivo
// del mismo sitio con <script src="..."> (como tema.js), agrega 'self'; si no corre nada, deja 'none'.
// Úsalo después de cambiar el código de un <script>:   node herramientas/csp.mjs
// Los <script type="application/json"> (como config-ps) no corren, así que cambiarlos no pide nada.
// Para solo revisar, sin cambiar nada (así lo usa GitHub en cada cambio):   node herramientas/csp.mjs --revisar
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const revisar = process.argv.includes("--revisar");
const nombres = process.argv.slice(2).filter(a => a !== "--revisar");
const paginas = nombres.length ? nombres : [
  "index.html", "404.html", "app/index.html",
  ...(existsSync(join(raiz, "legal")) ? readdirSync(join(raiz, "legal")).filter(f => f.endsWith(".html")).map(f => "legal/" + f) : [])
].map(p => join(raiz, p)).filter(existsSync);

let cambios = 0;
for (const ruta of paginas) {
  const html = readFileSync(ruta, "utf8");
  const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/);
  if (!meta) { console.log(`· ${ruta.replace(raiz + "/", "")}: sin política, no se toca`); continue; }
  const hashes = [];
  let deArchivo = 0;
  // Los comentarios de HTML no cuentan: ahí puede decir «script» sin ser uno.
  const sinComentarios = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const m of sinComentarios.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1] || "";
    if (/\ssrc=/.test(attrs)) {
      const src = (attrs.match(/\ssrc="([^"]*)"/) || [])[1] || "";
      if (/^(https?:)?\/\//i.test(src)) { console.log(`✗ ${ruta.replace(raiz + "/", "")}: carga un script de otro sitio (${src}). Aquí solo se permiten archivos propios.`); process.exitCode = 1; }
      deArchivo++;
      continue;
    }
    const tipo = (attrs.match(/\stype="([^"]*)"/) || [])[1];
    if (tipo && !/^(text\/javascript|module)$/i.test(tipo)) continue;
    // Con saltos de línea de Windows (\r\n) el hash saldría distinto al del archivo que sirve GitHub (\n): se calcula como en GitHub.
    hashes.push("'sha256-" + createHash("sha256").update(m[2].replace(/\r\n/g, "\n"), "utf8").digest("base64") + "'");
  }
  const fuentes = hashes.length || deArchivo ? ["'self'", ...hashes] : ["'none'"];
  const nueva = meta[1].replace(/script-src [^;]*/, "script-src " + fuentes.join(" "));
  const nombre = ruta.replace(raiz + "/", "");
  if (nueva !== meta[1]) {
    cambios++;
    if (revisar) { console.log(`✗ ${nombre}: cambió un <script> de la página y su política no está al día. El navegador no lo dejaría correr.`); continue; }
    writeFileSync(ruta, html.replace(meta[0], `<meta http-equiv="Content-Security-Policy" content="${nueva}">`));
  }
  console.log(`✓ ${nombre}: ${hashes.length} script${hashes.length === 1 ? "" : "s"} dentro de la página${deArchivo ? ` y ${deArchivo} en archivo aparte` : ""}`);
}
if (revisar && cambios) {
  console.log(`\nArréglalo con:  node herramientas/csp.mjs   (o pídeselo a Claude) y sube el cambio.`);
  process.exit(1);
}
console.log(cambios ? `Listo: ${cambios} página${cambios === 1 ? "" : "s"} al día.` : "Todo estaba al día.");
