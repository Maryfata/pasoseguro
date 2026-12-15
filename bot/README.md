# Bot de WhatsApp de PasoSeguro

La persona le escribe al bot desde su WhatsApp ("glucosa 130", "ya me tomé la pastilla", "caminé 20 minutos"), o se lo dice en una nota de voz, y lo que manda aparece en su app. A la hora de cada pastilla le llega un recordatorio con un botón «Ya me la tomé». El bot pide permiso antes de guardar nada, guarda cifrado y borra todo cuando se lo piden. No usa dependencias: solo Node 20 o más nuevo.

## En corto

- Tu chip va en la API de WhatsApp de Meta (Cloud API). El bot contesta solo.
- El bot vive en una máquina gratis de Oracle Cloud, con una dirección gratis de DuckDNS y HTTPS gratis con Caddy.
- Las notas de voz se pasan a texto en esa misma máquina, con whisper.cpp. El audio no sale a ninguna otra empresa y se borra enseguida.
- Los recordatorios los manda el bot a la hora que la persona puso en su app, juntando las pastillas de la misma hora en un solo mensaje.
- Para un piloto chico puede salir en $0 o en unos cuantos dólares al mes: Meta no cobra los primeros 1,000 mensajes de servicio del mes por número.
- Te toma una tarde, con calma. Las notas de voz y los recordatorios por plantilla son opcionales y se agregan después.

## Tu chip: dos caminos

| | A. Solo API (la recomendada) | B. App y API juntas |
|---|---|---|
| Qué es | El número vive en la API y el bot contesta. | Sigues usando WhatsApp Business en el teléfono y la API al mismo tiempo (Meta le llama coexistencia). |
| Qué pide | Que el chip reciba SMS o llamadas. Si ese número ya tiene WhatsApp, primero borras esa cuenta. | WhatsApp Business 2.24.17 o más nueva, y conectar el número con el flujo de registro de un proveedor de Meta. |
| Costo | El de la API (abajo). | El de la API más lo que cobre el proveedor. |
| Para el piloto | Sí. | Solo si quieres contestar a mano desde la app. |

## Fase 1. Prueba sin chip (30 minutos)

1. Entra a developers.facebook.com con tu cuenta de Facebook y regístrate como desarrollador.
2. En **Mis apps** crea una app de tipo negocio con el caso de uso de WhatsApp. Conéctala a un portafolio comercial; si no tienes, se crea ahí mismo.
3. En **WhatsApp, Configuración de la API** ya hay un número de prueba gratis. Agrega tu celular como destinatario y manda el mensaje de prueba.

## Fase 2. Servidor gratis (una o dos horas)

**2.1 La máquina.** Crea tu cuenta en oracle.com/cloud/free (pide tarjeta para verificar; lo Always Free no se cobra). Como región de inicio elige una de México, Querétaro o Monterrey, para que los datos se queden en México: después no se puede cambiar. En **Compute, Instances, Create instance** elige Ubuntu 24.04. Si vas a usar notas de voz, elige `VM.Standard.A1.Flex` con 1 OCPU y 6 GB (Ampere, también Always Free): whisper necesita memoria. Si no hay lugar, `VM.Standard.E2.1.Micro` (AMD, 1 GB) alcanza para el bot sin notas de voz. Descarga la llave SSH.

**2.2 Abre la puerta.** En la red de la máquina (VCN, lista de seguridad) agrega reglas de entrada TCP 80 y 443 desde `0.0.0.0/0`.

**2.3 La dirección.** En duckdns.org entra con GitHub o Google, crea `pasoseguro-bot` y pon la IP pública de tu máquina.

**2.4 Instala.** Desde tu computadora, en la carpeta del zip:

```
ssh -i llave.key ubuntu@TU-IP
sudo iptables -I INPUT 6 -p tcp -m state --state NEW --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -p tcp -m state --state NEW --dport 443 -j ACCEPT
sudo netfilter-persistent save
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs caddy
exit
scp -i llave.key -r bot ubuntu@TU-IP:~/pasoseguro-bot
```

Otra vez en la máquina (`ssh -i llave.key ubuntu@TU-IP`):

