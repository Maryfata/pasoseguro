// Pruebas de la regla del punto tibio (el núcleo de pies de app/index.html). Correr: node --test herramientas/pruebas/
// Cada prueba dice en español qué promete la app. Las de «propiedades» prueban miles de casos al azar, con semilla fija.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nucleo, azar } from "./nucleo.mjs";

const { REGLA, comparaPies, tibioEn, guiaPies, diaAntes, diasEntre, previaDe, difPar, fTemp, confirmadoEn } = nucleo("pies");

// Un día de lecturas: 31 °C en todos los puntos de los dos pies, y en los puntos que digas, el derecho más tibio (con hasta
// 2 decimales, así 2.24 queda 33.24).
function dia(tibios = {}, { izquierdo = false } = {}) {
  const d = Array(6).fill(31), i = Array(6).fill(31);
  for (const [k, x] of Object.entries(tibios)) (izquierdo ? i : d)[k] = Math.round((31 + x) * 100) / 100;
  const c = comparaPies(d, i);
  return { max: c.max, punto: c.kmax, lado: c.lado, d, i };
}
const HOY = "2026-12-08", AYER = "2026-12-07", ANTIER = "2026-12-06";
const hace = n => diaAntes(HOY, n);
const nivel = (e, pies = {}, menos = {}, extra = {}) => guiaPies(e, pies, menos, HOY, extra).nivel;
const URGENCIA = { vacio: 0, parejo: 0, mide: 1, camina: 2, hoy: 3, piel: 4 };

test("las fechas cruzan bien meses, años bisiestos y el fin de año", () => {
  assert.equal(diaAntes("2026-03-01", 1), "2026-02-28");
  assert.equal(diaAntes("2028-03-01", 1), "2028-02-29");
  assert.equal(diaAntes("2027-01-01", 1), "2026-12-31");
  assert.equal(diaAntes("2026-12-31", -1), "2027-01-01");
  assert.equal(diasEntre("2026-12-30", "2027-01-02"), 3);
});

test("compara cada par y dice qué pie está más tibio", () => {
  const c = comparaPies([31, 31, 33.4, 31, 31, 31], [31, 31, 31, 31, 31, 31.5]);
  assert.equal(c.kmax, 2);
  assert.equal(c.max, 2.4);
  assert.equal(c.lado, "derecho");
  assert.equal(c.puntos[5].lado, "izquierdo");
  assert.equal(c.faltan, 0);
});

test("hueco 1: una lectura fuera de 15 a 40 °C no da aviso, se pide corregirla", () => {
  // Antes, 334 por 33.4 daba 300.6 °C de diferencia y «Ve con tu podólogo hoy mismo».
  const c = comparaPies([31, 31, 334, 31, 31, 31], [31, 31, 33.4, 31, 31, 31]);
  assert.deepEqual(c.fuera, [{ k: 2, pie: "derecho", v: 334 }]);
  assert.equal(c.puntos[2].dif, null);
  assert.equal(c.max, 0);
  assert.equal(nivel({ max: c.max, punto: c.kmax, lado: c.lado, d: [31, 31, 334, 31, 31, 31], i: [31, 31, 33.4, 31, 31, 31] }), "parejo");
  assert.deepEqual(comparaPies([3.1, 31, 31, 31, 31, 31], Array(6).fill(31)).fuera, [{ k: 0, pie: "derecho", v: 3.1 }]);
});

test("más de 6 °C de diferencia pide repetir la medición", () => {
  const c = comparaPies([38.2, 31, 31, 31, 31, 31], Array(6).fill(31));
  assert.deepEqual(c.repetir, [0]);
  assert.deepEqual(comparaPies([36.9, 31, 31, 31, 31, 31], Array(6).fill(31)).repetir, []);
});

