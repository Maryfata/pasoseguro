# PasoSeguro

Acompañante para personas con diabetes: glucosa, pastillas, pies, citas, familia y WhatsApp.

- Página: https://maryfata.github.io/pasoseguro/
- App: https://maryfata.github.io/pasoseguro/app/

Se publica sola con GitHub Pages desde la rama `main` de este repositorio: cada cambio que subes aparece en uno o dos minutos.

```
index.html        La landing
tema.js           El botón de modo claro u oscuro (lo único con JavaScript en la landing)
app/              La app (index.html, ilustraciones, íconos, manifest.webmanifest y sw.js)
legal/            Aviso de privacidad, términos, reembolsos, cookies y proveedores
404.html          Página para enlaces rotos, con botones a la app y al inicio
img/              Capturas de la app, compartir.jpg (la vista previa al mandar el enlace) y marca/ (piezas del manual v4)
fuentes/          Atkinson Hyperlegible, Lexend y Fraunces, con su licencia
estilo.css        Estilos de la landing y de los avisos
sitemap.xml       Lista de páginas para Google
bot/              Servidor del bot de WhatsApp (no se publica en la página)
docs/             Plantilla de contrato con proveedores (no se publica)
herramientas/     csp.mjs (política de seguridad), revisa_sitio.mjs (prueba de las páginas), secretos.mjs y pruebas/ (la regla del punto tibio, la rutina de pies, tus zapatos, los días de enfermedad, las preguntas del ánimo y tu plato) (no se publica)
movil/           La app para Android y iPhone (Capacitor), armada desde app/ (no se publica)
.github/          Pruebas y revisiones de seguridad en cada cambio, la compilación de la app de teléfono y Dependabot
SECURITY.md       Cómo avisarnos de una falla de seguridad y qué protege hoy a PasoSeguro
_config.yml       Le dice a GitHub Pages que no publique bot/, docs/, herramientas/ ni movil/
```

El repositorio es público porque GitHub Pages gratis solo publica repositorios públicos. Cualquiera puede leer el código, también el del bot, pero aquí no hay claves: van en el servidor, en el archivo `.env`, que nunca se sube.

## Cambiar algo desde GitHub

Abre el archivo en github.com, toca el lápiz, haz el cambio y toca **Commit changes**. En uno o dos minutos se ve en la página.

- Textos, avisos legales, el domicilio y `config-ps` se cambian así, sin más.
- Si cambias el código de un `<script>` (los que no dicen `type="application/json"`), corre `node herramientas/csp.mjs` en una terminal o pídeselo a Claude, y sube el cambio. Si no, el navegador no deja correr ese código y la app no abre. GitHub lo revisa en cada cambio: si en **Actions** sale una cruz roja en «Pruebas y seguridad», abre el paso en rojo y te dice qué pasó (política de seguridad, un enlace roto, una llave en el código, una prueba de la regla del punto tibio, de la rutina de pies, de tus zapatos, de los días de enfermedad o de las preguntas del ánimo, o una prueba del bot).

## Publicar en otra cuenta (desde una computadora, sin terminal)

1. Entra a github.com con tu cuenta.
2. Arriba a la derecha toca **+** y luego **New repository**. Ponle `pasoseguro`, déjalo en **Public** y crea el repositorio.
3. En el repositorio vacío toca **uploading an existing file**. Descomprime el zip, entra a la carpeta `pasoseguro` y arrastra todo lo que tiene adentro, carpetas incluidas. Toca **Commit changes**.
4. Ve a **Settings**, luego **Pages**. En **Build and deployment** elige **Deploy from a branch**, la rama **main** y la carpeta **/ (root)**. Guarda.
5. En uno o dos minutos aparece tu dirección: `https://TU-USUARIO.github.io/pasoseguro/`. La app queda en `.../pasoseguro/app/`.
6. Busca `maryfata.github.io/pasoseguro` en `index.html` y `sitemap.xml` y cámbialo por tu dirección, para que la vista previa al compartir y Google apunten a ella.

Si al arrastrar no se suben `.gitignore` ni la carpeta `.github` (en Mac lo que empieza con punto se esconde), crea `.gitignore` con **Add file**, **Create new file**, y copia su contenido del zip. `.github` es opcional: trae las pruebas automáticas y Dependabot.

## La app en tu teléfono (sin tienda de apps)

Abre `https://maryfata.github.io/pasoseguro/app/` en el teléfono:

- **Android (Chrome):** en **Más** toca **Instalar la app**. Si no sale el botón, abre el menú de los tres puntos y elige **Instalar app** o **Agregar a la pantalla principal**.
- **iPhone (Safari):** toca **Compartir** (en iOS 26, si no lo ves, toca primero los tres puntos **•••** junto a la dirección) y luego **Agregar a inicio**.

