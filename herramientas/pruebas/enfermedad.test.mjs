// Pruebas de «Si te enfermas» (el núcleo de enfermedad y la vista en app/index.html).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const { ENF, enMin, episodioActivo, diaDeEnfermedad, proximaMedicion, bajaDePeso, episodiosEn, limpiaEnfermedad, diaAntes } = nucleo("pies", "enfermedad");
const HOY = "2026-12-08", hace = n => diaAntes(HOY, n);
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const vista = html.slice(html.indexOf('<section class="view" data-view="enfermedad"'), html.indexOf("</section>", html.indexOf('<section class="view" data-view="enfermedad"')));

test("los números son los de la guía de los CDC: cada 4 horas, menos de 60 mg/dL y 5 libras (2.3 kg)", () => {
  assert.equal(ENF.cada, 4);
  assert.equal(ENF.glucosa, 60);
  assert.equal(ENF.kg, Math.round(5 * 0.45359237 * 10) / 10);
  assert.ok(Object.isFrozen(ENF));
});

test("la vista dice lo mismo que la guía, de tú, sin culpa y sin palabras que la marca evita", () => {
  assert.ok(vista.length > 1000, "encontré la vista");
  for (const x of ["cada 4 horas", "60 mg/dL", "2.3 kg (5 libras)", "38.3 °C durante 24 horas", "más de 6 horas", "más de 4 horas", "50 gramos de carbohidratos", "No manejes"]) assert.ok(vista.includes(x), x);
  assert.match(vista, /cdc\.gov\/diabetes\/es\/living-with\/como-cuidarse-los-dias-que-esta-enfermo\.html/);
  assert.doesNotMatch(vista, /\busted\b|diabétic|amputa|diagn[oó]stic|\bcura\b|garantiza|inteligencia artificial/i);
  // Se lee igual para todas las personas: nada de «enfermo», «cansada» o «descalzo» (salvo el título de la fuente, tal cual).
  assert.doesNotMatch(vista.replace(/<ol class="fuentes">[\s\S]*?<\/ol>/, ""), /\b(?<!(?:te|me|se) )enferm[oa]s?\b|\b(cansad[oa]s?|descalz[oa]s?|deshidratad[oa]s?|maread[oa]s?|confundid[oa]s?|segur[oa]s?)\b/i, "«te enfermas» es verbo; «enfermo» no");
  // La app no dice qué medicina dejar: eso lo dice el plan de tu médico.
  assert.doesNotMatch(vista, /\b(deja|suspende|pausa) (la|tu|el) (metformina|insulina|pastilla)/i);
});

test("una hora se lee en minutos, y lo que no es hora no cuenta", () => {
  assert.equal(enMin("7:05"), 425);
  assert.equal(enMin("15:30"), 930);
  assert.equal(enMin("0:00"), 0);
  for (const x of ["24:00", "7:60", "7", "", null, undefined, 730, "7:5", "a7:05"]) assert.equal(enMin(x), null, String(x));
});

test("solo la última vez puede seguir abierta", () => {
  assert.equal(episodioActivo(undefined), null);
  assert.equal(episodioActivo([]), null);
  assert.equal(episodioActivo([{ k: hace(9), h: "9:00", fin: hace(8) }]), null);
  const ep = { k: hace(1), h: "9:00", fin: null };
  assert.equal(episodioActivo([{ k: hace(9), h: "9:00", fin: hace(8) }, ep]), ep);
  assert.equal(episodioActivo([{ k: "ayer", fin: null }]), null);
  assert.equal(episodioActivo({ k: HOY, fin: null }), null);
});

test("el día 1 es el día en que te enfermaste, también al cambiar de mes y de año", () => {
  assert.equal(diaDeEnfermedad({ k: HOY }, HOY), 1);
  assert.equal(diaDeEnfermedad({ k: hace(1) }, HOY), 2);
  assert.equal(diaDeEnfermedad({ k: "2026-11-30" }, "2026-12-02"), 3);
  assert.equal(diaDeEnfermedad({ k: "2026-12-31" }, "2027-01-02"), 3);
  assert.equal(diaDeEnfermedad({ k: diaAntes(HOY, -2) }, HOY), 1, "si el reloj del teléfono se movió, no hay día 0 ni negativos");
});

