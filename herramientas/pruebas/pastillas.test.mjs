// Pruebas de «¿Qué pasó?» con una pastilla de ayer sin anotar (el núcleo de pastillas y su lugar en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { MOTIVOS, esMotivo, faltanAyer, limpiaMotivos, dudaMotivo, diaAntes } = nucleo("pies", "enfermedad", "pastillas");
const HOY = "2026-12-14", AYER = diaAntes(HOY, 1), hace = n => diaAntes(HOY, n);
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const MEDS = [{ id: "m1", nombre: "Metformina", hora: "08:00" }, { id: "m2", nombre: "Metformina", hora: "20:00" }, { id: "m3", nombre: "Losartán", hora: "13:00" }];
const ids = l => l.map(m => m.id);

test("los motivos son los de la lista, no se pueden cambiar, y cada uno tiene su botón y su respuesta", () => {
  assert.deepEqual(Object.keys(MOTIVOS), ["tomada", "olvido", "notenia", "costo", "caemal", "miedo", "medico", "otra"]);
  assert.ok(Object.isFrozen(MOTIVOS));
  for (const [id, m] of Object.entries(MOTIVOS)) {
    assert.ok(Object.isFrozen(m), id);
    assert.ok(typeof m.t === "string" && m.t.length > 2 && m.t.length <= 24, `${id}: botón corto`);
    assert.ok(typeof m.r === "string" && m.r.length > 10, `${id}: respuesta`);
    assert.ok(m.duda === null || typeof m.duda === "function", id);
  }
  assert.equal(MOTIVOS.tomada.duda, null, "si sí se la tomó, no hay nada que preguntar");
  assert.equal(MOTIVOS.medico.duda, null, "si se lo indicó su médico, no le preguntamos nada más");
});

test("nada de lo que dice la app indica qué hacer con una dosis ni diagnostica, y te habla de tú sin culpa", () => {
  for (const [id, m] of Object.entries(MOTIVOS)) {
    const dichos = [m.t, m.r];
    for (const t of dichos) {
      assert.doesNotMatch(t, /\bdobl|\bdosis\b|\bsuspend|\bdeja de\b|\bsalt(a|ar|es)\b|\bmg\b|\bunidades\b|\b(aumenta|reduce|sube|baja) (la|tu)\b/i, `${id}: «${t}»`);
      assert.doesNotMatch(t, /\busted\b|diabétic|amputa|diagn[oó]stic|\bcura\b|garantiza|irresponsable|deberías|tienes que|incumpl/i, `${id}: «${t}»`);
      // Se lee igual para todas las personas.
      assert.doesNotMatch(t, /\b(segur|cansad|preocupad|asustad|enferm|tranquil|olvidadiz|nervios|apenad)[oa]s?\b/i, `${id}: «${t}»`);
    }
  }
  // El costo y el miedo no son culpa de nadie: la respuesta lo dice o apoya.
  assert.match(MOTIVOS.costo.r, /No es tu culpa/);
  assert.match(MOTIVOS.miedo.r, /Me siento mal/, "si te sientes mal, te lleva al botón que ya existe");
  assert.ok(html.includes('data-abrir="mal">Me siento mal<'), "el botón «Me siento mal» existe con ese nombre");
});

test("la pregunta para tu médico lleva el nombre de tu medicina y va de usted, como tus otras preguntas de la cita", () => {
  for (const [id, m] of Object.entries(MOTIVOS)) {
    if (!m.duda) continue;
    const d = dudaMotivo(id, "Metformina");
    assert.ok(d.includes("Metformina"), `${id}: ${d}`);
    assert.doesNotMatch(d, /\b(tú|te recomiendas|puedes)\b|\bdobl|\bdosis\b/i, `${id}: ${d}`);
    assert.match(d, /[?.]$/, id);
  }
  assert.equal(dudaMotivo("olvido", "  "), "A veces se me olvida tomar mi pastilla. ¿Qué me recomienda para no olvidarla?", "sin nombre dice «pastilla»");
  assert.equal(dudaMotivo("olvido", null), dudaMotivo("olvido", "pastilla"));
  for (const r of ["tomada", "medico", "nada", "", null, undefined, 3, "constructor", "toString", "__proto__"]) assert.equal(dudaMotivo(r, "Metformina"), null, String(r));
});

test("solo cuentan los motivos de la lista, no lo que venga heredado de los objetos de JavaScript", () => {
  for (const r of Object.keys(MOTIVOS)) assert.equal(esMotivo(r), true, r);
  for (const r of ["constructor", "toString", "__proto__", "hasOwnProperty", "", "Olvido", null, undefined, 1, {}]) assert.equal(esMotivo(r), false, String(r));
});