test("hueco 3 (decidido en dic 2026): la diferencia no se redondea antes de comparar, así 2.24 °C sí avisa", () => {
  // Antes 2.24 °C se leía 2.2 y no avisaba. Ahora se compara la diferencia completa.
  const c = comparaPies([33.24, 31, 31, 31, 31, 31], Array(6).fill(31));
  assert.equal(c.max, 2.24);
  assert.equal(nivel({ max: c.max, punto: c.kmax, lado: c.lado, d: [33.24, 31, 31, 31, 31, 31], i: Array(6).fill(31) }), "mide");
  assert.equal(comparaPies([33.21, 31, 31, 31, 31, 31], Array(6).fill(31)).max, 2.21);
  // Exactamente 2.2 no pasa de 2.2, aunque la computadora reste con error (33.2 − 31 da 2.200000000000003).
  assert.equal(33.2 - 31 > 2.2, true, "sin limpiar, la resta de la computadora pasaría de 2.2");
  assert.equal(difPar(33.2, 31), 2.2);
  assert.equal(nivel(dia({ 0: 2.2 })), "parejo");
  assert.equal(nivel(dia({ 0: 2.3 })), "mide");
  // Lo mismo con los otros cortes: 4.04 °C ya pasa de 4 (con el punto ya confirmado ayer, toca ir hoy) y 6.01 ya pasa de 6.
  const ayer0 = { [AYER]: dia({ 0: 2.5 }) };
  assert.equal(nivel({ ...dia(), max: 4.04, punto: 0, lado: "derecho", d: [35.04, 31, 31, 31, 31, 31] }, ayer0), "hoy");
  assert.equal(nivel({ ...dia(), max: 4, punto: 0, lado: "derecho", d: [35, 31, 31, 31, 31, 31] }, ayer0), "camina");
  assert.deepEqual(comparaPies([37.01, 31, 31, 31, 31, 31], Array(6).fill(31)).repetir, [0]);
  assert.deepEqual(comparaPies([37, 31, 31, 31, 31, 31], Array(6).fill(31)).repetir, []);
});

test("las diferencias se muestran con sus decimales: un punto que pasó de 2.2 nunca se ve como «2.2»", () => {
  assert.equal(fTemp(2.24), "2.24");
  assert.equal(fTemp(2.2), "2.2");
  assert.equal(fTemp(2), "2.0");
  assert.equal(fTemp(33.2 - 31), "2.2");
  assert.equal(fTemp(33.245), "33.245");
  assert.equal(fTemp(0), "0.0");
});

test("propiedad: con lecturas de hasta 2 decimales, la diferencia es la exacta y avisa solo si pasa de 2.2", () => {
  const r = azar(6);
  for (let n = 0; n < 3000; n++) {
    const ca = r.entero(1500, 4000), cb = r.entero(1500, 4000), a = ca / 100, b = cb / 100;  // en centésimas, sin error
    const exacta = Math.abs(ca - cb);
    assert.equal(difPar(a, b), exacta / 100, `${a} y ${b}`);
    assert.equal(difPar(a, b) > REGLA.tibio, exacta > 220, `${a} y ${b}`);
    assert.equal(difPar(a, b) > REGLA.fuerte, exacta > 400, `${a} y ${b}`);
  }
});

test("día 1: un punto tibio pide medir otra vez mañana, sin aviso", () => {
  const g = guiaPies(dia({ 2: 2.4 }), {}, {}, HOY);
  assert.equal(g.nivel, "mide");
  assert.equal(g.k, 2);
  assert.equal(g.lado, "derecho");
  assert.deepEqual(g.dias, [HOY]);
  assert.equal(g.confirmado, null);
});

test("guía IWGDF 2023: un solo día tibio nunca da aviso, aunque pase de 4 o de 6 °C", () => {
  for (const x of [2.24, 2.4, 3.9, 4.1, 5.5, 6.5]) assert.equal(nivel(dia({ 2: x })), "mide", `${x} °C el primer día`);
  assert.equal(nivel(dia({ 1: 4.1, 4: 2.6 })), "mide", "dos puntos tibios el mismo día tampoco");
});

test("dos días seguidos tibios en el mismo punto: caminar la mitad o menos y avisar al podólogo", () => {
  assert.equal(nivel(dia({ 2: 2.4 }), { [AYER]: dia({ 2: 2.5 }) }), "camina");
  assert.equal(guiaPies(dia({ 2: 2.4 }), { [AYER]: dia({ 2: 2.5 }) }, {}, HOY).confirmado, HOY);
  assert.equal(nivel(dia({ 2: 2.24 }), { [AYER]: dia({ 2: 2.3 }) }), "camina", "2.24 °C también cuenta");
  assert.equal(nivel(dia({ 2: 2.4 }), { [AYER]: dia({ 4: 2.5 }) }), "mide", "otro punto no cuenta");
  assert.equal(nivel(dia({ 2: 2.4 }), { [AYER]: dia(), [ANTIER]: dia({ 2: 2.5 }) }), "mide", "ayer salió parejo: se corta");
  assert.equal(nivel(dia({ 2: 2.4 }), { [hace(3)]: dia({ 2: 2.5 }) }), "mide", "3 días antes no cuenta");
});

