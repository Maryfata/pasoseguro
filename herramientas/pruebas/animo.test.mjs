// Pruebas de «las dos preguntas del mes» sobre tu ánimo (el núcleo de ánimo y sus textos en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { PHQ2, PHQ_PREG, RESP_PHQ, puntajePhq, phqPositivo, ultimaPhq, proximaPhq, tocaPhq, limpiaPhq, diaAntes, diasEntre } = nucleo("pies", "enfermedad", "ánimo");
const HOY = "2026-12-08", hace = n => diaAntes(HOY, n);
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const entre = (a, b) => { const i = html.indexOf(a); return i < 0 ? "" : html.slice(i, html.indexOf(b, i)); };
const aprender = entre('<details class="card" id="apr-animo">', "</details>");
const pantalla = entre("// ---------- las dos preguntas del mes sobre tu ánimo (PHQ-2) ----------", "// ---------- interfaz: confirmación");
const hoja = entre("  phq: () => {", "  chequeo: () => {");

test("los números son los del PHQ-2: dos preguntas de 0 a 3 y platicarlo con 3 o más; cada 28 días y «Ahora no» por 3 días", () => {
  assert.equal(PHQ2.corte, 3);
  assert.equal(PHQ2.cada, 28);
  assert.equal(PHQ2.despues, 3);
  assert.ok(Object.isFrozen(PHQ2) && Object.isFrozen(PHQ_PREG) && Object.isFrozen(RESP_PHQ));
  assert.equal(PHQ_PREG.length, 2);
  assert.deepEqual([...RESP_PHQ], ["Ningún día", "Varios días", "Más de la mitad de los días", "Casi todos los días"]);
});

test("las preguntas son las del PHQ en español, de tú y sin marcar género", () => {
  assert.equal(PHQ_PREG[0], "Poco interés o placer en hacer cosas");
  assert.match(PHQ_PREG[1], /^Te has sentido /);
  for (const x of ["ánimo", "depresión", "sin esperanzas"]) assert.ok(PHQ_PREG[1].includes(x), x);
  for (const t of [...PHQ_PREG, hoja]) assert.doesNotMatch(t, /\(a\)|decaíd[oa]|deprimid[oa]|\bse ha sentido\b|\busted\b/i);
  assert.match(hoja, /Durante las últimas 2 semanas, ¿qué tan seguido has tenido molestias por lo siguiente\?/);
});

test("los textos no dan un diagnóstico, no culpan y siempre muestran a quién llamar", () => {
  for (const [nombre, t] of [["Aprender", aprender], ["pantalla", pantalla], ["hoja", hoja]]) {
    assert.ok(t.length > 200, `encontré ${nombre}`);
    const sinFuentes = t.replace(/<ol class="fuentes">[\s\S]*?<\/ol>/, "");
    assert.doesNotMatch(sinFuentes, /diagn[oó]stic|\bcura\b|garantiza|diabétic[oa]s?\b|inteligencia artificial|amputa|\busted\b/i, nombre);
    assert.doesNotMatch(sinFuentes, /tienes depresión|estás deprimid|\b(cansad|preocupad|enferm|deprimid|decaíd|solo|sola)[oa]s?\b/i, nombre);
  }
  assert.match(pantalla, /Línea de la Vida: <a href="tel:8009112000">/);
  assert.match(pantalla, /<a href="tel:911">911<\/a>/);
  assert.match(aprender, /Línea de la Vida, <a href="tel:8009112000">800 911 2000<\/a>/);
  // Cada dato con su fuente: la ADA 2026, el PHQ-2 (2003) y la prueba en México (2017).
  for (const x of ["10.2337/dc26-S005", "pubmed.ncbi.nlm.nih.gov/14583691", "10.1002/jclp.22390", "1 de cada 4", "una vez al año", "223 adultos", "Spitzer", "Pfizer"]) assert.ok(aprender.includes(x), x);
});

test("la suma va de 0 a 6, y lo que no son dos respuestas de 0 a 3 no cuenta", () => {
  assert.equal(puntajePhq([0, 0]), 0);
  assert.equal(puntajePhq([1, 2]), 3);
  assert.equal(puntajePhq([3, 3]), 6);
  for (const r of [undefined, null, [], [1], [1, 2, 3], [1, 4], [-1, 0], [1.5, 0], ["1", "2"], [NaN, 0], { 0: 1, 1: 1, length: 2 }]) assert.equal(puntajePhq(r), null, JSON.stringify(r));
});

test("con 3 o más conviene platicarlo con tu médico; con 2 o menos, no", () => {
  for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) assert.equal(phqPositivo([a, b]), a + b >= 3, `${a} y ${b}`);
  assert.equal(phqPositivo([4, 4]), false, "si no son respuestas válidas, no se dice nada");
  assert.equal(phqPositivo(undefined), false);
});

test("si nunca las has contestado, toca hoy", () => {
  for (const l of [undefined, null, [], [null], [{ k: "ayer", r: [1, 1] }], [{ k: hace(3), r: [9, 9] }]]) {
    assert.equal(ultimaPhq(l, HOY), null);
    assert.equal(proximaPhq(l, HOY), null);
    assert.equal(tocaPhq(l, HOY, null), true);
  }
});