```
cd ~/pasoseguro-bot && npm test
# El bot corre con su propio usuario y su código en /opt, de solo lectura para él (ver despliegue/pasoseguro-bot.service).
sudo useradd --system --no-create-home --shell /usr/sbin/nologin pasoseguro
sudo mkdir -p /opt/pasoseguro-bot && sudo cp -r ~/pasoseguro-bot/. /opt/pasoseguro-bot/ && sudo chown -R root:root /opt/pasoseguro-bot
sudo cp .env.ejemplo /etc/pasoseguro-bot.env && sudo chmod 600 /etc/pasoseguro-bot.env
sudo nano /etc/pasoseguro-bot.env
sudo cp despliegue/pasoseguro-bot.service /etc/systemd/system/
sudo cp despliegue/Caddyfile /etc/caddy/Caddyfile
sudo systemctl enable --now pasoseguro-bot && sudo systemctl reload caddy
curl https://pasoseguro-bot.duckdns.org/salud
```

La última línea debe responder `{"ok":true}`. Las imágenes de Ubuntu de Oracle traen un firewall propio: por eso van las líneas de `iptables`.

## Fase 3. Conecta Meta con tu servidor

1. En `/etc/pasoseguro-bot.env` llena: `WHATSAPP_VERIFY_TOKEN` (inventa uno largo), `CLAVE_DATOS` (`openssl rand -base64 32`), `APP_ORIGEN=https://TU-USUARIO.github.io` y `AVISO_URL` con la dirección de tu aviso de privacidad en GitHub.
2. En la app de Meta, **WhatsApp, Configuración**: URL `https://pasoseguro-bot.duckdns.org/webhook` y el mismo token de verificación. Verifica, guarda y suscríbete al campo `messages`.
3. **Configuración de la app, Básica**: copia el secreto de la app a `WHATSAPP_APP_SECRET` y pon la dirección del aviso de privacidad.
4. Token permanente: en business.facebook.com, **Configuración, Usuarios del sistema**, crea uno con rol de administrador, asígnale la app y tu cuenta de WhatsApp, y genera un token con `whatsapp_business_messaging` y `whatsapp_business_management`. Va en `WHATSAPP_TOKEN`.
5. Pon en `WHATSAPP_PHONE_ID` el identificador del número de prueba, reinicia con `sudo systemctl restart pasoseguro-bot` y escríbele: hola, sí, ACEPTO, glucosa 130.

## Fase 4. Tu chip (camino A)

1. Pon el chip en cualquier teléfono y revisa que le lleguen SMS. Si ese número tiene WhatsApp, borra esa cuenta desde la app (Ajustes, Cuenta, Eliminar cuenta).
2. En **WhatsApp Manager, Números de teléfono**, agrega el número con el nombre visible "PasoSeguro" y confirma con el código que te llegue.
3. Regístralo con un PIN de 6 dígitos que inventes y guardes:

```
curl -X POST "https://graph.facebook.com/v27.0/ID_DEL_NUMERO/register" \
  -H "Authorization: Bearer TU_TOKEN" -H "Content-Type: application/json" \
  -d '{"messaging_product":"whatsapp","pin":"123456"}'
```

4. Cambia `WHATSAPP_PHONE_ID` por el identificador del chip y reinicia el bot.
5. En GitHub abre `app/index.html`, busca `config-ps` y pon la dirección del servidor y el número del bot (solo dígitos, con 52).

## Notas de voz (opcional, 30 minutos)

La persona manda un audio como "ya me tomé la metformina". El bot lo baja de Meta, lo pasa a texto en tu máquina con whisper.cpp, borra el audio y contesta "Escuché: «ya me tomé la metformina». Anoté su pastilla." Siempre repite lo que escuchó, para que la persona vea si le entendió bien.

En la máquina:

```
sudo apt-get install -y ffmpeg git cmake build-essential
sudo git clone https://github.com/ggml-org/whisper.cpp /opt/whisper.cpp
cd /opt/whisper.cpp
sudo sh ./models/download-ggml-model.sh base
sudo cmake -B build
sudo cmake --build build -j --config Release
ffmpeg -loglevel error -i samples/jfk.wav -ar 16000 -ac 1 /tmp/prueba.wav && ./build/bin/whisper-cli -m models/ggml-base.bin -f /tmp/prueba.wav -nt
```

La última línea debe escribir lo que dice el audio de ejemplo (en inglés). Luego agrega a `/etc/pasoseguro-bot.env`:

```
WHISPER_CLI=/opt/whisper.cpp/build/bin/whisper-cli
WHISPER_MODELO=/opt/whisper.cpp/models/ggml-base.bin
```

Reinicia con `sudo systemctl restart pasoseguro-bot`. Al arrancar, el registro (`journalctl -u pasoseguro-bot -n 5`) dice "Notas de voz: sí". Mándale una nota de voz para probar.

