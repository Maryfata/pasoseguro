// Pruebas del cuestionario del piloto 2027 sobre cuánto te pesa la diabetes (T2-DDAS CORE, © Behavioral Diabetes Institute).
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
// La licencia pide: mismas palabras, mismas respuestas y misma forma de calificar; crédito al instituto; no presentarlo como
// diagnóstico; solo en el piloto de 2027, con 50 participantes, una vez al mes y 600 veces en total como máximo.
// Para revisar también que los 50 códigos reales entran: PILOTO_CODIGOS=/ruta/codigos.json node --test ...
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nucleo, azar } from "./nucleo.mjs";

const N = nucleo("pies", "enfermedad", "ddas");
const { pilotoActivo, porMandarDdas, DDAS, DDAS_INSTR, DDAS_PREG, RESP_DDAS, DDAS_CREDITO, NIVEL_DDAS, puntajeDdas, nivelDdas, puedeDdas, tocaDdas, proximaDdas, ultimaDdas, limpiaDdas, mesesDdas, esPiloto, codigoPiloto, normalizaCodigo, PILOTO_HUELLAS, diaAntes } = N;
const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const entre = (a, b) => { const i = html.indexOf(a); return i < 0 ? "" : html.slice(i, html.indexOf(b, i)); };
const aprender = entre('<details class="card" id="apr-ddas">', "</details>");
const pantalla = entre("// ---------- cuánto te pesa la diabetes", "// ---------- tu plato:");
const hoja = entre("  ddas: () => {", "  phq: () => {");
const P = { cod: "PS-ABCD-EFGH", k: "2027-01-02" };

test("las 8 preguntas, las 5 respuestas y las instrucciones son las del BDI en español (T2-DDAS, Core, 12.27.2021), sin cambiar nada", () => {
  // Copiadas de https://diabetesdistress.org/downloads/T2-DDAS%20CORE,%20for%20distribution,%20Spanish.pdf
  // Llevan «agotado» y «cansado»: así son en el original y la licencia no deja cambiarlas, ni para quitar el género.
  assert.deepEqual([...DDAS_PREG], [
    "Me siento agotado por toda la atención y el esfuerzo que la diabetes me exige.",
    "Me molesta que la diabetes parece controlar mi vida.",
    "Me frustra que aunque haga todo lo que se supone que debo hacer para el manejo de mi diabetes, parece que no hay ninguna diferencia",
    "No importa todo el esfuerzo que hago para manejar mi diabetes, siento que nunca será suficiente",
    "Estoy cansado de preocuparme todo el tiempo por mi diabetes",
    "Cuando se trata de mi diabetes, en ocasiones me siento como un fracaso",
    "Me entristece darme cuenta que mi diabetes probablemente nunca desaparecerá",
    "Vivir con diabetes me agobia"]);
  assert.deepEqual([...RESP_DDAS], ["No fue un Problema (1)", "Un Problema Pequeño (2)", "Un Problema Moderado (3)", "Un Problema Grave (4)", "Un Problema Muy Grave (5)"]);
  assert.match(DDAS_INSTR, /^Vivir con diabetes puede ser difícil\. En esta encuesta le preguntaremos sobre unas preocupaciones comunes por las que pasan las personas con diabetes\. Piense en el mes pasado, por favor indique en qué medida las siguientes frases fueron un problema para usted\./);
  assert.equal(DDAS_CREDITO, "T2-DDAS, Core, 12.27.2021 © Behavioral Diabetes Institute");
  assert.ok([DDAS, DDAS_PREG, RESP_DDAS, NIVEL_DDAS, PILOTO_HUELLAS].every(Object.isFrozen));
});

test("se califica como dice el BDI: promedio de 1 a 5, con 6 respuestas o más; menos de 2 poca, de 2 a 2.9 moderada, 3 o más alta", () => {
  assert.equal(puntajeDdas([1, 1, 1, 1, 1, 1, 1, 1]), 1);
  assert.equal(puntajeDdas([5, 5, 5, 5, 5, 5, 5, 5]), 5);
  assert.equal(puntajeDdas([2, 3, 2, 3, 2, 3, 2, 3]), 2.5);
  assert.equal(puntajeDdas([4, 4, 4, 4, 4, 4, 4, null]), 4, "con 7 se divide entre 7");
  assert.equal(puntajeDdas([null, 2, 2, 2, 2, 2, 2, null]), 2, "con 6 se divide entre 6");
  assert.equal(puntajeDdas([null, null, null, 2, 2, 2, 2, 2]), null, "con 5 no es confiable");
  for (const malo of [[0, 1, 1, 1, 1, 1, 1, 1], [6, 1, 1, 1, 1, 1, 1, 1], [1.5, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1], "11111111", null, [1, 1, 1, 1, 1, 1, 1, "1"]])
    assert.equal(puntajeDdas(malo), null, JSON.stringify(malo));
  assert.equal(nivelDdas(1.875), "bajo");
  assert.equal(nivelDdas(2), "moderado");
  assert.equal(nivelDdas(2.875), "moderado");
  assert.equal(nivelDdas(3), "alto");
  assert.equal(nivelDdas(null), null);
  assert.deepEqual({ ...NIVEL_DDAS }, { bajo: "poca o ninguna angustia", moderado: "angustia moderada", alto: "angustia alta" });
});