test("sin ninguna glucosa, toca medir ya", () => {
  for (const g of [undefined, [], [{ k: HOY, h: "9:00", v: NaN }], [{ k: "hoy", h: "9:00", v: 120 }], [null]]) {
    const r = proximaMedicion(g, HOY, "10:00");
    assert.equal(r.toca, true); assert.equal(r.ultima, null); assert.equal(r.sig, null);
  }
});

test("la siguiente glucosa toca 4 horas después de la última, aunque pase de medianoche", () => {
  let r = proximaMedicion([{ k: HOY, h: "15:30", v: 180 }], HOY, "16:00");
  assert.deepEqual(r.sig, { k: HOY, h: "19:30" }); assert.equal(r.toca, false);
  assert.equal(proximaMedicion([{ k: HOY, h: "15:30", v: 180 }], HOY, "19:29").toca, false);
  assert.equal(proximaMedicion([{ k: HOY, h: "15:30", v: 180 }], HOY, "19:30").toca, true);
  r = proximaMedicion([{ k: HOY, h: "22:10", v: 200 }], HOY, "23:00");
  assert.deepEqual(r.sig, { k: diaAntes(HOY, -1), h: "2:10" });
  r = proximaMedicion([{ k: "2026-12-31", h: "21:45", v: 200 }], "2026-12-31", "22:00");
  assert.deepEqual(r.sig, { k: "2027-01-01", h: "1:45" });
  assert.equal(proximaMedicion([{ k: hace(1), h: "8:00", v: 150 }], HOY, "7:00").toca, true, "la de ayer ya pasó de 4 horas");
});

test("la última es la más reciente por día y hora, no la última de la lista ni «9:30» antes que «10:00»", () => {
  const g = [{ k: HOY, h: "10:00", v: 150 }, { k: HOY, h: "9:30", v: 140 }, { k: hace(1), h: "23:00", v: 210 }];
  assert.equal(proximaMedicion(g, HOY, "11:00").ultima.v, 150);
  assert.deepEqual(proximaMedicion(g, HOY, "11:00").sig, { k: HOY, h: "14:00" });
  // Una lectura con hora del futuro (el reloj se movió) no cuenta; una sin hora cuenta como la medianoche.
  assert.equal(proximaMedicion([...g, { k: HOY, h: "18:00", v: 99 }], HOY, "11:00").ultima.v, 150);
  assert.equal(proximaMedicion([{ k: HOY, h: "", v: 130 }], HOY, "3:00").sig.h, "4:00");
});

test("propiedad: la última siempre es la más reciente hasta ahora, y la siguiente va 240 minutos después", () => {
  const r = azar(5);
  for (let caso = 0; caso < 3000; caso++) {
    const g = Array.from({ length: r.entero(0, 8) }, () => ({ k: hace(r.entero(0, 3)), h: `${r.entero(0, 23)}:${String(r.entero(0, 59)).padStart(2, "0")}`, v: r.entero(40, 400) }));
    const ah = `${r.entero(0, 23)}:${String(r.entero(0, 59)).padStart(2, "0")}`, min = x => (3 - Math.round((Date.parse(HOY) - Date.parse(x.k)) / 864e5)) * 1440 + enMin(x.h);
    const ahora = 3 * 1440 + enMin(ah), validas = g.filter(x => min(x) <= ahora);
    const res = proximaMedicion(g, HOY, ah);
    if (!validas.length) { assert.equal(res.toca, true); assert.equal(res.ultima, null); continue; }
    const mejor = Math.max(...validas.map(min));
    assert.equal(min(res.ultima), mejor, `caso ${caso}`);
    const sig = (3 - Math.round((Date.parse(HOY) - Date.parse(res.sig.k)) / 864e5)) * 1440 + enMin(res.sig.h);
    assert.equal(sig - mejor, 240, `caso ${caso}`);
    assert.equal(res.toca, ahora >= sig, `caso ${caso}`);
  }
});