- Usa el modelo `base` (el que habla varios idiomas, no `base.en`). Usa unos 400 MB de memoria.
- Si entiende mal seguido, prueba `small` (unos 850 MB, más lento) con `sh ./models/download-ggml-model.sh small` y cambia `WHISPER_MODELO`.
- Sin `WHISPER_CLI`, el bot contesta que por ahora no puede escuchar notas de voz y pide que le escriban.

## Recordatorios por WhatsApp

**De dónde salen.** En la app, en Tus medicinas, la persona prende "Mandármelos por WhatsApp" y acepta el permiso. La app manda al bot solo la hora y un texto como "su pastilla de las 8:00 de la mañana". Si en esa hora hay varias, las junta: "sus 2 pastillas de las 8:00 de la mañana". El nombre de la medicina va solo si la persona prende "Decir el nombre de la medicina". Desde WhatsApp también se puede pedir uno con `RECORDAR 8:00`.

**Cómo llegan.** El bot revisa cada medio minuto. A la hora, manda "Es hora de su pastilla de las 8:00 de la mañana. ¿Ya se la tomó?" con dos botones:

- **Ya me la tomé:** queda anotada en la app como tomada.
- **Más tarde:** pregunta otra vez en 30 minutos, hasta 2 veces al día.

Si el servidor estuvo apagado, no manda recordatorios con más de 30 minutos de retraso.

**La regla de las 24 horas.** Meta deja mandar mensajes con botones solo si la persona escribió en las últimas 24 horas. Tocar un botón cuenta, así que quien contesta cada día casi siempre tiene la conversación abierta. Si pasaron más de 24 horas, Meta solo deja mandar una plantilla aprobada. Sin plantilla, ese recordatorio se ve en la app pero no llega por WhatsApp.

**Crea la plantilla.** En business.facebook.com, **WhatsApp Manager, Plantillas de mensajes, Crear plantilla**:

1. Categoría: **Utilidad**. Nombre: `recordatorio_pastilla`. Idioma: **Español (MEX)**.
2. Cuerpo: `Hola, es hora de {{1}}. Toque un botón para anotarlo en su app.` Como ejemplo de la variable, pon `su pastilla de las 8:00 de la mañana`.
3. Botones de **respuesta rápida**: `Ya me la tomé` y `Más tarde`.
4. Envíala. Meta suele aprobarla en minutos y puede tardar hasta 24 horas.
5. Ya aprobada, agrega `PLANTILLA_RECORDATORIO=recordatorio_pastilla` y `PLANTILLA_IDIOMA=es_MX` al archivo de variables y reinicia el bot.

Los botones de la plantilla tienen texto fijo: aunque el recordatorio sea de 2 pastillas, el botón dice "Ya me la tomé" y las anota todas.

## Fase 5. Antes de invitar al piloto

Mientras falte algo de esta lista, deja el bot en **modo de prueba**: en `.env`, `SOLO_NUMEROS` con tu celular y el de tu equipo, separados por comas (con lada, por ejemplo `5213312345678`). Así el bot no guarda ni contesta a nadie más. Quítalo solo cuando estén publicados el aviso y la carta de consentimiento, los revisó un abogado y llegó el dictamen favorable del comité de ética.

- [ ] Hay dictamen favorable del comité de ética y la carta de consentimiento final (con folio y el nombre del investigador principal) está publicada.

- [ ] El aviso de privacidad ya está publicado en GitHub Pages.
- [ ] Aceptaste los términos de tratamiento de datos de Meta y de Oracle, y agregaste Oracle a la lista de proveedores de la app.
- [ ] Probaste el permiso de un menor con dos teléfonos, y también BAJA, BORRAR y MIS DATOS.
- [ ] Mandaste una nota de voz y el bot repitió bien lo que dijiste.
- [ ] Te llegó un recordatorio con la conversación abierta y otro, con la plantilla, después de un día sin escribirle al bot. Tocaste «Ya me la tomé» y se vio en la app.
- [ ] El bot guarda solo una copia diaria cifrada en `/var/lib/pasoseguro-bot/respaldos` (las últimas 7). Cada semana bájala fuera del servidor (`sudo scp` a tu compu o a un almacenamiento propio) y guarda `CLAVE_DATOS` en otro lugar. Sin la clave, nadie puede leer la copia. Prueba de vez en cuando que una copia abre.

## Cuánto cuesta

