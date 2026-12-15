# PasoSeguro: reglas para agentes

Este repositorio tiene el sitio, la app web, el bot de WhatsApp y la app de teléfono de PasoSeguro. Lee también `.agents/rules/marca-y-voz.md` antes de escribir textos o diseñar.

## Cómo hablar con Mary

- Escribe en español de México, en frases completas. Empieza por el resultado o por lo que Mary tiene que decidir.
- Mary revisa todo antes de publicarlo. Cuando termines un cambio, dile qué cambió, cómo lo probaste y qué falta.

## Lo que nunca se hace sin el OK de Mary

- Hacer push o fusionar a `main`. `main` publica el sitio y la app en GitHub Pages (https://maryfata.github.io/pasoseguro/) en cuanto cambia.
- Borrar ramas, reescribir historia o forzar un push.
- Cambiar los avisos legales, el aviso de privacidad o la lista de proveedores.
- Agregar dependencias, servicios externos, rastreadores, fuentes o scripts de otros dominios.

Trabaja siempre en una rama (la de la app es `app-movil`; para otra cosa crea una rama nueva) y abre un pull request hacia `main`.

## Autoría de los commits

- Autor y committer: `Maryfata <289533210+Maryfata@users.noreply.github.com>`.
- Sin `Co-Authored-By` ni firmas de herramientas. Solo una línea al final del mensaje que nombre la herramienta: `Con apoyo de Claude Code` o `Con apoyo de Gemini en Antigravity`.

## Cómo está organizado

- `index.html`, `estilo.css`, `tema.js`, `404.html`, `sitemap.xml`: la landing (página de inicio).
- `app/index.html`: toda la app en un archivo (HTML, CSS y JS sin frameworks). Guarda en el teléfono con localStorage; no hay cuentas ni servidor propio.
- `app/sw.js`: copia para usar sin internet. Si cambias imágenes, letras o la app, sube `VERSION` en `sw.js`. La copia nunca guarda registros de la persona.
- `app/manifest.webmanifest`, `app/img/`, `fuentes/`, `img/`: íconos, imágenes y letras locales (Fraunces, Atkinson Hyperlegible, Lexend, licencia OFL).
- `legal/`: aviso de privacidad, cookies, términos, reembolsos y proveedores.
- `bot/`: bot de WhatsApp en Node sin dependencias, con archivo cifrado (AES-256-GCM). Habla de usted.
- `movil/`: app de teléfono con Capacitor 9. `arma.mjs` copia `app/` y `fuentes/` a `www/`. El CLI de Capacitor pide Node 24. Las compilaciones de Android e iPhone corren en GitHub Actions (workflow «App de teléfono»).
- `herramientas/`: `csp.mjs`, `revisa_sitio.mjs`, `secretos.mjs` y las pruebas en `herramientas/pruebas/`.
- `.github/`: workflow «Pruebas y seguridad» y Dependabot.
- `_config.yml`: Jekyll publica todo salvo lo que está en `exclude`. Si agregas archivos que no deben salir en la página (como este `AGENTS.md`), agrégalos a `exclude`.

## Antes de dar un cambio por bueno

1. Si tocaste cualquier `<script>` o estilo en línea, corre `node herramientas/csp.mjs`. Si no, la política de seguridad bloquea el script y la app no abre. Para revisar sin cambiar: `node herramientas/csp.mjs --revisar`.
2. Pruebas de la lógica: `node --test "herramientas/pruebas/*.test.mjs"` (con comillas; con la carpeta sola falla en Node 22).
3. Revisión del sitio y de secretos: `node herramientas/revisa_sitio.mjs` y `node herramientas/secretos.mjs`.
4. Si tocaste el bot: `cd bot && npm test`.
5. Abre la app en un servidor local (`python3 -m http.server 8150`) y revísala en teléfono (390 px) y computadora, en modo claro y oscuro.

## Cómo está escrita la app

- La lógica que se prueba va entre marcas `// >>> núcleo de X` y `// <<< núcleo de X`. `herramientas/pruebas/nucleo.mjs` la saca para las pruebas. Si agregas lógica, ponla en un núcleo y agrega su prueba.
- Todo lo que se pinta con datos de la persona pasa por `esc()`.
- La app guarda cada 4 segundos.
- Si lo guardado no abre, hay una copia en `pasoseguro:datos:respaldo`. El tema va en `pasoseguro:tema` («claro» u «oscuro»; sin clave sigue al teléfono).
- Una cosa por pantalla, uno o dos toques, botones de 44 px o más.

## Reglas de salud que no se cambian sin Mary

- Punto tibio: se compara una zona con la misma zona del otro pie, sin redondear (2.24 °C sí cuenta). Un día de más de 2.2 °C pide volver a medir; el aviso se confirma si el mismo punto sigue tibio dos días seguidos (IWGDF 2023). Esta regla de dos días llega con el PR #5. Sin aviso, no hay punto.
- Lecturas imposibles (glucosa fuera de 20-600, presión fuera de 70-250/40-150, pies fuera de 15-40 °C): avisar, dejar corregir y, si la persona la deja igual, guardarla marcada como rara. Las raras no cuentan en promedios ni avisos.
- La app nunca diagnostica, nunca dice qué medicina dejar y nunca usa la palabra «diagnóstico».
- Urgencias: 911 y el médico. Línea de la Vida: 800 911 2000.
- Los módulos 1 y 3 a 7 están publicados pero falta su revisión clínica. No cambies sus cortes (por ejemplo, 70 mg/dL para bajas) sin que Mary lo pida.
- Cada dato de salud que se muestre lleva su fuente (por ejemplo IWGDF 2023, ADA 2026, CDC 2024).

## Cuestionarios con licencia

- PHQ-2: ya está en la app (módulo 6).
- T2-DDAS CORE (8 preguntas, en español): licencia gratis del Behavioral Diabetes Institute solo para el piloto 2027. Máximo 50 participantes, una vez al mes, máximo 600 aplicaciones y hasta el 31 de diciembre de 2027. No se cambia la redacción, las opciones ni el puntaje; se da crédito al BDI y no se presenta como diagnóstico. Ya está armado en la rama `ddas-core` (solo con código de participante y solo en 2027); no lo pases a `main` sin Mary. La app debe contar participantes y aplicaciones y dejar de ofrecerlo después del 31 de diciembre de 2027.

## Privacidad

Rastreadores apagados hasta que la persona diga sí, y rechazar igual de fácil. Casillas nunca premarcadas. Permiso de novedades aparte. Registrar quién aceptó y cuándo. Permiso del tutor para menores. Descargar y borrar todo. Borrado automático de lo viejo. Cifrado. Botón Escuchar solo con voces del teléfono, nunca voces en línea. Nunca subas datos de personas, llaves, archivos `.env` ni certificados al repositorio.
