// El piloto 2027 del cuestionario T2-DDAS CORE (© Behavioral Diabetes Institute) del lado del servidor: quién entró con qué
// código, sus resultados y lo que Mary controla desde el panel. Sin dependencias y sin pantalla; lo prueba prueba.mjs.
// La licencia: máximo 50 participantes, una vez al mes, 600 en total, solo del 1 de enero al 31 de diciembre de 2027.
// El servidor no confía en la app: revisa el código, el mes, el tope y la forma de las respuestas otra vez.
import crypto from "node:crypto";

export const PILOTO = Object.freeze({ ini: "2027-01-01", fin: "2027-12-31", max: 12, minimo: 6, participantes: 50 });
// Las mismas huellas que la app (app/index.html, núcleo de ddas). Los códigos en texto no están en el repositorio.
export const PILOTO_SAL = "pasoseguro-piloto-2027|";
export const PILOTO_HUELLAS = Object.freeze(["00ab81a92c100bf761c5", "0b1b308e19c2bd12b5b0", "0d188f7df61d5d05e5e6", "0f276c6a89fa51c32468", "147b8996a0dd77f7baad", "1d49d51fcb93a2368f6c", "2416fe17b4aed354ffde", "2cecc95ab88b021a4b15", "3715653d81450cd7f010", "44cb0a10aa005ddb4322", "4e1bfce8605575eff640", "537e2fb6c2a2b2ca7249", "53b78a986d06994721a7", "558181fefcb9a2ee9cff", "584b7ce542c2f5b8c911", "5960cc5b991281832e9b", "5d2db970395de79dba4b", "6022507c0f51c62e56e0", "605e3886a9afb6a26942", "654227e805c517da27bc", "79a6cf3280edbaa441ef", "7b42e324e3de37b5f2fa", "7bdcd9b52d257383235f", "885a7e5068c8652eb378", "8b2824ca64f480e66715", "8dda826806b5b5286059", "91424e682e12b1b9e618", "9856733d23460ce90eff", "9b6cbc23309ebe8c7c61", "9f38985e293fc16b7773", "9f40f216bf77a7ff20da", "a6d3b1f03f2206c6eb96", "b85bfc67bd111efe66aa", "b8f82d1325f266c02748", "bc341c8836b0ef71d896", "c0a04d6fd9e208e7b54f", "c88dcfc88caeae53eed5", "cccc7da31adadbd2a940", "cea3dc3baa081d1d6a42", "ceb0e32302b389548641", "d718d2e6f2fbd7d2ba64", "e1ab708e646661f0e88a", "e261e9fa10705a12d951", "e592c8c4744e0bdeced8", "ef7d9454c5a1a1bedb6d", "f007dd2e4542d56d01f2", "f26e309085b4e2ecdb27", "f471383a76c74b4e8d37", "f72763ce09eaa89d48ce", "ff4b7ec425d8d88a3f2e"]);
// Solo para las pruebas: otras huellas, con códigos inventados (los de verdad no están en el repositorio).
let huellas = PILOTO_HUELLAS;
export const huellasDePrueba = l => { huellas = l ? Object.freeze([...l]) : PILOTO_HUELLAS; };
export const huellaDe = n => crypto.createHash("sha256").update(PILOTO_SAL + normalizaCodigo(n)).digest("hex").slice(0, 20);
export const normalizaCodigo = s => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^PS(?=[A-Z0-9]{8}$)/, "");
// «PS-XXXX-XXXX» si es uno de los 50; si no, null.
export function codigoPiloto(s) {
  const n = normalizaCodigo(s);
  if (!/^[A-Z0-9]{8}$/.test(n)) return null;
  return huellas.includes(huellaDe(n)) ? `PS-${n.slice(0, 4)}-${n.slice(4)}` : null;
}
const esDia = k => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(Date.parse(k));
export const formaDdas = r => Array.isArray(r) && r.length === 8 && r.every(n => n === null || (Number.isInteger(n) && n >= 1 && n <= 5)) && r.filter(n => n !== null).length >= PILOTO.minimo;
export const puntaje = r => { const v = r.filter(n => n !== null); return v.reduce((a, b) => a + b, 0) / v.length; };
export const nivel = p => (p < 2 ? "bajo" : p < 3 ? "moderado" : "alto");

// db.piloto = { codigos: { "PS-XXXX-XXXX": { estado: "activo" | "apagado" | "retirado", alias, entro, tokenHash, consent: [], resultados: [{ k, r, llego }] } } }
const tabla = db => ((db.piloto ||= { codigos: {} }).codigos ||= {});