test("pregunta por las pastillas de ayer que quedaron sin anotar, de la más temprana a la más tarde", () => {
  const tomas = { [hace(2)]: { m1: "8:00", m2: "20:10", m3: "13:00" }, [AYER]: { m1: "8:05" } };
  assert.deepEqual(ids(faltanAyer(MEDS, tomas, [], HOY)), ["m3", "m2"]);
  // Una toma vacía no cuenta como tomada.
  assert.deepEqual(ids(faltanAyer(MEDS, { [AYER]: { m1: "8:05", m3: "" } }, [], HOY)), ["m3", "m2"]);
  // Las horas se ordenan aunque vengan sin cero, y una hora rota va al final.
  const meds = [{ id: "a", hora: "21:00" }, { id: "b", hora: "7:30" }, { id: "c", hora: "rota" }, { id: "d", hora: "07:45" }];
  assert.deepEqual(ids(faltanAyer(meds, { [hace(3)]: { x: "9:00" } }, [], HOY)), ["b", "d", "a", "c"]);
});

test("a quien no ha anotado ninguna toma en la última semana no le preguntamos", () => {
  assert.deepEqual(faltanAyer(MEDS, {}, [], HOY), []);
  assert.deepEqual(faltanAyer(MEDS, { [hace(8)]: { m1: "8:00" } }, [], HOY), [], "hace 8 días ya no cuenta");
  assert.deepEqual(faltanAyer(MEDS, { [hace(1)]: {}, [hace(2)]: { m1: "" } }, [], HOY), []);
  assert.deepEqual(ids(faltanAyer(MEDS, { [hace(7)]: { m1: "8:00" } }, [], HOY)), ["m1", "m3", "m2"], "hace 7 días sí cuenta");
  assert.deepEqual(faltanAyer(MEDS, { [HOY]: { m1: "8:00" } }, [], HOY), [], "lo de hoy no cuenta: todavía puede anotarlo");
});

test("no vuelve a preguntar por una pastilla que ya contestaste, ni por una medicina que agregaste después de ayer", () => {
  const tomas = { [hace(2)]: { m1: "8:00" } };
  assert.deepEqual(ids(faltanAyer(MEDS, tomas, [{ k: AYER, med: "m3", r: "olvido" }], HOY)), ["m1", "m2"]);
  assert.deepEqual(ids(faltanAyer(MEDS, tomas, [{ k: hace(2), med: "m3", r: "olvido" }], HOY)), ["m1", "m3", "m2"], "lo de otro día no cuenta");
  const nueva = [...MEDS, { id: "m4", hora: "09:00", desde: HOY }, { id: "m5", hora: "09:00", desde: AYER }, { id: "m6", hora: "09:00", desde: "ayer" }];
  assert.deepEqual(ids(faltanAyer(nueva, tomas, [], HOY)), ["m1", "m5", "m6", "m3", "m2"]);
});

test("datos rotos no la tumban", () => {
  for (const hoy of ["hoy", "", null, undefined, "2026-13-40"]) assert.deepEqual(faltanAyer(MEDS, { [AYER]: { m1: "8:00" } }, [], hoy), [], String(hoy));
  for (const meds of [null, undefined, {}, "m1", 3]) assert.deepEqual(faltanAyer(meds, { [AYER]: { m1: "8:00" } }, [], HOY), [], String(meds));
  for (const tomas of [null, undefined, [], "x", 3, { [AYER]: [1, 2] }, { [AYER]: null }]) assert.doesNotThrow(() => faltanAyer(MEDS, tomas, null, HOY));
  const raras = [null, 3, "m1", {}, { id: "" }, { id: 7 }, { id: "ok", hora: "9:00" }];
  assert.deepEqual(ids(faltanAyer(raras, { [hace(2)]: { x: "1:00" } }, "no es lista", HOY)), ["ok"]);
  // Una medicina con un nombre que JavaScript ya trae («toString») no cuenta como tomada por herencia.
  assert.deepEqual(ids(faltanAyer([{ id: "toString", hora: "8:00" }, { id: "constructor", hora: "9:00" }], { [hace(2)]: { x: "1:00" } }, [], HOY)), ["toString", "constructor"]);
  const conProto = JSON.parse(`{"${hace(2)}": {"x": "1:00"}, "${AYER}": {"__proto__": {"m1": "8:00"}}}`);
  assert.deepEqual(ids(faltanAyer(MEDS, conProto, [], HOY)), ["m1", "m3", "m2"]);
});