test("con un día sin medir en medio no son días seguidos: mañana se confirma", () => {
  const g = guiaPies(dia({ 2: 2.4 }), { [ANTIER]: dia({ 2: 2.5 }) }, {}, HOY);
  assert.equal(g.nivel, "mide", "antier y hoy, sin ayer");
  assert.deepEqual(g.dias, [ANTIER, HOY], "la tarjeta sí muestra antier");
  assert.equal(g.confirmado, null);
  const MANANA = diaAntes(HOY, -1), pies = { [ANTIER]: dia({ 2: 2.5 }), [HOY]: dia({ 2: 2.4 }) };
  assert.equal(guiaPies(dia({ 2: 2.6 }), pies, {}, MANANA).nivel, "camina", "hoy y mañana sí son seguidos");
  assert.equal(guiaPies(dia({ 2: 2.6 }), pies, {}, MANANA).confirmado, MANANA);
  assert.equal(nivel(dia({ 2: 2.4 }), { [ANTIER]: dia({ 2: 2.5 }), [hace(4)]: dia({ 2: 2.5 }) }), "mide", "un día sí y otro no: nunca se confirma");
});

test("confirmadoEn: el primer día que sigue justo a otro día tibio", () => {
  assert.equal(confirmadoEn([HOY]), null);
  assert.equal(confirmadoEn([AYER, HOY]), HOY);
  assert.equal(confirmadoEn([ANTIER, HOY]), null);
  assert.equal(confirmadoEn([hace(4), ANTIER, AYER, HOY]), AYER);
  assert.equal(confirmadoEn([hace(3), ANTIER, HOY]), ANTIER);
  assert.equal(confirmadoEn(["2026-12-31", "2027-01-01"]), "2027-01-01", "cruza el fin de año");
});

test("el mismo punto cuenta aunque cambie de pie el más tibio (la guía compara la misma zona)", () => {
  assert.equal(nivel(dia({ 2: 2.4 }), { [AYER]: dia({ 2: 2.5 }, { izquierdo: true }) }), "camina");
});

test("más de 4 °C: el primer día se vuelve a medir; ya confirmado, al podólogo ese mismo día", () => {
  assert.equal(nivel(dia({ 1: 4.1 })), "mide");
  assert.equal(nivel(dia({ 1: 4.1 }), { [AYER]: dia({ 1: 2.5 }) }), "hoy");
  assert.equal(nivel(dia({ 1: 2.5 }), { [AYER]: dia({ 1: 4.1 }) }), "camina", "ayer pasó de 4 pero era su primer día; hoy bajó a 2.5");
  assert.equal(nivel(dia({ 1: 4 }), { [AYER]: dia({ 1: 2.5 }) }), "camina", "4 °C justos no pasan de 4");
  // Manda el punto más urgente: uno confirmado gana a uno de más de 4 °C que apenas salió hoy.
  const g = guiaPies(dia({ 1: 4.5, 3: 2.4 }), { [AYER]: dia({ 3: 2.6 }) }, {}, HOY);
  assert.equal(g.nivel, "camina");
  assert.equal(g.k, 3);
});

test("si no baja en 2 días después de confirmarse, al podólogo ese mismo día", () => {
  const t = dia({ 3: 2.6 });
  assert.equal(nivel(t, { [AYER]: t }), "camina", "se confirma hoy");
  assert.equal(nivel(t, { [AYER]: t, [ANTIER]: t }), "camina", "se confirmó ayer: todavía no");
  assert.equal(nivel(t, { [AYER]: t, [ANTIER]: t, [hace(3)]: t }), "hoy", "se confirmó antier y sigue igual");
  assert.equal(nivel(t, { [ANTIER]: t, [hace(3)]: t }), "hoy", "se confirmó antier; ayer no midió y hoy sigue igual");
  assert.equal(nivel(t, { [AYER]: t, [hace(3)]: t, [hace(4)]: t }), "hoy", "se confirmó hace 3 días, aunque con un día sin medir");
  assert.equal(nivel(t, { [ANTIER]: t }), "mide", "antier y hoy, sin ayer: todavía no se confirma");
});

