// Pruebas del resumen para tu familia (el núcleo de familia y la vista «Tu familia» en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { COMPARTE, limpiaComparte, vecesSemana, mensajeFamilia } = nucleo("familia");
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const ini = html.indexOf('<section class="view" data-view="familia"'), vista = html.slice(ini, html.indexOf("</section>", ini));
const TODO = { si: true, glucosa: true, pastillas: true, pies: true };
const SEMANA = { quien: "Lupita", para: "Daniel", gluc: { dias: 6, n: 6, ok: 5 }, tomas: { tomadas: 20, debidas: 21 }, pies: 7 };

test("sin tu permiso no le llega nada, aunque hayas elegido todo", () => {
  for (const c of [undefined, null, {}, { glucosa: true, pastillas: true, pies: true }, { ...TODO, si: "true" }, { ...TODO, si: 1 }, [], "si"]) {
    assert.equal(mensajeFamilia(c, SEMANA), "", JSON.stringify(c));
  }
  assert.deepEqual(limpiaComparte(undefined), { si: false, glucosa: false, pastillas: false, pies: false });
  assert.deepEqual(limpiaComparte({ si: true, glucosa: "true", pastillas: 1, pies: true, extra: true, __proto__: { glucosa: true } }), { si: true, glucosa: false, pastillas: false, pies: true });
  assert.deepEqual(COMPARTE, ["glucosa", "pastillas", "pies"]);
  assert.ok(Object.isFrozen(COMPARTE));
});

test("con permiso, solo va lo que elegiste, y si no hay nada que contar no hay mensaje", () => {
  assert.equal(mensajeFamilia({ si: true }, SEMANA), "", "con permiso pero sin elegir nada");
  assert.equal(mensajeFamilia(TODO, { quien: "Lupita", para: "Daniel" }), "", "eligió todo pero no hay datos de la semana");
  const g = mensajeFamilia({ si: true, glucosa: true }, SEMANA);
  assert.match(g, /glucosa/); assert.doesNotMatch(g, /pastilla|pies/);
  const p = mensajeFamilia({ si: true, pastillas: true }, SEMANA);
  assert.match(p, /pastillas/); assert.doesNotMatch(p, /glucosa|pies/);
  assert.doesNotMatch(p, /\d/, "las pastillas van sin números");
  const f = mensajeFamilia({ si: true, pies: true }, SEMANA);
  assert.match(f, /Revisó sus pies todos los días\./); assert.doesNotMatch(f, /glucosa|pastilla/);
  assert.equal(mensajeFamilia(TODO, SEMANA), "Hola, Daniel. Lupita eligió contarte cómo le fue esta semana. Se midió la glucosa en ayunas casi todos los días; salió en su rango 5 de 6 veces. Anotó casi todas sus pastillas. Revisó sus pies todos los días. Una forma de apoyar: pregúntale cómo se siente y qué necesita, sin regaños.");
});

test("lo cuenta quien usa la app: sin nombres, el mensaje sigue teniendo sentido", () => {
  const m = mensajeFamilia(TODO, { gluc: { dias: 1, n: 1, ok: 1 } });
  assert.equal(m, "Hola. Tu familiar eligió contarte cómo le fue esta semana. Se midió la glucosa en ayunas un día y salió en su rango. Una forma de apoyar: pregúntale cómo se siente y qué necesita, sin regaños.");
  assert.match(mensajeFamilia(TODO, { quien: "  ", para: "  ", pies: 2 }), /^Hola\. Tu familiar eligió/);
});

test("la glucosa se cuenta en palabras, y los números raros no la rompen", () => {
  const gl = g => mensajeFamilia({ si: true, glucosa: true }, { gluc: g });
  assert.match(gl({ dias: 7, n: 7, ok: 7 }), /todos los días y siempre salió en su rango\./);
  assert.match(gl({ dias: 3, n: 3, ok: 0 }), /algunos días y salió fuera de su rango\./);
  assert.match(gl({ dias: 1, n: 1, ok: 0 }), /un día y salió fuera de su rango\./);
  assert.match(gl({ dias: 2, n: 4, ok: 9 }), /dos días y siempre salió en su rango\./, "no puede haber más en rango que lecturas");
  assert.match(gl({ dias: 0, n: 2, ok: 1 }), /un día; salió en su rango 1 de 2 veces\./, "si hubo lecturas, hubo al menos un día");
  assert.match(gl({ dias: 30, n: 9, ok: 3 }), /todos los días; salió en su rango 3 de 9 veces\./, "una semana tiene 7 días");
  for (const g of [{}, { n: 0 }, { n: -3, ok: 2 }, { n: "x" }, { n: NaN }, null, "7"]) assert.equal(gl(g), "", JSON.stringify(g));
  assert.match(gl({ dias: "5", n: "5.9", ok: "4" }), /casi todos los días; salió en su rango 4 de 5 veces\./);
});

