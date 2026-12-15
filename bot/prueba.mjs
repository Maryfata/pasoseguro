// Pruebas del bot: node --test bot/prueba.mjs
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { interpreta, conversa, purga, horaDe, seAnota, respuestaWA, esGuardar } from "./nucleo.mjs";
import { config, firmaValida, cifra, descifra, abreAlmacen, crearServidor, cuerpoWA, horaLocal, igual, limitador, ipCorta, respaldoDiario } from "./servidor.mjs";
import { transcribe, bajaAudio, limpiaTranscripcion, urlDeMeta, esOgg } from "./voz.mjs";

const SECRETO = "secreto-de-prueba", ORIGEN = "https://app.pasoseguro.test";
const firma = cuerpo => "sha256=" + crypto.createHmac("sha256", SECRETO).update(cuerpo).digest("hex");
const mensaje = (from, body, id = crypto.randomUUID()) => JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id, from, type: "text", text: { body } }] } }] }] });

async function levanta(env = {}, extras = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ps-bot-"));
  const cfg = config({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_ID: "1", WHATSAPP_APP_SECRET: SECRETO, WHATSAPP_VERIFY_TOKEN: "verifica", CLAVE_DATOS: crypto.randomBytes(32).toString("base64"), ARCHIVO_DATOS: path.join(dir, "datos.enc"), APP_ORIGEN: ORIGEN, ...env });
  const almacen = await abreAlmacen(cfg.archivo, cfg.clave);
  const enviados = [];
  const srv = crearServidor(cfg, almacen, async (to, t) => { enviados.push([to, t]); }, extras);
  await new Promise(ok => srv.listen(0, ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const manda = async m => {
    const c = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: crypto.randomUUID(), ...m }] } }] }] });
    const r = await fetch(`${base}/webhook`, { method: "POST", headers: { "X-Hub-Signature-256": firma(c), "Content-Type": "application/json" }, body: c });
    await new Promise(ok => setTimeout(ok, 10));
    return r.status;
  };
  const escribe = async (from, body, id) => {
    const c = mensaje(from, body, id);
    const r = await fetch(`${base}/webhook`, { method: "POST", headers: { "X-Hub-Signature-256": firma(c), "Content-Type": "application/json" }, body: c });
    await new Promise(ok => setTimeout(ok, 10));
    return r.status;
  };
  return { cfg, almacen, enviados, srv, base, escribe, manda, cierra: () => new Promise(ok => srv.close(ok)) };
}
const activa = async (s, tel) => { for (const t of ["hola", "sí", "ACEPTO"]) await s.escribe(tel, t); };

test("entiende lo que escribe la gente", () => {
  assert.deepEqual(interpreta("Mi azúcar salió en 130 en ayunas"), { tipo: "glucosa", v: 130, m: "ayunas" });
  assert.deepEqual(interpreta("glucosa 180 después de comer"), { tipo: "glucosa", v: 180, m: "despues" });
  assert.equal(interpreta("glucosa 900").tipo, "raro");
  assert.deepEqual(interpreta("ya me tomé la pastilla"), { tipo: "toma" });
  assert.deepEqual(interpreta("no me he tomado la pastilla"), { tipo: "sin-toma" });
  assert.deepEqual(interpreta("presión 128/82"), { tipo: "presion", s: 128, d: 82 });
  assert.equal(interpreta("presión 82/128").tipo, "raro");
  assert.deepEqual(interpreta("caminé 5 minutos"), { tipo: "camina", min: 5 });
  assert.deepEqual(interpreta("Me siento mal"), { tipo: "mal" });
  assert.equal(interpreta("hola qué tal").tipo, "nada");
});

test("una hora no se anota como lectura y un número raro no se anota", () => {
  // Antes «a las 7:30 mi glucosa salió 130» anotaba 30 (una baja que no pasó).
  assert.deepEqual(interpreta("a las 7:30 mi glucosa salió 130"), { tipo: "glucosa", v: 130, m: "" });
  assert.deepEqual(interpreta("a las 10 mi glucosa salió 95"), { tipo: "glucosa", v: 95, m: "" });
  assert.deepEqual(interpreta("mi glucosa de las 10 de la mañana fue 95"), { tipo: "glucosa", v: 95, m: "" });
  assert.deepEqual(interpreta("hace 15 minutos mi glucosa salió 130"), { tipo: "glucosa", v: 130, m: "" });
  assert.deepEqual(interpreta("glucosa en ayunas 7.30 am 104"), { tipo: "glucosa", v: 104, m: "ayunas" });
  assert.deepEqual(interpreta("130 de glucosa"), { tipo: "glucosa", v: 130, m: "" });
  // «1,200» es mil doscientos, no 200: no se anota.
  assert.deepEqual(interpreta("glucosa 1,200"), { tipo: "raro", de: "glucosa", v: 1200, m: "" });
  assert.deepEqual(interpreta("glucosa 1200"), { tipo: "raro", de: "glucosa", v: 1200, m: "" });
  assert.deepEqual(interpreta("presion 300/90"), { tipo: "raro", de: "presion", s: 300, d: 90 });
  assert.deepEqual(interpreta("a las 10:30 presion 120/80"), { tipo: "presion", s: 120, d: 80 });
  for (const t of ["glucosa 900", "presion 82/128", "caminé 500 minutos"]) {
    const a = interpreta(t);
    assert.equal(seAnota(a), false, t);
    assert.match(respuestaWA(a), /^No lo anoté: .+\. Revíselo y escríbamelo otra vez\. Si así (lo marca su aparato|fue), escriba GUARDAR/, t);
  }
});

test("una lectura rara se avisa y, si la persona escribe GUARDAR en 10 minutos, se anota marcada como rara", () => {
  const u = { estado: "activo", registros: [] }, t0 = "2026-12-14T15:00:00.000Z", en = min => new Date(Date.parse(t0) + min * 60000).toISOString();
  for (const t of ["guardar", "GUARDAR", "Guárdala", "sí, guárdalo", "Si guardala asi."]) assert.ok(esGuardar(t), t);
  for (const t of ["no la guardes", "guardar recordatorios", "glucosa 130"]) assert.ok(!esGuardar(t), t);
  let r = conversa(u, "glucosa 1040", t0);
  assert.equal(r.registro, null);
  assert.equal(r.textos[0], "No lo anoté: 1040 mg/dL es más de lo que marcan los glucómetros (de 20 a 600). Revíselo y escríbamelo otra vez. Si así lo marca su aparato, escriba GUARDAR y lo anoto como lectura rara.");
  r = conversa(u, "Sí, guárdala", en(3));
  assert.deepEqual(r.registro, { cuando: t0, accion: { tipo: "raro", de: "glucosa", v: 1040, m: "" }, texto: "glucosa 1040", rara: true });
  assert.match(r.textos[0], /lectura rara/);
  // Solo una vez: otro GUARDAR ya no anota nada.
  r = conversa(u, "GUARDAR", en(4));
  assert.equal(r.registro, null);
  assert.match(r.textos[0], /No tengo ninguna lectura rara pendiente/);
  // Pasados 10 minutos ya no se guarda.
  conversa(u, "presion 300/20", en(5));
  assert.equal(conversa(u, "guardar", en(16)).registro, null);
  // Un número que no cabe en ningún aparato ni se ofrece guardar.
  assert.doesNotMatch(conversa(u, "glucosa 123456", en(20)).textos[0], /GUARDAR/);
  assert.equal(conversa(u, "guardar", en(21)).registro, null);
  // Si después escribe el número bien, la rara ya no espera.
  conversa(u, "glucosa 1040", en(30));
  assert.equal(conversa(u, "glucosa 104", en(31)).registro.accion.v, 104);
  assert.equal(conversa(u, "guardar", en(32)).registro, null);
  // Una caminata muy larga también se puede confirmar.
  conversa(u, "caminé 300 minutos", en(35));
  assert.deepEqual(conversa(u, "guardar", en(36)).registro.accion, { tipo: "raro", de: "camina", min: 300 });
  // La limpieza quita una rara que nadie confirmó.
  conversa(u, "glucosa 5", en(40));
  assert.ok(u.rara);
  purga({ usuarios: { "5213340000001": u }, codigos: {}, vistos: [] }, new Date(Date.parse(t0) + 60 * 60000));
  assert.equal(u.rara, undefined);
});

