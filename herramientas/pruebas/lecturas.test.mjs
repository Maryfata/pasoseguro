// Pruebas de las lecturas raras (el núcleo de lecturas en app/index.html) y de que la app entiende igual que el bot.
// Decisión de Mary (dic 2026): una lectura imposible no se bloquea. Se avisa, se deja corregir y, si la persona la guarda igual,
// queda marcada como rara y aparte. Correr: node --test "herramientas/pruebas/*.test.mjs".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { RANGOS, TOPE, enRango, glucosaRara, presionRara, guardable, numeroDe, errLectura, limpiaRaras, separaRaras } = nucleo("lecturas");
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const bot = readFileSync(new URL("../../bot/nucleo.mjs", import.meta.url), "utf8");
const campo = (value, badInput = false) => ({ value, validity: { badInput } });

test("los rangos son lo que marcan los aparatos de casa: glucosa de 20 a 600, presión alta de 70 a 250 y baja de 40 a 150", () => {
  assert.deepEqual(RANGOS, { glucosa: { min: 20, max: 600 }, alta: { min: 70, max: 250 }, baja: { min: 40, max: 150 } });
  assert.ok(Object.isFrozen(RANGOS) && Object.values(RANGOS).every(Object.isFrozen) && Object.isFrozen(TOPE));
  assert.ok(enRango(20, RANGOS.glucosa) && enRango(600, RANGOS.glucosa) && !enRango(NaN, RANGOS.glucosa));
});

test("una glucosa es rara fuera de 20 a 600; en las orillas no", () => {
  for (const v of [20, 21, 130, 599.5, 600]) assert.equal(glucosaRara(v), false, String(v));
  for (const v of [0, 5, 19, 19.9, 600.1, 601, 1040, NaN, null, undefined]) assert.equal(glucosaRara(v), true, String(v));
});

test("una presión es rara si un número sale de su rango o si la alta no es mayor que la baja", () => {
  for (const [s, d] of [[120, 80], [70, 40], [250, 150], [151, 150]]) assert.equal(presionRara(s, d), false, `${s}/${d}`);
  for (const [s, d] of [[300, 90], [69, 40], [120, 39], [120, 151], [80, 120], [100, 100], [NaN, 80], [120, null]]) assert.equal(presionRara(s, d), true, `${s}/${d}`);
});

test("lo que escribe la persona: vacío es null, letras son NaN y la coma sirve de punto", () => {
  assert.equal(numeroDe(campo("")), null);
  assert.equal(numeroDe(campo("   ")), null);
  assert.equal(numeroDe(campo(" 130 ")), 130);
  assert.equal(numeroDe(campo("31,4")), 31.4);
  assert.equal(numeroDe(campo("1040")), 1040);
  assert.ok(Number.isNaN(numeroDe(campo("abc"))));
  assert.ok(Number.isNaN(numeroDe(campo("", true))), "el teléfono dice que lo escrito no es un número");
});

test("lo que no se guarda ni como lectura rara: vacío, letras, negativo o más cifras de las que da un aparato", () => {
  assert.equal(errLectura(null, TOPE.glucosa, 130, "Escribe tu número."), "Escribe tu número.");
  assert.match(errLectura(NaN, TOPE.glucosa, 130), /^No entendimos el número\. Escríbelo solo con cifras, como 130\.$/);
  assert.match(errLectura(-5, TOPE.glucosa, 130), /^-5 no puede ser una lectura/);
  assert.match(errLectura(12345, TOPE.glucosa, 130), /^12345 no puede ser una lectura/);
  for (const v of [0, 5, 1040, 9999]) assert.equal(errLectura(v, TOPE.glucosa, 130), "", String(v));
  assert.equal(errLectura(999, TOPE.presion, 128), "");
  assert.notEqual(errLectura(1000, TOPE.presion, 128), "");
  assert.ok(guardable(0, 10) && !guardable(-1, 10) && !guardable(11, 10) && !guardable(NaN, 10));
});

test("las raras guardadas se limpian: solo glucosa y presión, con fecha y números, de la más vieja a la más nueva", () => {
  const sucio = [
    { tipo: "presion", k: "2026-12-14", h: "9:05", s: 300, d: 20 },
    { tipo: "glucosa", k: "2026-12-13", h: "21:30", m: "despues", v: 1040, extra: "<b>" },
    { tipo: "glucosa", k: "2026-12-14", h: "10:00", m: "rara", v: 5 },
    { tipo: "glucosa", k: "ayer", v: 900 },
    { tipo: "glucosa", k: "2026-12-14", v: "900" },
    { tipo: "glucosa", k: "2026-12-14", v: 12345 },
    { tipo: "peso", k: "2026-12-14", v: 500 },
    null, "texto", 7
  ];
  assert.deepEqual(limpiaRaras(sucio), [
    { tipo: "glucosa", k: "2026-12-13", h: "21:30", m: "despues", v: 1040 },
    { tipo: "presion", k: "2026-12-14", h: "9:05", s: 300, d: 20 },
    { tipo: "glucosa", k: "2026-12-14", h: "10:00", m: "otra", v: 5 } // sin momento válido: «sin decir si comiste», no «antes»
  ]);
  assert.deepEqual(limpiaRaras(undefined), []);
  assert.deepEqual(limpiaRaras({}), []);
});

