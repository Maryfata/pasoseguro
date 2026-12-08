// Pruebas de la rutina de pies y tobillos (el núcleo de rutina y el de dibujos de app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nucleo, azar } from "./nucleo.mjs";

const { GRUPOS, EJERCICIOS, PLANTILLAS, PROGRAMA, COMO, siguienteNivel, resumenRutina, cierraSesion, cosasDe, esEjercicio, diaAntes } = nucleo("pies", "rutina");
const { DIBUJO } = nucleo("dibujos");
const HOY = "2026-12-08", hace = n => diaAntes(HOY, n);
const IDS = Object.keys(EJERCICIOS);
const ses = (...dias) => dias.map(n => ({ k: hace(n), h: "11:00", hechos: ["arriba"] }));

test("cada ejercicio trae grupo, pasos, niveles y dibujo, y lo que necesita cuadra con sus niveles", () => {
  assert.equal(IDS.length, 19);
  for (const [id, e] of Object.entries(EJERCICIOS)) {
    assert.ok(GRUPOS[e.grupo], `${id}: grupo`);
    assert.ok(e.nombre && e.dibujo, `${id}: nombre y dibujo`);
    assert.ok(e.pasos.length >= 2 && e.pasos.length <= 4, `${id}: de 2 a 4 pasos`);
    assert.ok(e.niveles.length >= 1, `${id}: niveles`);
    if (e.seg) assert.equal(e.seg.length, e.niveles.length, `${id}: un tiempo por nivel`);
    if (e.cosas) assert.ok(e.cosas.length === 1 || e.cosas.length === e.niveles.length, `${id}: cosas`);
  }
});

test("los niveles son los de la tabla publicada de SOPeD", () => {
  assert.deepEqual(EJERCICIOS.arriba.niveles.map(t => parseInt(t)), [10, 20, 30]);
  assert.equal(EJERCICIOS.objetos.niveles.length, 6);
  assert.deepEqual(EJERCICIOS.objetos.cosas, ["algodon", "algodon", "lapiz", "lapiz", "pelota", "pelota"]);
  assert.deepEqual(EJERCICIOS.puntas.niveles.map(t => parseInt(t)), [5, 10, 15, 10, 2, 3]);
  assert.deepEqual(EJERCICIOS.unpie.seg, [10, 10, 20]);
  assert.deepEqual(EJERCICIOS.pantorrilla.seg, [45]);
  assert.deepEqual(EJERCICIOS.planta.seg, [30]);
});

test("los textos le hablan de tú a la persona y no usan palabras que la marca evita", () => {
  const prohibidas = /\busted\b|diagn[oó]stic|\bcura\b|garantiz|inteligencia artificial|amputaci|\bdiab[eé]tic[oa]s?\b/i;
  for (const [id, e] of Object.entries(EJERCICIOS)) {
    const texto = [e.nombre, e.dibujo, e.ayuda || "", ...e.pasos, ...e.niveles].join(" ");
    assert.doesNotMatch(texto, prohibidas, id);
    assert.doesNotMatch(texto, /\b(sentado|sentada|descalzo|descalza|seguro|segura)\b/i, `${id}: sin palabras con género`);
  }
});

test("cada sesión tiene 8 ejercicios distintos, los de pie al final, y entre las tres salen los 19", () => {
  const vistos = new Set();
  for (const p of PLANTILLAS) {
    assert.equal(p.length, 8);
    assert.equal(new Set(p).size, 8, "sin repetir dentro de una sesión");
    const primero = p.findIndex(id => EJERCICIOS[id].dePie);
    assert.ok(primero >= 0, "cada sesión trae equilibrio o fuerza de pie");
    assert.ok(p.slice(primero).every(id => EJERCICIOS[id].dePie), "una vez que te paras, ya no vuelves a la silla");
    p.forEach(id => { assert.ok(EJERCICIOS[id], id); vistos.add(id); });
  }
  assert.equal(vistos.size, IDS.length);
});

test("si te pareció fácil, la próxima vez subes; si te cansó mucho, bajas", () => {
  assert.deepEqual(siguienteNivel({ n: 0, c: 0 }, "facil", 3), { n: 1, c: 0 });
  assert.deepEqual(siguienteNivel({ n: 2, c: 0 }, "mucho", 3), { n: 1, c: 0 });
  assert.deepEqual(siguienteNivel(undefined, "facil", 3), { n: 1, c: 0 });
});