test("los minutos de una caminata salen de lo que dice la persona, sin inventarlos", () => {
  assert.deepEqual(interpreta("caminé media hora"), { tipo: "camina", min: 30 });
  assert.deepEqual(interpreta("caminé una hora"), { tipo: "camina", min: 60 });
  assert.deepEqual(interpreta("caminé 2 horas"), { tipo: "camina", min: 120 }, "antes eran 2 minutos");
  assert.deepEqual(interpreta("caminé hora y media"), { tipo: "camina", min: 90 });
  assert.deepEqual(interpreta("camine 1.5 horas"), { tipo: "camina", min: 90 });
  assert.deepEqual(interpreta("caminé a las 7:30 20 minutos"), { tipo: "camina", min: 20 }, "antes eran 7 minutos");
  assert.deepEqual(interpreta("camine 20"), { tipo: "camina", min: 20 });
  // Sin tiempo no se inventa: antes «ya caminé» anotaba 10 minutos y «caminé 500 minutos» anotaba 240.
  for (const t of ["ya caminé", "caminé 3 km", "camine 5000 pasos"]) assert.deepEqual(interpreta(t), { tipo: "camina-cuanto" }, t);
  assert.deepEqual(interpreta("caminé 500 minutos"), { tipo: "raro", de: "camina", min: 500 });
  assert.deepEqual(interpreta("no caminé hoy"), { tipo: "sin-camina" });
  for (const t of ["ya caminé", "no caminé hoy"]) assert.equal(seAnota(interpreta(t)), false, t);
});

test("la firma de Meta se revisa", () => {
  const c = Buffer.from('{"a":1}');
  assert.equal(firmaValida(c, firma(c), SECRETO), true);
  assert.equal(firmaValida(c, firma(Buffer.from('{"a":2}')), SECRETO), false);
  assert.equal(firmaValida(c, undefined, SECRETO), false);
  assert.equal(firmaValida(c, "sha256=corta", SECRETO), false);
});

test("sin permiso no se guarda nada; con ACEPTO sí", () => {
  const u = { estado: "nuevo", registros: [], consent: [] }, t = "2026-12-02T10:00:00.000Z";
  assert.match(conversa(u, "glucosa 130", t).textos[0], /18 años/);
  assert.equal(conversa(u, "glucosa 130", t).registro, null);
  assert.match(conversa(u, "sí", t).textos[0], /ACEPTO/);
  assert.equal(conversa(u, "glucosa 130", t).registro, null);
  conversa(u, "ACEPTO", t);
  assert.equal(u.estado, "activo");
  assert.deepEqual(u.consent.map(c => [c.que, c.si, c.cuando]), [["Datos de salud por WhatsApp", true, t]]);
  const r = conversa(u, "glucosa 130", t);
  assert.equal(r.registro.accion.v, 130);
  assert.match(r.textos[0], /130 mg\/dL/);
});

test("menores: el permiso no puede venir de su propio WhatsApp", () => {
  const u = { estado: "nuevo", registros: [], consent: [] }, t = "2026-12-02T10:00:00.000Z";
  conversa(u, "hola", t);
  const r = conversa(u, "no", t).textos[0];
  assert.match(u.codigoTutor, /^\d{6}$/);
  assert.ok(r.includes(`PERMISO ${u.codigoTutor}`));
  assert.match(conversa(u, `PERMISO ${u.codigoTutor} Ana López Ruiz`, t).textos[0], /no desde este/);
  assert.match(conversa(u, "ACEPTO", t).textos[0], /PERMISO/);
  assert.equal(u.estado, "tutor");
  assert.equal(u.consent.length, 0);
});

test("baja, alta y borrar", () => {
  const u = { estado: "activo", registros: [], consent: [] }, t = "2026-12-02T10:00:00.000Z";
  assert.match(conversa(u, "BAJA", t).textos[0], /ALTA/);
  assert.equal(conversa(u, "glucosa 120", t).registro, null);
  conversa(u, "alta", t);
  assert.equal(u.baja, false);
  assert.equal(conversa(u, "borrar", t).borrar, false);
  assert.equal(conversa(u, "BORRAR TODO", t).borrar, true);
  assert.equal(conversa({ estado: "permiso", consent: [] }, "no acepto", t).borrar, true);
});

test("el archivo va cifrado y no abre si lo cambian", () => {
  const clave = crypto.randomBytes(32), b = cifra({ texto: "glucosa 130" }, clave);
  assert.equal(b.includes(Buffer.from("glucosa")), false);
  assert.deepEqual(descifra(b, clave), { texto: "glucosa 130" });
  b[b.length - 1] ^= 1;
  assert.throws(() => descifra(b, clave));
  assert.throws(() => descifra(cifra({}, clave), crypto.randomBytes(32)));
});

test("los datos viejos se borran solos", () => {
  const ahora = new Date("2026-12-02T10:00:00Z");
  const db = { usuarios: {
    "521": { estado: "activo", creado: "2023-01-01T00:00:00Z", registros: [{ n: 1, cuando: "2024-06-01T00:00:00Z" }, { n: 2, cuando: "2026-11-30T00:00:00Z" }] },
    "522": { estado: "edad", creado: "2026-10-01T00:00:00Z", registros: [] },
  }, codigos: { "123456": { vence: "2026-12-02T09:00:00Z" } }, vistos: [] };
  purga(db, ahora, 24);
  assert.deepEqual(db.usuarios["521"].registros.map(r => r.n), [2]);
  assert.equal(db.usuarios["522"], undefined);
  assert.deepEqual(db.codigos, {});
});

