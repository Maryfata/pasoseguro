// Pruebas de «Tus estudios del año» (el núcleo de estudios y la tarjeta en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { ESTUDIOS, MESES, esMes, mesMas, textoMes, limpiaEstudios, limpiaAvisados, cuandoEstudio, textoCuando, avisosEstudios, diaAntes } = nucleo("pies", "enfermedad", "estudios");
const HOY = "2026-12-14", MES = "2026-12";
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const E = id => ESTUDIOS.find(e => e.id === id);
const fecha = k => `día ${k}`;
const CITAS = [
  { quien: "Podólogo", donde: "Consultorio de podología", k: "2026-12-22", h: "10:30" },
  { quien: "Laboratorio", donde: "A1C y estudios de riñón (orina y sangre)", k: "2026-12-31", h: "07:30" },
  { quien: "Endocrinóloga", donde: "Consulta de control", k: "2027-02-01", h: "09:00" },
  { quien: "Oftalmólogo", donde: "Revisión de fondo de ojo", k: "2027-03-04", h: "11:00" },
  { quien: "Laboratorio", donde: "A1C", k: "2026-12-01", h: "07:30" }
];

test("cada cuánto: las frecuencias de los Estándares de la ADA 2026, y siempre «o cuando diga tu médico»", () => {
  assert.deepEqual(ESTUDIOS.map(e => [e.id, e.cada]), [["a1c", 6], ["rinon", 12], ["ojos", 12], ["pies", 12], ["dientes", 12], ["vacunas", 12], ["presion", 6]]);
  assert.ok(Object.isFrozen(ESTUDIOS) && ESTUDIOS.every(Object.isFrozen));
  for (const e of ESTUDIOS) {
    assert.match(e.f, /o cuando diga tu médico/, e.id);
    assert.doesNotMatch(e.f, /\busted\b|diabétic|amputa|diagn[oó]stic|\bcura\b|garantiza|tipo [12]\b/i, e.id);
    assert.ok(e.cita instanceof RegExp, e.id);
    assert.ok(["el último", "la última"].includes(e.ult), e.id);
  }
  // 6.2: al menos dos veces al año en tu meta, cada 3 meses si no. 12.5: hasta cada 2 años solo si no ha salido daño. 12.25: pies en cada consulta si
  // perdiste sensibilidad o tuviste una herida. 10.4: menos de 130/80, y tu médico dice tu meta.
  assert.match(E("a1c").f, /Cada 6 meses si estás en tu meta, y cada 3 si no/);
  assert.match(E("ojos").f, /no ha salido daño, tu médico puede espaciarla hasta cada 2 años/);
  assert.match(E("pies").f, /perdiste sensibilidad o ya tuviste una herida, pide que te revisen los pies en cada consulta/);
  assert.match(E("presion").f, /menos de 130\/80; tu médico te dice la tuya/);
  assert.match(E("vacunas").f, /neumococo/);
});

test("la tarjeta cita los cinco capítulos de la ADA 2026 de donde salen las frecuencias", () => {
  const ini = html.indexOf('<details class="card" id="estudios">'), tarjeta = html.slice(ini, html.indexOf("</details></div></details>", ini));
  for (const c of ["S004", "S006", "S010", "S011", "S012"]) assert.ok(tarjeta.includes(`https://doi.org/10.2337/dc26-${c}`), c);
  assert.match(tarjeta, /Tu médico decide cuáles te tocan y cuándo/);
  assert.match(tarjeta, /Lo que anotas aquí se queda en tu teléfono/);
});

test("los meses se cuentan bien, también al cambiar de año", () => {
  assert.equal(mesMas("2026-12", 1), "2027-01");
  assert.equal(mesMas("2027-01", -1), "2026-12");
  assert.equal(mesMas("2026-06", 6), "2026-12");
  assert.equal(mesMas("2026-01", -13), "2024-12");
  assert.equal(mesMas("2026-12", 24), "2028-12");
  assert.equal(mesMas("2026-12", 0), "2026-12");
  for (const m of ["2026-12", "2026-1", "2026-13", "2026-00", "26-12", "2026-12-01", 202612, null]) assert.equal(esMes(m), m === "2026-12", String(m));
  assert.equal(textoMes("2026-03", HOY), "marzo");
  assert.equal(textoMes("2027-01", HOY), "enero de 2027");
  assert.equal(MESES.length, 12);
});

