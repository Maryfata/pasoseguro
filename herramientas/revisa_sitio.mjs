// Prueba automática de las páginas, sin instalar nada: enlaces e imágenes que existan, anclas (#) que lleven
// a algún lado, imágenes con texto alternativo, un solo <h1>, idioma, política de seguridad sin fuentes de otros
// sitios y avisos legales con fecha. Uso: node herramientas/revisa_sitio.mjs
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const legal = readdirSync(join(raiz, "legal")).filter(f => f.endsWith(".html")).map(f => "legal/" + f);
const paginas = ["index.html", "404.html", "app/index.html", ...legal];
let fallas = 0;
const falla = (p, m) => { console.log(`✗ ${p}: ${m}`); fallas++; };

const ids = {};
for (const p of paginas) {
  const html = readFileSync(join(raiz, p), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  ids[p] = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
}
// La app tiene su propio enrutador (#hoy, #mas, #tacto…): sus anclas las revisan las pruebas de la app.

for (const p of paginas) {
  const html = readFileSync(join(raiz, p), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const cuerpo = html.replace(/<script\b[\s\S]*?<\/script>/g, "").replace(/<style\b[\s\S]*?<\/style>/g, "");
  if (!/<html lang="es(-MX)?"/.test(html)) falla(p, "falta lang=\"es-MX\"");
  const h1 = (cuerpo.match(/<h1[\s>]/g) || []).length;
  if (p !== "app/index.html" && h1 !== 1) falla(p, `tiene ${h1} <h1> y debe tener uno`);
  const csp = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1];
  if (!csp) falla(p, "sin política de seguridad");
  else {
    // Scripts, estilos, letras, imágenes y marcos solo del propio sitio. (connect-src puede llevar https: en la app:
    // es la dirección del bot, que cada quien configura.)
    for (const d of ["default-src", "script-src", "style-src", "font-src", "img-src", "frame-src", "object-src"]) {
      const v = (csp.match(new RegExp(`(?:^|;)\\s*${d} ([^;]*)`)) || [])[1] || "";
      if (/https?:|\*/.test(v)) falla(p, `${d} deja cargar cosas de otros sitios: ${v}`);
    }
  }
  for (const m of cuerpo.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    if (!/\salt="[^"]*"/.test(tag)) falla(p, `imagen sin alt: ${tag.slice(0, 90)}`);
    if (!/\swidth="\d+"/.test(tag) || !/\sheight="\d+"/.test(tag)) falla(p, `imagen sin width/height (la página brinca al cargar): ${tag.slice(0, 90)}`);
  }
  // enlaces y archivos locales
  for (const m of cuerpo.matchAll(/\s(?:href|src|srcset)="([^"]+)"/g)) {
    let u = m[1].trim().split(/\s+/)[0];
    if (/^(https?:|mailto:|tel:|data:|blob:|javascript:)/i.test(u) || u.includes("${")) continue;
    const [ruta, ancla] = u.split("#");
    let destino = p;
    if (ruta) {
      let r = ruta.split("?")[0];
      if (r.startsWith("/pasoseguro/")) r = r.slice("/pasoseguro/".length);
      else if (r.startsWith("/")) { falla(p, `ruta desde la raíz del dominio (en GitHub Pages se rompe): ${u}`); continue; }
      else r = relative(raiz, resolve(join(raiz, dirname(p)), r));
      if (r === "" || r.endsWith("/")) r = join(r, "index.html");
      if (!existsSync(join(raiz, r)) || statSync(join(raiz, r)).isDirectory() && !existsSync(join(raiz, r, "index.html"))) { falla(p, `no existe ${u}`); continue; }
      destino = r;
    }
    if (ancla && destino !== "app/index.html" && ids[destino] && !ids[destino].has(ancla)) falla(p, `el ancla #${ancla} no existe en ${destino}`);
  }
  if (p.startsWith("legal/") && !/Última actualización: \d{1,2} de [a-z]+ de 20\d\d/.test(cuerpo)) falla(p, "sin fecha de última actualización");
}
// el sitemap solo lista páginas que existen
const sitemap = readFileSync(join(raiz, "sitemap.xml"), "utf8");
for (const m of sitemap.matchAll(/<loc>https:\/\/[^/]+\/pasoseguro\/([^<]*)<\/loc>/g)) {
  const r = m[1] === "" || m[1].endsWith("/") ? m[1] + "index.html" : m[1];
  if (!existsSync(join(raiz, r))) falla("sitemap.xml", `lista ${m[1] || "/"} y no existe`);
}
console.log(fallas ? `\n${fallas} falla${fallas === 1 ? "" : "s"}.` : `✓ ${paginas.length} páginas: enlaces, anclas, imágenes, encabezados, idioma y política de seguridad en orden.`);
process.exit(fallas ? 1 : 0);
