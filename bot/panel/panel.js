// Panel del piloto. La clave vive solo en esta pestaña (en memoria): al cerrar o recargar, se pide otra vez.
"use strict";
let clave = "";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const NIVEL = { bajo: "poca o ninguna", moderado: "moderada", alto: "alta" };
const ESTADO = { activo: "Activo", apagado: "Apagado", retirado: "Se salió" };
const dia = iso => iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "";
async function pide(ruta, opciones = {}) {
  const r = await fetch(ruta, { ...opciones, headers: { ...(opciones.headers || {}), Authorization: `Bearer ${clave}`, ...(opciones.body ? { "Content-Type": "application/json" } : {}) } });
  if (r.status === 401) { salir("Clave equivocada."); throw new Error("clave"); }
  return r;
}
function salir(texto = "") { clave = ""; $("panel").hidden = true; $("entrada").hidden = false; $("entrada").classList.remove("sale"); $("plantas").className = "plantas"; $("clave").value = ""; $("msj").textContent = ""; if (texto) { alerta(texto); tropieza(); } $("clave").focus(); }
function alerta(t) { let p = $("f-entrar").querySelector(".err"); if (!p) { p = document.createElement("p"); p.className = "err"; p.setAttribute("role", "alert"); $("f-entrar").after(p); } p.textContent = t; }
// ---------- la entrada animada (solo adorno: los mensajes dicen todo) ----------
const quieto = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = ms => new Promise(r => setTimeout(r, quieto() ? 0 : ms));
function plantas(...clases) { const p = $("plantas"); p.className = "plantas"; void p.offsetWidth; p.classList.add(...clases); }
// Cada letra de la clave es un paso: izquierda, derecha, izquierda…
$("clave").addEventListener("input", e => { if (e.inputType?.startsWith("insert")) plantas($("clave").value.length % 2 ? "paso-i" : "paso-d"); });
function tropieza() { const p = $("plantas"); p.classList.remove("revisa"); void p.offsetWidth; p.classList.add("tropieza"); }
async function carga() {
  const r = await pide("/panel/api/resumen"); const d = await r.json();
  $("cifras").innerHTML = `<div><b>${d.usados}</b>participantes de 50</div><div><b>${d.libres}</b>códigos sin usar</div><div><b>${d.aplicaciones}</b>cuestionarios de ${d.tope}</div>`;
  $("filas").innerHTML = d.filas.length ? d.filas.map(f => `<tr>
    <th scope="row">${esc(f.codigo)}</th>
    <td><input aria-label="Apodo de ${esc(f.codigo)}" value="${esc(f.alias)}" data-alias="${esc(f.codigo)}" maxlength="60" ${f.estado === "retirado" ? "disabled" : ""}></td>
    <td class="estado-${f.estado}">${ESTADO[f.estado]}${f.estado === "activo" && !f.enUso && !f.entro ? " (sin teléfono)" : ""}</td>
    <td>${dia(f.entro)}</td><td>${f.resultados} de 12</td>
    <td>${f.ultimo ? `${dia(f.ultimo.k + "T12:00:00")}: ${f.ultimo.puntaje.toFixed(1)}, ${NIVEL[f.ultimo.nivel]}` : '<span class="vacio">—</span>'}</td>
    <td><div class="acc">${f.estado === "retirado" ? "" : `${f.estado === "apagado" ? `<button type="button" data-que="encender" data-cod="${esc(f.codigo)}">Encender</button>` : `<button type="button" data-que="apagar" data-cod="${esc(f.codigo)}">Apagar</button>`}${f.enUso && !f.resultados ? `<button type="button" data-que="liberar" data-cod="${esc(f.codigo)}">Liberar teléfono</button>` : ""}`}</div></td></tr>`).join("")
    : '<tr><td colspan="7" class="vacio">Todavía nadie entra al piloto.</td></tr>';
}
async function haz(codigo, que, alias) {
  const r = await pide("/panel/api/accion", { method: "POST", body: JSON.stringify({ codigo, que, alias }) });
  const d = await r.json().catch(() => ({}));
  $("msj").textContent = r.ok ? ({ apagar: `Apagamos ${codigo}: ya no le salen las preguntas.`, encender: `Encendimos ${codigo}.`, liberar: `Liberamos ${codigo}: puede entrar en otro teléfono.`, alias: "Guardamos el apodo." })[que] : `No se pudo: ${d.error || r.status}.`;
  await carga();
}
$("f-entrar").addEventListener("submit", async e => {
  e.preventDefault(); clave = $("clave").value;
  const b = $("f-entrar").querySelector("button"); b.disabled = true; b.textContent = "Revisando…"; plantas("revisa");
  try {
    await carga();
    $("f-entrar").nextElementSibling?.classList.contains("err") && $("f-entrar").nextElementSibling.remove();
    plantas("listo"); $("entrada").classList.add("sale"); await espera(650);
    $("entrada").hidden = true; $("panel").hidden = false; $("cod").focus();
  } catch (err) { if (err?.message !== "clave") { alerta("No pudimos llegar al servidor. Revisa la conexión e inténtalo otra vez."); tropieza(); } }
  finally { b.disabled = false; b.textContent = "Entrar"; }
});
$("f-codigo").addEventListener("submit", e => { e.preventDefault(); haz($("cod").value, "apagar"); });
$("b-encender").addEventListener("click", () => haz($("cod").value, "encender"));
$("filas").addEventListener("click", e => { const b = e.target.closest("[data-que]"); if (b) haz(b.dataset.cod, b.dataset.que); });
$("filas").addEventListener("change", e => { const i = e.target.closest("[data-alias]"); if (i) haz(i.dataset.alias, "alias", i.value); });
$("b-csv").addEventListener("click", async () => {
  const r = await pide("/panel/api/csv"); const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: `piloto-ddas-${new Date().toISOString().slice(0, 10)}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("b-salir").addEventListener("click", () => salir());