test("servidor: verificación, firma, plática, duplicados, enlace con la app y borrar", async () => {
  const s = await levanta();
  try {
    assert.equal(await (await fetch(`${s.base}/webhook?hub.mode=subscribe&hub.verify_token=verifica&hub.challenge=42`)).text(), "42");
    assert.equal((await fetch(`${s.base}/webhook?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=42`)).status, 403);
    const c = mensaje("5213300000000", "hola");
    assert.equal((await fetch(`${s.base}/webhook`, { method: "POST", headers: { "X-Hub-Signature-256": "sha256=00" }, body: c })).status, 401);

    // Alguien que no usa la app: plática completa por WhatsApp
    for (const t of ["hola", "sí", "ACEPTO"]) assert.equal(await s.escribe("5213300000000", t), 200);
    await s.escribe("5213300000000", "glucosa 130", "dup-1");
    await s.escribe("5213300000000", "glucosa 130", "dup-1");
    assert.equal(s.almacen.db.usuarios["5213300000000"].registros.length, 1);
    assert.match(s.enviados.at(-1)[1], /130 mg\/dL/);
    const enDisco = await fs.readFile(s.cfg.archivo);
    assert.equal(enDisco.includes(Buffer.from("5213300000000")), false);

    // Desde la app: pide código, la persona lo manda por WhatsApp y la app jala el avance
    assert.equal((await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: "https://otro.sitio", "Content-Type": "application/json" }, body: '{"permiso":true}' })).status, 403);
    const v = await (await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify({ permiso: true, quien: "Juana Pérez" }) })).json();
    assert.match(v.codigo, /^\d{6}$/);
    const auth = { headers: { Authorization: `Bearer ${v.token}`, Origin: ORIGEN } };
    assert.equal((await (await fetch(`${s.base}/api/avance`, auth)).json()).vinculado, false);
    await s.escribe("5213311111111", `VINCULAR ${v.codigo}`);
    assert.match(s.enviados.at(-1)[1], /conectado/);
    await s.escribe("5213311111111", "caminé 25 minutos");
    const r = await fetch(`${s.base}/api/avance?desde=0`, auth);
    assert.equal(r.headers.get("access-control-allow-origin"), ORIGEN);
    const av = await r.json();
    assert.deepEqual(av.registros.map(x => x.accion), [{ tipo: "camina", min: 25 }]);
    assert.equal((await (await fetch(`${s.base}/api/avance?desde=${av.cursor}`, auth)).json()).registros.length, 0);
    assert.equal((await fetch(`${s.base}/api/avance`, { headers: { Authorization: "Bearer " + "0".repeat(64) } })).status, 401);
    assert.equal((await (await fetch(`${s.base}/api/mis-datos`, auth)).json()).consent[0].quien, "Juana Pérez");

    // Un código equivocado cinco veces bloquea una hora
    for (let i = 0; i < 5; i++) await s.escribe("5213322222222", "VINCULAR 000000");
    assert.ok(s.almacen.db.intentos["5213322222222"].hasta);

    // Menor: el permiso llega desde el WhatsApp del tutor; el tutor no queda registrado y puede borrar
    await s.escribe("5213344444444", "hola"); await s.escribe("5213344444444", "no");
    const menor = s.almacen.db.usuarios["5213344444444"], cod = menor.codigoTutor;
    await s.escribe("5213344444444", `PERMISO ${cod} Ana López Ruiz`);
    assert.equal(menor.estado, "tutor");
    await s.escribe("5213355555555", `PERMISO ${cod} Ana López Ruiz`);
    assert.equal(menor.estado, "permiso");
    assert.equal(s.almacen.db.usuarios["5213355555555"], undefined);
    assert.match(menor.consent.at(-1).quien, /^Ana López Ruiz \(WhatsApp …5555\)$/);
    assert.ok(s.enviados.some(([to, t]) => to === "5213344444444" && /ya dio su permiso/.test(t)));
    await s.escribe("5213344444444", "ACEPTO");
    assert.equal(menor.estado, "activo");
    assert.equal(menor.consent.at(-1).quien, "titular, con permiso de Ana López Ruiz");
    await s.escribe("5213366666666", `BORRAR ${cod}`);
    assert.ok(s.almacen.db.usuarios["5213344444444"], "solo el tutor que dio el permiso puede borrar");
    await s.escribe("5213355555555", `BORRAR ${cod}`);
    assert.equal(s.almacen.db.usuarios["5213344444444"], undefined);

    assert.equal((await fetch(`${s.base}/api/cuenta`, { method: "DELETE", ...auth })).status, 204);
    assert.equal(s.almacen.db.usuarios["5213311111111"], undefined);

    // Reabrir el archivo con la misma clave regresa lo guardado
    await s.almacen.guarda();
    const otra = await abreAlmacen(s.cfg.archivo, s.cfg.clave);
    assert.equal(otra.db.usuarios["5213300000000"].registros.length, 1);
    await assert.rejects(abreAlmacen(s.cfg.archivo, crypto.randomBytes(32)));
  } finally { await s.cierra(); }
});

test("entiende lo que se dice en voz o al contestar un recordatorio", () => {
  assert.deepEqual(interpreta("Ya me la tomé."), { tipo: "toma" });
  assert.deepEqual(interpreta("ya me tomé la metformina"), { tipo: "toma" });
  assert.deepEqual(interpreta("No me la he tomado"), { tipo: "sin-toma" });
  assert.deepEqual(interpreta("Mi azúcar salió en 130."), { tipo: "glucosa", v: 130, m: "" });
  for (const [t, h] of [["8", "08:00"], ["8:30", "08:30"], ["8 pm", "20:00"], ["8 p. m.", "20:00"], ["las ocho de la noche", "20:00"], ["siete y media", "07:30"], ["12 am", "00:00"], ["25:00", null], ["mañana", null]]) assert.equal(horaDe(t), h, t);
});

test("recordatorios por WhatsApp: se piden, se ven y se quitan", () => {
  const u = { estado: "activo", registros: [], consent: [] }, t = "2026-12-06T10:00:00.000Z";
  assert.match(conversa(u, "RECORDAR 8 pm", t).textos[0], /8:00 de la noche/);
  assert.deepEqual(u.recordatorios.map(r => [r.hora, r.texto]), [["20:00", "su pastilla de las 8:00 de la noche"]]);
  assert.deepEqual(u.consent.map(c => [c.que, c.si]), [["Recordatorios de pastillas por WhatsApp", true]]);
  assert.match(conversa(u, "recordar 20:00", t).textos[0], /Ya le recuerdo/);
  assert.match(conversa(u, "recordar a las mil", t).textos[0], /No entendí la hora/);
  assert.match(conversa(u, "mis recordatorios", t).textos[0], /8:00 de la noche/);
  conversa(u, "QUITAR RECORDATORIOS", t);
  assert.deepEqual(u.recordatorios, []);
  assert.deepEqual(u.consent.at(-1).si, false);
  assert.match(conversa({ estado: "nuevo", registros: [], consent: [] }, "recordar 8", t).textos[0], /18 años/, "antes del permiso no se agenda nada");
});