// Entrar con un código. Un código es de un solo teléfono: si ya lo usa otro, hay que liberarlo en el panel (y solo si no tiene resultados).
export function entra(db, { codigo, permiso, quien, version }, ahora) {
  if (permiso !== true) return { error: "falta el permiso", status: 400 };
  const cod = codigoPiloto(codigo);
  if (!cod) return { error: "código", status: 404, malo: true };
  const t = tabla(db), x = t[cod];
  if (x?.estado === "apagado") return { error: "código apagado", status: 403 };
  if (x?.estado === "retirado") return { error: "código retirado", status: 403 };
  if (x?.tokenHash) return { error: "código en uso", status: 409 };
  const token = crypto.randomBytes(32).toString("hex"), cuando = ahora.toISOString();
  t[cod] = { estado: "activo", alias: x?.alias || "", entro: cuando, tokenHash: crypto.createHash("sha256").update(token).digest("hex"), resultados: x?.resultados || [],
    consent: [...(x?.consent || []), { que: "Participar en el piloto 2027 y mandar mis respuestas del cuestionario", si: true, quien: String(quien ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 120) || "titular", cuando, version: /^\d{4}-\d{2}-\d{2}$/.test(String(version)) ? String(version) : "" }] };
  return { codigo: cod, token };
}
// De quién es un token del piloto (compara sin dar pistas por el tiempo).
export function delToken(db, token) {
  if (!/^[a-f0-9]{64}$/.test(String(token))) return null;
  const h = crypto.createHash("sha256").update(token).digest();
  for (const [cod, x] of Object.entries(tabla(db))) if (x.tokenHash && crypto.timingSafeEqual(Buffer.from(x.tokenHash, "hex"), h)) return { cod, x };
  return null;
}
// Guardar un resultado: código activo, en 2027, uno por mes, 12 como máximo, respuestas de 1 a 5 con 6 o más contestadas.
// El mismo día se puede corregir (reemplaza). Un día que no es de hoy o de ayer no se acepta (la app manda lo de hoy; ayer por la zona horaria).
export function resultado(x, { k, r }, hoy) {
  if (x.estado !== "activo") return { error: "código apagado", status: 403 };
  if (!esDia(k) || k < PILOTO.ini || k > PILOTO.fin) return { error: "fuera del piloto", status: 400 };
  if (!formaDdas(r)) return { error: "respuestas", status: 400 };
  const ayer = new Date(Date.parse(hoy) - 864e5).toISOString().slice(0, 10), manana = new Date(Date.parse(hoy) + 864e5).toISOString().slice(0, 10);
  if (k < ayer || k > manana) return { error: "fecha", status: 400 };
  const lista = (x.resultados ||= []), mismo = lista.findIndex(e => e.k === k);
  if (mismo >= 0) { lista[mismo] = { k, r: [...r], llego: new Date().toISOString() }; return { ok: true, cambio: true }; }
  if (lista.some(e => e.k.slice(0, 7) === k.slice(0, 7))) return { error: "ya contestó este mes", status: 409 };
  if (lista.length >= PILOTO.max) return { error: "ya contestó 12", status: 409 };
  lista.push({ k, r: [...r], llego: new Date().toISOString() });
  lista.sort((a, b) => a.k.localeCompare(b.k));
  return { ok: true };
}
// La persona se sale del piloto: se borran sus respuestas y el código queda retirado (no se le da a nadie más, para no pasar de 50).
export function retira(db, cod, ahora) {
  const x = tabla(db)[cod]; if (!x) return;
  tabla(db)[cod] = { estado: "retirado", alias: x.alias, entro: x.entro, salio: ahora.toISOString(), resultados: [], consent: [...(x.consent || []), { que: "Participar en el piloto 2027 y mandar mis respuestas del cuestionario", si: false, cuando: ahora.toISOString() }] };
}

// ---------- panel de Mary ----------
// Lo que ve el panel: cada código usado o apagado, sin tokens.
export function resumen(db) {
  const t = tabla(db);
  const filas = Object.entries(t).sort(([a], [b]) => a.localeCompare(b)).map(([cod, x]) => {
    const u = (x.resultados || []).at(-1);
    return { codigo: cod, estado: x.estado, alias: x.alias || "", entro: x.entro || "", enUso: !!x.tokenHash, resultados: (x.resultados || []).length,
      ultimo: u ? { k: u.k, puntaje: Math.round(puntaje(u.r) * 100) / 100, nivel: nivel(puntaje(u.r)) } : null };
  });
  const usados = filas.filter(f => f.entro).length, aplicaciones = filas.reduce((a, f) => a + f.resultados, 0);
  return { filas, usados, libres: PILOTO.participantes - usados, aplicaciones, tope: PILOTO.participantes * PILOTO.max };
}
// Una acción del panel sobre un código: apodo, apagar, encender o liberar el teléfono (solo si no tiene resultados).
export function accion(db, { codigo, que, alias }) {
  const cod = codigoPiloto(codigo);
  if (!cod) return { error: "código", status: 404 };
  const t = tabla(db), x = (t[cod] ||= { estado: "activo", alias: "", resultados: [], consent: [] });
  if (x.estado === "retirado") return { error: "la persona se salió; su código ya no se usa", status: 409 };
  if (que === "alias") { x.alias = String(alias ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 60); return { ok: true }; }
  if (que === "apagar") { x.estado = "apagado"; return { ok: true }; }
  if (que === "encender") { x.estado = "activo"; return { ok: true }; }
  if (que === "liberar") {
    if ((x.resultados || []).length) return { error: "ya tiene resultados: pasarlo a otra persona contaría como participante 51", status: 409 };
    delete x.tokenHash; delete x.entro; return { ok: true };
  }
  return { error: "acción", status: 400 };
}
// Todos los resultados en CSV, sin nombres: código, apodo que puso Mary, fecha, las 8 respuestas, promedio y nivel.
export function csv(db) {
  const L = ["codigo,apodo,fecha,p1,p2,p3,p4,p5,p6,p7,p8,promedio,nivel"];
  const campo = s => `"${String(s).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
  for (const [cod, x] of Object.entries(tabla(db)).sort(([a], [b]) => a.localeCompare(b)))
    for (const e of x.resultados || []) L.push([cod, campo(x.alias || ""), e.k, ...e.r.map(n => n ?? ""), puntaje(e.r).toFixed(3), nivel(puntaje(e.r))].join(","));
  return L.join("\n") + "\n";
}