test("lo que anotas se guarda limpio: un mes que ya pasó, «antes» o «nunca»; un mes del futuro no cuenta", () => {
  const x = JSON.parse(`{"a1c": "2026-06", "rinon": "2027-01", "ojos": "antes", "pies": "nunca", "dientes": "2026-13", "vacunas": 2026, "presion": "2026-12", "colesterol": "2026-01", "__proto__": "2026-01", "constructor": "2026-01"}`);
  assert.deepEqual(limpiaEstudios(x, HOY), { a1c: "2026-06", ojos: "antes", pies: "nunca", presion: "2026-12" });
  assert.deepEqual(limpiaEstudios({ a1c: "2026-06", ojos: "antes" }, "hoy"), { ojos: "antes" }, "sin fecha de hoy no se puede saber si un mes ya pasó");
  for (const v of [null, undefined, [], "x", 3]) assert.deepEqual(limpiaEstudios(v, HOY), {});
  assert.deepEqual(limpiaAvisados({ a1c: "2026-12", ojos: "ayer", pies: 12, otro: "2026-12" }), { a1c: "2026-12" });
});

test("cuándo te toca: el último más la frecuencia; «antes» o «nunca» quiere decir que ya te toca", () => {
  let c = cuandoEstudio(E("a1c"), "2026-06", [], HOY);
  assert.deepEqual(c, { cita: null, toca: "2026-12", ya: true, pronto: true });
  c = cuandoEstudio(E("rinon"), "2026-01", [], HOY);
  assert.deepEqual(c, { cita: null, toca: "2027-01", ya: false, pronto: true });
  c = cuandoEstudio(E("rinon"), "2026-03", [], HOY);
  assert.deepEqual(c, { cita: null, toca: "2027-03", ya: false, pronto: false });
  for (const u of ["antes", "nunca"]) assert.deepEqual(cuandoEstudio(E("dientes"), u, [], HOY), { cita: null, toca: MES, ya: true, pronto: true }, u);
  for (const u of [null, undefined, "", "2027-01", "x"]) assert.deepEqual(cuandoEstudio(E("dientes"), u, [], HOY), { cita: null, toca: null, ya: false, pronto: false }, String(u));
  assert.deepEqual(cuandoEstudio(null, "2026-01", [], HOY), { cita: null, toca: null, ya: false, pronto: false });
  assert.deepEqual(cuandoEstudio(E("a1c"), "2026-01", [], "hoy"), { cita: null, toca: null, ya: false, pronto: false });
});

test("si ya tienes una cita para ese estudio, manda la cita (la más próxima, nunca una que ya pasó)", () => {
  assert.equal(cuandoEstudio(E("a1c"), "2026-06", CITAS, HOY).cita.k, "2026-12-31", "la de laboratorio del 1 de diciembre ya pasó");
  assert.equal(cuandoEstudio(E("rinon"), null, CITAS, HOY).cita.k, "2026-12-31");
  assert.equal(cuandoEstudio(E("ojos"), null, CITAS, HOY).cita.quien, "Oftalmólogo");
  assert.equal(cuandoEstudio(E("pies"), null, CITAS, HOY).cita.quien, "Podólogo");
  assert.equal(cuandoEstudio(E("presion"), null, CITAS, HOY).cita.quien, "Endocrinóloga");
  assert.equal(cuandoEstudio(E("dientes"), null, CITAS, HOY).cita, null, "el podólogo no es el dentista");
  assert.equal(cuandoEstudio(E("vacunas"), null, CITAS, HOY).cita, null);
  assert.equal(cuandoEstudio(E("dientes"), null, [{ quien: "Dentista", k: "2027-01-10" }], HOY).cita.quien, "Dentista");
  assert.equal(cuandoEstudio(E("vacunas"), null, [{ quien: "Centro de salud", donde: "Vacuna de la influenza", k: HOY }], HOY).cita.k, HOY, "una cita de hoy todavía cuenta");
  for (const citas of [null, "x", [null, 3, { k: "mañana", quien: "Dentista" }, { quien: "Dentista" }]]) assert.equal(cuandoEstudio(E("dientes"), null, citas, HOY).cita, null);
});

test("lo que dice la tarjeta", () => {
  assert.equal(textoCuando(E("a1c"), cuandoEstudio(E("a1c"), "2026-06", CITAS, HOY), HOY, fecha), "Tu cita: día 2026-12-31");
  assert.equal(textoCuando(E("dientes"), cuandoEstudio(E("dientes"), "nunca", [], HOY), HOY, fecha), "Ya te toca");
  assert.equal(textoCuando(E("rinon"), cuandoEstudio(E("rinon"), "2026-01", [], HOY), HOY, fecha), "Te toca en enero de 2027");
  assert.equal(textoCuando(E("a1c"), cuandoEstudio(E("a1c"), "2026-07", [], HOY), HOY, fecha), "Te toca en enero de 2027");
  assert.equal(textoCuando(E("a1c"), cuandoEstudio(E("a1c"), null, [], HOY), HOY, fecha), "¿Cuándo fue el último?");
  assert.equal(textoCuando(E("ojos"), cuandoEstudio(E("ojos"), null, [], HOY), HOY, fecha), "¿Cuándo fue la última?");
  assert.equal(textoCuando(E("presion"), cuandoEstudio(E("presion"), null, [], HOY), HOY, fecha), "En tu próxima consulta");
});

