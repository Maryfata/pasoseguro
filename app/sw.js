// PasoSeguro: guarda una copia de la app en el teléfono para que abra sin internet.
// Solo guarda archivos de la app (página, letras, dibujos e íconos). Nunca guarda tus registros
// ni lo que va al bot de WhatsApp: eso no pasa por aquí.
// La página siempre se pide primero a internet. Las letras, dibujos e íconos salen de la copia:
// si cambias una imagen o las letras, sube VERSION para que los teléfonos bajen lo nuevo.
const VERSION = "ps-2026-12-14";
const RAIZ = new URL("./", self.location).href;
const BASICOS = [
    "./",
    "manifest.webmanifest",
    "iconos/icono-192.png",
    "iconos/icono-512.png",
    "iconos/icono-maskable-192.png",
    "iconos/icono-maskable-512.png",
    "iconos/apple-touch-icon.png",
    "../fuentes/fuentes.css",
    "../fuentes/atkinson-hyperlegible-400.woff2",
    "../fuentes/atkinson-hyperlegible-400i.woff2",
    "../fuentes/atkinson-hyperlegible-700.woff2",
    "../fuentes/fraunces-400.woff2",
    "../fuentes/fraunces-400i.woff2",
    "../fuentes/fraunces-600.woff2",
    "../fuentes/fraunces-600i.woff2",
    "../fuentes/fraunces-700.woff2",
    "../fuentes/lexend-400.woff2",
    "../fuentes/lexend-500.woff2",
    "../fuentes/lexend-600.woff2",
    "../fuentes/lexend-700.woff2",
    "img/aprender-frasco.webp",
    "img/aprender-globulos.webp",
    "img/aprender-nervio.webp",
    "img/aprender-tenis.webp",
    "img/citas-celular.webp",
    "img/equipo-impresion.webp",
    "img/fondo-papel.jpg",
    "img/fondo-tinta.jpg",
    "img/hoy-plantas-aviso-izq.webp",
    "img/hoy-plantas-aviso.webp",
    "img/hoy-plantas.webp",
    "img/medicinas-pastillas.webp",
    "img/patrones-puntos.webp",
    "img/pies-termometro.webp",
    "img/rangos-glucometro.webp",
    "img/sticker-dos-punto-dos.webp",
    "img/sticker-hecho-en-gdl.webp",
    "img/sticker-paso-a-paso.webp",
    "img/sticker-sigue-caminando.webp",
    "img/sticker-tu-dia-completo.webp"
];

// Lo que la app necesita para abrir sin internet va primero y junto; los dibujos, uno por uno: si uno falla en una red lenta,
// la app igual queda lista sin internet y ese dibujo se baja la próxima vez que se vea.
const CRITICOS = BASICOS.filter(x => !x.startsWith("img/"));
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(CRITICOS);
    await Promise.allSettled(BASICOS.filter(x => !CRITICOS.includes(x)).map(x => c.add(x)));
  }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith("ps-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Trae de internet y guarda una copia. Devuelve la respuesta y una promesa que termina al guardar.
function traeYGuarda(r, clave, soloPagina) {
  let guardado = Promise.resolve();
  const res = fetch(r).then(x => {
    const html = (x.headers.get("content-type") || "").includes("text/html");
    if (x.ok && x.type === "basic" && (!soloPagina || html)) {
      const copia = x.clone();
      guardado = caches.open(VERSION).then(c => c.put(clave, copia)).catch(() => {});
    }
    return x;
  });
  return { res, guardado: res.then(() => guardado, () => {}) };
}

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || r.headers.has("range")) return;
  const u = new URL(r.url);
  // El bot de WhatsApp y cualquier otro sitio van directo por internet, sin copia.
  if (u.origin !== self.location.origin || u.pathname.includes("/api/")) return;
  if (r.mode === "navigate") {
    // La página: primero internet, para tener lo más nuevo. Sin internet, o si tarda más de 3.5 s, la copia.
    const t = traeYGuarda(r, RAIZ, true);
    e.waitUntil(t.guardado);
    e.respondWith(primeroRed(t.res));
    return;
  }
  // Letras, dibujos e íconos: la copia al instante. Si no hay copia, de internet, y se guarda.
  let fin; e.waitUntil(new Promise(ok => (fin = ok)));
  e.respondWith((async () => {
    const c = await caches.match(r).catch(() => null);
    if (c) { fin(); return c; }
    const t = traeYGuarda(r, r, false);
    t.guardado.then(fin);
    return t.res.catch(() => Response.error());
  })());
});

// Un error del servidor (500, 502, 503) o la página de un wifi público no son la app: con eso también sale la copia.
async function primeroRed(deRed) {
  try {
    const x = await Promise.race([deRed, new Promise((_, no) => setTimeout(() => no(new Error("lenta")), 3500))]);
    if (!x.ok || !(x.headers.get("content-type") || "").includes("text/html")) throw new Error("no es la app");
    return x;
  } catch {
    return (await caches.match(RAIZ)) || deRed;
  }
}
