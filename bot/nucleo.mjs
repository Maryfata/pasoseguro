// Núcleo de PasoSeguro: entiende lo que la persona escribe y lleva la plática del bot de WhatsApp.
// Lo usan el servidor del bot (servidor.mjs) y la app: patch_bot.py copia este archivo dentro de app.js
// quitando la palabra "export", así la app y WhatsApp entienden lo mismo.

export const VERSION_AVISO = "2026-12-15";

export const limpia = t => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

export const MOMENTOS = { ayunas: "en ayunas", antes: "antes de comer", despues: "después de comer" };

// Las horas no son lecturas: «a las 7:30», «a las 10», «8 de la mañana» o «hace 15 minutos» se quitan antes de buscar números.
// Así «a las 7:30 mi glucosa salió 130» anota 130, no 30.
export const sinHoras = s => s
  .replace(/\b(?:(?:a|desde|como a) )?las? \d{1,2}(?:[:.]\d{2})?(?: ?(?:am|pm|a\.? ?m\.?|p\.? ?m\.?|hrs?|de la manana|de la tarde|de la noche))?(?: y (?:media|cuarto))?(?![\d.,]*\d)/g, " ")
  .replace(/\b\d{1,2}(?::\d{2}|\.\d{2}(?= ?(?:am|pm|a\.? ?m|p\.? ?m|hrs?)\b))(?: ?(?:am|pm|a\.? ?m\.?|p\.? ?m\.?|hrs?))?/g, " ")
  .replace(/\b\d{1,2} ?(?:am|pm|a\.? ?m\.?|p\.? ?m\.?|de la manana|de la tarde|de la noche)\b/g, " ")
  .replace(/\bhace \d+ ?(?:minutos?|mins?|horas?|hrs?)\b/g, " ")
  .replace(/\s+/g, " ").trim();
// Los números del texto con su lugar. «1,200» y «1.200» son mil doscientos (no 200); «98.5» y «1,5» llevan decimales.
export const numerosDe = s => [...s.matchAll(/\d{1,3}(?:[.,]\d{3})+(?![\d.,]*\d)|\d+(?:[.,]\d+)?/g)].map(m => ({
  v: /^\d{1,3}(?:[.,]\d{3})+$/.test(m[0]) ? +m[0].replace(/[.,]/g, "") : +m[0].replace(",", "."), i: m.index, fin: m.index + m[0].length
}));
// El número que va con una palabra: el primero después de ella («glucosa 130»), o si no hay, el último antes («130 de glucosa»).
export function numeroCerca(s, palabra) {
  const m = s.match(palabra), nums = numerosDe(s);
  if (!m || !nums.length) return null;
  const fin = m.index + m[0].length;
  return (nums.find(n => n.i >= fin) || nums.filter(n => n.fin <= m.index).at(-1) || nums[0]).v;
}
// Los minutos de una caminata: «20 minutos», «media hora», «hora y media», «2 horas». Con km, pasos o cuadras y sin tiempo, null.
export function minutosDe(s) {
  const n = "(\\d+(?:[.,]\\d+)?|una?|1)";
  const h = s.match(new RegExp(`\\b${n} ?(?:horas?|hrs?)(?: y (media|cuarto))?\\b`));
  const mm = s.match(/\b(\d+(?:[.,]\d+)?) ?(?:minutos?|mins?)\b/);
  let min = mm ? +mm[1].replace(",", ".") : 0;
  if (h) min += (/^\d/.test(h[1]) ? +h[1].replace(",", ".") : 1) * 60 + (h[2] === "media" ? 30 : h[2] === "cuarto" ? 15 : 0);
  else if (/\bhora y media\b/.test(s)) min += 90;
  else if (/\bmedia hora\b/.test(s)) min += 30;
  else if (/\bcuarto de hora\b/.test(s)) min += 15;
  if (mm || h || /\b(?:hora y media|media hora|cuarto de hora)\b/.test(s)) return Math.round(min);
  if (/\b(?:km|kilometros?|metros?|cuadras?|pasos|vueltas?)\b/.test(s)) return null;
  const solo = numerosDe(s);
  return solo.length ? solo[0].v : null;
}

