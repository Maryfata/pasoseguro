// Saca de app/index.html un «núcleo» (cálculos sin pantalla, entre «// >>> núcleo de X» y «// <<< núcleo de X»)
// y lo corre aquí, para probar exactamente el código que usa la app, sin copiarlo a otro archivo.
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");

// Si un núcleo usa otro (la rutina usa las fechas del de pies), pásalos juntos y en orden: nucleo("pies", "rutina").
export function nucleo(...cuales) {
  const codigo = cuales.map(nombre => {
    const ini = html.indexOf(`// >>> núcleo de ${nombre}`), fin = html.indexOf(`// <<< núcleo de ${nombre}`);
    if (ini < 0 || fin < ini) throw new Error(`No encontré el núcleo de ${nombre} en app/index.html`);
    return html.slice(ini, fin);
  }).join("\n");
  const nombres = [...codigo.matchAll(/^(?:const|function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
  return new Function(`${codigo}\nreturn { ${nombres.join(", ")} };`)();
}

// Números al azar que se pueden repetir: la misma semilla da los mismos casos, así una falla se reproduce.
export function azar(semilla = 20261208) {
  let x = semilla >>> 0;
  const r = () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.entre = (a, b) => a + r() * (b - a);
  r.decima = (a, b) => Math.round(r.entre(a, b) * 10) / 10;
  r.entero = (a, b) => Math.floor(r.entre(a, b + 1));
  return r;
}