test("mensajes para Meta: texto, botones y plantilla", () => {
  assert.deepEqual(cuerpoWA("52", "hola").text, { body: "hola" });
  const b = cuerpoWA("52", { tipo: "botones", texto: "¿Ya?", botones: [{ id: "toma:m1:2026-12-06", titulo: "Ya me la tomé" }, { id: "luego:m1:2026-12-06", titulo: "Más tarde" }] });
  assert.equal(b.type, "interactive");
  assert.deepEqual(b.interactive.action.buttons[0], { type: "reply", reply: { id: "toma:m1:2026-12-06", title: "Ya me la tomé" } });
  const p = cuerpoWA("52", { tipo: "plantilla", nombre: "recordatorio_pastilla", idioma: "es_MX", parametros: ["su pastilla de las 8:00 de la mañana"], payloads: ["toma:m1:2026-12-06", "luego:m1:2026-12-06"] });
  assert.equal(p.template.name, "recordatorio_pastilla");
  assert.deepEqual(p.template.components[0].parameters, [{ type: "text", text: "su pastilla de las 8:00 de la mañana" }]);
  assert.deepEqual(p.template.components[2], { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: "luego:m1:2026-12-06" }] });
  assert.deepEqual(horaLocal(new Date("2026-12-06T14:05:00Z"), "America/Mexico_City"), { fecha: "2026-12-06", min: 8 * 60 + 5 });
});

test("notas de voz: solo con permiso, se anotan y nunca borran nada", async () => {
  const oidos = [];
  const s = await levanta({}, { transcribir: async id => { oidos.push(id); return { "1": "Ya me tomé la metformina.", "2": "", "3": "Borrar todo." }[id] ?? ""; } });
  try {
    await s.manda({ from: "5213377777777", type: "audio", audio: { id: "1", mime_type: "audio/ogg; codecs=opus", voice: true } });
    assert.match(s.enviados.at(-1)[1], /primero necesito su permiso/);
    assert.deepEqual(oidos, [], "antes del permiso no se escucha");
    await activa(s, "5213377777777");
    await s.manda({ from: "5213377777777", type: "audio", audio: { id: "1", voice: true } });
    await s.srv.escuchando();
    const u = s.almacen.db.usuarios["5213377777777"];
    assert.deepEqual(u.registros.at(-1).accion, { tipo: "toma" });
    assert.equal(u.registros.at(-1).voz, true);
    assert.match(s.enviados.at(-1)[1], /^Escuché: «Ya me tomé la metformina\.»/);
    await s.manda({ from: "5213377777777", type: "audio", audio: { id: "2", voice: true } });
    await s.srv.escuchando();
    assert.match(s.enviados.at(-1)[1], /No alcancé a escuchar/);
    await s.manda({ from: "5213377777777", type: "audio", audio: { id: "3", voice: true } });
    await s.srv.escuchando();
    assert.ok(s.almacen.db.usuarios["5213377777777"], "decir BORRAR TODO por voz no borra");
    await s.manda({ from: "5213377777777", type: "image", image: { id: "9" } });
    assert.match(s.enviados.at(-1)[1], /texto y notas de voz/);
  } finally { await s.cierra(); }
  const sin = await levanta();
  try {
    await activa(sin, "5213388888888");
    await sin.manda({ from: "5213388888888", type: "audio", audio: { id: "1" } });
    assert.match(sin.enviados.at(-1)[1], /no puedo escuchar notas de voz/);
  } finally { await sin.cierra(); }
});

test("recordatorios desde la app: botones dentro de las 24 horas, plantilla fuera, y Ya me la tomé", async () => {
  let ahora = new Date("2026-12-06T13:00:00Z");
  const s = await levanta({ PLANTILLA_RECORDATORIO: "recordatorio_pastilla" }, { reloj: () => ahora });
  try {
    const v = await (await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify({ permiso: true, quien: "Juana Pérez" }) })).json();
    const put = body => fetch(`${s.base}/api/recordatorios`, { method: "PUT", headers: { Authorization: `Bearer ${v.token}`, Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal((await put({ permiso: true, recordatorios: [{ id: "m1", hora: "08:00", texto: "su pastilla de las 8:00 de la mañana" }] })).status, 409, "sin WhatsApp conectado no hay a quién mandarle");
    await s.escribe("5213399999999", `VINCULAR ${v.codigo}`);
    assert.equal((await put({ recordatorios: [{ id: "m1", hora: "08:00", texto: "x" }] })).status, 400, "sin permiso no");
    assert.equal((await put({ permiso: true, recordatorios: [{ id: "m1", hora: "8 am", texto: "x" }] })).status, 400, "hora rara no");
    const r = await put({ permiso: true, quien: "Juana Pérez", recordatorios: [{ id: "m1", hora: "08:00", texto: "su Metformina, con el desayuno." }] });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("access-control-allow-origin"), ORIGEN);
    const u = s.almacen.db.usuarios["5213399999999"];
    assert.deepEqual(u.recordatorios.map(x => [x.id, x.hora, x.texto]), [["m1", "08:00", "su Metformina, con el desayuno"]]);
    assert.equal(u.consent.at(-1).que, "Recordatorios de pastillas por WhatsApp");

    // 8:00 en Guadalajara = 14:00 UTC. Acaba de escribir: va con botones.
    u.ultimo = "2026-12-06T13:00:00.000Z";
    const ocho = new Date("2026-12-06T14:00:30Z");
    await s.srv.recordatorios(new Date("2026-12-06T13:59:00Z"));
    assert.equal(s.enviados.filter(([, m]) => typeof m === "object").length, 0, "antes de la hora no");
    await s.srv.recordatorios(ocho);
    const [to, msg] = s.enviados.at(-1);
    assert.equal(to, "5213399999999");
    assert.equal(msg.tipo, "botones");
    assert.match(msg.texto, /Es hora de su Metformina, con el desayuno\. ¿Ya se la tomó\?/);
    const n = s.enviados.length;
    await s.srv.recordatorios(new Date("2026-12-06T14:05:00Z"));
    assert.equal(s.enviados.length, n, "una vez al día");

    // Más tarde: a los 30 minutos pregunta otra vez
    ahora = new Date("2026-12-06T14:01:00Z");
    await s.manda({ from: "5213399999999", type: "interactive", interactive: { type: "button_reply", button_reply: { id: msg.botones[1].id, title: "Más tarde" } } });
    assert.match(s.enviados.at(-1)[1], /30 minutos/);
    await s.srv.recordatorios(new Date("2026-12-06T14:20:00Z"));
    assert.match(s.enviados.at(-1)[1], /30 minutos/, "todavía no");
    await s.srv.recordatorios(new Date("2026-12-06T14:31:30Z"));
    assert.match(s.enviados.at(-1)[1].texto, /^Le vuelvo a preguntar/);
    ahora = new Date("2026-12-06T14:40:00Z");

    // Ya me la tomé: queda anotada con el id de la medicina y la app la jala
    await s.manda({ from: "5213399999999", type: "interactive", interactive: { type: "button_reply", button_reply: { id: msg.botones[0].id, title: "Ya me la tomé" } } });
    assert.match(s.enviados.at(-1)[1], /Anoté su Metformina/);
    const av = await (await fetch(`${s.base}/api/avance?desde=0`, { headers: { Authorization: `Bearer ${v.token}`, Origin: ORIGEN } })).json();
    assert.deepEqual(av.registros.map(x => [x.accion.tipo, x.med, interpreta(x.texto).tipo]), [["toma", "m1", "toma"]]);
    await s.manda({ from: "5213399999999", type: "interactive", interactive: { type: "button_reply", button_reply: { id: msg.botones[0].id, title: "Ya me la tomé" } } });
    assert.match(s.enviados.at(-1)[1], /Ya la tenía anotada/);
    await s.manda({ from: "5213399999999", type: "button", button: { payload: "toma:m1:2026-11-01", text: "Ya me la tomé" } });
    assert.match(s.enviados.at(-1)[1], /ya pasó/);

    // Al día siguiente, sin mensajes en 24 horas: plantilla aprobada
    u.ultimo = "2026-12-05T10:00:00.000Z"; ahora = new Date("2026-12-07T14:00:00Z");
    await s.srv.recordatorios(new Date("2026-12-07T14:00:00Z"));
    const p = s.enviados.at(-1)[1];
    assert.equal(p.tipo, "plantilla");
    assert.deepEqual(p.parametros, ["su Metformina, con el desayuno"]);
    assert.deepEqual(p.payloads, ["toma:m1:2026-12-07", "luego:m1:2026-12-07"]);

    // BAJA apaga todo; una lista vacía desde la app apaga los recordatorios y queda en el historial
    ahora = new Date("2026-12-07T15:00:00Z");
    await s.escribe("5213399999999", "BAJA");
    const antes = s.enviados.length;
    await s.srv.recordatorios(new Date("2026-12-08T14:00:00Z"));
    assert.equal(s.enviados.length, antes);
    assert.equal((await put({ recordatorios: [] })).status, 200);
    assert.deepEqual(u.recordatorios, []);
    assert.equal(u.consent.at(-1).si, false);
  } finally { await s.cierra(); }
});