test("el número que se muestra con un decimal nunca contradice el nivel (con 6, 7 u 8 respuestas)", () => {
  const r = azar(2027);
  for (let i = 0; i < 20000; i++) {
    const resp = Array.from({ length: 8 }, () => r.entero(1, 5));
    const quita = r.entero(0, 2); for (let j = 0; j < quita; j++) resp[r.entero(0, 7)] = null;
    const p = puntajeDdas(resp); if (p === null) continue;
    const t = +p.toFixed(1), nv = nivelDdas(p);
    assert.equal(nv, t < 2 ? "bajo" : t < 3 ? "moderado" : "alto", `${resp} da ${p}`);
  }
});

test("solo se puede contestar con un código del piloto, en 2027, una vez por mes y 12 veces como máximo", () => {
  assert.equal(puedeDdas(null, [], "2027-03-10"), false, "sin código, nada");
  assert.equal(puedeDdas({ cod: "cualquiera" }, [], "2027-03-10"), false);
  assert.equal(puedeDdas(P, [], "2026-12-31"), false, "antes del piloto");
  assert.equal(puedeDdas(P, [], "2027-01-01"), true);
  assert.equal(puedeDdas(P, [], "2027-12-31"), true);
  assert.equal(puedeDdas(P, [], "2028-01-01"), false, "después del 31 de diciembre de 2027");
  assert.equal(puedeDdas(P, ["2027-03"], "2027-03-31"), false, "ya lo contestó este mes");
  assert.equal(puedeDdas(P, ["2027-03"], "2027-04-01"), true);
  const doce = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`);
  assert.equal(puedeDdas(P, doce.slice(0, 11), "2027-12-05"), true);
  assert.equal(puedeDdas(P, doce, "2027-12-05"), false);
  assert.equal(tocaDdas(P, [], "2027-05-10", "2027-05-12"), false, "«Ahora no» lo deja 3 días");
  assert.equal(tocaDdas(P, [], "2027-05-13", "2027-05-12"), true);
  assert.equal(tocaDdas(P, [], "2027-05-10", "2027-09-01"), true, "una fecha a más de 3 días no cuenta");
});

test("contestando cada vez que se puede durante todo 2027 (y antes y después), un teléfono llega a 12 y 50 teléfonos a 600", () => {
  let meses = [], veces = 0;
  for (let k = "2026-11-01"; k <= "2028-02-28"; k = diaAntes(k, -1)) if (puedeDdas(P, meses, k)) { meses = mesesDdas([...meses, k.slice(0, 7)]); veces++; }
  assert.equal(veces, DDAS.max);
  assert.equal(DDAS.max * PILOTO_HUELLAS.length, 600);
  assert.equal(new Set(PILOTO_HUELLAS).size, 50);
  assert.ok(PILOTO_HUELLAS.every(h => /^[0-9a-f]{20}$/.test(h)));
  assert.deepEqual(mesesDdas(["2027-02", "2027-01", "2027-02", "x", 7, "2027-1"]), ["2027-01", "2027-02"]);
});

test("el siguiente cuestionario es el primer día del mes que sigue, y no hay después de diciembre de 2027 ni del número 12", () => {
  assert.equal(proximaDdas([], "2026-12-14"), "2027-01-01");
  assert.equal(proximaDdas(["2027-03"], "2027-03-20"), "2027-04-01");
  assert.equal(proximaDdas(["2027-12"], "2027-12-02"), null);
  const once = Array.from({ length: 11 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`);
  assert.equal(proximaDdas(once, "2027-11-20"), "2027-12-01");
  assert.equal(proximaDdas([...once.slice(0, 10), "2027-11"].slice(0, 11).concat(["2027-12"]), "2027-11-20"), null, "con 12 ya no hay más");
});

test("los códigos se aceptan solo si su huella es de las 50, escritos como sea", async () => {
  assert.equal(normalizaCodigo(" ps-abcd-efgh "), "ABCDEFGH");
  assert.equal(normalizaCodigo("abcd efgh"), "ABCDEFGH");
  assert.equal(await codigoPiloto("PS-ABCD-EFGH"), null);
  assert.equal(await codigoPiloto(""), null);
  assert.equal(await codigoPiloto("<script>"), null);
  const r = azar(50);
  const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  for (let i = 0; i < 200; i++) assert.equal(await codigoPiloto(Array.from({ length: 8 }, () => A[r.entero(0, A.length - 1)]).join("")), null);
  assert.ok(esPiloto({ cod: "PS-ABCD-EFGH" }) && !esPiloto({ cod: "PS-ABC" }) && !esPiloto(null));
  if (process.env.PILOTO_CODIGOS) {
    const { codigos } = JSON.parse(readFileSync(process.env.PILOTO_CODIGOS, "utf8"));
    assert.equal(codigos.length, 50);
    for (const c of codigos) {
      assert.equal(await codigoPiloto(c), c);
      assert.equal(await codigoPiloto(c.toLowerCase().replace(/-/g, " ")), c);
    }
  }
});