Queda con el ícono de PasoSeguro, abre a pantalla completa y funciona sin internet. Para comprobarlo: ábrela una vez con internet, pon el teléfono en modo avión y vuelve a abrirla desde el ícono. Debe abrir y dejarte anotar.

Cómo funciona: `app/manifest.webmanifest` le dice al teléfono el nombre, los colores y los íconos (`app/iconos/`). `app/sw.js` guarda una copia de la página, las letras y los dibujos para abrir sin internet. Nunca guarda los registros de la persona ni lo que va al bot.

- La página siempre se pide primero a internet, así que los cambios a `app/index.html` llegan solos.
- Si cambias una imagen o las letras, abre `app/sw.js` y sube la fecha de `VERSION` (por ejemplo `ps-2026-12-08`). Si agregas una imagen nueva, súmala a la lista `BASICOS`.
- La vista previa dentro de Claude no se puede instalar: ahí no se permite la copia sin internet. La instalación es desde GitHub Pages.

### La app de tienda (Android y iPhone)

Se arma con Capacitor en `movil/`, a partir de esta misma carpeta `app/`: cada cambio a la app web llega también a las apps de teléfono. Cómo armarla y qué falta para subirla está en `movil/README.md`. En GitHub, el workflow «App de teléfono» compila un APK de prueba para Android y abre la de iPhone en un simulador.

- **Google Play:** US$25, un solo pago. **App Store:** US$99 al año.
- Las dos tiendas piden que una app de salud la publique una organización, no una cuenta personal.

## Antes de abrir la página al público

- [ ] Domicilio definitivo del responsable. Hoy dice, como referencia provisional, Tecnológico de Monterrey, Campus Guadalajara, en `app/index.html`, `legal/aviso-de-privacidad.html`, `legal/terminos.html` y en el pie de cada página. Búscalo con el editor de GitHub y cámbialo en esos archivos.
- [ ] Revisión del aviso de privacidad y los términos con un abogado.
- [ ] Contrato de tratamiento de datos con cada proveedor que toque datos: plantilla en `docs/contrato-de-encargo.md`.
- [ ] Si conectas el bot, agrega su servidor a la lista de proveedores.
- [ ] Dominio propio (por ejemplo `pasoseguro.app`), en **Settings**, **Pages**, **Custom domain**. Hoy la app vive en `maryfata.github.io`, que comparten todas las páginas de GitHub Pages de esta cuenta: lo que la app guarda en el teléfono lo podría leer otra página publicada en esa misma dirección. Con dominio propio queda aparte. Al cambiarlo, cambia también la dirección en `index.html` y `sitemap.xml`.
- [ ] Para que Google la encuentre más rápido: en Google Search Console agrega `https://maryfata.github.io/pasoseguro/` y envía `sitemap.xml`.

## Conectar el bot de WhatsApp

Los pasos completos están en `bot/README.md`, también para las notas de voz y los recordatorios con el botón «Ya me la tomé». Cuando el bot esté arriba, abre `app/index.html` en GitHub (ícono del lápiz), busca `config-ps` y llena:

```json
{"bot": {"servidor": "https://TU-SERVIDOR", "numero": "52XXXXXXXXXX"}}
```

En el servidor, pon `APP_ORIGEN=https://maryfata.github.io` y `AVISO_URL=https://maryfata.github.io/pasoseguro/legal/aviso-de-privacidad.html`.

## Privacidad de la página

La landing no usa cookies ni rastreadores. Su único JavaScript es `tema.js`, el botón de modo claro u oscuro: guarda tu elección en el navegador (`pasoseguro:tema`, la misma clave que usa la app) solo si lo tocas. Las letras, los íconos y las ilustraciones viven en el propio sitio: no se piden a otros servidores. GitHub Pages ve datos técnicos de cada visita, como la dirección IP, según su propia declaración de privacidad.

Cada página trae su política de seguridad (`Content-Security-Policy`) y no manda la dirección de donde viene al abrir un enlace (`referrer`). La política solo deja correr el código de la propia app, comprobado con su sha256: un código metido desde fuera no corre. Como GitHub Pages no deja poner encabezados, va dentro de cada página, en una etiqueta `<meta>`.

## Licencias

Textos e ilustraciones: equipo PasoSeguro, todos los derechos reservados. Las fuentes Atkinson Hyperlegible, Lexend y Fraunces usan la SIL Open Font License; sus licencias están en `fuentes/`.