test("si te cansó, subes hasta la segunda vez seguida", () => {
  const una = siguienteNivel({ n: 1, c: 0 }, "cansa", 3);
  assert.deepEqual(una, { n: 1, c: 1 });
  assert.deepEqual(siguienteNivel(una, "cansa", 3), { n: 2, c: 0 });
  // Un «fácil» o un «me cansó mucho» en medio empieza la cuenta otra vez.
  assert.deepEqual(siguienteNivel(siguienteNivel(una, "mucho", 3), "cansa", 3), { n: 0, c: 1 });
});

test("no pasa del último nivel ni baja del primero", () => {
  assert.deepEqual(siguienteNivel({ n: 2, c: 0 }, "facil", 3), { n: 2, c: 0 });
  assert.deepEqual(siguienteNivel({ n: 0, c: 0 }, "mucho", 3), { n: 0, c: 0 });
  assert.deepEqual(siguienteNivel({ n: 0, c: 0 }, "facil", 1), { n: 0, c: 0 });
  assert.deepEqual(siguienteNivel({ n: 9, c: 7 }, "otra cosa", 3), { n: 2, c: 0 });
  assert.deepEqual(siguienteNivel({ n: -3 }, "cansa", 3), { n: 0, c: 1 });
});

test("propiedad: con cualquier serie de respuestas, el nivel queda en su rango y avanza en la dirección correcta", () => {
  const r = azar();
  for (let caso = 0; caso < 3000; caso++) {
    const total = r.entero(1, 6);
    let nv = { n: r.entero(0, total - 1), c: r.entero(0, 1) };
    for (let paso = 0; paso < 20; paso++) {
      const como = COMO[r.entero(0, 2)], nuevo = siguienteNivel(nv, como, total);
      assert.ok(Number.isInteger(nuevo.n) && nuevo.n >= 0 && nuevo.n < total);
      assert.ok(nuevo.c === 0 || nuevo.c === 1);
      if (como === "facil") assert.ok(nuevo.n >= nv.n);
      if (como === "mucho") assert.ok(nuevo.n <= nv.n);
      if (como === "cansa") assert.ok(nuevo.n === nv.n || nuevo.n === Math.min(nv.n + 1, total - 1));
      assert.ok(Math.abs(nuevo.n - nv.n) <= 1, "nunca salta más de un nivel");
      nv = nuevo;
    }
  }
});

test("la semana cuenta desde la primera sesión y dice cuántas llevas en esta", () => {
  const z = resumenRutina(ses(12, 10, 8, 5, 3), HOY);
  assert.equal(z.inicio, hace(12));
  assert.equal(z.semana, 2);
  assert.equal(z.estaSemana, 2);
  assert.equal(z.total, 5);
  assert.equal(z.toca, 5 % 3);
  assert.equal(z.hoy, false);
  assert.equal(z.proxima, diaAntes(hace(12), -14));
});

test("antes de la primera sesión es la semana 1 con 0 sesiones, y empieza por la primera rutina", () => {
  assert.deepEqual(resumenRutina([], HOY), { inicio: null, semana: 1, total: 0, hoy: false, estaSemana: 0, toca: 0, termino: false, proxima: null });
  assert.deepEqual(resumenRutina(undefined, HOY).total, 0);
});

test("sabe si hoy ya la hiciste y cruza bien el fin de año", () => {
  const z = resumenRutina([{ k: "2026-12-29", hechos: ["arriba"] }, { k: "2027-01-05", hechos: ["arriba"] }], "2027-01-05");
  assert.equal(z.hoy, true);
  assert.equal(z.semana, 2);
  assert.equal(z.estaSemana, 1);
  assert.equal(z.proxima, "2027-01-12");
});

test("termina a las 36 sesiones o después de la semana 12", () => {
  const muchas = Array.from({ length: 36 }, (_, i) => ({ k: hace(80 - i * 2), hechos: ["arriba"] }));
  assert.equal(resumenRutina(muchas, HOY).termino, true);
  assert.equal(resumenRutina(ses(84), HOY).termino, true);
  assert.equal(resumenRutina(ses(83), HOY).termino, false);
});