Desde el 1 de octubre de 2026, Meta cobra los mensajes de servicio (los que el bot manda dentro de las 24 horas) después de los primeros 1,000 del mes por número. Las plantillas de utilidad se cobran siempre, aunque la conversación esté abierta.

| Qué | Costo en México |
|---|---|
| Mensajes de servicio: respuestas del bot y recordatorios con botones dentro de las 24 horas | Gratis los primeros 1,000 del mes por número. Después, US$0.0085 cada uno. |
| Recordatorios con plantilla de utilidad (fuera de las 24 horas) | US$0.0085 cada uno. No entran en los 1,000 gratis. |
| Mensajes de marketing | US$0.0397 cada uno. No se usan. |
| Notas de voz | Las manda la persona: a ti no te cuestan. Pasarlas a texto en tu máquina es gratis. |
| Servidor Oracle Always Free, DuckDNS, Caddy, whisper.cpp y GitHub Pages | $0 |
| Chip | Solo la recarga para que no venza. |

Ejemplo por persona, al mes: si manda unos 3 mensajes al día, son cerca de 90 respuestas. Con 2 recordatorios al día (mañana y noche) y su respuesta al tocar el botón, son otros 120 mensajes. En total, unos 210.

- **5 personas:** unos 1,050 mensajes. Casi todo entra en los 1,000 gratis: menos de US$1 al mes.
- **10 personas:** unos 2,100 mensajes. Se cobran 1,100, unos US$9.35 al mes.
- **10 personas solo con recordatorios** (sin escribirle al bot): unos 1,200 mensajes. Se cobran 200, unos US$1.70 al mes.

Los recordatorios que salen con plantilla se suman aparte, a US$0.0085 cada uno.

Para gastar lo menos posible durante el piloto:

1. Empieza con 5 a 10 personas.
2. Deja que la app junte las pastillas de la misma hora en un solo recordatorio.
3. Contesta una vez por mensaje.
4. Prende la plantilla solo si hace falta: sin ella, el recordatorio llega cuando la conversación está abierta y se ve siempre en la app.

Sin verificar tu negocio, Meta te deja iniciar conversaciones con 250 personas distintas al día. Ese límite no cuenta las respuestas a quien te escribió primero.

## Variables

