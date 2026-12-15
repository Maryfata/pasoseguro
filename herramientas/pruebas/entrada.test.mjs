// Pruebas de la entrada al abrir la app (el logo que da un paso). Revisan app/index.html sin abrir un navegador;
// las pruebas en el navegador (tiempos, toque para saltarla, sin internet) están en la carpeta del proyecto.
// Correr: node --test "herramientas/pruebas/*.test.mjs". Cada prueba dice en español qué promete la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../app/index.html", import.meta.url), "utf8");
const entrada = html.slice(html.indexOf('<div id="entrada"'), html.indexOf('<div id="esqueleto"'));
const css = html.slice(html.indexOf("/* ---------- entrada al abrir"), html.indexOf("@media print{#entrada"));
const cabeza = html.slice(html.indexOf("<script>"), html.indexOf("</script>"));
const trazos = s => [...s.matchAll(/ d="([^"]*)"/g)].map(m => m[1]);

test("la entrada es lo primero que pinta la página y no la lee el lector de pantalla", () => {
  assert.ok(html.includes('<body>\n<div id="entrada" aria-hidden="true">'), "va justo después de <body>");
  assert.doesNotMatch(entrada, /<(a|button|input|select|textarea)\b|tabindex/, "no tiene nada que reciba el foco");
});

test("las piezas son las del logo horizontal de la barra: mismas plantas, mismo punto tibio y mismo nombre", () => {
  const i = html.indexOf('<header class="topbar"><svg class="logo"');
  const logo = trazos(html.slice(i, html.indexOf("</svg>", i)));
  const piezas = trazos(entrada);
  assert.equal(piezas.length, 3 + 10, "dos plantas, el punto tibio y las 10 letras de PasoSeguro");
  assert.deepEqual(piezas.slice(0, 3), [logo[1], logo[0], logo[2]], "planta izquierda, derecha (con su hueco) y punto");
  assert.equal(piezas.slice(3).join(" ").replace(/\s+/g, " "), logo[3].replace(/\s*M/g, " M").trim().replace(/\s+/g, " "), "el nombre, letra por letra");
  assert.equal((entrada.match(/#F26B2A/g) || []).length, 1, "un solo punto tibio");
  assert.doesNotMatch(entrada, /gradient|filter|shadow/i, "sin degradados ni sombras (manual de marca)");
});

test("solo se mueven transform y opacity, sin girar el logo", () => {
  const cuadros = [...css.matchAll(/@keyframes (ent-[\w-]+)\{(.*)\}\s*$/gm)];
  assert.ok(cuadros.length >= 6, "están los cuadros clave de la entrada");
  for (const [, nombre, cuerpo] of cuadros) {
    const props = [...cuerpo.matchAll(/([a-z-]+):/g)].map(m => m[1]);
    for (const p of props) assert.ok(p === "opacity" || p === "transform", `${nombre} anima ${p}`);
    assert.doesNotMatch(cuerpo, /rotate|skew/, `${nombre} no gira ni deforma el logo`);
  }
  assert.match(css, /\.entrada:not\(\.anda\) #entrada \*\{animation-play-state:paused\}/, "espera al primer cuadro para arrancar");
});

test("sale cada vez que se abre la app, se suaviza con «reducir movimiento», se salta con un toque y no tapa la bienvenida", () => {
  assert.doesNotMatch(cabeza, /sessionStorage\.setItem\("pasoseguro:entrada"/, "ya no se apaga por el resto de la sesión");
  assert.match(cabeza, /sessionStorage\.getItem\("pasoseguro:entrada"\) === "no"/, "solo las pruebas automáticas la apagan");
  assert.match(cabeza, /addEventListener\("visibilitychange"/, "al volver a la app después de un rato, sale otra vez");
  assert.match(cabeza, /dialog\[open\]/, "no sale encima de un diálogo abierto");
  assert.match(cabeza, /document\.hidden\) return requestAnimationFrame\(cuadro\)/, "si la app abre escondida, espera a estar a la vista");
  assert.match(cabeza, /prefers-reduced-motion: reduce/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{html\.entrada #entrada \.ent-fondo\{animation:ent-reloj[^}]*!important\}html\.entrada #entrada \.ent-logo\{animation:ent-aparece/, "con reducir movimiento el logo se enciende y se apaga, sin moverse");
  assert.match(css, /@keyframes ent-aparece\{from\{opacity:0\}to\{opacity:1\}\}/);
  assert.match(cabeza, /addEventListener\("pointerdown", salta, true\); addEventListener\("keydown", salta, true\)/);
  assert.match(cabeza, /performance\.now\(\) - desde < 500\) return/, "un toque sin querer en el primer medio segundo no la borra");
  assert.match(cabeza, /setTimeout\(function \(\) \{ lista = true; sale\(\); \}, 4000\)/, "siempre se va, aunque algo falle");
  assert.match(html, /trasEntrada\(\(\) => abreBienvenida\(1\)\)/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)\{\*\{animation:none!important/, "la regla general sigue apagando animaciones");
});