test("la app junta las pastillas de la misma hora en un solo recordatorio", async () => {
  let ahora = new Date("2026-12-06T13:00:00Z");
  const s = await levanta({}, { reloj: () => ahora });
  try {
    const v = await (await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify({ permiso: true, quien: "Juana Pérez" }) })).json();
    await s.escribe("5213399999998", `VINCULAR ${v.codigo}`);
    const r = await fetch(`${s.base}/api/recordatorios`, { method: "PUT", headers: { Authorization: `Bearer ${v.token}`, Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify({ permiso: true, quien: "Juana Pérez", recordatorios: [{ id: "h0800", hora: "08:00", texto: "sus 2 pastillas de las 8:00 de la mañana" }] }) });
    assert.equal(r.status, 200);
    const u = s.almacen.db.usuarios["5213399999998"];
    u.ultimo = "2026-12-06T13:00:00.000Z";
    await s.srv.recordatorios(new Date("2026-12-06T14:00:30Z"));
    const msg = s.enviados.at(-1)[1];
    assert.equal(msg.texto, "Es hora de sus 2 pastillas de las 8:00 de la mañana. ¿Ya se las tomó?");
    assert.deepEqual(msg.botones.map(b => b.titulo), ["Ya me las tomé", "Más tarde"]);
    ahora = new Date("2026-12-06T14:03:00Z");
    await s.manda({ from: "5213399999998", type: "interactive", interactive: { type: "button_reply", button_reply: { id: msg.botones[0].id, title: "Ya me las tomé" } } });
    assert.match(s.enviados.at(-1)[1], /Anoté sus 2 pastillas de las 8:00 de la mañana/);
    const av = await (await fetch(`${s.base}/api/avance?desde=0`, { headers: { Authorization: `Bearer ${v.token}`, Origin: ORIGEN } })).json();
    assert.deepEqual(av.registros.map(x => [x.med, x.texto, interpreta(x.texto).tipo]), [["h0800", "Ya me tomé las pastillas: 2 pastillas de las 8:00 de la mañana", "toma"]]);
    await s.manda({ from: "5213399999998", type: "interactive", interactive: { type: "button_reply", button_reply: { id: msg.botones[0].id, title: "Ya me las tomé" } } });
    assert.match(s.enviados.at(-1)[1], /Ya las tenía anotadas/);
  } finally { await s.cierra(); }
});

test("sin plantilla y con la conversación cerrada, no manda nada", async () => {
  const s = await levanta();
  try {
    await activa(s, "5213300000001");
    await s.escribe("5213300000001", "recordar 8");
    const u = s.almacen.db.usuarios["5213300000001"];
    u.ultimo = "2026-12-01T10:00:00.000Z";
    const antes = s.enviados.length;
    await s.srv.recordatorios(new Date("2026-12-06T14:01:00Z"));
    assert.equal(s.enviados.length, antes);
    assert.equal(u.sinVentana, 1);
  } finally { await s.cierra(); }
});

test("voz: ffmpeg convierte, whisper escucha y el audio se borra", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ps-voz-prueba-"));
  try {
    const ogg = path.join(dir, "nota.ogg");
    await new Promise((ok, mal) => execFile("ffmpeg", ["-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:a", "libopus", ogg], e => (e ? mal(e) : ok())));
    // whisper-cli de mentira: revisa que le llegue un wav de 16 kHz y contesta como el de verdad
    const falso = path.join(dir, "whisper-cli");
    await fs.writeFile(falso, '#!/bin/sh\nwhile [ "$1" ]; do [ "$1" = "-f" ] && f="$2"; shift; done\nhead -c 4 "$f" | grep -q RIFF || exit 3\necho " Ya me tomé la metformina."\n', { mode: 0o755 });
    const tmp = path.join(dir, "tmp"); await fs.mkdir(tmp);
    const cfg = { ffmpeg: "ffmpeg", whisper: falso, modelo: "modelo.bin", hilos: 1, audioMaxSeg: 60, tmp };
    assert.equal(await transcribe(cfg, await fs.readFile(ogg)), "Ya me tomé la metformina.");
    assert.deepEqual(await fs.readdir(tmp), [], "no queda ningún audio");
    await assert.rejects(transcribe(cfg, Buffer.from("no es audio")));
    assert.deepEqual(await fs.readdir(tmp), [], "tampoco si falla");
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
  assert.equal(limpiaTranscripcion(" [BLANK_AUDIO]"), "");
  assert.equal(limpiaTranscripcion("Subtítulos realizados por la comunidad de Amara.org"), "");
  assert.equal(limpiaTranscripcion(" Glucosa 130 (música)"), "Glucosa 130");
  await assert.rejects(bajaAudio({ graph: "https://graph.invalid", version: "v27.0", token: "t", audioMaxBytes: 1e6 }, "../../me"), /id de audio raro/);
});

test("seguridad: escucha solo en la propia máquina, compara secretos en tiempo constante y pone cabeceras", async () => {
  const base = { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_ID: "1", WHATSAPP_APP_SECRET: SECRETO, WHATSAPP_VERIFY_TOKEN: "verifica", CLAVE_DATOS: crypto.randomBytes(32).toString("base64") };
  assert.equal(config(base).host, "127.0.0.1");
  assert.equal(config({ ...base, HOST: "0.0.0.0" }).host, "0.0.0.0");
  assert.equal(igual("abc", "abc"), true);
  assert.equal(igual("abc", "abd"), false);
  assert.equal(igual("abc", "abcd"), false);
  const s = await levanta();
  try {
    const r = await fetch(`${s.base}/salud`);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("referrer-policy"), "no-referrer");
    assert.match(r.headers.get("content-security-policy"), /default-src 'none'; frame-ancestors 'none'/);
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(s.srv.requestTimeout, 20_000);
    const v = await fetch(`${s.base}/webhook?hub.mode=subscribe&hub.verify_token=verifica&hub.challenge=123`);
    assert.equal(v.status, 200); assert.equal(await v.text(), "123"); assert.equal(v.headers.get("x-content-type-options"), "nosniff");
  } finally { await s.cierra(); }
});

