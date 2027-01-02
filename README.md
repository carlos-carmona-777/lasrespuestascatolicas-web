# lasrespuestascatolicas-web — app.lasrespuestascatolicas.com

Sitio mínimo para **GitHub Pages** en `app.lasrespuestascatolicas.com`: hace
funcionar los Universal Links de Las Respuestas Católicas y da una página con
título, respuesta breve y pintura a quien abre una liga sin tener la app.
Hermano de `lamisaexplicada-web` (mismo contrato: `/art/{id}`, `/grupo/{id}`,
`/sm/{id}`).

- `node gen-og.mjs` regenera `art/`, `grupo/`, `sm/`, `index.html` y `404.html`
  desde `../LaMisaExplicada/LasRespuestasCatolicas/Resources/content_bundle.json`.
  Correrlo y subir al cambiar contenido.
- `og.jpg` va a 1200x630 (o menos si la pintura es chica) y pesa menos de 300 KB.
  El recorte se ajusta por pintura en `CORTE` (`gen-og.mjs`): al agregar preguntas,
  ver que no corte caras. La `?v=` de `og:image` cambia con la imagen, para que
  las apps de mensajes no usen la guardada.
- Las ligas a las tiendas salen de `APP_STORE_ID` y `PLAY_ID` en `gen-og.mjs`.
- `.well-known/assetlinks.json` (Android App Links) lleva las SHA-256 de la app:
  firma de Play actual (clásica y poscuántica), firma de Play anterior y clave
  de subida (para probar un release instalado a mano). Están en Play Console ›
  Protegido con Play › Firma de apps.

## Para ponerlo a andar (una sola vez)

1. Repo público en GitHub + Pages con dominio `app.lasrespuestascatolicas.com`.
2. En GoDaddy (DNS de `lasrespuestascatolicas.com`): registro **CNAME**, host
   `app`, valor `carlos-carmona-777.github.io`.
3. Verificar: `curl -sI https://app.lasrespuestascatolicas.com/.well-known/apple-app-site-association` → 200.