test("tu báscula: cuánto bajaste desde el día en que te enfermaste (o hasta 3 días antes)", () => {
  const ep = { k: hace(3) };
  assert.deepEqual(bajaDePeso({ [hace(3)]: 72.9, [hace(1)]: 71.4, [HOY]: 70.6 }, ep, HOY), { kg: 2.3, de: hace(3), a: HOY });
  assert.deepEqual(bajaDePeso({ [hace(6)]: 72.9, [hace(1)]: 72.5 }, ep, HOY), { kg: 0.4, de: hace(6), a: hace(1) });
  assert.equal(bajaDePeso({ [hace(7)]: 72.9, [HOY]: 70 }, ep, HOY), null, "una semana antes ya no sirve para comparar");
  assert.equal(bajaDePeso({ [hace(3)]: 72.9 }, ep, HOY), null, "sin un peso después, no hay con qué comparar");
  assert.equal(bajaDePeso({ [hace(3)]: 72.9, [HOY]: 73.4 }, ep, HOY).kg, -0.5, "si subiste, sale negativo");
  assert.equal(bajaDePeso(undefined, ep, HOY), null);
  assert.equal(bajaDePeso({ [hace(3)]: "72.9", [HOY]: 70 }, ep, HOY), null, "solo números");
  assert.equal(bajaDePeso({ [hace(3)]: 72.9, [HOY]: 0 }, ep, HOY), null, "un cero no es un peso");
  // 72.9 − 70.6 da 2.3000000000000114 en la computadora: se redondea a una décima, como la báscula.
  assert.ok(bajaDePeso({ [hace(3)]: 72.9, [HOY]: 70.6 }, ep, HOY).kg >= ENF.kg);
  assert.ok(bajaDePeso({ [hace(3)]: 72.9, [HOY]: 70.7 }, ep, HOY).kg < ENF.kg);
});

test("el resumen para tu médico recorta cada vez al periodo y dice si sigues", () => {
  const eps = [{ k: hace(30), fin: hace(25) }, { k: hace(16), fin: hace(12) }, { k: hace(8), fin: hace(7) }, { k: hace(1), fin: null }];
  assert.deepEqual(episodiosEn(eps, hace(13), HOY), [
    { k: hace(13), fin: hace(12), sigue: false, dias: 2 },
    { k: hace(8), fin: hace(7), sigue: false, dias: 2 },
    { k: hace(1), fin: HOY, sigue: true, dias: 2 }
  ]);
  assert.deepEqual(episodiosEn(undefined, hace(13), HOY), []);
  assert.deepEqual(episodiosEn([{ k: HOY, fin: HOY }], hace(13), HOY), [{ k: HOY, fin: HOY, sigue: false, dias: 1 }]);
});

test("lo que se guarda: ordenado, con fechas de verdad, y solo la última abierta", () => {
  assert.deepEqual(limpiaEnfermedad(undefined), []);
  assert.deepEqual(limpiaEnfermedad({ k: HOY }), []);
  const l = limpiaEnfermedad([
    { k: hace(2), h: "8:00", fin: null }, null, "hola", { k: "ayer" }, { k: hace(9), h: "25:00", fin: hace(8) },
    { k: hace(5), h: "9:00", fin: "mañana" }, { k: hace(4), h: "9:00", fin: hace(6) }, { k: HOY, h: "7:15" }
  ]);
  assert.deepEqual(l, [
    { k: hace(9), h: "", fin: hace(8) },
    { k: hace(5), h: "9:00", fin: hace(5) },
    { k: hace(4), h: "9:00", fin: hace(4) },
    { k: hace(2), h: "8:00", fin: HOY },
    { k: HOY, h: "7:15", fin: null }
  ]);
  assert.equal(l.filter(e => e.fin == null).length, 1);
  assert.equal(episodioActivo(l), l.at(-1));
});