test("el recordatorio llega una sola vez por cada vez que te toca, solo si lo pediste y no tienes cita", () => {
  const ult = { a1c: "2026-06", rinon: "2026-01", ojos: "2025-12", pies: "2026-01", dientes: "nunca", vacunas: "2026-03" };
  const rec = { a1c: true, rinon: true, ojos: true, pies: true, dientes: true, vacunas: true, presion: true };
  // a1c y riñón tienen cita de laboratorio, ojos tiene oftalmólogo y pies podólogo: no hace falta avisar. Dientes ya toca; vacunas aún no.
  assert.deepEqual(avisosEstudios(ult, rec, {}, CITAS, HOY), [{ id: "dientes", toca: MES }]);
  const sin = avisosEstudios(ult, rec, {}, [], HOY);
  assert.deepEqual(sin, [{ id: "a1c", toca: "2026-12" }, { id: "rinon", toca: "2027-01" }, { id: "ojos", toca: "2026-12" }, { id: "pies", toca: "2027-01" }, { id: "dientes", toca: MES }]);
  // Ya avisado ese mes: no se repite. Lo de otro mes no cuenta como avisado.
  const avisados = Object.fromEntries(sin.map(x => [x.id, x.toca]));
  assert.deepEqual(avisosEstudios(ult, rec, avisados, [], HOY), []);
  assert.deepEqual(avisosEstudios(ult, rec, { ...avisados, a1c: "2026-06" }, [], HOY), [{ id: "a1c", toca: "2026-12" }]);
  // Sin el recordatorio prendido, nada. Un «true» que no es true, tampoco.
  assert.deepEqual(avisosEstudios(ult, {}, {}, [], HOY), []);
  assert.deepEqual(avisosEstudios(ult, { dientes: "true", a1c: 1 }, {}, [], HOY), []);
  assert.deepEqual(avisosEstudios(ult, Object.create({ dientes: true }), {}, [], HOY), [], "no cuenta lo heredado");
  for (const x of [null, undefined, "x"]) assert.deepEqual(avisosEstudios(x, rec, x, x, HOY), []);
});

test("propiedad: te toca justo la frecuencia después del último, «ya» y «pronto» siguen al mes de hoy", () => {
  const r = azar(20261214);
  for (let i = 0; i < 600; i++) {
    const e = ESTUDIOS[r.entero(0, ESTUDIOS.length - 1)];
    const hoy = diaAntes("2027-12-31", r.entero(0, 1500)), mes = hoy.slice(0, 7), ultimo = mesMas(mes, -r.entero(0, 30));
    const c = cuandoEstudio(e, ultimo, [], hoy);
    assert.equal(c.toca, mesMas(ultimo, e.cada));
    assert.equal(c.ya, c.toca <= mes);
    assert.equal(c.pronto, c.toca <= mesMas(mes, 1));
    assert.ok(!c.ya || c.pronto, "si ya te toca, también te toca pronto");
    const a = avisosEstudios({ [e.id]: ultimo }, { [e.id]: true }, {}, [], hoy);
    assert.equal(a.length, c.pronto ? 1 : 0);
    if (a.length) assert.deepEqual(avisosEstudios({ [e.id]: ultimo }, { [e.id]: true }, { [e.id]: a[0].toca }, [], hoy), [], "una vez");
  }
});

test("la pantalla usa el núcleo, se puede deshacer y lo que guardas se limpia al abrir", () => {
  assert.match(html, /function pintarEstudios\(\) \{[\s\S]*?cuandoEstudio\(e, ult\[e\.id\] \?\? null, S\.citas, KT\)/);
  assert.match(html, /notifica\(\{ texto: v \? "Lo anotamos\." : "Lo borramos\.", deshacer: antes \}\)/);
  assert.match(html, /S\.estudios = limpiaEstudios\(S\.estudios, KT\); S\.estudiosAvisados = limpiaAvisados\(S\.estudiosAvisados\)/);
  assert.match(html, /S\.recordar = Object\.fromEntries\(ESTUDIOS\.map\(e => \[e\.id, S\.recordar\?\.\[e\.id\] === true\]\)\)/);
  // Ya no hay fechas inventadas para los estudios: «La última fue el …» salía de la demostración.
  assert.doesNotMatch(html, /La última fue de 7\.4% el|Te tocan cinco en los próximos tres meses/);
});