test("lo que contestas se guarda limpio: un motivo de la lista por pastilla y día, y gana el último", () => {
  assert.deepEqual(limpiaMotivos([
    { k: AYER, med: "m1", r: "olvido" }, { k: AYER, med: "m1", r: "costo" }, { k: hace(2), med: "m2", r: "miedo" },
    { k: AYER, med: "m3", r: "tomada" }, { k: AYER, med: "m3", r: "nada" }, { k: "ayer", med: "m3", r: "olvido" },
    { k: AYER, med: "<b>", r: "olvido" }, { k: AYER, med: "x".repeat(41), r: "olvido" }, { k: AYER, med: 3, r: "olvido" },
    { k: AYER, med: "m4", r: "constructor" }, null, 3, "olvido", { k: AYER, med: "m5", r: "otra", extra: "<script>" }
  ]), [{ k: hace(2), med: "m2", r: "miedo" }, { k: AYER, med: "m1", r: "costo" }, { k: AYER, med: "m5", r: "otra" }]);
  for (const x of [null, undefined, {}, "x", 3]) assert.deepEqual(limpiaMotivos(x), []);
  const una = limpiaMotivos([{ k: AYER, med: "m1", r: "olvido" }]);
  assert.deepEqual(limpiaMotivos(una), una, "limpiar dos veces da lo mismo");
});

test("propiedad: nunca pregunta por una pastilla tomada o ya contestada, solo por las tuyas y en orden de hora", () => {
  const r = azar(20261214);
  for (let n = 0; n < 400; n++) {
    const meds = Array.from({ length: r.entero(0, 6) }, (_, i) => ({ id: `m${i}`, hora: `${r.entero(0, 23)}:${String(r.entero(0, 59)).padStart(2, "0")}`, ...(r() < 0.2 ? { desde: hace(r.entero(-1, 3)) } : {}) }));
    const tomas = {};
    for (let d = 0; d <= 9; d++) if (r() < 0.6) { tomas[hace(d)] = {}; for (const m of meds) if (r() < 0.5) tomas[hace(d)][m.id] = r() < 0.9 ? "8:00" : ""; }
    const motivos = meds.filter(() => r() < 0.3).map(m => ({ k: r() < 0.8 ? AYER : hace(2), med: m.id, r: "olvido" }));
    const l = faltanAyer(meds, tomas, motivos, HOY);
    const usa = [1, 2, 3, 4, 5, 6, 7].some(d => Object.values(tomas[hace(d)] || {}).some(Boolean));
    if (!usa) { assert.deepEqual(l, []); continue; }
    for (const m of l) {
      assert.ok(meds.includes(m));
      assert.ok(!tomas[AYER]?.[m.id], "no estaba tomada");
      assert.ok(!motivos.some(x => x.k === AYER && x.med === m.id), "no estaba contestada");
      assert.ok(!(m.desde && m.desde > AYER), "ya la tenías ayer");
    }
    const min = h => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
    for (let i = 1; i < l.length; i++) assert.ok(min(l[i - 1].hora) <= min(l[i].hora), "en orden de hora");
    const faltan = meds.filter(m => !tomas[AYER]?.[m.id] && !motivos.some(x => x.k === AYER && x.med === m.id) && !(m.desde && m.desde > AYER));
    assert.equal(l.length, faltan.length, "no se le escapa ninguna");
  }
});

test("la pantalla: la pregunta vive en la tarjeta de tus pastillas, lo que contestas se puede deshacer y se borra con tus datos viejos", () => {
  const tarjeta = html.slice(html.indexOf('<h2 id="t-tomas">'), html.indexOf("</article>", html.indexOf('<h2 id="t-tomas">')));
  assert.ok(tarjeta.includes('<div id="tomas-que"></div>'));
  assert.match(html, /function pintarTomas\(\) \{[\s\S]*?pintarQuePaso\(\);\n\}/, "se pinta junto con tus pastillas");
  assert.match(html, /notifica\(\{ texto: "Lo anotamos\.", deshacer: antes \}\)/);
  assert.match(html, /if \(Array\.isArray\(s\.motivos\)\) \{[^\n]*s\.motivos\.filter\(x => !x\?\.k \|\| x\.k >= corte\)/, "los motivos se borran como lo demás");
  assert.match(html, /S\.motivos = limpiaMotivos\(S\.motivos\)/, "al abrir, lo guardado se limpia");
  assert.match(html, /S\.meds\.push\(\{ id: "m" \+ Date\.now\(\), [^\n]*desde: KT \}\)/, "una medicina nueva recuerda desde cuándo la tienes");
});