test("seguridad: límites de peticiones y de códigos para conectar la app", async () => {
  const pide = (s, ip) => fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json", "X-Forwarded-For": ip }, body: JSON.stringify({ permiso: true }) });
  // Nunca hay más de MAX_CODIGOS vigentes.
  let s = await levanta({ MAX_CODIGOS: "3" });
  try {
    for (const ip of ["10.0.0.1", "10.0.0.2", "10.0.0.3"]) assert.equal((await pide(s, ip)).status, 201);
    const lleno = await pide(s, "10.0.0.4");
    assert.equal(lleno.status, 503); assert.equal(lleno.headers.get("retry-after"), "60");
    assert.equal(lleno.headers.get("access-control-allow-origin"), ORIGEN, "la app puede leer el aviso");
  } finally { await s.cierra(); }
  s = await levanta();
  try {
    // Cada IP pide 5 códigos cada 10 minutos; otra IP sigue normal.
    for (let i = 0; i < 5; i++) assert.equal((await pide(s, "10.0.1.1")).status, 201);
    const r = await pide(s, "10.0.1.1");
    assert.equal(r.status, 429); assert.ok(+r.headers.get("retry-after") > 0);
    assert.equal((await pide(s, "10.0.1.2")).status, 201);
    // Sin proxy de confianza, X-Forwarded-For no cuenta: la IP es la de la conexión.
    // Tokens equivocados: a los 20 la IP espera 15 minutos, aunque luego mande uno bueno.
    const malo = ip => fetch(`${s.base}/api/avance`, { headers: { Authorization: "Bearer " + "0".repeat(64), "X-Forwarded-For": ip } });
    for (let i = 0; i < 21; i++) assert.equal((await malo("10.0.2.1")).status, 401);
    assert.equal((await malo("10.0.2.1")).status, 429);
    assert.equal((await fetch(`${s.base}/salud`, { headers: { "X-Forwarded-For": "10.0.2.1" } })).status, 429);
    assert.equal((await malo("10.0.2.2")).status, 401, "otra IP no paga por la primera");
    // Firmas falsas en el webhook: a las 30 se bloquea esa IP.
    const falsa = ip => fetch(`${s.base}/webhook`, { method: "POST", headers: { "X-Hub-Signature-256": "sha256=" + "0".repeat(64), "X-Forwarded-For": ip }, body: "{}" });
    for (let i = 0; i < 31; i++) assert.equal((await falsa("10.0.3.1")).status, 401);
    assert.equal((await falsa("10.0.3.1")).status, 429);
    assert.equal(await s.escribe("5213300000099", "hola"), 200, "Meta, desde su IP, sigue entrando");
    // Muchas peticiones buenas a la API desde una IP: más de 120 por minuto esperan.
    const { token } = await (await pide(s, "10.0.4.1")).json();
    const estados = [];
    for (let i = 0; i < 121; i++) estados.push((await fetch(`${s.base}/api/avance`, { headers: { Authorization: `Bearer ${token}`, "X-Forwarded-For": "10.0.4.1" } })).status);
    assert.deepEqual([...new Set(estados.slice(0, 119))], [200]);
    assert.deepEqual(estados.slice(119), [429, 429]);
  } finally { await s.cierra(); }
  // Sin confiar en el proxy, la cabecera no sirve para esquivar el límite.
  s = await levanta({ CONFIAR_PROXY: "0" });
  try {
    for (let i = 0; i < 5; i++) assert.equal((await pide(s, `10.1.0.${i}`)).status, 201);
    assert.equal((await pide(s, "10.1.0.99")).status, 429);
  } finally { await s.cierra(); }
});

test("seguridad: el limitador cuenta por ventana y bloquea", () => {
  let t = 0; const l = limitador(() => t);
  assert.equal(l.permite("a", 2, 1000), true); assert.equal(l.permite("a", 2, 1000), true); assert.equal(l.permite("a", 2, 1000), false);
  t = 1001; assert.equal(l.permite("a", 2, 1000), true, "se reinicia al pasar la ventana");
  assert.equal(l.permite("b", 1, 1000, 5000), true); assert.equal(l.permite("b", 1, 1000, 5000), false);
  t = 2500; assert.equal(l.bloqueado("b"), true); assert.equal(l.permite("b", 1, 1000, 5000), false);
  t = 7000; assert.equal(l.bloqueado("b"), false); assert.equal(l.permite("b", 1, 1000, 5000), true);
});

// ---- Auditoría Zero Trust (dic 2026): lo que llega de la app o de la red no se cree a ciegas ----
const pideCodigo = async (s, cuerpo) => (await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) })).json();
const conAuth = token => ({ headers: { Authorization: `Bearer ${token}`, Origin: ORIGEN } });

test("zero trust: un menor que conecta desde la app necesita el permiso del tutor por WhatsApp", async () => {
  const s = await levanta();
  try {
    const v = await pideCodigo(s, { permiso: true, quien: "Beto", menor: true });
    await s.escribe("5213310000001", `VINCULAR ${v.codigo}`);
    const u = s.almacen.db.usuarios["5213310000001"];
    assert.equal(u.estado, "tutor", "la casilla de la app no basta");
    assert.match(s.enviados.at(-1)[1], /PERMISO \d{6}/);
    await s.escribe("5213310000001", "glucosa 130");
    assert.equal(u.registros.length, 0, "sin permiso del tutor no se guarda nada");
    const mis = await (await fetch(`${s.base}/api/mis-datos`, conAuth(v.token))).json();
    assert.equal(mis.codigoTutor, undefined, "la API no entrega el código del tutor");
    await s.escribe("5213310000002", `PERMISO ${u.codigoTutor} Ana López Ruiz`);
    assert.equal(u.estado, "permiso");
    await s.escribe("5213310000001", "ACEPTO");
    assert.equal(u.estado, "activo");
    const mis2 = await (await fetch(`${s.base}/api/mis-datos`, conAuth(v.token))).json();
    assert.equal(mis2.tutorTel, "…0002", "del tutor solo van los últimos 4 dígitos");
    assert.equal(mis2.tokenHash, undefined);
    // Quien dijo por WhatsApp que es menor no se vuelve adulto con la app.
    await s.escribe("5213310000003", "hola"); await s.escribe("5213310000003", "no");
    const v2 = await pideCodigo(s, { permiso: true, menor: false });
    await s.escribe("5213310000003", `VINCULAR ${v2.codigo}`);
    assert.equal(s.almacen.db.usuarios["5213310000003"].estado, "tutor");
  } finally { await s.cierra(); }
});

