// Pruebas de tu peso por semana (el núcleo de peso y la báscula en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { PESO, pesoValido, pesoSemanas, textoPeso, diaAntes } = nucleo("pies", "enfermedad", "peso");
const HOY = "2026-12-14", hace = n => diaAntes(HOY, n);
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const AGUA = "De un día a otro el peso sube y baja por el agua y la comida; por eso lo vemos por semana.";

test("solo cuentan pesos posibles: de 20 a 300 kg", () => {
  assert.deepEqual({ ...PESO }, { min: 20, max: 300, semanas: 4 });
  assert.ok(Object.isFrozen(PESO));
  for (const v of [20, 72.4, 300]) assert.equal(pesoValido(v), true, String(v));
  for (const v of [19.9, 300.1, 0, -70, NaN, Infinity, "72", null, undefined, [72]]) assert.equal(pesoValido(v), false, String(v));
});

test("las semanas son de 7 días hacia atrás desde hoy, con su promedio a una décima", () => {
  const peso = { [HOY]: 72.4, [hace(1)]: 72.6, [hace(6)]: 72.9, [hace(7)]: 73.1, [hace(13)]: 73.3, [hace(20)]: 74 };
  assert.deepEqual(pesoSemanas(peso, HOY), [
    { desde: hace(6), hasta: HOY, n: 3, prom: 72.6 },
    { desde: hace(13), hasta: hace(7), n: 2, prom: 73.2 },
    { desde: hace(20), hasta: hace(14), n: 1, prom: 74 },
    { desde: hace(27), hasta: hace(21), n: 0, prom: null }
  ]);
  assert.equal(pesoSemanas(peso, HOY, 2).length, 2);
  // Al cambiar de mes y de año, las semanas siguen siendo de 7 días.
  const enero = pesoSemanas({ "2027-01-02": 70, "2026-12-27": 71, "2026-12-26": 72 }, "2027-01-02");
  assert.deepEqual(enero.slice(0, 2).map(s => [s.desde, s.hasta, s.n, s.prom]), [["2026-12-27", "2027-01-02", 2, 70.5], ["2026-12-20", "2026-12-26", 1, 72]]);
});

test("lo que no es un peso no cuenta, y los datos rotos no la tumban", () => {
  const peso = JSON.parse(`{"${HOY}": "72", "${hace(1)}": 0, "${hace(2)}": 900, "${hace(3)}": null, "${hace(4)}": 71.5, "hoy": 70, "__proto__": 60}`);
  const s = pesoSemanas(peso, HOY);
  assert.deepEqual([s[0].n, s[0].prom], [1, 71.5]);
  for (const p of [null, undefined, [], "x", 3]) assert.deepEqual(pesoSemanas(p, HOY).map(x => x.n), [0, 0, 0, 0]);
  for (const hoy of ["hoy", "", null, undefined]) assert.deepEqual(pesoSemanas({ [HOY]: 70 }, hoy), []);
  assert.deepEqual(pesoSemanas(Object.create({ [HOY]: 70 }), HOY)[0].n, 0, "no cuenta lo heredado");
});

test("el texto: promedios por semana y cuánto cambió de la pasada a esta, sin juicios", () => {
  assert.equal(textoPeso([]), "");
  assert.equal(textoPeso(pesoSemanas({}, HOY)), "");
  assert.equal(textoPeso(pesoSemanas({ [HOY]: 72.4 }, HOY)), `Esta semana te pesaste un día: 72.4 kg. ${AGUA}`);
  assert.equal(textoPeso(pesoSemanas({ [HOY]: 72.4, [hace(2)]: 72.6 }, HOY)), `Esta semana te pesaste 2 días: 72.5 kg en promedio. ${AGUA}`);
  assert.equal(textoPeso(pesoSemanas({ [hace(8)]: 72 }, HOY)), `La semana pasada te pesaste un día: 72 kg. ${AGUA}`);
  assert.equal(textoPeso(pesoSemanas({ [hace(15)]: 72 }, HOY)), `Hace 2 semanas te pesaste un día: 72 kg. ${AGUA}`);
  assert.equal(textoPeso(pesoSemanas({ [HOY]: 72.4, [hace(7)]: 72.7 }, HOY)), `Tu peso por semana, en promedio: esta semana, 72.4 kg; la semana pasada, 72.7 kg. Esta semana, 0.3 kg menos que la pasada. ${AGUA}`);
  assert.equal(textoPeso(pesoSemanas({ [HOY]: 73, [hace(7)]: 72.5 }, HOY)), `Tu peso por semana, en promedio: esta semana, 73 kg; la semana pasada, 72.5 kg. Esta semana, 0.5 kg más que la pasada. ${AGUA}`);
  assert.equal(textoPeso(pesoSemanas({ [HOY]: 72.5, [hace(7)]: 72.5 }, HOY)), `Tu peso por semana, en promedio: esta semana, 72.5 kg; la semana pasada, 72.5 kg. Esta semana, igual que la pasada. ${AGUA}`);
  // Si falta una semana en medio, no compara semanas que no son seguidas.
  assert.equal(textoPeso(pesoSemanas({ [HOY]: 72, [hace(14)]: 73 }, HOY)), `Tu peso por semana, en promedio: esta semana, 72 kg; hace 2 semanas, 73 kg. ${AGUA}`);
  for (const x of [null, undefined, "x", [null, { n: 1, prom: NaN }, { n: 0, prom: 70 }]]) assert.equal(textoPeso(x), "", String(x));
});

test("propiedad: nunca promete nada sobre tu glucosa ni juzga tu peso, y la diferencia sale de los promedios que muestra", () => {
  const r = azar(20261214);
  for (let i = 0; i < 400; i++) {
    const peso = {}, base = r.decima(45, 140);
    for (let d = 0; d < 35; d++) if (r() < 0.4) peso[hace(d)] = Math.round((base + r.entre(-2, 2)) * 10) / 10;
    const sem = pesoSemanas(peso, HOY), t = textoPeso(sem);
    if (!sem.some(s => s.n)) { assert.equal(t, ""); continue; }
    assert.ok(t.endsWith(AGUA), t);
    assert.doesNotMatch(t, /gluc|a1c|az[uú]car|diabet|mejor|peor|\bbien\b|\bmal\b|felicidades|bravo|cuidado|meta|deber[ií]as|tienes que|sobrepeso|obes|ideal|sano|saludable/i, t);
    for (const n of t.match(/\d+(\.\d)?(?= kg)/g)) assert.ok(+n >= 0 && +n <= 300, n);
    const m = /Esta semana, (\d+(?:\.\d)?) kg (menos|más) que la pasada/.exec(t);
    if (m) {
      const d = Math.round((sem[0].prom - sem[1].prom) * 10) / 10;
      assert.equal(+m[1], Math.abs(d)); assert.equal(m[2], d < 0 ? "menos" : "más");
    }
  }
});

test("la báscula muestra la tendencia por semana y ya no compara dos días sueltos", () => {
  assert.match(html, /\$\("hu-tend"\)\.textContent = textoPeso\(pesoSemanas\(S\.peso, KT\)\);/);
  assert.doesNotMatch(html, /En dos semanas, tu peso fue de/);
});
