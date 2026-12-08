# Seguridad de PasoSeguro

## Cómo avisarnos de una falla

Si encuentras una falla de seguridad, por favor no abras un *issue* público. Avísanos en privado:

- En GitHub: pestaña **Security**, botón **Report a vulnerability**. Solo lo vemos tú y nosotros.
- O por correo a jmiguelft15@gmail.com, con «Seguridad» en el asunto.

Te contestamos en menos de 72 horas. Si la falla expuso datos de alguien, le avisamos a esa persona a más tardar 72 horas después de confirmarla, como dice el aviso de privacidad.

## Qué protege hoy a PasoSeguro

**La página y la app** (GitHub Pages)

- Solo HTTPS: GitHub Pages lo fuerza y `github.io` usa HSTS.
- Cada página trae su política de seguridad (CSP). Solo corren los scripts propios, la app por su huella sha256, y nada se carga de otros sitios. No hay publicidad ni rastreadores.
- Lo que anotas se guarda solo en tu teléfono. La página no usa cookies: solo recuerda el modo claro u oscuro si lo cambias.

**El bot de WhatsApp** (servidor propio, ver `bot/README.md`)

- Cada mensaje de Meta se valida con su firma HMAC-SHA256, comparada en tiempo constante. Sin firma válida: 401.
- Idempotente: Meta reintenta mensajes y cada uno cuenta una vez.
- Datos cifrados con AES-256-GCM. HTTPS con Caddy y HSTS, y el bot solo escucha dentro del servidor.
- Límites de peticiones por IP, con bloqueo de 15 minutos tras firmas o tokens falsos.
- Códigos de un solo uso que vencen en 10 minutos. Cinco intentos equivocados bloquean ese número una hora.
- Los tokens de la app se guardan como hash SHA-256 y solo la dirección de la app puede usarlos (CORS).
- Se borra solo lo viejo: registros de más de 24 meses, pláticas sin permiso de más de 30 días y códigos vencidos. El audio de las notas de voz se borra al terminar.
- El servicio corre encerrado (systemd), sin permisos de administrador, y los secretos viven solo en el servidor.

**El repositorio**

- GitHub revisa cada subida y frena las que traen una llave (escaneo de secretos con protección al subir).
- En cada cambio corren las pruebas: política de seguridad, enlaces e imágenes de cada página, búsqueda de llaves y pruebas del bot.
- Dependabot y `npm audit` revisan las dependencias. Hoy el bot no usa ninguna: solo Node.

## Lo que falta, para cuando haya cuentas

Hoy no hay cuentas ni datos de salud en un servidor: todo vive en el teléfono de cada persona. Cuando eso cambie (portal para podólogos, respaldo en la nube), antes de abrirlo hará falta:

- Entrar con enlace mágico (Magic Link): de un solo uso, que venza en 15 minutos y se guarde como hash.
- Sesión en cookie `__Host-` con `Secure`, `HttpOnly` y `SameSite=Lax`, que venza sola, y protección CSRF en cada cambio.
- Permisos por papel (persona, familiar, podólogo, clínica) y aislamiento por clínica (multitenant) con Row Level Security en la base de datos.
- Fotos en almacenamiento privado, con descargas temporales por enlace firmado que vence en minutos.
- Registro de auditoría de quién vio o cambió qué, y una revisión de seguridad independiente antes del piloto con clínicas.
