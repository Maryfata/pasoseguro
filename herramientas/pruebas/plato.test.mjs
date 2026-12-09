// Pruebas de «tu plato», el método del plato con comida de aquí (el núcleo de plato y sus textos en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { PLATO, partesPlato, platoCompleto, limpiaPlato, semanaPlato, compararPlato, diaAntes } = nucleo("pies", "enfermedad", "plato");
const HOY = "2026-12-08", hace = n => diaAntes(HOY, n);
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const entre = (a, b) => { const i = html.indexOf(a); return i < 0 ? "" : html.slice(i, html.indexOf(b, i)); };
const aprender = entre('<details class="card" id="apr-plato">', "</details>");
const pantalla = entre("// ---------- tu plato:", "// ---------- las dos preguntas del mes");
const hoja = entre("  plato: () => {", "  animo: () => {");
const todo = [PLATO.partes, PLATO.completo];
const ver = ["verduras", "proteina", "carbos"];

test("el plato tiene sus partes en orden: la mitad de verduras, un cuarto de proteína, un cuarto de tortilla o frijoles, y agua aparte", () => {
  assert.deepEqual([...PLATO.partes], ["verduras", "proteina", "carbos", "agua"]);
  assert.deepEqual([...PLATO.completo], ver);
  assert.equal(PLATO.dias, 28);
  assert.equal(PLATO.minimo, 2);
  assert.ok(Object.isFrozen(PLATO) && todo.every(Object.isFrozen));
});

test("un día guarda solo las partes de la lista, en orden y sin repetir; una lista vacía también vale", () => {
  assert.deepEqual(partesPlato(["agua", "verduras", "agua", "pastel", 3, null]), ["verduras", "agua"]);
  assert.deepEqual(partesPlato([]), []);
  for (const x of [undefined, null, "verduras", 5, {}, { 0: "verduras", length: 1 }]) assert.equal(partesPlato(x), null, String(x));
  assert.ok(platoCompleto(["carbos", "proteina", "verduras"]));
  assert.ok(platoCompleto(["verduras", "proteina", "carbos", "agua"]));
  assert.ok(!platoCompleto(["verduras", "proteina", "agua"]));
  assert.ok(!platoCompleto([]) && !platoCompleto(null) && !platoCompleto("verduras,proteina,carbos"));
});

test("una copia con datos raros se limpia: fechas buenas, partes de la lista y nada de «constructor» ni «__proto__»", () => {
  const raro = JSON.parse(`{"__proto__": ["verduras"], "constructor": ["agua"], "2026-12-08": ["agua", "verduras", "verduras", "x"], "2026-12-01": [], "ayer": ["verduras"], "2026-12-02": "verduras", "2026-12-03": {"0": "verduras"}, "2026-11-30": ["proteina"]}`);
  const l = limpiaPlato(raro);
  assert.deepEqual(Object.keys(l), ["2026-11-30", "2026-12-01", "2026-12-08"]);
  assert.deepEqual(l["2026-12-08"], ["verduras", "agua"]);
  assert.deepEqual(l["2026-12-01"], []);
  assert.equal(Object.getPrototypeOf(l), Object.prototype);
  for (const x of [undefined, null, [], "x", 3, [["2026-12-08", ["verduras"]]]]) assert.deepEqual(limpiaPlato(x), {});
});

test("la semana cuenta los 7 días que terminan hoy: anotados, completos, con verduras, con agua y si ya anotaste hoy", () => {
  const p = { [HOY]: ["verduras", "proteina", "carbos", "agua"], [hace(1)]: ["verduras"], [hace(3)]: [], [hace(6)]: ["proteina", "carbos", "verduras"], [hace(7)]: ["verduras", "proteina", "carbos"], [diaAntes(HOY, -1)]: ["verduras"] };
  assert.deepEqual(semanaPlato(p, HOY), { dias: 4, completos: 2, verduras: 3, agua: 1, hoy: true });
  assert.deepEqual(semanaPlato(p, hace(1)), { dias: 4, completos: 2, verduras: 3, agua: 0, hoy: true });
  assert.deepEqual(semanaPlato({}, HOY), { dias: 0, completos: 0, verduras: 0, agua: 0, hoy: false });
  assert.deepEqual(semanaPlato(null, HOY).dias, 0);
  assert.deepEqual(semanaPlato(p, "hoy").dias, 0);
  assert.equal(semanaPlato(Object.create({ [HOY]: ["verduras"] }), HOY).dias, 0, "solo cuenta lo que es de la copia, no lo heredado");
});