| Variable | Para qué |
|---|---|
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` | Mandar mensajes con la API de Meta. |
| `HOST` | Dónde escucha el bot. Por defecto `127.0.0.1`: solo Caddy, en la misma máquina, le habla. |
| `CONFIAR_PROXY` | `1` (por defecto): para los límites usa la IP que pasa Caddy, solo si la conexión viene de la misma máquina. `0`: nunca. |
| `MAX_CODIGOS` | Cuántos códigos para conectar la app puede haber vigentes a la vez. Por defecto 500. |
| `TOKEN_DIAS` | Si la app no se usa en estos días, su token deja de servir y hay que conectarla otra vez. Por defecto 90. |
| `WHATSAPP_APP_SECRET` | Revisar que cada mensaje venga de Meta (firma `X-Hub-Signature-256`). |
| `WHATSAPP_VERIFY_TOKEN` | La verificación del webhook. |
| `GRAPH_VERSION` | Versión de la API. Por defecto `v27.0`; usa la que muestre tu panel de Meta. |
| `CLAVE_DATOS` | 32 bytes en base64 para cifrar con AES-256-GCM. |
| `ARCHIVO_DATOS` | Dónde se guarda el archivo cifrado. Por defecto `datos.enc`. |
| `APP_ORIGEN` | La dirección exacta de la app. Solo ella puede pedir códigos, jalar el avance y mandar recordatorios. |
| `RETENCION_MESES` | Después de cuántos meses se borran solos los registros. Por defecto 24. |
| `AVISO_URL`, `CORREO_CONTACTO` | Van en el mensaje de permiso y en MIS DATOS. |
| `WHISPER_CLI`, `WHISPER_MODELO` | Notas de voz: dónde está `whisper-cli` y el modelo. Sin ellas, el bot pide que le escriban. |
| `FFMPEG` | Dónde está ffmpeg. Por defecto `ffmpeg`. |
| `WHISPER_HILOS` | Cuántos núcleos usa whisper. Por defecto 1. |
| `AUDIO_MAX_SEGUNDOS` | Se escuchan solo los primeros segundos de cada nota. Por defecto 60. |
| `AUDIO_TMP` | Carpeta temporal del audio. Por defecto `/dev/shm`, que vive en memoria (con el servicio de systemd: `/run/pasoseguro-bot`). |
| `CARPETA_RESPALDOS`, `RESPALDOS_DIAS` | Dónde deja el bot una copia diaria del archivo cifrado y cuántos días guarda. Sin carpeta no hace copias. El servicio usa `/var/lib/pasoseguro-bot/respaldos` y 7 días. |
| `PLANTILLA_RECORDATORIO`, `PLANTILLA_IDIOMA` | La plantilla aprobada para recordatorios fuera de las 24 horas, y su idioma. Por defecto sin plantilla y `es_MX`. |
| `ZONA_HORARIA` | La zona de la hora de los recordatorios. Por defecto `America/Mexico_City`. |

## Cómo platica

1. Alguien nuevo escribe y el bot pregunta si tiene 18 años o más.
2. Si no los tiene, le da un código de 6 dígitos. Su mamá, papá o tutor manda `PERMISO 123456` y su nombre completo desde su propio WhatsApp. Ese mismo tutor puede escribir `BORRAR 123456` para retirar el permiso y borrar todo. Al tutor no se le abre registro propio.
3. Explica qué guarda y pide `ACEPTO`. Con `NO ACEPTO` borra todo. Antes de `ACEPTO` no se guarda ningún registro.
4. Después anota lo que entiende, por texto o por nota de voz, y contesta de usted, sin interpretar la salud. Con "me siento mal" manda a su plan y al 911.

Palabras: `AYUDA`, `MIS DATOS`, `BORRAR` (pide confirmar), `BORRAR TODO`, `BAJA` (no vuelve a escribirle), `ALTA`, `VINCULAR 123456` (el código que da la app), `DESCONECTAR` (la app deja de ver sus datos, por ejemplo si pierde el teléfono; los registros se quedan), `RECORDAR 8:00` (hasta 6), `MIS RECORDATORIOS` y `QUITAR RECORDATORIOS`. Si la persona conecta desde la app, el permiso se da en la app con una casilla sin marcar, y viaja con el código.

## Seguridad y datos

- Cada mensaje que llega se revisa con HMAC-SHA256 y comparación de tiempo constante. Sin firma válida: 401.
- El archivo de datos va cifrado con AES-256-GCM. Si alguien cambia un byte o la clave no es la correcta, el servidor no arranca y no sobrescribe nada.
- Las escrituras son atómicas y en fila, para no perder datos.
- Los registros del servidor nunca llevan el texto ni el número completo.
- Meta reintenta mensajes: cada uno cuenta una vez.
- Cinco códigos equivocados desde un número lo bloquean una hora.
- Los tokens de la app se guardan como hash SHA-256.
- **Límites (rate limiting).** Cada IP puede hacer 120 peticiones por minuto a la API. Pedir códigos para conectar la app: 5 cada 10 minutos por IP, y nunca más de `MAX_CODIGOS` vigentes (si se llena, contesta 503 y «intenta en un minuto»). Firmas falsas, tokens equivocados o verificaciones malas de más bloquean esa IP 15 minutos. Siempre con `429` y `Retry-After`.
- **Solo HTTPS.** El bot escucha en `127.0.0.1` y Caddy pone el certificado, manda a HTTPS y agrega HSTS por un año. Cada respuesta lleva `nosniff`, `no-referrer`, una política de seguridad que no deja cargar nada y `X-Frame-Options: DENY`. Peticiones lentas o gigantes se cortan: hasta 1 MB para los mensajes de Meta, unos pocos KB para la app y 20 segundos por petición (Caddy, además, no deja pasar nada de más de 2 MB).
- **Encierro en el servidor.** El bot corre con su propio usuario `pasoseguro` (sin entrada por SSH), su código en `/opt` es de solo lectura para él, no ve `/home` y tiene topes de memoria, procesos y CPU. El servicio de systemd no tiene permisos de administrador, solo escribe en `/var/lib/pasoseguro-bot` y `/run/pasoseguro-bot`, y no ve el resto de la máquina. Revísalo con `systemd-analyze security pasoseguro-bot`.
- **Secretos.** Viven solo en `/etc/pasoseguro-bot.env` (permiso 600), nunca en GitHub: `.gitignore` deja fuera `.env` y `datos.enc`, y GitHub revisa cada subida y frena las que traen una llave (escaneo de secretos con protección al subir). Si una llave se filtra, cámbiala en Meta y genera otra `CLAVE_DATOS`.
- Se borran solos: registros de más de `RETENCION_MESES`, pláticas sin permiso de más de 30 días y códigos vencidos.
- **Notas de voz.** Solo se escuchan de quien ya dio su permiso. El token de Meta solo viaja a direcciones de Meta por HTTPS. El audio se baja con tope (máximo 2 MB, cortando en cuanto pasa), se revisa su huella SHA-256 y que sea OGG de verdad (empieza con `OggS`; no cuentan la extensión ni el tipo que dice traer), y ffmpeg lo abre solo como OGG y sin internet (`-f ogg -protocol_whitelist file`), para que un archivo disfrazado no lo haga leer otras direcciones ni archivos de la máquina. El audio se guarda en memoria (`/dev/shm`) y se borra en cuanto termina, salga bien o mal. Se guarda solo el texto, cifrado como lo demás. Se escuchan de una en una, para no ahogar la máquina.
- **Por voz solo se anota.** `BORRAR`, `BAJA` y los permisos se escriben, para que un error al escuchar no borre nada.
- **Nada se cree a ciegas (zero trust).** La app no puede darse permisos: el servidor toma solo los campos que espera (permiso, quién firma, versión del aviso y si es menor), limpia el texto, revisa que la versión tenga forma de fecha e ignora lo demás (`role`, `isAdmin` y parecidos no existen aquí). Cada petición ve solo los datos del token que trae: no hay identificadores que se puedan cambiar para ver los de otra persona.
- **Menores, también desde la app.** Si quien conecta la app es menor (o ya dijo por WhatsApp que lo es), su WhatsApp queda conectado pero no guarda nada hasta que su mamá, papá o tutor manda `PERMISO` desde su propio WhatsApp y la persona responde `ACEPTO`. La casilla de la app no basta.
- **Tokens que vencen.** El token de la app deja de servir si no se usa en `TOKEN_DIAS` días (90 por defecto), y `DESCONECTAR` lo quita al momento sin borrar los registros. Conectar otra vez con un código nuevo también reemplaza el anterior.
- **Códigos difíciles de adivinar.** Además de los 5 intentos por número, si entre todos los números hay más de 30 códigos equivocados en 10 minutos, nadie prueba códigos durante 10 minutos.
- **MIS DATOS por la app.** Devuelve lo de la persona sin llaves: ni el token ni el código del tutor, y del tutor solo los últimos 4 dígitos.
- **Detección.** Cada evento de seguridad deja una línea que empieza con `seguridad:` (firma de Meta inválida, token equivocado o vencido, código equivocado, número o IP bloqueados, pausa de códigos), con la IP recortada (`203.0.113.x`) y sin textos ni números completos. Para revisarlo: `journalctl -u pasoseguro-bot --since "1 week ago" | grep seguridad:`. Muchas líneas seguidas de la misma IP o una pausa de códigos son señal de ataque: revisa y, si hace falta, cambia el token y el secreto de Meta.
- **Recordatorios.** La app los manda con el token de la persona: sin token no se aceptan, y sin permiso no se guardan. Se guardan cifrados: hora, texto (máximo 80 letras, sin el nombre de la medicina salvo que la persona lo pida) y si ya se tomó. Apagarlos en la app los borra del servidor. Quién los prendió o apagó, y cuándo, queda en el historial de permisos.

## Si hay una falla de seguridad (menos de 72 horas)

1. Contén: apaga el servidor o cambia el token y el secreto de Meta.
2. Revisa qué datos y de quién, y anótalo con fecha y hora.
3. Avisa a cada persona afectada de inmediato, a más tardar 72 horas después de confirmarlo, por WhatsApp o correo.
4. Corrige la causa, cambia `CLAVE_DATOS` y vuelve a cifrar.

Mensaje base:

> PasoSeguro: el [fecha] encontramos una falla de seguridad que pudo afectar [qué datos]. Ya [qué hicimos]. Le recomendamos [qué hacer]. Si tiene dudas, escríbanos a [correo] o al [teléfono].

## Atajos a propósito

- Un solo archivo cifrado alcanza para el piloto. Con más de unas mil personas, conviene una base de datos cifrada.
- El permiso del tutor llega desde otro WhatsApp con un código, pero nadie revisa una identificación oficial.
- whisper puede entender mal, sobre todo con ruido. Por eso el bot repite lo que escuchó y por voz no se borra nada.
- No lee fotos: contesta que por ahora lee texto y notas de voz.
- Todos los recordatorios usan una sola zona horaria (`ZONA_HORARIA`).