test("dos días caminando menos y no baja: al podólogo ese mismo día", () => {
  const t = dia({ 3: 2.6 }), pies = { [AYER]: t, [ANTIER]: t };
  assert.equal(nivel(t, pies, { [ANTIER]: true }), "camina");
  assert.equal(nivel(t, pies, { [ANTIER]: true, [AYER]: true }), "hoy");
  assert.equal(nivel(t, pies, { [HOY]: true, [AYER]: true }), "camina", "lo de hoy cuenta para mañana");
  assert.equal(nivel(t, { [AYER]: t }, {}, { nobaja: true }), "hoy", "también si lo marcas tú");
  assert.equal(nivel(t, {}, {}, { nobaja: true }), "mide", "«no baja» no aplica el primer día");
});

test("«ayer» a mano solo cuenta si la app no tiene tu medición de ayer", () => {
  const t = dia({ 2: 2.4 });
  assert.equal(nivel(t, {}, {}, { ayer: true }), "camina");
  assert.equal(nivel(t, { [AYER]: dia() }, {}, { ayer: true }), "mide");
  // Antier en la app y ayer a mano: son dos días seguidos desde ayer.
  assert.equal(nivel(t, { [ANTIER]: t }, {}, { ayer: true }), "camina");
  assert.deepEqual(guiaPies(t, { [ANTIER]: t }, {}, HOY, { ayer: true }).dias, [ANTIER, AYER, HOY]);
  assert.equal(guiaPies(t, { [ANTIER]: t }, {}, HOY, { ayer: true }).confirmado, AYER);
  // Se guarda con la medición de ayer y sigue contando hoy.
  const g = guiaPies(t, { [AYER]: { ...t, ayer: true } }, {}, HOY);
  assert.deepEqual(g.dias, [ANTIER, AYER, HOY]);
  assert.equal(g.nivel, "camina");
  assert.equal(nivel(dia({ 5: 2.4 }), { [AYER]: { ...t, ayer: true } }), "mide", "la marca es de ese punto, no de otro");
});

test("cuando baja, lo dice: el punto que venía tibio salió parejo", () => {
  const g = guiaPies(dia({ 2: 0.6 }), { [AYER]: dia({ 2: 2.5 }) }, {}, HOY);
  assert.equal(g.nivel, "parejo");
  assert.deepEqual(g.bajo, { k: 2, dif: 0.6, antes: 2.5, confirmado: false }, "venía de un solo día");
  assert.equal(guiaPies(dia({ 2: 0.6 }), { [AYER]: dia({ 2: 2.5 }), [ANTIER]: dia({ 2: 2.7 }) }, {}, HOY).bajo.confirmado, true, "venía de dos días seguidos");
  assert.equal(guiaPies(dia(), { [hace(3)]: dia({ 2: 2.5 }) }, {}, HOY).bajo, null, "fuera de las 72 horas no se compara");
});

test("un cambio en la piel manda sobre el termómetro", () => {
  assert.equal(nivel(dia(), {}, {}, { piel: true }), "piel");
  assert.equal(nivel(null, {}, {}, { piel: true }), "piel");
});

test("sin lecturas, pide escribirlas", () => {
  assert.equal(nivel(null), "vacio");
  assert.equal(nivel({ max: -1, punto: -1, lado: "" }), "vacio");
});

test("las mediciones de antes (solo el punto más tibio) siguen sirviendo", () => {
  const vieja = { max: 2.4, punto: 2, lado: "derecho" };
  assert.equal(tibioEn(vieja, 2), true);
  assert.equal(tibioEn(vieja, 3), null, "de los demás puntos no se sabe");
  assert.equal(tibioEn({ max: 1.1, punto: 0 }, 3), false, "si el mayor no pasó de 2.2, ninguno pasó");
  assert.equal(nivel(dia({ 2: 2.4 }), { [AYER]: vieja }), "camina");
  assert.equal(nivel(dia({ 3: 2.4 }), { [AYER]: vieja }), "mide");
});