test("después de contestarlas, tocan otra vez a los 28 días, también al cambiar de mes y de año", () => {
  assert.equal(tocaPhq([{ k: hace(27), r: [0, 0] }], HOY, null), false);
  assert.equal(tocaPhq([{ k: hace(28), r: [0, 0] }], HOY, null), true);
  assert.equal(tocaPhq([{ k: hace(40), r: [0, 0] }], HOY, null), true);
  assert.equal(tocaPhq([{ k: HOY, r: [3, 3] }], HOY, null), false);
  assert.equal(proximaPhq([{ k: "2026-12-20", r: [0, 1] }], "2026-12-20"), "2027-01-17");
  assert.equal(proximaPhq([{ k: "2027-02-01", r: [0, 1] }], "2027-02-01"), "2027-03-01");
  assert.equal(proximaPhq([{ k: "2028-02-01", r: [0, 1] }], "2028-02-01"), "2028-02-29", "año bisiesto");
});

test("cuentan las respuestas más recientes hasta hoy; una fecha de más adelante no", () => {
  const l = [{ k: hace(40), r: [1, 1] }, { k: hace(10), r: [2, 2] }, { k: hace(20), r: [0, 0] }];
  assert.equal(ultimaPhq(l, HOY).k, hace(10));
  assert.equal(tocaPhq(l, HOY, null), false);
  const reloj = [{ k: hace(30), r: [1, 0] }, { k: diaAntes(HOY, -60), r: [0, 0] }];
  assert.equal(ultimaPhq(reloj, HOY).k, hace(30), "un reloj adelantado no esconde las preguntas por meses");
  assert.equal(tocaPhq(reloj, HOY, null), true);
});

test("«Ahora no» lo deja para 3 días después, y una fecha rara no lo esconde para siempre", () => {
  const vieja = [{ k: hace(30), r: [0, 0] }];
  assert.equal(tocaPhq(vieja, HOY, diaAntes(HOY, -3)), false);
  assert.equal(tocaPhq(vieja, HOY, diaAntes(HOY, -1)), false);
  assert.equal(tocaPhq(vieja, HOY, HOY), true, "el día que se cumple, ya toca");
  assert.equal(tocaPhq(vieja, HOY, hace(2)), true);
  assert.equal(tocaPhq(vieja, HOY, diaAntes(HOY, -4)), true, "más de 3 días no puede venir de «Ahora no»");
  assert.equal(tocaPhq(vieja, HOY, diaAntes(HOY, -400)), true);
  for (const d of ["mañana", 5, {}, "2026-13"]) assert.equal(tocaPhq(vieja, HOY, d), true, String(d));
  assert.equal(tocaPhq([{ k: hace(5), r: [0, 0] }], HOY, hace(1)), false, "si no toca, «Ahora no» no la adelanta");
});

test("lo que se guarda queda limpio: una vez por día, en orden, sin datos raros ni nombres peligrosos", () => {
  const sucio = [{ k: hace(1), r: [3, 3] }, null, "x", { k: hace(5), r: [0, 1], extra: "<script>" }, { k: hace(1), r: [0, 0] }, { k: "2026-1-1", r: [0, 0] }, { k: hace(2), r: [1] }, JSON.parse('{"k":"2026-12-01","r":[2,2],"__proto__":{"malo":1}}')];
  const l = limpiaPhq(sucio);
  assert.deepEqual(l, [{ k: "2026-12-01", r: [2, 2] }, { k: hace(5), r: [0, 1] }, { k: hace(1), r: [0, 0] }]);
  assert.equal({}.malo, undefined);
  assert.notEqual(l[0].r, sucio[7].r, "copia las respuestas, no las comparte");
  assert.deepEqual(limpiaPhq(undefined), []);
  assert.deepEqual(limpiaPhq({ k: HOY, r: [1, 1] }), []);
});

test("con miles de historias al azar: toca solo si nunca has contestado o si ya pasaron 28 días", () => {
  const r = azar(20261208);
  for (let i = 0; i < 3000; i++) {
    const n = r.entero(0, 5), l = [];
    for (let j = 0; j < n; j++) l.push({ k: hace(r.entero(-10, 120)), r: [r.entero(0, 3), r.entero(0, 3)] });
    const pasadas = l.filter(x => x.k <= HOY).map(x => x.k).sort();
    const ultima = pasadas.at(-1);
    const esperado = !ultima || diasEntre(ultima, HOY) >= 28;
    assert.equal(tocaPhq(l, HOY, null), esperado, JSON.stringify(l));
    if (ultima) assert.equal(diasEntre(ultima, proximaPhq(l, HOY)), 28);
    const limpia = limpiaPhq(l);
    assert.ok(limpia.every((x, j) => j === 0 || limpia[j - 1].k < x.k), "en orden y sin días repetidos");
    assert.equal(tocaPhq(limpia, HOY, null), esperado, "limpiar no cambia si toca");
  }
});