test("las pastillas: todas, casi todas o un recordatorio con cariño, nunca cuántas faltaron", () => {
  const pa = (tomadas, debidas) => mensajeFamilia({ si: true, pastillas: true }, { tomas: { tomadas, debidas } });
  assert.match(pa(21, 21), /Anotó todas sus pastillas\./);
  assert.match(pa(30, 21), /Anotó todas sus pastillas\./);
  assert.match(pa(17, 21), /Anotó casi todas sus pastillas\./);
  assert.match(pa(16, 21), /Algunas pastillas quedaron sin anotar: un recordatorio con cariño ayuda\./);
  assert.match(pa(0, 21), /Algunas pastillas quedaron sin anotar/);
  assert.equal(pa(5, 0), "", "sin pastillas que tocaran, no hay nada que contar");
});

test("cuántos días, en palabras", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 9].map(vecesSemana), ["", "un día", "dos días", "algunos días", "algunos días", "casi todos los días", "casi todos los días", "todos los días", "todos los días"]);
});

test("propiedad: suena a apoyo y no a vigilancia, se lee igual para todas las personas y no dice nada que no elegiste", () => {
  const r = azar(20261214);
  for (let i = 0; i < 500; i++) {
    const c = { si: r() < 0.85, glucosa: r() < 0.6, pastillas: r() < 0.6, pies: r() < 0.6 };
    const n = r.entero(0, 9), d = { quien: r() < 0.8 ? "Lupita" : "", para: r() < 0.8 ? "Daniel" : "", gluc: { dias: r.entero(0, 7), n, ok: r.entero(0, n) }, tomas: { tomadas: r.entero(0, 21), debidas: r.entero(0, 21) }, pies: r.entero(0, 7) };
    const m = mensajeFamilia(c, d);
    if (!c.si) { assert.equal(m, ""); continue; }
    if (!m) continue;
    assert.match(m, /^Hola(, Daniel)?\. (Lupita|Tu familiar) eligió contarte cómo le fue esta semana\. /);
    assert.match(m, /Una forma de apoyar: pregúntale cómo se siente y qué necesita, sin regaños\.$/);
    assert.doesNotMatch(m, /vigil|incumpl|fall[oó]|culpa|deber[ií]a|tiene que|reg[aá]ñale|calificaci|diabétic|amputa|\busted\b|alerta|peligro|urgente/i, m);
    assert.doesNotMatch(m, /(?<!\p{L})(ella|él|mamá|papá|abuel[oa]|felicitarl[ao])(?!\p{L})/iu, m);
    assert.doesNotMatch(m, /\b(segur|cansad|preocupad|enferm|tranquil|content|portad)[oa]s?\b/i, m);
    if (!c.glucosa) assert.doesNotMatch(m, /glucosa/);
    if (!c.pastillas) assert.doesNotMatch(m, /pastilla/);
    if (!c.pies) assert.doesNotMatch(m, /pies/);
    assert.doesNotMatch(m.replace(/salió en su rango \d+ de \d+ veces/, ""), /\d/, "el único número es el de la glucosa, si la elegiste");
  }
});

test("la vista pide un permiso aparte, dice qué se comparte y lo puedes apagar", () => {
  assert.ok(vista.length > 1000, "encontré la vista");
  assert.match(vista, /<h2 id="t-fam-permiso">Tu permiso<\/h2>/);
  assert.match(vista, /id="fam-si"[^>]*role="switch"|role="switch"[^>]*id="fam-si"/);
  assert.match(vista, /aria-checked="false" id="fam-si"/, "empieza apagado");
  for (const x of ["datos de tu salud", "permiso aparte", "solo lo que elijas", "Si lo apagas, ya no le llega nada", "lo puedes apagar cuando quieras"]) assert.ok(vista.includes(x), x);
  assert.doesNotMatch(vista, /\busted\b|diabétic|amputa|diagn[oó]stic|vigil/i);
  // Al encender o apagar el permiso, en tu cuenta real queda registrado como los otros permisos.
  assert.match(html, /if \(S\.modo === "real"\) registra\("Compartir con tu familia por WhatsApp", si, firmante\(\)\)/);
  // Sin permiso, al abrir la app los avisos quedan apagados.
  assert.match(html, /S\.avisosFam = Object\.fromEntries\(AVISOS_FAM\.map\(\(\[id\]\) => \[id, S\.compartirFam\.si && S\.avisosFam\?\.\[id\] === true\]\)\)/);
  // Los interruptores de avisos y de lo que compartes no repiten id (los dos tienen «pastillas»).
  assert.match(html, /id="fam-\$\{sub \? "c" : "a"\}-\$\{val\}-t"/);
  // Con tus datos reales no decimos que ya le avisamos por WhatsApp: ese servicio todavía no está.
  assert.doesNotMatch(html, /`Le avisamos a \$\{fam\.nombre\} por WhatsApp\.`/);
});
