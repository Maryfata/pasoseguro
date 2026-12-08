// PasoSeguro · modo claro u oscuro de la página.
// Si no tocas nada, la página sigue a tu teléfono. Si tocas el botón, recuerda tu elección en este navegador
// con la clave pasoseguro:tema, la misma que usa la app en Más. Si eliges lo mismo que tu teléfono, la borra.
// No usa cookies ni manda nada a ningún lado.
(function () {
  "use strict";
  var CLAVE = "pasoseguro:tema";
  var raiz = document.documentElement;
  var oscuroTel = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var elegido = valido(lee());
  raiz.classList.add("tema-js");

  function lee() { try { return localStorage.getItem(CLAVE); } catch (e) { return null; } }
  function valido(v) { return v === "claro" || v === "oscuro" ? v : ""; }
  function delTelefono() { return oscuroTel && oscuroTel.matches ? "oscuro" : "claro"; }
  function guarda(v) {
    elegido = v;
    // Si el navegador no deja guardar, el cambio dura mientras la página esté abierta.
    try { if (v) localStorage.setItem(CLAVE, v); else localStorage.removeItem(CLAVE); } catch (e) {}
  }

  function aplica() {
    if (elegido) raiz.setAttribute("data-theme", elegido === "oscuro" ? "dark" : "light");
    else raiz.removeAttribute("data-theme");
    // Imágenes con versión oscura: <source data-oscuro media="(prefers-color-scheme: dark)">.
    var media = elegido ? (elegido === "oscuro" ? "all" : "not all") : "(prefers-color-scheme: dark)";
    var fuentes = document.querySelectorAll("source[data-oscuro]");
    for (var i = 0; i < fuentes.length; i++) {
      if (fuentes[i].getAttribute("media") !== media) fuentes[i].setAttribute("media", media);
    }
    // Color de la barra del navegador.
    var metas = document.querySelectorAll('meta[name="theme-color"][media]');
    for (var j = 0; j < metas.length; j++) {
      var m = metas[j], original = m.getAttribute("data-media") || m.getAttribute("media");
      m.setAttribute("data-media", original);
      var paraOscuro = /dark/.test(original);
      m.setAttribute("media", !elegido ? original : (elegido === "oscuro") === paraOscuro ? "all" : "not all");
    }
    var esquema = document.querySelector('meta[name="color-scheme"]');
    if (esquema) esquema.setAttribute("content", elegido ? (elegido === "oscuro" ? "dark" : "light") : "light dark");
  }

  function cambia() {
    var nuevo = (elegido || delTelefono()) === "oscuro" ? "claro" : "oscuro";
    guarda(nuevo === delTelefono() ? "" : nuevo);
    aplica();
  }

  function listo() {
    var boton = document.getElementById("tema");
    if (boton) boton.addEventListener("click", cambia);
    aplica();
  }

  aplica();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", listo);
  else listo();
  // Si cambias el modo en otra pestaña (o en la app), esta página también cambia.
  window.addEventListener("storage", function (e) {
    if (e.key === CLAVE || e.key === null) { elegido = valido(lee()); aplica(); }
  });
})();
