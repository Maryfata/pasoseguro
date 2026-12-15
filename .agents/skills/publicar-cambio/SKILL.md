---
name: publicar-cambio
description: Pasos para preparar un cambio de PasoSeguro y dejarlo listo para que Mary lo revise en un pull request. Usar al terminar cualquier cambio de código o de textos.
---

# Preparar un cambio para que Mary lo revise

1. Confirma que estás en una rama que no es `main` (`git branch --show-current`). Si estás en `main`, crea una rama nueva con un nombre corto en español.
2. Si tocaste scripts o estilos en línea: `node herramientas/csp.mjs`.
3. Corre las revisiones:
   - `node --test "herramientas/pruebas/*.test.mjs"`
   - `node herramientas/csp.mjs --revisar`
   - `node herramientas/revisa_sitio.mjs`
   - `node herramientas/secretos.mjs`
   - Si tocaste `bot/`: `cd bot && npm test`
4. Si cambiaste la app, imágenes o letras, sube `VERSION` en `app/sw.js`.
5. Haz el commit como `Maryfata <289533210+Maryfata@users.noreply.github.com>`, con un mensaje en español y la línea final `Con apoyo de Gemini en Antigravity`.
6. Sube la rama y abre un pull request hacia `main` con: qué cambió, por qué, cómo se probó y qué debe revisar Mary (textos, reglas de salud, capturas en claro y oscuro).
7. No fusiones. Espera a que Mary lo apruebe.