test("zero trust: lo que firma la app se limpia y la versión del aviso tiene forma de fecha", async () => {
  const s = await levanta();
  try {
    assert.equal((await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN }, body: "[1]" })).status, 400);
    const v = await pideCodigo(s, { permiso: true, quien: "<img src=x onerror=alert(1)>\u0000Ana", version: "'; DROP TABLE--", menor: "true", isAdmin: true, role: "admin" });
    const c = s.almacen.db.codigos[v.codigo];
    assert.equal(c.consent[0].quien, "img src=x onerror=alert(1)Ana");
    assert.match(c.consent[0].version, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(c.menor, false, "solo true cuenta");
    assert.deepEqual(Object.keys(c).sort(), ["consent", "menor", "tokenHash", "vence"], "campos de más (role, isAdmin) se ignoran");
  } finally { await s.cierra(); }
});

test("zero trust: DESCONECTAR y el token que no se usa en 90 días dejan de servir", async () => {
  let ahora = new Date("2026-12-09T15:00:00Z");
  const s = await levanta({}, { reloj: () => ahora });
  try {
    const v = await pideCodigo(s, { permiso: true });
    await s.escribe("5213320000001", `VINCULAR ${v.codigo}`);
    await s.escribe("5213320000001", "glucosa 120");
    assert.equal((await fetch(`${s.base}/api/avance`, conAuth(v.token))).status, 200);
    await s.escribe("5213320000001", "mis datos");
    assert.match(s.enviados.at(-1)[1], /DESCONECTAR/);
    await s.escribe("5213320000001", "DESCONECTAR");
    assert.equal((await fetch(`${s.base}/api/avance`, conAuth(v.token))).status, 401);
    const u = s.almacen.db.usuarios["5213320000001"];
    assert.equal(u.registros.length, 1, "los registros se quedan");
    assert.equal(u.consent.at(-1).si, false);
    // Otro token, sin usarse 91 días: se borra y la app recibe 401.
    const v2 = await pideCodigo(s, { permiso: true });
    await s.escribe("5213320000001", `VINCULAR ${v2.codigo}`);
    assert.equal((await fetch(`${s.base}/api/avance`, conAuth(v2.token))).status, 200);
    ahora = new Date(+ahora + 89 * 864e5);
    assert.equal((await fetch(`${s.base}/api/avance`, conAuth(v2.token))).status, 200, "usarlo lo renueva");
    ahora = new Date(+ahora + 91 * 864e5);
    const r = await fetch(`${s.base}/api/avance`, conAuth(v2.token));
    assert.equal(r.status, 401);
    assert.equal(u.tokenHash, undefined);
  } finally { await s.cierra(); }
});

test("zero trust: muchos códigos equivocados desde muchos números pausan los códigos", async () => {
  const avisos = [], warn = console.warn;
  console.warn = m => avisos.push(String(m));
  const s = await levanta();
  try {
    const v = await pideCodigo(s, { permiso: true });
    for (let i = 0; i < 31; i++) await s.escribe(`52133300${String(i).padStart(5, "0")}`, `VINCULAR ${v.codigo === "000001" ? "000002" : "000001"}`);
    await s.escribe("5213339999999", `VINCULAR ${v.codigo}`);
    assert.match(s.enviados.at(-1)[1], /muchos intentos/, "ni el código bueno pasa durante la pausa");
    assert.ok(s.almacen.db.codigos[v.codigo], "el código sigue vigente para después");
    assert.ok(avisos.some(a => /^seguridad: demasiados códigos equivocados/.test(a)));
    assert.ok(avisos.every(a => !/521333000/.test(a)), "el registro no lleva números completos");
  } finally { console.warn = warn; await s.cierra(); }
});

test("zero trust: cabeceras, registro de seguridad sin datos personales e IP recortada", async () => {
  const avisos = [], warn = console.warn;
  console.warn = m => avisos.push(String(m));
  const s = await levanta();
  try {
    const r = await fetch(`${s.base}/salud`);
    assert.equal(r.headers.get("cross-origin-resource-policy"), "same-origin");
    await fetch(`${s.base}/webhook`, { method: "POST", headers: { "X-Hub-Signature-256": "sha256=00", "X-Forwarded-For": "203.0.113.77" }, body: "{}" });
    await fetch(`${s.base}/api/avance`, { headers: { Authorization: "Bearer " + "1".repeat(64), "X-Forwarded-For": "203.0.113.78" } });
    assert.ok(avisos.includes("seguridad: firma de Meta inválida (203.0.113.x)"));
    assert.ok(avisos.includes("seguridad: token de la app equivocado (203.0.113.x)"));
    assert.equal(ipCorta("2001:db8:85a3::8a2e:370:7334"), "2001:db8:85a3:x");
  } finally { console.warn = warn; await s.cierra(); }
});