test("previaDe busca solo en los 2 días anteriores", () => {
  assert.equal(previaDe({ [ANTIER]: dia(), [hace(3)]: dia() }, HOY), ANTIER);
  assert.equal(previaDe({ [hace(3)]: dia() }, HOY), null);
  assert.equal(previaDe({ [HOY]: dia() }, HOY), null, "el mismo día no es la anterior");
});

// ---------- propiedades: miles de casos al azar ----------
// Un historial al azar: hasta 6 días antes, con huecos, y en cada día uno o dos puntos que quizá salen tibios.
function historial(r) {
  const pies = {}, menos = {};
  for (let j = 1; j <= 6; j++) {
    if (r() < 0.35) continue;
    const t = {}; const n = r.entero(0, 2);
    for (let q = 0; q < n; q++) t[r.entero(0, 5)] = r.decima(0, 5.5);
    pies[hace(j)] = conLecturas(r, t);
    if (r() < 0.4) menos[hace(j)] = true;
  }
  return { pies, menos };
}
// Lecturas de 26 a 34 °C con una décima, y las diferencias que pidas (a veces en el pie izquierdo).
function conLecturas(r, tibios = {}) {
  const d = [], i = [];
  for (let k = 0; k < 6; k++) { const base = r.decima(26, 34); d.push(base); i.push(base); }
  for (const [k, x] of Object.entries(tibios)) { const izq = r() < 0.5; (izq ? i : d)[k] = Math.round(((izq ? i : d)[k] + x) * 10) / 10; }
  const c = comparaPies(d, i);
  return { max: c.max, punto: c.kmax, lado: c.lado, d, i };
}
const voltea = e => { const c = comparaPies(e.i, e.d); return { ...e, d: e.i, i: e.d, max: c.max, punto: c.kmax, lado: c.lado }; };
const mueve = (e, x) => { const d = e.d.map(v => Math.round((v + x) * 10) / 10), i = e.i.map(v => Math.round((v + x) * 10) / 10), c = comparaPies(d, i); return { ...e, d, i, max: c.max, punto: c.kmax, lado: c.lado }; };
const contrario = { derecho: "izquierdo", izquierdo: "derecho", "": "" };
const CASOS = 3000;

test("propiedad: cambiar de pie da el mismo aviso, con el lado contrario", () => {
  const r = azar(1);
  for (let n = 0; n < CASOS; n++) {
    const { pies, menos } = historial(r), hoy = conLecturas(r, { [r.entero(0, 5)]: r.decima(0, 5.5) });
    const g1 = guiaPies(hoy, pies, menos, HOY);
    const g2 = guiaPies(voltea(hoy), Object.fromEntries(Object.entries(pies).map(([k, e]) => [k, voltea(e)])), menos, HOY);
    assert.equal(g2.nivel, g1.nivel, `caso ${n}`);
    assert.equal(g2.k, g1.k, `caso ${n}`);
    assert.equal(g2.lado, contrario[g1.lado], `caso ${n}`);
    assert.deepEqual(g2.dias, g1.dias, `caso ${n}`);
  }
});

test("propiedad: sumar lo mismo a los dos pies no cambia el aviso", () => {
  const r = azar(2);
  for (let n = 0; n < CASOS; n++) {
    const { pies, menos } = historial(r), hoy = conLecturas(r, { [r.entero(0, 5)]: r.decima(0, 5.5) });
    // Lo que se suma deja todas las lecturas entre 15 y 40 °C (si no, cuenta como mal escrita, y eso se prueba aparte).
    const todas = [...hoy.d, ...hoy.i], x = r.decima(Math.max(-4, REGLA.min - Math.min(...todas)), Math.min(4, REGLA.max - Math.max(...todas)));
    const g1 = guiaPies(hoy, pies, menos, HOY), g2 = guiaPies(mueve(hoy, x), pies, menos, HOY);
    assert.equal(g2.nivel, g1.nivel, `caso ${n}, ${x} °C`);
    assert.equal(g2.k, g1.k, `caso ${n}`);
    assert.equal(g2.lado, g1.lado, `caso ${n}`);
  }
});