test("no cuenta sesiones con fecha rota ni del futuro", () => {
  const z = resumenRutina([{ k: "ayer" }, null, { k: diaAntes(HOY, -3) }, { k: hace(1) }], HOY);
  assert.equal(z.total, 1);
});

test("al cerrar una sesión, sube o baja cada ejercicio que marcaste y deja igual los que saltaste", () => {
  const r = { ok: hace(10), niv: { arriba: { n: 1, c: 0 }, toalla: { n: 0, c: 1 } }, ses: [] };
  const plan = PLANTILLAS[0];
  const x = cierraSesion(r, plan, { arriba: "mucho", toalla: "cansa", piano: "facil" }, HOY, "11:00");
  assert.equal(x.hechos, 3);
  assert.equal(x.subio, 2);
  assert.equal(x.bajo, 1);
  assert.deepEqual(x.r.niv.arriba, { n: 0, c: 0 });
  assert.deepEqual(x.r.niv.toalla, { n: 1, c: 0 });
  assert.deepEqual(x.r.niv.piano, { n: 1, c: 0 });
  assert.equal(x.r.niv.orillas, undefined, "el que saltaste no cambia");
  assert.deepEqual(x.r.ses, [{ k: HOY, h: "11:00", hechos: ["arriba", "piano", "toalla"] }]);
  assert.deepEqual(r.niv.arriba, { n: 1, c: 0 }, "no cambia lo que ya estaba guardado");
  assert.equal(r.ses.length, 0);
});

test("si no marcaste ningún ejercicio, no cuenta como sesión", () => {
  const r = { ok: hace(1), niv: {}, ses: [] };
  const x = cierraSesion(r, PLANTILLAS[1], { pelota: "quién sabe" }, HOY, "9:00");
  assert.equal(x.hechos, 0);
  assert.equal(x.r, r);
});

test("un nombre que no es de la lista no cuenta como ejercicio, ni los que tiene cualquier objeto", () => {
  for (const raro of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "", "ARRIBA", 3, null, undefined]) assert.equal(esEjercicio(raro), false, String(raro));
  assert.ok(IDS.every(esEjercicio));
  const plan = ["constructor", "arriba", "__proto__", "toString"];
  const c = cierraSesion({ niv: {}, ses: [] }, plan, { constructor: "facil", arriba: "facil", toString: "mucho" }, HOY, "10:00");
  assert.deepEqual(c.r.ses.at(-1).hechos, ["arriba"]);
  assert.deepEqual(Object.keys(c.r.niv), ["arriba"]);
  assert.deepEqual(cosasDe(["constructor", "toalla", "no-existe"]), ["silla", "toalla"]);
  assert.equal(cierraSesion({ niv: {}, ses: [] }, ["arriba"], undefined, HOY, "10:00").hechos, 0, "sin respuestas no truena");
});

test("lo que necesitas cambia con el nivel: algodón, luego lápiz y luego pelota", () => {
  const p = PLANTILLAS[2];
  assert.deepEqual(cosasDe(p), ["silla", "algodon", "pelota"]);
  assert.deepEqual(cosasDe(p, { objetos: { n: 2 } }), ["silla", "lapiz", "pelota"]);
  assert.deepEqual(cosasDe(PLANTILLAS[0]), ["silla", "toalla", "pelota"]);
  assert.ok(PLANTILLAS.every(pl => cosasDe(pl)[0] === "silla"));
});

test("cada ejercicio tiene su dibujo, con texto para quien no lo ve, en cada nivel", () => {
  for (const [id, e] of Object.entries(EJERCICIOS)) for (let n = 0; n < e.niveles.length; n++) {
    const svg = DIBUJO.svg(id, n, e.dibujo);
    assert.match(svg, /^<svg class="rd" viewBox="0 0 240 180" role="img" aria-label="[^"]+">/, id);
    assert.ok(svg.endsWith("</svg>"), id);
    assert.doesNotMatch(svg, /NaN|undefined/, `${id} nivel ${n}: sin números rotos`);
    assert.doesNotMatch(svg, /#F26B2A|\bred\b/i, `${id}: el naranja tibio es solo para avisos, y nunca rojo`);
  }
  assert.equal(DIBUJO.svg("no-existe"), "");
});
