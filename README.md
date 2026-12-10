# Alemán en 180 días

App web para aprender alemán desde cero, con el objetivo de aprobar el examen Goethe A1 en 180 días, dedicando unos 30 minutos por día.

## Qué tiene

- 30 lecciones del mes 1 (saludos, artículos, números, verbos, familia, casa, comida, ropa, cuerpo, clima y más)
- Cada lección: explicación en español, 10 palabras del día, 10 frases que combinan esas palabras, conexiones entre palabras y ejercicios con corrección al instante
- Pronunciación escrita en grafía española ("se lee") en cada palabra y frase
- Audio de cada palabra y frase con la voz del teléfono
- Práctica de pronunciación con micrófono: la app escucha tu repetición y marca palabra por palabra qué entendió (usa el reconocimiento de voz del navegador)
- Grabación de tu voz para compararte con el modelo
- Progreso guardado en el teléfono (localStorage)
- El vocabulario y las frases siguen el temario del examen Goethe A1

## Uso

Abrí la página en Chrome en el teléfono. Para tenerla como app: menú de tres puntos → "Agregar a pantalla principal". La primera vez que uses el micrófono, Chrome te pide permiso: aceptalo.

## Tecnología

HTML, CSS y JavaScript puro, sin dependencias ni servidor: `index.html`, `style.css`, `app.js` y `data.js` (las lecciones). Se sirve con GitHub Pages. Sin costo.

## Privacidad

- El progreso se guarda solo en el navegador de tu teléfono.
- El reconocimiento de voz lo procesa el servicio de voz del navegador (en Chrome, Google); la página no envía ni guarda tu voz en ningún servidor propio.