test("propiedad: una lectura mal escrita nunca da un aviso", () => {
  const r = azar(3);
  for (let n = 0; n < CASOS; n++) {
    const e = conLecturas(r), k = r.entero(0, 5), izq = r() < 0.5, arr = izq ? e.i : e.d;
    arr[k] = r() < 0.5 ? Math.round(arr[k] * 10) : Math.round(arr[k]) / 10;  // sin el punto (31.4 → 314) o con el punto corrido (31.4 → 3.1)
    const c = comparaPies(e.d, e.i), hoy = { max: c.max, punto: c.kmax, lado: c.lado, d: e.d, i: e.i };
    assert.ok(c.fuera.length >= 1, `caso ${n}: ${arr[k]} debía quedar fuera`);
    assert.ok(["parejo", "vacio"].includes(guiaPies(hoy, {}, {}, HOY).nivel), `caso ${n}`);
  }
});

test("propiedad: más diferencia, más mediciones tibias o más días sin bajar nunca dan un aviso más tranquilo", () => {
  const r = azar(4);
  for (let n = 0; n < CASOS; n++) {
    const k = r.entero(0, 5), x = r.decima(0, 5.5), y = Math.round((x + r.decima(0.1, 3)) * 10) / 10;
    assert.ok(URGENCIA[nivel(dia({ [k]: y }))] >= URGENCIA[nivel(dia({ [k]: x }))], `más diferencia: ${x} → ${y}`);
    const dias = r.entero(0, 4), pies = {}, menos = {};
    for (let j = 1; j <= dias; j++) pies[hace(j)] = dia({ [k]: r.decima(2.3, 3.9) });
    const mas = { ...pies, [hace(dias + 1)]: dia({ [k]: r.decima(2.3, 3.9) }) };
    assert.ok(URGENCIA[nivel(dia({ [k]: x }), mas)] >= URGENCIA[nivel(dia({ [k]: x }), pies)], `una medición tibia más (${dias})`);
    for (let j = 1; j <= dias; j++) if (r() < 0.5) menos[hace(j)] = true;
    assert.ok(URGENCIA[nivel(dia({ [k]: x }), pies, menos)] >= URGENCIA[nivel(dia({ [k]: x }), pies)], "anotar días caminando menos");
  }
});

test("propiedad: solo dos días seguidos tibios en el mismo punto piden caminar menos o ir al podólogo", () => {
  const r = azar(7);
  for (let n = 0; n < CASOS; n++) {
    const { pies, menos } = historial(r), hoy = conLecturas(r, { [r.entero(0, 5)]: r.decima(0, 6.5) });
    const g = guiaPies(hoy, pies, menos, HOY);
    const seguidos = g.dias.some((x, j) => j > 0 && diasEntre(g.dias[j - 1], x) === 1);
    assert.equal(["camina", "hoy"].includes(g.nivel), seguidos, `caso ${n}: ${g.nivel} con ${g.dias.join(", ")}`);
    if (g.nivel === "mide") assert.equal(g.confirmado, null, `caso ${n}`);
    // Y al revés: si ayer y hoy salió tibio el mismo punto, nunca queda en «mide».
    for (let k = 0; k < 6; k++) if (tibioEn(hoy, k) === true && tibioEn(pies[AYER], k) === true) assert.ok(["camina", "hoy"].includes(g.nivel), `caso ${n}: punto ${k + 1} ayer y hoy`);
  }
});

test("propiedad: la racha nunca junta mediciones con más de 2 días de hueco", () => {
  const r = azar(5);
  for (let n = 0; n < CASOS; n++) {
    const { pies, menos } = historial(r), hoy = conLecturas(r, { [r.entero(0, 5)]: r.decima(2.3, 5.5) });
    const g = guiaPies(hoy, pies, menos, HOY);
    for (let j = 1; j < g.dias.length; j++) {
      const h = diasEntre(g.dias[j - 1], g.dias[j]);
      assert.ok(h >= 1 && h <= REGLA.hueco, `caso ${n}: hueco de ${h} días`);
      if (g.dias[j - 1] in pies) assert.equal(tibioEn(pies[g.dias[j - 1]], g.k), true, `caso ${n}: ${g.dias[j - 1]} no estaba tibio`);
    }
    assert.equal(g.dias.at(-1), HOY);
  }
});
