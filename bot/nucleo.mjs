// Núcleo de PasoSeguro: entiende lo que la persona escribe y lleva la plática del bot de WhatsApp.
// Lo usan el servidor del bot (servidor.mjs) y la app: patch_bot.py copia este archivo dentro de app.js
// quitando la palabra "export", así la app y WhatsApp entienden lo mismo.

export const VERSION_AVISO = "2026-12-06";

export const limpia = t => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

export const MOMENTOS = { ayunas: "en ayunas", antes: "antes de comer", despues: "después de comer" };

// Texto libre → acción. No toca datos: solo dice qué entendió.
export function interpreta(txt) {
  const s = limpia(txt);
  const n = s.match(/\b(\d{2,3})\b/);
  if (/(siento mal|emergencia)/.test(s)) return { tipo: "mal" };
  // "ya me la tomé" sin decir cuál: así se contesta un recordatorio o se dice en una nota de voz
  if (((/(pastilla|medicina|medicamento|tableta|metformina|losartan|insulina)/.test(s) && /(tome|tomado)/.test(s)) || /\b(me|ya) (la|lo|las|los) (tome|he tomado)\b/.test(s))) {
    return /\bno\b.{0,15}tom/.test(s) ? { tipo: "sin-toma" } : { tipo: "toma" };
  }
  if (/(azucar|glucosa)/.test(s) && n) {
    const v = +n[1];
    if (v < 20 || v > 600) return { tipo: "raro" };
    const m = /despues|comi\b/.test(s) && !/antes/.test(s) ? "despues" : /ayunas/.test(s) ? "ayunas" : /antes/.test(s) ? "antes" : "";
    return { tipo: "glucosa", v, m };
  }
  if (/presion/.test(s)) {
    const p = s.match(/(\d{2,3})\s*(?:\/|sobre|con|y|-)?\s*(\d{2,3})/);
    if (p) {
      const a = +p[1], b = +p[2];
      return a >= 70 && a <= 250 && b >= 40 && b <= 150 && a > b ? { tipo: "presion", s: a, d: b } : { tipo: "raro" };
    }
  }
  if (/camin/.test(s)) { const mm = s.match(/\b(\d{1,3})\b/); return { tipo: "camina", min: mm ? Math.max(1, Math.min(240, +mm[1])) : 10 }; }
  if (/antoj/.test(s)) {
    const cual = /pan|tortilla/.test(s) ? "pan" : /refresco|jugo/.test(s) ? "refresco" : /salad|papita|fritura/.test(s) ? "salado" : "dulce";
    return { tipo: "antojo", cual };
  }
  return { tipo: "nada" };
}

export const AYUDA = "Puede escribirme o mandarme una nota de voz, por ejemplo:\n• glucosa 130\n• ya me tomé la pastilla\n• presión 128/82\n• caminé 20 minutos\n• me siento mal\n\nOtras palabras: RECORDAR 8:00 para que le recuerde su pastilla, MIS DATOS para ver lo que guardamos, BORRAR para borrar todo y BAJA para no recibir más mensajes.";

// Respuesta por WhatsApp, de usted. Registra sin interpretar la salud: eso le toca a su médico.
export function respuestaWA(a) {
  switch (a.tipo) {
    case "mal": return "Siga el plan para bajas y altas que revisó su médico. Si no mejora o se siente muy mal, llame al 911 ahora.";
    case "toma": return "Anoté su pastilla. La verá en su app.";
    case "sin-toma": return "Entendido, no la anoto como tomada.";
    case "glucosa": return `Anoté su glucosa: ${a.v} mg/dL${a.m ? " " + MOMENTOS[a.m] : ""}. La verá en su app.` + (a.v < 70 || a.v >= 250 ? " Si se siente mal, escriba ME SIENTO MAL." : "");
    case "presion": return `Anoté su presión: ${a.s}/${a.d}. La verá en su app.`;
    case "camina": return `Anoté que caminó ${a.min} minutos. Gracias por contarnos.`;
    case "antojo": return "Anoté su antojo. Gracias por contarnos.";
    case "raro": return "Ese número no me cuadra. ¿Me lo repite?";
    default: return "No le entendí. " + AYUDA;
  }
}

