# PasoSeguro para Android y iPhone

Es la misma app de `app/`, envuelta con [Capacitor 9](https://capacitorjs.com/docs) para que se pueda subir a Google Play y a la App Store. No hay una segunda copia del código: cada vez que se arma, `arma.mjs` copia la app, las letras y el puente de Capacitor a `www/`. Si cambias algo en `app/index.html`, lo cambias en la web y en las dos apps.

Esta carpeta no se publica en la página (`_config.yml` la deja fuera).

## Qué necesitas

- **Node 24 o más nuevo.** Capacitor 9 no arranca con Node 22. Si tienes otro, antepón `npx -p node@24` a cada comando.
- **Android:** Android Studio con JDK 21. El SDK que falte lo baja Gradle solo.
- **iPhone:** una Mac con Xcode 26 o más nuevo.

## Armarla

```
cd movil
npm ci              # instala Capacitor (versiones fijas en package-lock.json)
npm run sync        # arma www/ y lo copia a android/ e ios/
npm run android     # arma, copia y abre Android Studio
npm run ios         # arma, copia y abre Xcode
```

`www/` y `node_modules/` no se suben: salen de `npm ci` y `npm run arma`.

## Qué cambia frente a la versión web

- **Sin manifest ni service worker.** La app de tienda ya está instalada y se actualiza con la tienda. `arma.mjs` quita el manifest y la app web no registra `sw.js` cuando corre dentro de Capacitor (`nativa` en `app/index.html`), ni ofrece «Instalar la app».
- **`capacitor.js`** se carga desde el mismo origen. La política de seguridad ya lo permite (`script-src 'self'`), así que los sha256 de los scripts no cambian.
- **Lo que anotas se queda en el teléfono.** Android no lo respalda en la nube ni lo pasa a otro teléfono (`android/app/src/main/res/xml/data_extraction_rules.xml` y `allowBackup="false"`).
- **Íconos y pantalla de arranque** con la marca: índigo con las dos plantas y el punto tibio, papel en modo claro y tinta en modo oscuro. `python3 -I recursos/iconos.py` los vuelve a hacer desde la silueta del favicon.

## Compilación automática

El workflow «App de teléfono» (`.github/workflows/movil.yml`) corre en GitHub en cada cambio a `app/`, `fuentes/` o `movil/` en `main` o `app-movil`:

- **Android:** compila un APK de prueba (`pasoseguro-android-prueba`) que se instala en cualquier teléfono Android.
- **iPhone:** compila para el simulador, la abre y deja capturas en modo claro y oscuro (`pasoseguro-iphone-capturas`).

Los archivos quedan 14 días en **Actions**, dentro de cada corrida.

## Antes de subirla a las tiendas

- **El identificador `app.pasoseguro` es provisional.** Se fija con la primera versión que se sube y ya no se puede cambiar. Conviene que coincida con el dominio propio (se recomendó `pasoseguro.app`).
- **Firma:** llave de subida de Android (Play App Signing) y certificados de Apple. Ninguna se sube al repositorio: van en los secretos de GitHub o en la computadora de quien firma.
- **Cuentas de organización** en Google Play y Apple, aviso de privacidad con dirección pública, la declaración de datos de salud de Google Play y la etiqueta de privacidad de Apple.
- **En iPhone**, excluir del respaldo de iCloud lo que guarde la app cuando se pase al almacenamiento del teléfono.