test("lo que ya estaba fuera de rango pasa a las raras y deja de contar en promedios", () => {
  const s = {
    gluc: [{ k: "2026-12-10", h: "8:00", m: "ayunas", v: 104 }, { k: "2026-12-11", h: "8:10", m: "ayunas", v: 1040 }, { k: "2026-12-12", h: "8:00", m: "ayunas", v: 600 }],
    presion: [{ k: "2026-12-10", s: 128, d: 82 }, { k: "2026-12-11", s: 82, d: 128 }, { k: "x", s: 120, d: 80 }, { k: "2026-12-12", s: "120", d: 80 }],
    raras: [{ tipo: "glucosa", k: "2026-12-09", h: "7:00", m: "ayunas", v: 8 }]
  };
  const r = separaRaras(s);
  assert.deepEqual(r.gluc.map(g => g.v), [104, 600]);
  assert.deepEqual(r.presion, [{ k: "2026-12-10", s: 128, d: 82 }]);
  assert.deepEqual(r.raras, [
    { tipo: "glucosa", k: "2026-12-09", h: "7:00", m: "ayunas", v: 8 },
    { tipo: "presion", k: "2026-12-11", h: "", s: 82, d: 128 },
    { tipo: "glucosa", k: "2026-12-11", h: "8:10", m: "ayunas", v: 1040 }
  ], "sin hora va al principio de su día");
  // Hacerlo dos veces da lo mismo: abrir la app no mueve nada de más.
  assert.deepEqual(separaRaras({ ...s, ...r }), r);
  assert.deepEqual(separaRaras({}), { gluc: [], presion: [], raras: [] });
});

test("con miles de números al azar: una glucosa es rara justo cuando sale de 20 a 600, y una rara guardada no se pierde", () => {
  const r = azar(20261214);
  for (let i = 0; i < 3000; i++) {
    const v = Math.round(r.entre(-50, 1200) * 10) / 10;
    assert.equal(glucosaRara(v), v < 20 || v > 600, String(v));
    const s = Math.round(r.entre(0, 320)), d = Math.round(r.entre(0, 200));
    assert.equal(presionRara(s, d), !(s >= 70 && s <= 250 && d >= 40 && d <= 150 && s > d), `${s}/${d}`);
    if (glucosaRara(v) && v >= 0) {
      const g = { tipo: "glucosa", k: "2026-12-14", h: "8:00", m: "ayunas", v };
      assert.deepEqual(limpiaRaras([g]), [g], String(v));
    }
  }
});

test("la app entiende igual que el bot de WhatsApp: trae la misma copia del intérprete, sin cambios", () => {
  const copia = bot.slice(0, bot.indexOf("// ---- solo servidor")).replace(/^export /gm, "").trim();
  assert.ok(copia.length > 3000);
  assert.ok(html.includes(copia), "Copia otra vez la parte de arriba de bot/nucleo.mjs en app/index.html, sin «export».");
  // Lo que el bot deja guardar como rara cabe en lo que la app guarda.
  assert.match(copia, /a\.de === "glucosa" \? a\.v >= 0 && a\.v <= 9999/);
  assert.equal(TOPE.glucosa, 9999);
  assert.match(copia, /a\.s >= 0 && a\.s <= 999 && a\.d >= 0 && a\.d <= 999/);
  assert.equal(TOPE.presion, 999);
});

test("ningún formulario de glucosa o presión rechaza una lectura rara sin dejar guardarla", () => {
  // Antes cada uno decía «entre 20 y 600» y no dejaba seguir.
  assert.doesNotMatch(html, /entre 20 y 600\."/);
  assert.doesNotMatch(html, /la alta va de 70 a 250, la baja de 40 a 150 y la alta es la mayor\."; return;/);
  for (const f of ['$("f-gluc")', '$("f-mal")', "f, String(v)", "f, `${s}/${d}`"]) assert.ok(html.includes(`confirmaRara(${f}`), f);
  // Y lo raro se guarda aparte, nunca en la glucosa ni en la presión de todos los días.
  assert.equal((html.match(/if \(rara\) \(S\.raras \|\|= \[\]\)\.push/g) || []).length, 4);
});