// Texto libre → acción. No toca datos: solo dice qué entendió.
// Un número fuera de lo posible no se anota: da { tipo: "raro", de, ... } para preguntar si es correcto.
export function interpreta(txt) {
  const s = limpia(txt);
  // Una crisis va antes que todo: pensar en hacerse daño, dolor de pecho o falta de aire. Se contesta con a quién llamar ya.
  if (/(hacerme dano|hacerme algo|quitarme la vida|matarme|suicid|no quiero vivir|ya no quiero seguir|dolor (?:de|en el) pecho|no puedo respirar|me falta el aire)/.test(s)) return { tipo: "crisis" };
  if (/(siento mal|emergencia)/.test(s)) return { tipo: "mal" };
  // "ya me la tomé" sin decir cuál: así se contesta un recordatorio o se dice en una nota de voz
  if (((/(pastilla|medicina|medicamento|tableta|metformina|losartan|insulina)/.test(s) && /(tome|tomado)/.test(s)) || /\b(me|ya) (la|lo|las|los) (tome|he tomado)\b/.test(s))) {
    return /\bno\b.{0,15}tom/.test(s) ? { tipo: "sin-toma" } : { tipo: "toma" };
  }
  const t = sinHoras(s);
  if (/(azucar|glucosa)/.test(t)) {
    const v = numeroCerca(t, /(azucar|glucosa)/);
    if (v !== null) {
      const m = /despues|comi\b/.test(s) && !/antes/.test(s) ? "despues" : /ayunas/.test(s) ? "ayunas" : /antes/.test(s) ? "antes" : "";
      return v >= 20 && v <= 600 ? { tipo: "glucosa", v, m } : { tipo: "raro", de: "glucosa", v, m };
    }
  }
  if (/presion/.test(t)) {
    const k = t.search(/presion/), par = r => r.match(/(\d{2,3})\s*(?:\/|sobre|con|y|-|\s)\s*(\d{2,3})(?![\d.,]*\d)/);
    const p = par(t.slice(k)) || par(t);
    if (p) {
      const a = +p[1], b = +p[2];
      return a >= 70 && a <= 250 && b >= 40 && b <= 150 && a > b ? { tipo: "presion", s: a, d: b } : { tipo: "raro", de: "presion", s: a, d: b };
    }
  }
  if (/camin/.test(t)) {
    if (/\bno\b.{0,20}camin/.test(t)) return { tipo: "sin-camina" };
    const min = minutosDe(t.slice(t.search(/camin/))) ?? minutosDe(t);
    if (min === null || min <= 0) return { tipo: "camina-cuanto" };
    return min <= 240 ? { tipo: "camina", min } : { tipo: "raro", de: "camina", min };
  }
  if (/antoj/.test(s)) {
    const cual = /pan|tortilla/.test(s) ? "pan" : /refresco|jugo/.test(s) ? "refresco" : /salad|papita|fritura/.test(s) ? "salado" : "dulce";
    return { tipo: "antojo", cual };
  }
  return { tipo: "nada" };
}
// ¿Se anota? Lo que no se entendió, lo raro y lo que solo pregunta algo no se guarda.
export const seAnota = a => !["nada", "crisis", "raro", "sin-toma", "camina-cuanto", "sin-camina"].includes(a?.tipo);
// Una lectura rara se avisa y no se anota. Si la persona la confirma («guardar», «sí, guárdala»), se guarda marcada como rara
// (decisión de Mary, dic 2026). Solo si cabe en lo que puede dar un aparato: con más cifras ya no es una lectura.
export const esGuardar = t => /^(si[,.!]? *)?(guardar|guardalo|guardala|guardarlo|guardarla)( asi)?[.!]*$/.test(limpia(t));
export const raraGuardable = a => a?.tipo === "raro" && (a.de === "glucosa" ? a.v >= 0 && a.v <= 9999
  : a.de === "presion" ? a.s >= 0 && a.s <= 999 && a.d >= 0 && a.d <= 999 : a.de === "camina" ? a.min > 0 && a.min <= 1440 : false);
// La respuesta a GUARDAR: a es la lectura rara que esperaba (o nada, si no había ninguna o ya pasaron 10 minutos).
export const RARA_MIN = 10;
export const respuestaGuardar = a => !a ? "No tengo ninguna lectura rara pendiente. Escríbame su número, por ejemplo: glucosa 130."
  : a.de === "camina" ? "Listo, lo anoté." : "Listo, la anoté como lectura rara. En su app sale aparte y no cuenta en sus promedios.";
// Qué tiene de raro un número, en palabras, para pedir que lo revisen.
export function queRaro(a) {
  if (a.de === "glucosa") return `${a.v} mg/dL es ${a.v < 20 ? "menos" : "más"} de lo que marcan los glucómetros (de 20 a 600)`;
  if (a.de === "presion") return `${a.s}/${a.d} no es una presión posible: la alta va de 70 a 250, la baja de 40 a 150 y la alta es la mayor`;
  if (a.de === "camina") return `${a.min} minutos son más de 4 horas de caminata`;
  return "ese número no me cuadra";
}

