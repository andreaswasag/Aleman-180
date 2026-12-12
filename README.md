# Alemán en 180 días

App web para aprender alemán desde cero, con el objetivo de aprobar el examen Goethe A1 en 180 días, dedicando unos 30 minutos por día.

## Qué tiene

- 30 lecciones del mes 1 (saludos, artículos, números, verbos, familia, casa, comida, ropa, cuerpo, clima y más)
- Cada lección: explicación en español, 10 palabras del día, 10 frases que combinan esas palabras, conexiones entre palabras y ejercicios con corrección al instante
- Infografía de cada lección en dos pantallas (resumen visual: palabras clave, en contexto, las 10 palabras y la regla del día)
- Pronunciación escrita en grafía española ("se pronuncia") en cada palabra y frase, con ö y ü tal como se escriben en alemán
- Bloque "Como en el examen" en las 30 lecciones, con las cuatro partes del Goethe A1:
  - Escuchar (Hören): dictado de tres frases con corrección palabra por palabra, más un aviso y un diálogo con una pregunta y tres opciones cada uno
  - Leer (Lesen): un texto corto con dos preguntas de verdadero o falso y dos carteles con una pregunta cada uno
  - Escribir (Schreiben): un formulario de cinco datos y un mensaje de unas 30 palabras, que corrige el tutor a mano
  - Hablar (Sprechen): práctica de pronunciación con micrófono en cada palabra y frase
- Un video de diálogo por unidad, seis en total, uno cada cinco lecciones: unidad 1 (lecciones 1 a 5, saludos), unidad 2 (6 a 10, números y artículos), unidad 3 (11 a 15, ser, tener y la familia), unidad 4 (16 a 20, la casa y las fechas), unidad 5 (21 a 25, la hora y la comida) y unidad 6 (26 a 30, el restaurante y el clima). Se abren desde el botón "Video de la unidad" de cada lección o desde el inicio, en su propia pantalla
- Doblar el video con tu voz: en cada unidad, la app para el video en cada línea, te muestra el globo y graba lo que leés. Después ves el video entero con tu voz en las líneas que grabaste y la voz original en las que no. Todo queda en el teléfono
- Práctica de pronunciación con micrófono: la app escucha tu repetición y marca palabra por palabra qué entendió (usa el reconocimiento de voz del navegador)
- Grabación de tu voz para compararte con el modelo
- Progreso guardado en el teléfono (localStorage)
- El vocabulario y las frases siguen el temario del examen Goethe A1
- El dictado y los audios usan la voz del teléfono: funcionan sin internet, pero necesitan una voz en alemán instalada. Si el teléfono tiene dos voces en alemán, el diálogo usa una para cada hablante; si tiene una sola, los distingue por el tono

## Uso

Abrí la página en Chrome en el teléfono. Para tenerla como app: menú de tres puntos → "Agregar a pantalla principal". La primera vez que uses el micrófono, Chrome te pide permiso: aceptalo.

## Tecnología

HTML, CSS y JavaScript puro, sin dependencias ni servidor: `index.html`, `style.css`, `app.js`, `data.js` (las lecciones) y `tiempos.js` (dónde empieza y termina cada línea de los videos), más `hero.png` y los seis videos (`unidad-1.mp4` a `unidad-6.mp4`) con su imagen de portada (`unidad-1-poster.jpg` a `unidad-6-poster.jpg`). Se sirve con GitHub Pages. Sin costo.

Los videos se cargan solo cuando tocás el botón de reproducir: la página no los baja antes, para no gastar datos ni memoria del teléfono. Sin internet el video no se ve, pero las lecciones funcionan igual.

## Privacidad

- El progreso se guarda solo en el navegador de tu teléfono.
- El reconocimiento de voz lo procesa el servicio de voz del navegador (en Chrome, Google); la página no envía ni guarda tu voz en ningún servidor propio.
- Las grabaciones de "Doblar" se guardan en el almacenamiento del navegador de tu teléfono (IndexedDB). No se suben a ningún lado y se borran desde la misma pantalla con "Borrar lo grabado".