test("la comparación usa tu glucosa de después de comer de las últimas 4 semanas y pide al menos 2 lecturas de cada lado", () => {
  const lleno = ["verduras", "proteina", "carbos"];
  const p = { [hace(2)]: lleno, [hace(5)]: lleno, [hace(27)]: lleno, [hace(28)]: lleno, [hace(9)]: ["verduras"] };
  const g = [
    { k: hace(2), m: "despues", v: 150 }, { k: hace(5), m: "despues", v: 160 }, { k: hace(27), m: "despues", v: 140 },
    { k: hace(28), m: "despues", v: 100 }, { k: hace(9), m: "despues", v: 190 }, { k: hace(10), m: "despues", v: 200 },
    { k: hace(2), m: "ayunas", v: 300 }, { k: diaAntes(HOY, -1), m: "despues", v: 999 }, { k: hace(3), m: "despues", v: NaN }, null, { k: "ayer", m: "despues", v: 120 }
  ];
  assert.deepEqual(compararPlato(p, g, HOY), { con: [150, 160, 140], sin: [190, 200] });
  assert.equal(compararPlato(p, g.filter(x => x?.v !== 200), HOY), null, "con una sola lectura sin tu plato no compara");
  assert.equal(compararPlato({}, g, HOY), null, "sin platos completos no compara");
  assert.equal(compararPlato(p, null, HOY), null);
  assert.equal(compararPlato(p, g, "hoy"), null);
});

test("al azar: los números de la semana y de la comparación siempre cuadran", () => {
  const r = azar();
  for (let n = 0; n < 3000; n++) {
    const plato = {}, gluc = [];
    for (let i = -3; i < 40; i++) {
      if (r() < 0.5) plato[hace(i)] = PLATO.partes.filter(() => r() < 0.6);
      if (r() < 0.6) gluc.push({ k: hace(i), m: r() < 0.7 ? "despues" : "ayunas", v: r.entero(60, 320) });
    }
    const s = semanaPlato(plato, HOY);
    assert.ok(s.dias <= 7 && s.completos <= s.dias && s.verduras <= s.dias && s.agua <= s.dias && s.completos <= s.verduras);
    assert.equal(s.hoy, HOY in plato);
    const c = compararPlato(plato, gluc, HOY);
    const validas = gluc.filter(g => g.m === "despues" && g.k <= HOY && g.k >= hace(27));
    const con = validas.filter(g => platoCompleto(plato[g.k])).length;
    if (con >= 2 && validas.length - con >= 2) { assert.ok(c); assert.equal(c.con.length, con); assert.equal(c.sin.length, validas.length - con); }
    else assert.equal(c, null);
  }
});

test("los textos usan comida de aquí, no dan un número de tortillas y no culpan", () => {
  for (const [nombre, t] of [["Aprender", aprender], ["pantalla", pantalla], ["hoja", hoja]]) assert.ok(t.length > 300, `encontré ${nombre}`);
  for (const x of ["nopales", "calabacita", "chayote", "jitomate", "tortilla", "frijoles", "23 cm"]) assert.ok(aprender.includes(x), x);
  for (const [nombre, t] of [["Aprender", aprender], ["pantalla", pantalla], ["hoja", hoja]]) {
    const sinFuentes = t.replace(/<ol class="fuentes">[\s\S]*?<\/ol>/, "");
    assert.doesNotMatch(sinFuentes, /diagn[oó]stic|\bcura\b|garantiza|diabétic[oa]s?\b|inteligencia artificial|amputa|\busted\b|prohibid|\bmal comid|\bdebes\b/i, nombre);
    assert.doesNotMatch(sinFuentes, /\d+\s+tortillas|\b(una|dos|tres|cuatro|cinco)\s+tortillas/i, `${nombre}: el número de tortillas lo da tu médico`);
    assert.doesNotMatch(sinFuentes, /\b(cansad|preocupad|enferm|gord|flac|obes)[oa]s?\b/i, nombre);
  }
  assert.match(aprender, /tu médico o tu nutrióloga/);
  assert.match(hoja, /se queda en tu teléfono/);
});

test("Aprender dice de dónde sale: ADA 2026, CDC en español y el estudio de Bowen con su letra chica", () => {
  for (const x of ["diabetesfoodhub.org/blog/what-diabetes-plate", "cdc.gov/diabetes/es/healthy-eating/planificacion-de-comidas.html", "10.2337/dc26-S005", "10.1016/j.pec.2016.03.017"]) assert.ok(aprender.includes(x), x);
  for (const x of ["150 adultos", "entre 7 y 10 %", "0.76 puntos", "6 meses", "contar carbohidratos", "no alcanzó a ser clara"]) assert.ok(aprender.includes(x), x);
});