export const AYUDA = "Puede escribirme o mandarme una nota de voz, por ejemplo:\n• glucosa 130\n• ya me tomé la pastilla\n• presión 128/82\n• caminé 20 minutos\n• me siento mal\n\nOtras palabras: RECORDAR 8:00 para que le recuerde su pastilla, MIS DATOS para ver lo que guardamos, BORRAR para borrar todo y BAJA para no recibir más mensajes.";

// Respuesta por WhatsApp, de usted. Registra sin interpretar la salud: eso le toca a su médico.
// 180/120 o más es una presión muy alta (AHA 2025): se vuelve a medir y, con síntomas, 911.
export const presionMuyAlta = (s, d) => s >= 180 || d >= 120;
export const MUY_ALTA = "Es muy alta. Descanse 5 minutos sentado y vuelva a medirla. Si sigue en 180/120 o más, o tiene dolor de pecho, falta de aire, dolor de cabeza fuerte, debilidad o cambios en la vista, llame al 911 ahora.";
export const CRISIS = "Si está pensando en hacerse daño, llame ahora a la Línea de la Vida: 800 911 2000, gratis y a toda hora. Si tiene dolor de pecho, le falta el aire o su vida corre peligro, llame al 911 ahora.";
export function respuestaWA(a) {
  switch (a.tipo) {
    case "crisis": return CRISIS;
    case "mal": return "Siga el plan para bajas y altas que revisó su médico. Si no mejora o se siente muy mal, llame al 911 ahora.";
    case "toma": return "Anoté su pastilla. La verá en su app.";
    case "sin-toma": return "Entendido, no la anoto como tomada.";
    case "glucosa": return `Anoté su glucosa: ${a.v} mg/dL${a.m ? " " + MOMENTOS[a.m] : ""}. La verá en su app.` + (a.v < 70 || a.v >= 250 ? " Si se siente mal, escriba ME SIENTO MAL." : "");
    case "presion": return `Anoté su presión: ${a.s}/${a.d}. La verá en su app.` + (presionMuyAlta(a.s, a.d) ? " " + MUY_ALTA : "");
    case "camina": return `Anoté que caminó ${a.min} minutos. Gracias por contarnos.`;
    case "camina-cuanto": return "¿Cuántos minutos caminó? Escríbame, por ejemplo: caminé 20 minutos.";
    case "sin-camina": return "Entendido, no lo anoto. Después de comer, caminar aunque sean 5 minutos ayuda.";
    case "antojo": return "Anoté su antojo. Gracias por contarnos.";
    case "raro": return `No lo anoté: ${queRaro(a)}. Revíselo y escríbamelo otra vez.` + (!raraGuardable(a) ? ""
      : a.de === "camina" ? " Si así fue, escriba GUARDAR y lo anoto." : " Si así lo marca su aparato, escriba GUARDAR y lo anoto como lectura rara.");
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
      // GUARDAR confirma la última lectura rara, si llegó hace 10 minutos o menos. Se anota con su hora y marcada como rara.
      if (esGuardar(s)) {
        const p = u.rara; delete u.rara;
        const vale = p && new Date(cuando) - new Date(p.cuando) <= RARA_MIN * 60000;
        if (vale) sal.registro = { cuando: p.cuando, accion: p.accion, texto: p.texto, rara: true };
        di(respuestaGuardar(vale ? p.accion : null));
        return sal;
      }
      const a = interpreta(texto);
      pendienteRara(u, a, cuando, texto);
      if (seAnota(a)) sal.registro = { cuando, accion: a, texto: String(texto).trim().slice(0, 200) };
      di(respuestaWA(a));
      return sal;
    }
  }
}

// La lectura rara que espera un GUARDAR (o nada, si lo último no fue una lectura rara que se pueda guardar).
export function pendienteRara(u, a, cuando, texto) {
  if (raraGuardable(a)) u.rara = { cuando, accion: a, texto: String(texto).trim().slice(0, 200) };
  else delete u.rara;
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
    if (u.rara && ahora - new Date(u.rara.cuando) > RARA_MIN * 60000) delete u.rara;
  }
  for (const u of Object.values(db.usuarios)) if (u.pospuestos?.length) u.pospuestos = u.pospuestos.filter(p => Date.parse(p.cuando) > ahora - 864e5);
  for (const [c, x] of Object.entries(db.codigos)) if (new Date(x.vence) < ahora) { delete db.codigos[c]; n++; }
  const ayer = new Date(ahora); ayer.setDate(ayer.getDate() - 1);
  for (const [t, x] of Object.entries(db.intentos || {})) if (new Date(x.ultimo) < ayer) { delete db.intentos[t]; n++; }
  db.vistos = db.vistos.slice(-1000);
  return n;
}