test("zero trust: el audio solo se baja de Meta, con tope, y solo se escucha si es OGG de verdad", async () => {
  assert.equal(urlDeMeta("https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1"), true);
  for (const u of ["http://lookaside.fbsbx.com/x", "https://169.254.169.254/latest", "https://fbsbx.com.evil.test/x", "https://user:pw@lookaside.fbsbx.com/x", "file:///etc/passwd", ""]) assert.equal(urlDeMeta(u), false, u);
  assert.equal(esOgg(Buffer.from("OggS\0\x02rest")), true);
  assert.equal(esOgg(Buffer.from("#EXTM3U\nhttp://169.254.169.254/\n")), false);
  const cfg = { graph: "https://graph.facebook.com", version: "v27.0", token: "t", audioMaxBytes: 64 };
  const fetchReal = globalThis.fetch;
  const finge = (info, cuerpo, url = info.url) => { globalThis.fetch = async u => (String(u).startsWith(cfg.graph) ? new Response(JSON.stringify(info)) : Object.defineProperty(new Response(cuerpo), "url", { value: url })); };
  try {
    finge({ url: "http://169.254.169.254/latest/meta-data/" }, "x");
    await assert.rejects(bajaAudio(cfg, "123"), /no es de Meta/);
    // Una redirección a otro sitio se revisa antes de ir: ni siquiera se pide (y el token no sale).
    const pedidos = [];
    globalThis.fetch = async (u, o) => { pedidos.push(String(u)); if (String(u).startsWith(cfg.graph)) return new Response(JSON.stringify({ url: "https://lookaside.fbsbx.com/a" }));
      assert.equal(o.redirect, "manual"); assert.ok(o.signal, "toda petición a Meta lleva tope de espera");
      return new Response(null, { status: 302, headers: { location: "https://evil.test/a" } }); };
    await assert.rejects(bajaAudio(cfg, "123"), /no es de Meta/);
    assert.ok(!pedidos.some(u => u.includes("evil.test")), "no se pide nada a evil.test");
    assert.equal(urlDeMeta("https://lookaside.fbsbx.com:8443/a"), false);
    finge({ url: "https://lookaside.fbsbx.com/a", mime_type: "audio/mpeg" }, "x");
    await assert.rejects(bajaAudio(cfg, "123"), e => e.formato === true);
    finge({ url: "https://lookaside.fbsbx.com/a" }, "#EXTM3U\n#EXTINF:1,\nhttp://169.254.169.254/\n");
    await assert.rejects(bajaAudio(cfg, "123"), e => e.formato === true);
    finge({ url: "https://lookaside.fbsbx.com/a" }, "OggS" + "x".repeat(100));
    await assert.rejects(bajaAudio(cfg, "123"), e => e.largo === true);
    finge({ url: "https://lookaside.fbsbx.com/a", mime_type: "audio/ogg; codecs=opus" }, "OggS" + "x".repeat(20));
    assert.equal((await bajaAudio(cfg, "123")).subarray(0, 4).toString(), "OggS");
  } finally { globalThis.fetch = fetchReal; }
  // Un archivo que no es OGG ni siquiera llega a ffmpeg.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ps-voz-hls-"));
  try {
    await assert.rejects(transcribe({ ffmpeg: "/no/existe", whisper: "/no/existe", modelo: "m", hilos: 1, audioMaxSeg: 60, tmp: dir }, Buffer.from("#EXTM3U\n#EXTINF:1,\nfile:///etc/passwd\n")), e => e.formato === true);
    assert.deepEqual(await fs.readdir(dir), []);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
  // Y la persona recibe una respuesta clara.
  const s = await levanta({}, { transcribir: async () => { throw Object.assign(new Error("no es una nota de voz"), { formato: true }); } });
  try {
    await activa(s, "5213340000001");
    await s.manda({ from: "5213340000001", type: "audio", audio: { id: "5" } });
    await s.srv.escuchando();
    assert.match(s.enviados.at(-1)[1], /Solo escucho notas de voz grabadas en WhatsApp/);
  } finally { await s.cierra(); }
});

test("revisión integral: crisis, presión sin separador y presión muy alta", () => {
  for (const t of ["quiero hacerme daño", "ya no quiero vivir", "tengo dolor de pecho", "me falta el aire"]) {
    assert.equal(interpreta(t).tipo, "crisis", t);
    assert.match(respuestaWA(interpreta(t)), /800 911 2000.*911/s);
    assert.equal(seAnota(interpreta(t)), false, "una crisis no se anota como registro");
  }
  assert.equal(interpreta("presión 12880").tipo, "nada", "sin separador no se parte en 128/80");
  assert.deepEqual(interpreta("presión 128 80"), { tipo: "presion", s: 128, d: 80 });
  assert.match(respuestaWA(interpreta("presión 185/100")), /911/);
  assert.match(respuestaWA(interpreta("presión 150/122")), /911/);
  assert.doesNotMatch(respuestaWA(interpreta("presión 128/80")), /911/);
  assert.deepEqual(interpreta("Hace 30 minutos mi azúcar salió en 240"), { tipo: "glucosa", v: 240, m: "" });
});

test("revisión integral: el limitador no crece sin fin con una lluvia de IPs", () => {
  const l = limitador(() => 1000);
  for (let i = 0; i < 50_000; i++) l.permite(`ip${i}`, 5, 60e3);
  assert.equal(l.permite("nueva", 5, 60e3), false, "pasado el tope, una IP nueva espera");
  assert.equal(l.permite("ip1", 5, 60e3), true, "las que ya conoce siguen con su cuenta");
});

test("revisión integral: respaldo diario cifrado, se quedan los últimos días", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ps-resp-"));
  try {
    const archivo = path.join(dir, "datos.enc"), carpeta = path.join(dir, "respaldos");
    await fs.writeFile(archivo, "cifrado");
    for (let d = 1; d <= 9; d++) await respaldoDiario(archivo, carpeta, 7, new Date(`2026-12-0${d}T12:00:00Z`));
    const quedan = (await fs.readdir(carpeta)).sort();
    assert.deepEqual(quedan, ["03", "04", "05", "06", "07", "08", "09"].map(d => `datos-2026-12-${d}.enc`));
    assert.equal(await fs.readFile(path.join(carpeta, quedan[0]), "utf8"), "cifrado");
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("revisión integral: «Más tarde» antes de medianoche pregunta por la toma de ayer, no por la de hoy", async () => {
  let ahora = new Date("2026-12-07T05:40:00Z");
  const s = await levanta({}, { reloj: () => ahora });
  try {
    const v = await (await fetch(`${s.base}/api/vincular`, { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify({ permiso: true, quien: "Juana Pérez" }) })).json();
    await s.escribe("5213399999999", `VINCULAR ${v.codigo}`);
    await fetch(`${s.base}/api/recordatorios`, { method: "PUT", headers: { Authorization: `Bearer ${v.token}`, Origin: ORIGEN, "Content-Type": "application/json" }, body: JSON.stringify({ permiso: true, quien: "Juana Pérez", recordatorios: [{ id: "m1", hora: "23:50", texto: "su pastilla de la noche" }] }) });
    const u = s.almacen.db.usuarios["5213399999999"]; u.ultimo = ahora.toISOString();
    // 23:50 del 6 de diciembre en Ciudad de México = 05:50 UTC del 7.
    await s.srv.recordatorios(new Date("2026-12-07T05:50:30Z"));
    const msg = s.enviados.at(-1)[1];
    assert.deepEqual(msg.botones.map(b => b.id), ["toma:m1:2026-12-06", "luego:m1:2026-12-06"]);
    ahora = new Date("2026-12-07T05:51:00Z");
    await s.manda({ from: "5213399999999", type: "interactive", interactive: { type: "button_reply", button_reply: { id: msg.botones[1].id, title: "Más tarde" } } });
    await s.srv.recordatorios(new Date("2026-12-07T06:21:30Z"));
    const otra = s.enviados.at(-1)[1];
    assert.match(otra.texto, /^Le vuelvo a preguntar/);
    assert.deepEqual(otra.botones.map(b => b.id), ["toma:m1:2026-12-06", "luego:m1:2026-12-06"], "sigue siendo la toma del 6");
    ahora = new Date("2026-12-07T06:22:00Z");
    await s.manda({ from: "5213399999999", type: "interactive", interactive: { type: "button_reply", button_reply: { id: otra.botones[0].id, title: "Ya me la tomé" } } });
    assert.equal(u.recordatorios[0].tomado, "2026-12-06", "la del 7 queda pendiente");
  } finally { await s.cierra(); }
});

test("modo de prueba: con SOLO_NUMEROS el bot no guarda ni contesta a otros números", async () => {
  const s = await levanta({ SOLO_NUMEROS: "+52 33 1111 1111, 5213322222222" });
  try {
    assert.deepEqual(s.cfg.soloNumeros, ["523311111111", "5213322222222"]);
    assert.equal(await s.escribe("5213399999999", "hola"), 200);
    assert.equal(s.enviados.length, 0);
    assert.equal(s.almacen.db.usuarios["5213399999999"], undefined);
    await s.escribe("523311111111", "hola");
    assert.ok(s.enviados.some(([to]) => to === "523311111111"));
    assert.ok(s.almacen.db.usuarios["523311111111"]);
  } finally { await s.cierra(); }
  assert.deepEqual(config({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_ID: "1", WHATSAPP_APP_SECRET: "s", WHATSAPP_VERIFY_TOKEN: "verifica-larga-123", CLAVE_DATOS: Buffer.alloc(32).toString("base64") }).soloNumeros, []);
});