// ---- solo servidor: de aquí para abajo no se copia a la app ----
export const textoPermiso = (aviso, tutorListo) =>
  (tutorListo ? "Su mamá, papá o tutor ya dio su permiso. Ahora falta el suyo.\n\n" : "") +
  "Para guardar sus datos de salud necesitamos su permiso por escrito.\n\n" +
  "Guardaremos lo que nos mande (glucosa, pastillas, presión, caminata y cómo se siente) para mostrarlo en la app. Los mensajes pasan por WhatsApp (Meta) y los guardamos cifrados. Si nos manda una nota de voz, la pasamos a texto en nuestro servidor y borramos el audio enseguida. No los vendemos ni los compartimos.\n\n" +
  "Puede borrar todo cuando quiera escribiendo BORRAR, o dejar de recibir mensajes con BAJA." +
  (aviso ? `\nAviso de privacidad: ${aviso}` : "") +
  "\n\nSi está de acuerdo, responda ACEPTO. Si no, responda NO ACEPTO y no guardamos nada.";

// Recordatorios: la hora llega como "8", "8:30", "8 pm" o "20:15". Devuelve "HH:MM" o null.
const PALABRA_HORA = { una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };
export function horaDe(txt) {
  const t = limpia(txt).replace(/^(?:las|la) /, "").replace(/\b(una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/, w => PALABRA_HORA[w])
    .replace(/^(\d{1,2}) y media\b/, "$1:30").replace(/^(\d{1,2}) y cuarto\b/, "$1:15");
  const m = t.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(a\.? ?m\.?|p\.? ?m\.?|de la manana|de la tarde|de la noche)?$/);
  if (!m) return null;
  let h = +m[1]; const min = m[2] ? +m[2] : 0, suf = m[3] || "";
  if (min > 59 || h > 23) return null;
  if (/^p|tarde|noche/.test(suf) && h < 12) h += 12;
  if (/^a|manana/.test(suf) && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
// En los mensajes: "8:00 de la mañana". Sin punto al final, para que quepa a media frase en la plantilla de Meta.
export const horaDicha = hhmm => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 6 ? "de la madrugada" : h < 12 ? "de la mañana" : h < 19 ? "de la tarde" : "de la noche"}`; };
const MAX_RECORDATORIOS = 6;

const seis = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");
export const avisoTutor = c => `Necesitamos el permiso de su mamá, papá o tutor, desde su propio WhatsApp. Pídale que nos escriba a este mismo número:\n\nPERMISO ${c} y su nombre completo\n\nPor ejemplo: PERMISO ${c} Ana López Ruiz. El código sirve 48 horas.`;
export const en48 = cuando => new Date(Date.parse(cuando) + 48 * 3600e3).toISOString();
const anota = (u, que, si, quien, cuando, version) => (u.consent = u.consent || []).push({ que, si, quien, cuando, version });

// Una vuelta de la plática. u es el registro de la persona (se modifica aquí).
// Devuelve { textos: [...], registro: {...} | null, borrar: bool }.
export function conversa(u, texto, cuando, cfg = {}) {
  const s = limpia(texto);
  const sal = { textos: [], registro: null, borrar: false };
  const di = t => sal.textos.push(t);
  const v = cfg.version || VERSION_AVISO;

  if (/^(baja|stop|alto)$/.test(s)) {
    u.baja = true; anota(u, "Mensajes de PasoSeguro por WhatsApp", false, "titular", cuando, v);
    di("Listo, ya no le mandaremos mensajes. Si quiere volver, escriba ALTA."); return sal;
  }
  // Si pierde el teléfono: la app deja de ver sus datos, pero los registros se quedan. Se vuelve a conectar con un código nuevo.
  if (s === "desconectar") {
    if (!u.tokenHash) { di("Su WhatsApp no está conectado con ninguna app."); return sal; }
    delete u.tokenHash; delete u.tokenUso;
    anota(u, "Conectar WhatsApp con la app", false, "titular", cuando, v);
    di("Listo: su app ya no puede ver lo que nos manda por aquí. Sus registros siguen guardados. Para conectarla otra vez, pida un código nuevo en la app.");
    return sal;
  }
  if (u.baja) {
    if (s === "alta") { u.baja = false; anota(u, "Mensajes de PasoSeguro por WhatsApp", true, "titular", cuando, v); di("Qué gusto. Volvemos a estar en contacto. " + AYUDA); }
    else if (s === "borrar todo") { sal.borrar = true; di("Borramos todos sus datos de PasoSeguro."); }
    else di("Usted pidió no recibir mensajes. Si quiere volver, escriba ALTA. Para borrar todo, escriba BORRAR TODO.");
    return sal;
  }
  if (s === "borrar todo") { sal.borrar = true; di("Borramos todos sus datos de PasoSeguro. Si vuelve a escribir, empezamos de cero."); return sal; }
  if (s === "borrar") { di("Esto borra todos sus registros y su permiso, y no se puede deshacer. Para confirmar, escriba BORRAR TODO."); return sal; }
  if (s === "mis datos") {
    const r = u.registros || [], c = (u.consent || []).filter(x => x.si).at(-1);
    di(`Guardamos ${r.length === 1 ? "1 registro" : `${r.length} registros`}` + (c ? ` y su permiso del ${c.cuando.slice(0, 10)}.` : ".") +
      (r.length ? `\nLos últimos: ${r.slice(-3).map(x => x.texto).join(" · ")}` : "") +
      ((u.recordatorios || []).length ? `\nRecordatorios: ${u.recordatorios.map(x => horaDicha(x.hora)).join(", ")}.` : "") +
      "\nPara descargar todo, use la app (Tus datos) o escríbanos" + (cfg.correo ? ` a ${cfg.correo}.` : ".") +
      (u.tokenHash ? "\nSu app está conectada. Si pierde su teléfono, escriba DESCONECTAR." : ""));
    return sal;
  }

  switch (u.estado || "nuevo") {
    case "nuevo":
      u.estado = "edad";
      di("Hola, soy el asistente de PasoSeguro. Le ayudo a anotar su glucosa, sus pastillas y su caminata, y usted lo ve en su app.\n\nAntes de empezar: ¿tiene 18 años o más? Responda SÍ o NO.");
      return sal;
    case "edad":
      if (/^(si|s)\b/.test(s)) { u.menor = false; u.estado = "permiso"; di(textoPermiso(cfg.aviso, false)); }
      else if (/^no\b/.test(s)) { u.menor = true; u.estado = "tutor"; u.codigoTutor = (cfg.nuevoCodigo || seis)(); u.venceTutor = en48(cuando); di(avisoTutor(u.codigoTutor)); }
      else di("Responda SÍ o NO, por favor: ¿tiene 18 años o más?");
      return sal;
    case "tutor":
      // El permiso llega desde el WhatsApp del tutor (lo atiende el servidor), nunca desde el del menor.
      if (u.venceTutor < cuando) { u.codigoTutor = (cfg.nuevoCodigo || seis)(); u.venceTutor = en48(cuando); di("El código anterior venció. " + avisoTutor(u.codigoTutor)); }
      else if (/^(permiso|borrar)\b/.test(s)) di("Ese mensaje tiene que llegar desde el WhatsApp de su mamá, papá o tutor, no desde este.");
      else di(avisoTutor(u.codigoTutor));
      return sal;
    case "permiso":
      if (s === "acepto") {
        anota(u, "Datos de salud por WhatsApp", true, u.tutor ? `titular, con permiso de ${u.tutor}` : "titular", cuando, v);
        u.estado = "activo"; di("Gracias. Ya quedó. " + AYUDA);
      } else if (s === "no acepto") { sal.borrar = true; di("Entendido. No guardamos nada. Si cambia de opinión, escríbanos cuando quiera."); }
      else di(textoPermiso(cfg.aviso, !!u.tutor));
      return sal;
    default: {
      if (/^(ayuda|menu|hola|inicio)$/.test(s)) { di(AYUDA); return sal; }
      const rec = s.match(/^(?:recordar|recuerdame|recordatorio) (?:a las |mi pastilla a las |la pastilla a las )?(.+)$/);
      if (rec) {
        const h = horaDe(rec[1]);
        if (!h) { di("No entendí la hora. Escríbala así: RECORDAR 8:00 o RECORDAR 8 pm."); return sal; }
        const lista = (u.recordatorios ||= []);
        if (lista.some(r => r.hora === h)) { di(`Ya le recuerdo su pastilla a las ${horaDicha(h)}.`); return sal; }
        if (lista.length >= MAX_RECORDATORIOS) { di(`Ya tiene ${MAX_RECORDATORIOS} recordatorios. Para empezar de nuevo, escriba QUITAR RECORDATORIOS.`); return sal; }
        if (!lista.length) anota(u, "Recordatorios de pastillas por WhatsApp", true, "titular", cuando, v);
        lista.push({ id: "w" + h.replace(":", ""), hora: h, texto: `su pastilla de las ${horaDicha(h)}`, origen: "whatsapp" });
        di(`Listo. Todos los días a las ${horaDicha(h)} le pregunto si ya se tomó su pastilla, con un botón para contestar. Para dejar de recibirlos, escriba QUITAR RECORDATORIOS.`);
        return sal;
      }
      if (s === "mis recordatorios") {
        const l = u.recordatorios || [];
        di(l.length ? `Le recuerdo: ${l.map(r => r.texto).join("; ")}. Para quitarlos, escriba QUITAR RECORDATORIOS.` : "No tiene recordatorios. Para pedir uno, escriba RECORDAR 8:00.");
        return sal;
      }
      if (/^(quitar|borrar|cancelar|pausar) recordatorios?$/.test(s)) {
        if ((u.recordatorios || []).length) anota(u, "Recordatorios de pastillas por WhatsApp", false, "titular", cuando, v);
        u.recordatorios = []; u.pospuestos = [];
        di("Listo, ya no le mando recordatorios. Sus registros siguen igual.");
        return sal;
      }
      const a = interpreta(texto);
      if (a.tipo !== "nada" && a.tipo !== "raro" && a.tipo !== "sin-toma") sal.registro = { cuando, accion: a, texto: String(texto).trim().slice(0, 200) };
      di(respuestaWA(a));
      return sal;
    }
  }
}

// Borra lo que ya pasó del plazo. Devuelve cuántas cosas quitó.
export function purga(db, ahora, meses = 24) {
  const corte = new Date(ahora); corte.setMonth(corte.getMonth() - meses);
  const pend = new Date(ahora); pend.setDate(pend.getDate() - 30);
  let n = 0;
  for (const [tel, u] of Object.entries(db.usuarios)) {
    const antes = (u.registros || []).length;
    u.registros = (u.registros || []).filter(r => new Date(r.cuando) >= corte);
    n += antes - u.registros.length;
    if (u.estado !== "activo" && new Date(u.creado) < pend) { delete db.usuarios[tel]; n++; }
  }
  for (const u of Object.values(db.usuarios)) if (u.pospuestos?.length) u.pospuestos = u.pospuestos.filter(p => Date.parse(p.cuando) > ahora - 864e5);
  for (const [c, x] of Object.entries(db.codigos)) if (new Date(x.vence) < ahora) { delete db.codigos[c]; n++; }
  const ayer = new Date(ahora); ayer.setDate(ayer.getDate() - 1);
  for (const [t, x] of Object.entries(db.intentos || {})) if (new Date(x.ultimo) < ayer) { delete db.intentos[t]; n++; }
  db.vistos = db.vistos.slice(-1000);
  return n;
}
