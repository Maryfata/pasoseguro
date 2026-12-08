// Pruebas de «Tus zapatos» (el núcleo de zapatos y sus dibujos en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nucleo, azar } from "./nucleo.mjs";

const { SENALES, esSenal, senalesDe, queHacerZapatos, dudaZapatos, semanaZapatos, diaAntes } = nucleo("pies", "zapatos");
const { DIBUJO } = nucleo("dibujos");
const HOY = "2026-12-08", hace = n => diaAntes(HOY, n);
const IDS = Object.keys(SENALES);

test("cada señal trae lo que lees, tu pregunta para la cita y cómo lo lee tu podólogo", () => {
  assert.deepEqual(IDS, ["aprieta", "dentro", "suela", "callo", "herida"]);
  for (const [id, s] of Object.entries(SENALES)) {
    assert.match(s.t, /^[A-ZÁÉÍÓÚÑ].*\.$/, `${id}: frase completa`);
    assert.match(s.yo, /^[a-záéíóúñ]/, `${id}: va a media frase`);
    assert.match(s.corto, /^[a-záéíóúñ]/, `${id}: va a media frase`);
    assert.ok(!/\.$/.test(s.yo) && !/\.$/.test(s.corto), `${id}: sin punto final`);
  }
  assert.ok(Object.isFrozen(SENALES) && Object.values(SENALES).every(Object.isFrozen));
});

test("los textos le hablan de tú a la persona y no usan palabras que la marca evita", () => {
  const todo = Object.values(SENALES).map(s => s.t + " " + s.yo).join(" ") + dudaZapatos(IDS);
  assert.doesNotMatch(todo, /\busted\b|\bsu(s)? (pie|zapato)/i);
  assert.doesNotMatch(todo, /diabétic|amputa|diagn[oó]stic|\bcura\b|garantiza|inteligencia artificial/i);
});

test("con una ampolla o una herida toca hoy; con otra señal, la cita; sin señales, se ven bien", () => {
  assert.equal(queHacerZapatos([]), "bien");
  assert.equal(queHacerZapatos(undefined), "bien");
  assert.equal(queHacerZapatos(["suela"]), "cita");
  assert.equal(queHacerZapatos(["aprieta", "dentro", "callo"]), "cita");
  assert.equal(queHacerZapatos(["herida"]), "hoy");
  assert.equal(queHacerZapatos(["suela", "herida"]), "hoy", "la herida manda aunque haya otras");
});

test("propiedad: la herida siempre manda, y sin señales válidas nunca se pide la cita", () => {
  const r = azar(4);
  const raros = ["constructor", "__proto__", "toString", "", "HERIDA", 7, null];
  for (let i = 0; i < 3000; i++) {
    const s = Array.from({ length: r.entero(0, 7) }, () => r() < 0.75 ? IDS[r.entero(0, IDS.length - 1)] : raros[r.entero(0, raros.length - 1)]);
    const validas = s.filter(x => IDS.includes(x)), q = queHacerZapatos(s);
    if (validas.includes("herida")) assert.equal(q, "hoy", JSON.stringify(s));
    else if (validas.length) assert.equal(q, "cita", JSON.stringify(s));
    else assert.equal(q, "bien", JSON.stringify(s));
    assert.deepEqual(senalesDe(s), IDS.filter(id => validas.includes(id)), "sin repetidos y en el orden de la lista");
  }
});

test("un nombre que no es de la lista no cuenta como señal, ni los que tiene cualquier objeto", () => {
  for (const raro of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "", "Suela", 1, null, undefined]) assert.equal(esSenal(raro), false, String(raro));
  assert.ok(IDS.every(esSenal));
  assert.deepEqual(senalesDe(["constructor", "callo", "callo", "aprieta"]), ["aprieta", "callo"]);
  assert.deepEqual(senalesDe("callo"), [], "una sola palabra no es una lista");
});

test("la pregunta para tu cita junta lo que notaste, en orden y con «y» al final", () => {
  assert.equal(dudaZapatos([]), "¿Me revisan mis zapatos?");
  assert.equal(dudaZapatos(["callo"]), "¿Me revisan mis zapatos? Noté que me salió un callo donde rozan.");
  assert.equal(dudaZapatos(["callo", "suela"]), "¿Me revisan mis zapatos? Noté que la suela está gastada o delgada y me salió un callo donde rozan.");
  assert.equal(dudaZapatos(["herida", "aprieta", "dentro"]),
    "¿Me revisan mis zapatos? Noté que me aprietan, me quedan flojos o me dejan marcas rojas, por dentro tienen costuras, orillas ásperas o algo roto y me hicieron una ampolla o una herida.");
  assert.equal(dudaZapatos(["constructor"]), "¿Me revisan mis zapatos?");
});

test("la semana son los últimos 7 días, del más viejo a hoy, y cuenta los que revisaste", () => {
  const rev = { [hace(0)]: "7:40", [hace(2)]: "8:05", [hace(6)]: "7:10", [hace(7)]: "7:00", [hace(20)]: "9:00" };
  const s = semanaZapatos(rev, HOY);
  assert.deepEqual(s.dias.map(d => d.k), [6, 5, 4, 3, 2, 1, 0].map(hace));
  assert.deepEqual(s.dias.map(d => d.hecho), [true, false, false, false, true, false, true]);
  assert.equal(s.n, 3, "el de hace 7 días ya no entra");
  assert.equal(s.hoy, "7:40");
  assert.equal(semanaZapatos({ [hace(1)]: "7:00" }, HOY).hoy, null);
});

test("cruza bien el fin de mes y el fin de año", () => {
  const s = semanaZapatos({ "2026-12-29": "7:00", "2027-01-02": "8:00" }, "2027-01-03");
  assert.deepEqual(s.dias.map(d => d.k), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  assert.equal(s.n, 2);
  assert.equal(semanaZapatos({}, "2027-03-01").dias[0].k, "2027-02-23");
});

test("no cuenta horas rotas ni datos que no son una lista de días", () => {
  const raro = JSON.parse(`{"${HOY}": "", "${hace(1)}": "mañana", "${hace(2)}": 730, "${hace(3)}": "07:30", "constructor": "7:00", "__proto__": "7:00"}`);
  const s = semanaZapatos(raro, HOY);
  assert.equal(s.n, 1);
  assert.equal(s.hoy, null);
  for (const nada of [undefined, null, [], "7:00", 3]) assert.equal(semanaZapatos(nada, HOY).n, 0);
});

test("los dibujos del zapato tienen texto para quien no los ve, sin números rotos ni naranja", () => {
  for (const id of ["zapato-revisa", "zapato-medida"]) {
    assert.ok(DIBUJO.escenas.includes(id), id);
    const svg = DIBUJO.svg(id, 0, "Un zapato");
    assert.match(svg, /^<svg class="rd" viewBox="0 0 240 180" role="img" aria-label="Un zapato">/, id);
    assert.ok(svg.endsWith("</svg>"), id);
    assert.doesNotMatch(svg, /NaN|undefined/, id);
    assert.doesNotMatch(svg, /#F26B2A|\bred\b/i, `${id}: el naranja tibio es solo para avisos, y nunca rojo`);
  }
  assert.match(DIBUJO.svg("zapato-medida", 0, "x"), />1 a 2 <tspan class="u">cm<\/tspan><\/text>/);
});