test("lo guardado se limpia: un registro por día, con 8 respuestas válidas y 6 o más contestadas", () => {
  const ok = [2, 2, 2, 2, 2, 2, 2, 2];
  const l = limpiaDdas([{ k: "2027-02-03", r: ok }, { k: "2027-01-05", r: [3, 3, 3, 3, 3, 3, 3, 3] }, { k: "2027-02-03", r: [4, 4, 4, 4, 4, 4, 4, 4] }, { k: "x", r: ok }, { k: "2027-03-01", r: [1] }, null, "x"]);
  assert.deepEqual(l.map(x => x.k), ["2027-01-05", "2027-02-03"]);
  assert.equal(l[1].r[0], 4, "la última del día gana");
  assert.equal(ultimaDdas(l, "2027-01-31").k, "2027-01-05");
  assert.equal(ultimaDdas(l, "2027-02-03").k, "2027-02-03");
  assert.equal(ultimaDdas([{ k: "2027-09-01", r: ok }], "2027-02-01"), null, "una fecha de más adelante no cuenta");
});

test("los textos dan crédito al instituto, dicen que no es un diagnóstico y no culpan", () => {
  for (const [nombre, t] of [["Aprender", aprender], ["pantalla", pantalla], ["hoja", hoja]]) assert.ok(t.length > 300, `encontré ${nombre}`);
  assert.match(aprender, /T2-DDAS, Core, 12\.27\.2021 © Behavioral Diabetes Institute/);
  assert.match(aprender, /No es un diagnóstico/);
  assert.match(hoja, /\$\{DDAS_CREDITO\}/);
  assert.match(pantalla, /No es un diagnóstico/);
  assert.match(pantalla, /No es tu culpa/);
  assert.match(pantalla, /nv === "alto" \? LINEA_VIDA/, "con angustia alta muestra la Línea de la Vida");
  // Fuera de las preguntas originales, los textos de la app son de tú y sin marcar género.
  for (const [nombre, t] of [["Aprender", aprender.replace(/<ol class="fuentes">[\s\S]*?<\/ol>/, "")], ["pantalla", pantalla], ["hoja", hoja]]) {
    assert.doesNotMatch(t, /tienes depresión|estás deprimid|\b(cansad|preocupad|enferm|deprimid|agotad|diabétic)[oa]s?\b|\bcura\b|garantiza/i, nombre);
    assert.doesNotMatch(t.replace("${DDAS_INSTR}", ""), /\busted\b/i, nombre);
  }
  assert.match(pantalla, /if \(S\.modo !== "real" \|\| !pilotoActivo\(S\.piloto\)\) return "";/, "la demostración y quien no es del piloto no lo ven");
});

test("un código apagado desde el panel o de alguien que se salió ya no deja contestar", () => {
  assert.equal(puedeDdas({ ...P, estado: "apagado" }, [], "2027-03-10"), false);
  assert.equal(puedeDdas({ ...P, estado: "retirado" }, [], "2027-03-10"), false);
  assert.equal(pilotoActivo({ ...P, estado: "cualquiera" }), true);
});

test("solo se manda lo de 2027, con el permiso del piloto, una vez cada respuesta (y otra si se corrige)", () => {
  const ok = [2, 2, 2, 2, 2, 2, 2, null];
  const lista = [{ k: "2026-12-20", r: ok }, { k: "2027-01-05", r: ok }, { k: "2027-02-03", r: [3, 3, 3, 3, 3, 3, 3, 3] }];
  assert.deepEqual(porMandarDdas(lista, P), [], "sin el permiso, nada");
  const conP = { ...P, permiso: true, enviados: ["2027-01-05:2222222"] };
  assert.deepEqual(porMandarDdas(lista, conP).map(x => x.k), ["2027-02-03"]);
  assert.deepEqual(porMandarDdas([{ k: "2027-01-05", r: [4, 4, 4, 4, 4, 4, 4, 4] }], conP).map(x => x.k), ["2027-01-05"], "si lo corrige el mismo día, se manda otra vez");
  assert.deepEqual(porMandarDdas(lista, { ...conP, estado: "apagado" }), []);
});

test("el permiso del piloto es aparte, sin marcar, y se puede salir", () => {
  assert.match(pantalla, /<label class="casilla"><input type="checkbox" id="piloto-si">/);
  assert.doesNotMatch(pantalla, /id="piloto-si" checked/);
  assert.match(pantalla, /sin mi nombre/);
  assert.match(pantalla, /Salirme del piloto/);
  assert.match(pantalla, /registra\("Participar en el piloto 2027 y mandar mis respuestas del cuestionario", false/);
});
