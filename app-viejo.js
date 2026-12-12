/* Alemán en 180 días - app estática (v3, con micrófono) */
(function () {
  'use strict';

  var DW_URL = 'https://learngerman.dw.com/de/nicos-weg/a-61693467';
  var LS_KEY = 'aleman180.progreso.v1';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function normalize(s) {
    return s.toLowerCase().trim().replace(/[.!?¿¡,;:]+$/g, '').replace(/\s+/g, ' ');
  }

  function words(s) {
    return normalize(s).replace(/[.!?¿¡,;:"„“]/g, '').split(' ').filter(Boolean);
  }

  /* ---------- progreso ---------- */
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveProgress(p) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(p)); } catch (e) { /* sin espacio o modo privado */ }
  }

  /* ---------- voz ---------- */
  function speak(text, btn) {
    if (!('speechSynthesis' in window)) { alert('Este navegador no tiene voz. Probá con Chrome.'); return; }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    } catch (e) { alert('No se pudo reproducir el audio acá.'); }
  }

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function compareWords(target, said) {
    var t = words(target);
    var saidSet = {};
    words(said).forEach(function (w) { saidSet[w] = (saidSet[w] || 0) + 1; });
    var marks = t.map(function (w) {
      if (saidSet[w] > 0) { saidSet[w]--; return { w: w, ok: true }; }
      return { w: w, ok: false };
    });
    var ok = marks.filter(function (m) { return m.ok; }).length;
    return { marks: marks, ok: ok, total: t.length };
  }

  function listenOnce(onStatus, onResult) {
    if (!SR) { onStatus('unsupported'); return; }
    var rec = new SR();
    rec.lang = 'de-DE';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    var finished = false;
    rec.onresult = function (e) {
      finished = true;
      var said = e.results[0][0].transcript;
      onResult(said);
    };
    rec.onerror = function (e) {
      if (finished) return;
      finished = true;
      onStatus(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : 'error');
    };
    rec.onend = function () {
      if (!finished) { finished = true; onStatus('no-speech'); }
    };
    try { rec.start(); onStatus('listening'); } catch (e2) { onStatus('error'); }
    return rec;
  }

  /* ---------- grabación ---------- */
  var mediaRecorder = null;
  var recChunks = [];

  function toggleRecord(btn, statusEl, audioEl) {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      statusEl.textContent = 'La grabación no funciona en este navegador. Probá con Chrome.';
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      recChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = function (e) { if (e.data.size) recChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        btn.textContent = 'Grabar';
        btn.classList.remove('listening');
        statusEl.textContent = 'Listo. Escuchate y compará con el modelo:';
        var blob = new Blob(recChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        audioEl.src = URL.createObjectURL(blob);
        audioEl.style.display = 'block';
        mediaRecorder = null;
      };
      mediaRecorder.start();
      btn.textContent = 'Parar';
      btn.classList.add('listening');
      statusEl.textContent = 'Grabando... tocá "Parar" cuando termines.';
    }).catch(function () {
      statusEl.textContent = 'No pude usar el micrófono. Revisá el permiso en Chrome (candado → Micrófono → Permitir).';
    });
  }

  /* ---------- secciones ---------- */
  function sayBlock(item, num, withPractice) {
    var h = '<div class="say"><div class="say-top"><span class="say-de">' +
      (num ? '<strong>' + num + '.</strong> ' : '') + esc(item.de) + '</span>' +
      '<button class="btn small" data-listen="' + esc(item.de) + '">Escuchar</button></div>' +
      '<span class="say-pron">Se pronuncia: ' + esc(item.pron) + '</span>' +
      '<span class="say-es">' + esc(item.es) + '</span>';
    if (withPractice) {
      h += '<div class="say-actions">' +
        '<button class="btn small" data-repeat="' + esc(item.de) + '">Repetir</button>' +
        '<button class="btn small" data-record>Grabar</button>' +
        '</div>' +
        '<div class="rec-status" data-status></div>' +
        '<div class="rec-result" data-result></div>' +
        '<audio controls style="display:none;width:100%;margin-top:6px" data-audio></audio>';
    }
    return h + '</div>';
  }

  function vocabRow(item, i) {
    return '<div class="vrow"><span class="n">' + (i + 1) + '.</span>' +
      '<span class="b"><span class="de">' + esc(item.de) + '</span> · <span class="es">' + esc(item.es) + '</span>' +
      '<span class="pron">Se pronuncia: ' + esc(item.pron) + '</span></span>' +
      '<button class="btn small" data-listen="' + esc(item.de) + '">Escuchar</button></div>';
  }

  function tableHtml(t) {
    var h = '<div class="tbl-wrap"><table class="tbl"><caption>' + esc(t.caption) + '</caption><tr><th></th>';
    t.columns.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
    h += '</tr>';
    t.rows.forEach(function (r) {
      h += '<tr><th>' + esc(r.label) + '</th>';
      r.values.forEach(function (v) { h += '<td>' + esc(v) + '</td>'; });
      h += '</tr>';
    });
    return h + '</table></div>';
  }

  /* ---------- ejercicios ---------- */
  function mountExercises(root, lesson, onComplete) {
    var results = [];
    var total = lesson.exercises.length;

    lesson.exercises.forEach(function (ex, i) {
      var box = document.createElement('div');
      box.className = 'ex';
      if (ex.kind === 'choice') {
        var opts = ex.options.map(function (o, j) {
          return '<button class="btn" data-opt="' + j + '">' + esc(o) + '</button>';
        }).join('');
        box.innerHTML = '<p class="ex-prompt"><strong>' + (i + 1) + '.</strong> ' + esc(ex.prompt) + '</p>' +
          '<div class="ex-options">' + opts + '</div>' +
          '<p class="why" hidden>' + esc(ex.why || '') + '</p>' +
          '<p class="verdict right" hidden>Correcto.</p>';
        var attempts = 0, solved = false;
        box.querySelectorAll('[data-opt]').forEach(function (b) {
          b.addEventListener('click', function () {
            if (solved) return;
            attempts++;
            var j = parseInt(b.getAttribute('data-opt'), 10);
            if (j === ex.answer) {
              solved = true;
              box.classList.add('is-right');
              b.classList.add('right');
              box.querySelector('.verdict').hidden = false;
              if (ex.why) box.querySelector('.why').hidden = false;
              box.querySelectorAll('[data-opt]').forEach(function (x) { x.disabled = true; });
              results.push(attempts === 1);
              checkDone();
            } else {
              box.classList.add('is-wrong');
              b.classList.add('wrong');
              setTimeout(function () {
                if (!solved) { box.classList.remove('is-wrong'); b.classList.remove('wrong'); }
              }, 900);
            }
          });
        });
      } else {
        box.innerHTML = '<p class="ex-prompt"><strong>' + (i + 1) + '.</strong> ' + esc(ex.prompt) + '</p>' +
          '<input type="text" placeholder="Tu respuesta" autocomplete="off">' +
          '<div class="ex-actions"><button class="btn">Revisar</button>' +
          (ex.hint ? '<span class="hint">Pista: ' + esc(ex.hint) + '</span>' : '') + '</div>' +
          '<p class="verdict wrong" hidden>Todavía no. Revisá la explicación y probá de nuevo.</p>' +
          '<p class="verdict right" hidden></p>' +
          '<p class="why" hidden>' + esc(ex.why || '') + '</p>';
        var attempts2 = 0, solved2 = false;
        var input = box.querySelector('input');
        var wrongEl = box.querySelector('.verdict.wrong');
        var rightEl = box.querySelector('.verdict.right');
        function check() {
          if (solved2 || !input.value.trim()) return;
          attempts2++;
          var v = normalize(input.value);
          var ok = ex.answers.some(function (a) { return normalize(a) === v; });
          if (ok) {
            solved2 = true;
            box.classList.add('is-right');
            wrongEl.hidden = true;
            rightEl.textContent = 'Correcto: ' + ex.answers[0];
            rightEl.hidden = false;
            if (ex.why) box.querySelector('.why').hidden = false;
            input.disabled = true;
            box.querySelector('button').disabled = true;
            results.push(attempts2 === 1);
            checkDone();
          } else {
            box.classList.add('is-wrong');
            wrongEl.hidden = false;
          }
        }
        box.querySelector('button').addEventListener('click', check);
        input.addEventListener('input', function () { box.classList.remove('is-wrong'); wrongEl.hidden = true; });
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') check(); });
      }
      root.appendChild(box);
    });

    function checkDone() {
      if (results.length !== total) return;
      var score = results.filter(Boolean).length;
      onComplete(score, total);
    }
  }

  /* ---------- páginas ---------- */
  var app = document.getElementById('app');

  /* ---------- unidades: un video de diálogo cada cinco lecciones ---------- */
  var UNITS = [
    { n: 1, from: 1, to: 5, title: 'Unidad 1: saludos y primeros números',
      video: 'unidad-1.mp4', poster: 'unidad-1-poster.jpg', dur: '2:21',
      desc: 'Los dos personajes se cruzan en la calle, se saludan y se presentan. Todo con el vocabulario de las lecciones 1 a 5.' },
    { n: 2, from: 6, to: 10, title: 'Unidad 2: números, artículos y quién es quién',
      video: 'unidad-2.mp4', poster: 'unidad-2-poster.jpg', dur: '2:13',
      desc: 'Caminan, cuentan y nombran cosas con der, die y das. Todo con el vocabulario de las lecciones 6 a 10.' },
    { n: 3, from: 11, to: 15, title: 'Unidad 3: ser, tener y la familia',
      video: 'unidad-3.mp4', poster: 'unidad-3-poster.jpg', dur: '1:55',
      desc: 'Siguen en la calle y hablan de cómo están, de lo que tienen y de su familia. Con sein, haben, los verbos regulares y las preguntas con W de las lecciones 11 a 15.' },
    { n: 4, from: 16, to: 20, title: 'Unidad 4: la casa, los días y las fechas',
      video: 'unidad-4.mp4', poster: 'unidad-4-poster.jpg', dur: '2:03',
      desc: 'Se encuentran en la calle y hablan de la casa, de los muebles y de la fecha. Con nicht, kein, los posesivos, los días y los meses de las lecciones 16 a 20.' },
    { n: 5, from: 21, to: 25, title: 'Unidad 5: la hora, los verbos y la comida',
      video: 'unidad-5.mp4', poster: 'unidad-5-poster.jpg', dur: '2:01',
      desc: 'Ya en el café, hablan de la hora, del curso y de lo que quieren tomar. Con la hora, los verbos separables y können, müssen, wollen y dürfen, de las lecciones 21 a 25.' },
    { n: 6, from: 26, to: 30, title: 'Unidad 6: el restaurante, la ropa y el clima',
      video: 'unidad-6.mp4', poster: 'unidad-6-poster.jpg', dur: '2:07',
      desc: 'En el restaurante piden la cuenta, hablan de la ropa y del tiempo. Con el vocabulario de las lecciones 26 a 30, para cerrar el primer mes.' }
  ];
  function unitOf(day) {
    for (var i = 0; i < UNITS.length; i++) if (day >= UNITS[i].from && day <= UNITS[i].to) return UNITS[i];
    return null;
  }

  function videoBlock(u) {
    return '<div class="video">' +
      '<div class="video-wrap">' +
      '<video controls playsinline preload="none" poster="' + u.poster + '" src="' + u.video + '"></video>' +
      '<button class="video-big" data-play aria-label="Ver el video de la unidad">' +
      '<span class="video-tri">▶</span><em>Ver el video &middot; ' + u.dur + '</em></button>' +
      '</div>' +
      '<div class="video-foot">' +
      '<span class="video-note">El video no se descarga hasta que lo tocás. Sin internet no se ve, pero las lecciones siguen funcionando.</span>' +
      '</div></div>';
  }

  function mountVideo(root) {
    var v = root.querySelector('video');
    var b = root.querySelector('[data-play]');
    if (!v || !b) return;
    b.addEventListener('click', function () {
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
      b.hidden = true;
    });
    v.addEventListener('play', function () { b.hidden = true; });
    v.addEventListener('pause', function () { if (v.currentTime === 0) b.hidden = false; });
  }

  function renderUnidad(u) {
    var rows = lessons.filter(function (l) { return l.day >= u.from && l.day <= u.to; }).map(function (l) {
      var pr = loadProgress()[String(l.day)];
      return '<a class="lesson" href="#/dia-' + l.day + '">' +
        '<span class="num">' + l.day + '</span>' +
        '<span class="body"><span class="t">' + esc(l.title) + '</span>' +
        '<span class="g">' + esc(l.goal) + '</span></span>' +
        '<span class="state ' + (pr ? 'done' : '') + '">' + (pr ? pr.score + '/' + pr.total : 'Pendiente') + '</span></a>';
    }).join('');

    app.innerHTML =
      '<p class="eyebrow">Video de la unidad</p>' +
      '<h1>' + esc(u.title) + '</h1>' +
      '<p class="fact">Lecciones ' + u.from + ' a ' + u.to + '</p>' +
      '<p class="intro">' + esc(u.desc) + '</p>' +
      videoBlock(u) +
      dubCard(u) +
      '<p class="caption">Escuchá el diálogo completo una vez sin mirar el texto, después otra vez siguiendo las burbujas. Las frases son las mismas que practicás en las lecciones.</p>' +
      '<p class="eyebrow">Las lecciones de esta unidad</p><h2>Lecciones ' + u.from + ' a ' + u.to + '</h2>' +
      '<div class="lessons">' + rows + '</div>' +
      '<div class="lesson-nav"><a class="btn" href="#/">Todas las lecciones</a>' +
      '<a class="btn primary" href="#/dia-' + u.from + '">Empezar por la ' + u.from + '</a></div>';

    mountVideo(app);
    mountDubCard(u);
    window.scrollTo(0, 0);
  }

  function renderHome() {
    var progress = loadProgress();
    var done = lessons.filter(function (l) { return progress[String(l.day)]; }).length;
    var pct = Math.round((done / lessons.length) * 100);

    var items = '';
    lessons.forEach(function (l) {
      var p = progress[String(l.day)];
      var u = unitOf(l.day);
      if (u && l.day === u.from) {
        items += '<a class="unit-head" href="#/unidad-' + u.n + '">' +
          '<span class="unit-tag">Unidad ' + u.n + '</span>' +
          '<span class="unit-t">Lecciones ' + u.from + ' a ' + u.to + ' con video</span>' +
          '<span class="unit-go">Ver el video ›</span></a>';
      }
      items += '<a class="lesson" href="#/dia-' + l.day + '">' +
        '<span class="num">' + l.day + '</span>' +
        '<span class="body"><span class="t">' + esc(l.title) + '</span>' +
        '<span class="g">' + esc(l.goal) + '</span></span>' +
        '<span class="state ' + (p ? 'done' : '') + '">' + (p ? p.score + '/' + p.total : 'Pendiente') + '</span></a>';
    });

    app.innerHTML =
      '<p class="eyebrow">Tu curso</p>' +
      '<h1>Alemán en 180 días: tu app</h1>' +
      '<p class="fact">' + done + ' de ' + lessons.length + ' lecciones completadas</p>' +
      '<p class="intro">Una lección por día, unos 30 minutos. Esta primera etapa trae las 30 lecciones del mes 1; las siguientes se suman en tandas, siempre antes de que las necesites.</p>' +
      '<img class="hero" src="hero.png" alt="Ilustración de un celular con la app de alemán">' +
      '<h2>Tu avance</h2>' +
      '<div class="progress"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="facts">' +
      '<div class="fact-row"><span class="k">Completadas</span><span class="v">' + done + ' de ' + lessons.length + ' (' + pct + '%)</span></div>' +
      '<div class="fact-row"><span class="k">Objetivo</span><span class="v">Examen Goethe A1 en 180 días</span></div>' +
      '<div class="fact-row"><span class="k">Guardado</span><span class="v">En este teléfono</span></div>' +
      '</div>' +
      '<p class="eyebrow">Antes de empezar</p><h2>Cómo funciona</h2>' +
      '<ul class="points">' +
      '<li>Cada lección trae 10 palabras y 10 frases del temario oficial del examen Goethe A1, todas con pronunciación escrita ("se pronuncia") y botón para escucharlas.</li>' +
      '<li>En cada frase, tocá <strong>Repetir</strong>: la app te escucha por el micrófono y te marca palabra por palabra qué entendió. También podés <strong>Grabar</strong> tu voz y compararla.</li>' +
      '<li>La primera vez, Chrome te pide permiso de micrófono: aceptalo. Si no funciona, revisá el candado de la barra de direcciones.</li>' +
      '<li>Tu progreso se guarda en este teléfono, no en la nube.</li>' +
      '<li>Para tenerla como app: menú de tres puntos de Chrome → "Agregar a pantalla principal".</li>' +
      '</ul>' +
      '<p class="eyebrow">Mes 1: las bases</p><h2>Lecciones</h2>' +
      '<div class="lessons">' + items + '</div>' +
      '<p class="caption">Lecciones 31 a 180: se suman en las próximas tandas.</p>' +
      '<p class="eyebrow">Videos gratis</p>' +
      '<p><a href="' + DW_URL + '" target="_blank" rel="noopener">Nicos Weg, el curso en video de Deutsche Welle (A1-B1, gratis)</a></p>' +
      '<p class="closing">Versión 9, 11 de diciembre de 2026. Con una infografía de dos pantallas, las cuatro partes del examen Goethe A1, seis videos de diálogo, uno por unidad, y la opción de doblarlos con tu voz.</p>';
    window.scrollTo(0, 0);
  }

  /* ---------- láminas (infografías por lección) ---------- */
  var PLATES = {"1":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"mañana","de":"Guten Morgen","pron":"guten mórguen","es":"buenos días"},{"cue":"día","de":"Guten Tag","pron":"guten tag","es":"buen día"},{"cue":"tarde","de":"Guten Abend","pron":"guten ábent","es":"buenas tardes"},{"cue":"noche","de":"Gute Nacht","pron":"gúte najt","es":"buenas noches"}],"wide":{"cue":"a toda hora","de":"Hallo","pron":"jalo","es":"hola","icon":"clock"}},{"t":"pairs","a":{"h":"Informal","items":[{"de":"Hallo","pron":"jalo","es":"hola"},{"de":"Tschüss","pron":"chus","es":"chau"},{"de":"Wie geht's?","pron":"vi guets","es":"¿Cómo estás?"}]},"b":{"h":"Formal","items":[{"de":"Guten Tag","pron":"guten tag","es":"buen día"},{"de":"Auf Wiedersehen","pron":"auf víderseen","es":"adiós"},{"de":"Wie geht es Ihnen?","pron":"vi guet es ínen","es":"¿Cómo está usted?"}]}}],"p2":[{"t":"talk","items":[{"de":"Wie geht's?","pron":"vi guets","es":"¿Cómo estás?","step":"pregunta"},{"de":"Gut, danke.","pron":"gut, dánke","es":"Bien, gracias.","step":"respuesta"},{"de":"Und dir?","pron":"unt dir","es":"¿Y a vos?","step":"devolución"}]},{"t":"words"},{"t":"note","html":"\"Hallo\" sirve a toda hora. Después, el saludo cambia con la hora: <b>Morgen</b>, <b>Tag</b>, <b>Abend</b>. Y <b>Gute Nacht</b> es solo para despedirte."}],"de":"Begrüßungen"},"2":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"tu nombre","de":"heiße","pron":"jáise","es":"me llamo"},{"cue":"tu origen","de":"komme","pron":"kóme","es":"vengo"},{"cue":"la pregunta","de":"woher","pron":"vojér","es":"de dónde"},{"cue":"el país","de":"Argentinien","pron":"arjentínien","es":"Argentina"}],"wide":{"cue":"mi","de":"mein","pron":"main","es":"mi"}},{"t":"pairs","a":{"h":"Informal (du)","items":[{"de":"du","pron":"du","es":"vos"},{"de":"Woher kommst du?","pron":"vojér kómst du","es":"¿De dónde sos?"}]},"b":{"h":"Formal (Sie)","items":[{"de":"Sie","pron":"si","es":"usted"},{"de":"Woher kommen Sie?","pron":"vojér kómen si","es":"¿De dónde es usted?"}]}}],"p2":[{"t":"talk","items":[{"de":"Ich heiße Valentin.","pron":"ij jáise valentín","es":"Me llamo Valentín.","step":"te presentás"},{"de":"Mein Name ist Valentin.","pron":"main náme ist valentín","es":"Mi nombre es Valentín.","step":"otra forma"},{"de":"Ich komme aus Argentinien.","pron":"ij kóme aus arjentínien","es":"Vengo de Argentina.","step":"de dónde sos"}]},{"t":"words"},{"t":"note","html":"Después de <b>aus</b> el país va solo, sin artículo: <b>Ich komme aus Argentinien</b>."}]},"3":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"vivir","de":"wohne","pron":"wóne","es":"vivo"},{"cue":"en (lugar)","de":"in","pron":"in","es":"en"},{"cue":"la casa","de":"das Haus","pron":"das jaus","es":"la casa"},{"cue":"la ciudad","de":"die Stadt","pron":"di shtat","es":"la ciudad"}],"wide":{"cue":"dónde","de":"wo","pron":"vo","es":"dónde"}},{"t":"pairs","a":{"h":"En una casa","items":[{"de":"Ich wohne in einem Haus.","pron":"ij wóne in ainem jaus","es":"Vivo en una casa."}]},"b":{"h":"En un departamento","items":[{"de":"Ich wohne in einer Wohnung.","pron":"ij wóne in ainer wónung","es":"Vivo en un departamento."}]}}],"p2":[{"t":"talk","items":[{"de":"Ich wohne in Salta.","pron":"ij wóne in zálta","es":"Vivo en Salta.","step":"dónde vivís"},{"de":"Wo wohnst du?","pron":"vo wónst du","es":"¿Dónde vivís?","step":"pregunta informal"},{"de":"Wo wohnen Sie?","pron":"vo wónen si","es":"¿Dónde vive usted?","step":"pregunta formal"}]},{"t":"words"},{"t":"note","html":"Con la ciudad va <b>in</b> sin artículo. Con vivienda: <b>in einem Haus</b> (neutro) o <b>in einer Wohnung</b> (femenino)."}]},"4":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"la letra","de":"der Buchstabe","pron":"der bújshtabe","es":"la letra"},{"cue":"escribir","de":"schreiben","pron":"shráiben","es":"escribir"},{"cue":"cómo","de":"wie","pron":"vi","es":"cómo"},{"cue":"el nombre","de":"der Name","pron":"der náme","es":"el nombre"}],"wide":{"cue":"eso","de":"das","pron":"das","es":"eso"}},{"t":"pairs","a":{"h":"Pedir que deletreen","items":[{"de":"Wie schreibt man das?","pron":"vi shráipt man das","es":"¿Cómo se escribe eso?"}]},"b":{"h":"Deletrear tu nombre","items":[{"de":"Mein Name: V-A-L-E-N-T-I-N.","pron":"main náme: fau-a-el-e-en-te-i-en","es":"Mi nombre, letra por letra."}]}}],"p2":[{"t":"talk","items":[{"de":"Wie schreibt man das?","pron":"vi shráipt man das","es":"¿Cómo se escribe eso?","step":"la pregunta"},{"de":"Mein Name: V-A-L-E-N-T-I-N.","pron":"main náme: fau-a-el-e-en-te-i-en","es":"Mi nombre, letra por letra.","step":"tu nombre"},{"de":"Das ist eine Straße.","pron":"das ist áine shtráse","es":"Eso es una calle.","step":"ejemplo con ß"}]},{"t":"words"},{"t":"note","html":"Cuatro letras propias: <b>ä</b> (suena \"e\"), <b>ö</b>, <b>ü</b> y <b>ß</b> (suena \"ss\")."}]},"5":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"words"}],"p2":[{"t":"talk","items":[{"de":"eins, zwei, drei","pron":"ains, tsvai, drai","es":"1, 2, 3","step":"del 1 al 3"},{"de":"zehn, elf, zwölf","pron":"tsen, elf, tsvolf","es":"10, 11, 12","step":"del 10 al 12"},{"de":"dreizehn, vierzehn","pron":"dráitsen, fírtsen","es":"13, 14","step":"del 13 al 14"}]},{"t":"note","html":"11 es <b>elf</b> y 12 es <b>zwölf</b>: los dos irregulares. Del 13 en adelante: unidad + <b>zehn</b>."}]},"6":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"words"}],"p2":[{"t":"talk","items":[{"de":"einundzwanzig","pron":"ain-unt-tsvántsij","es":"21","step":"21"},{"de":"zweiunddreißig","pron":"tsvai-unt-dráisij","es":"32","step":"32"},{"de":"fünfundfünfzig","pron":"funf-unt-fúnftsij","es":"55","step":"55"}]},{"t":"note","html":"Los compuestos van al revés del español: 21 = <b>einundzwanzig</b> (\"uno y veinte\"). 30 es <b>dreißig</b>, con ß."}]},"7":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"masculino","de":"der","pron":"der","es":"el (masculino)"},{"cue":"femenino","de":"die","pron":"di","es":"el / la (femenino)"},{"cue":"neutro","de":"das","pron":"das","es":"el / la (neutro)"},{"cue":"la mujer","de":"die Frau","pron":"di frau","es":"la mujer"}],"wide":{"cue":"el hombre","de":"der Mann","pron":"der man","es":"el hombre"}},{"t":"table","caption":"Los tres géneros","columns":["der","die","das"],"rows":[["Personas","der Mann, der Vater","die Frau, die Mutter","das Kind"],["Cosas","der Tisch","die Lampe, die Küche","das Haus, das Bett"]]}],"p2":[{"t":"talk","items":[{"de":"der Mann","pron":"der man","es":"el hombre","step":"der"},{"de":"die Frau","pron":"di frau","es":"la mujer","step":"die"},{"de":"das Kind","pron":"das kint","es":"el chico","step":"das"}]},{"t":"words"},{"t":"note","html":"Aprendé cada palabra con su artículo, como una sola cosa. Terminaciones <b>-ung</b>, <b>-heit</b>, <b>-keit</b>: siempre <b>die</b>."}]},"8":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"un (m/n)","de":"ein","pron":"ain","es":"un (masculino/neutro)"},{"cue":"una (f)","de":"eine","pron":"áine","es":"una (femenino)"},{"cue":"ningún","de":"kein","pron":"kain","es":"ningún"},{"cue":"el auto","de":"das Auto","pron":"das áuto","es":"el auto"}],"wide":{"cue":"es / está","de":"ist","pron":"ist","es":"es / está"}},{"t":"pairs","a":{"h":"ein (masculino/neutro)","items":[{"de":"Das ist ein Haus.","pron":"das ist ain jaus","es":"Eso es una casa."},{"de":"Das ist ein Auto.","pron":"das ist ain áuto","es":"Eso es un auto."}]},"b":{"h":"eine (femenino)","items":[{"de":"Das ist eine Wohnung.","pron":"das ist áine wónung","es":"Eso es un departamento."},{"de":"Das ist eine Katze.","pron":"das ist áine kátse","es":"Eso es una gata."}]}}],"p2":[{"t":"talk","items":[{"de":"Das ist ein Haus.","pron":"das ist ain jaus","es":"Eso es una casa.","step":"un neutro"},{"de":"Das ist eine Wohnung.","pron":"das ist áine wónung","es":"Eso es un departamento.","step":"una femenino"},{"de":"Das ist kein Haus.","pron":"das ist kain jaus","es":"Eso no es una casa.","step":"negación"}]},{"t":"words"},{"t":"note","html":"La negación de <b>ein</b> es <b>kein</b>: <b>Das ist kein Haus</b> (eso no es una casa)."}]},"9":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"un (m, con haben)","de":"einen","pron":"ainen","es":"un (masculino, con haben)"},{"cue":"un (tras \"in\")","de":"einem","pron":"ainem","es":"un (después de \"in\", m/n)"},{"cue":"una (tras \"in\")","de":"einer","pron":"ainer","es":"una (después de \"in\", f)"},{"cue":"tengo","de":"habe","pron":"jábe","es":"tengo"}]},{"t":"pairs","a":{"h":"¿Qué tenés?","items":[{"de":"Ich habe einen Hund.","pron":"ij jábe ainen junt","es":"Tengo un perro."},{"de":"Ich habe ein Auto.","pron":"ij jábe ain áuto","es":"Tengo un auto."}]},"b":{"h":"¿Dónde vivís?","items":[{"de":"Ich wohne in einem Haus.","pron":"ij wóne in ainem jaus","es":"Vivo en una casa."},{"de":"Ich wohne in einer Wohnung.","pron":"ij wóne in ainer wónung","es":"Vivo en un departamento."}]}}],"p2":[{"t":"talk","items":[{"de":"Ich habe einen Hund.","pron":"ij jábe ainen junt","es":"Tengo un perro.","step":"con haben"},{"de":"Ich habe eine Katze.","pron":"ij jábe áine kátse","es":"Tengo una gata.","step":"femenino"},{"de":"Ich wohne in einem Haus.","pron":"ij wóne in ainem jaus","es":"Vivo en una casa.","step":"con in"}]},{"t":"words"},{"t":"note","html":"Regla práctica: ¿dónde? → <b>einem</b>/<b>einer</b>. ¿qué tenés? → masculino <b>einen</b>, el resto igual."}]},"10":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"yo","de":"ich","pron":"ij","es":"yo"},{"cue":"vos","de":"du","pron":"du","es":"vos"},{"cue":"él","de":"er","pron":"er","es":"él"},{"cue":"nosotros","de":"wir","pron":"vir","es":"nosotros"}],"wide":{"cue":"usted (formal)","de":"Sie","pron":"si","es":"usted / ustedes (formal)"}},{"t":"table","caption":"Los pronombres","columns":["Singular","Plural"],"rows":[["1ª persona","ich (yo)","wir (nosotros)"],["2ª persona","du (vos)","ihr (ustedes)"],["3ª persona","er / sie / es","sie (ellos)"],["Formal","Sie","Sie"]]}],"p2":[{"t":"talk","items":[{"de":"Ich lerne Deutsch.","pron":"ij lérne doitch","es":"Yo aprendo alemán.","step":"ich"},{"de":"Du lernst Deutsch.","pron":"du lernst doitch","es":"Vos aprendés alemán.","step":"du"},{"de":"Wir lernen Deutsch.","pron":"vir lérnen doitch","es":"Nosotros aprendemos alemán.","step":"wir"}]},{"t":"words"},{"t":"note","html":"<b>er</b>, <b>sie</b> y <b>es</b> siguen el género gramatical: der Tisch → er, die Lampe → sie, das Haus → es. <b>Sie</b> formal siempre con mayúscula."}]},"11":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"soy / estoy","de":"bin","pron":"bin","es":"soy / estoy"},{"cue":"sos / estás","de":"bist","pron":"bist","es":"sos / estás"},{"cue":"es / está","de":"ist","pron":"ist","es":"es / está"},{"cue":"somos / son","de":"sind","pron":"sint","es":"somos / son / están"}],"wide":{"cue":"ustedes son","de":"seid","pron":"zait","es":"están / son (ustedes)"}},{"t":"table","caption":"sein (ser/estar)","columns":["Persona","Forma"],"rows":[["ich","bin"],["du","bist"],["er / sie / es","ist"],["wir","sind"],["ihr","seid"],["sie / Sie","sind"]]}],"p2":[{"t":"talk","items":[{"de":"Ich bin Valentin.","pron":"ij bin valentín","es":"Yo soy Valentín.","step":"identidad"},{"de":"Du bist müde.","pron":"du bist múde","es":"Estás cansado.","step":"estado"},{"de":"Er ist hier.","pron":"er ist jir","es":"Él está acá.","step":"lugar"}]},{"t":"words"},{"t":"note","html":"<b>Sein</b> sirve para identidad y estado: <b>Ich bin Valentin</b>, <b>Ich bin müde</b>. En preguntas va primero: <b>Bist du müde?</b>"}]},"12":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"tengo","de":"habe","pron":"jábe","es":"tengo"},{"cue":"tenés","de":"hast","pron":"jast","es":"tenés"},{"cue":"tiene","de":"hat","pron":"jat","es":"tiene"},{"cue":"tenemos","de":"haben","pron":"jáben","es":"tenemos / tienen"}],"wide":{"cue":"ustedes tienen","de":"habt","pron":"japt","es":"tienen (ustedes)"}},{"t":"table","caption":"haben (tener)","columns":["Persona","Forma"],"rows":[["ich","habe"],["du","hast"],["er / sie / es","hat"],["wir","haben"],["ihr","habt"],["sie / Sie","haben"]]}],"p2":[{"t":"talk","items":[{"de":"Ich habe ein Auto.","pron":"ij jábe ain áuto","es":"Tengo un auto.","step":"un auto"},{"de":"Du hast Zeit.","pron":"du jast tsait","es":"Tenés tiempo.","step":"tiempo"},{"de":"Er hat einen Hund.","pron":"er jat ainen junt","es":"Él tiene un perro.","step":"con einen"}]},{"t":"words"},{"t":"note","html":"Solo <b>du</b> y <b>er/sie/es</b> pierden la b: <b>hast</b>, <b>hat</b>. Con masculino va <b>einen</b>: <b>Ich habe einen Hund</b>."}]},"13":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"aprender","de":"lernen","pron":"lérnen","es":"aprender"},{"cue":"hacer","de":"machen","pron":"májen","es":"hacer"},{"cue":"trabajar","de":"arbeiten","pron":"árbaiten","es":"trabajar"},{"cue":"vivir","de":"wohnen","pron":"wónen","es":"vivir"}]},{"t":"table","caption":"lernen (aprender)","columns":["Persona","Terminación","Forma"],"rows":[["ich","-e","lerne"],["du","-st","lernst"],["er / sie / es","-t","lernt"],["wir","-en","lernen"],["ihr","-t","lernt"],["sie / Sie","-en","lernen"]]}],"p2":[{"t":"talk","items":[{"de":"Ich lerne Deutsch.","pron":"ij lérne doitch","es":"Aprendo alemán.","step":"ich"},{"de":"Du lernst jeden Tag.","pron":"du lernst yéden tag","es":"Aprendés todos los días.","step":"du"},{"de":"Sie kommt jetzt.","pron":"si komt yetst","es":"Ella viene ahora.","step":"sie"}]},{"t":"words"},{"t":"note","html":"El verbo conjugado va en segunda posición: <b>Ich lerne Deutsch</b>, <b>Heute lerne ich Deutsch</b>."}]},"14":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"quién","de":"wer","pron":"ver","es":"quién"},{"cue":"qué","de":"was","pron":"vas","es":"qué"},{"cue":"dónde","de":"wo","pron":"vo","es":"dónde"},{"cue":"cuándo","de":"wann","pron":"van","es":"cuándo"}],"wide":{"cue":"de dónde","de":"woher","pron":"vojér","es":"de dónde"}},{"t":"pairs","a":{"h":"Pregunta con W","items":[{"de":"Wer ist das?","pron":"ver ist das","es":"¿Quién es?"},{"de":"Wo wohnst du?","pron":"vo wónst du","es":"¿Dónde vivís?"}]},"b":{"h":"Con woher y wann","items":[{"de":"Woher kommst du?","pron":"vojér kómst du","es":"¿De dónde sos?"},{"de":"Wann kommst du?","pron":"van kómst du","es":"¿Cuándo venís?"}]}}],"p2":[{"t":"talk","items":[{"de":"Wer ist das?","pron":"ver ist das","es":"¿Quién es?","step":"quién"},{"de":"Was machst du?","pron":"vas majst du","es":"¿Qué hacés?","step":"qué"},{"de":"Wann kommst du?","pron":"van kómst du","es":"¿Cuándo venís?","step":"cuándo"}]},{"t":"words"},{"t":"note","html":"Estructura: palabra W + verbo + sujeto (<b>Wo wohnst du?</b>). Sin W, la pregunta empieza con el verbo."}]},"15":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"el padre","de":"der Vater","pron":"der fáter","es":"el padre"},{"cue":"la madre","de":"die Mutter","pron":"di múter","es":"la madre"},{"cue":"el hermano","de":"der Bruder","pron":"der brúder","es":"el hermano"},{"cue":"la hermana","de":"die Schwester","pron":"di shvéster","es":"la hermana"}],"wide":{"cue":"la familia","de":"die Familie","pron":"di famílie","es":"la familia"}},{"t":"pairs","a":{"h":"mi (masculino)","items":[{"de":"Das ist mein Vater.","pron":"das ist main fáter","es":"Este es mi padre."},{"de":"Das ist mein Bruder.","pron":"das ist main brúder","es":"Este es mi hermano."}]},"b":{"h":"mi (femenino)","items":[{"de":"Das ist meine Mutter.","pron":"das ist máine múter","es":"Esta es mi madre."},{"de":"Das ist meine Schwester.","pron":"das ist máine shvéster","es":"Esta es mi hermana."}]}}],"p2":[{"t":"talk","items":[{"de":"Das ist mein Vater.","pron":"das ist main fáter","es":"Este es mi padre.","step":"presentar"},{"de":"Das ist meine Mutter.","pron":"das ist máine múter","es":"Esta es mi madre.","step":"femenino"},{"de":"Meine Familie ist groß.","pron":"máine famílie ist gros","es":"Mi familia es grande.","step":"la familia"}]},{"t":"words"},{"t":"note","html":"Con \"mi\": <b>mein</b> para masculino y neutro (<b>mein Vater</b>, <b>mein Kind</b>), <b>meine</b> para femenino (<b>meine Mutter</b>)."}]},"16":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"la habitación","de":"das Zimmer","pron":"das tsímer","es":"la habitación"},{"cue":"la cocina","de":"die Küche","pron":"di küje","es":"la cocina"},{"cue":"el baño","de":"das Bad","pron":"das bat","es":"el baño"},{"cue":"el balcón","de":"der Balkon","pron":"der balkón","es":"el balcón"}],"wide":{"cue":"la mesa","de":"der Tisch","pron":"der tish","es":"la mesa"}},{"t":"pairs","a":{"h":"Partes de la casa","items":[{"de":"das Zimmer","pron":"das tsímer","es":"la habitación"},{"de":"die Küche","pron":"di küje","es":"la cocina"},{"de":"das Bad","pron":"das bat","es":"el baño"}]},"b":{"h":"Muebles","items":[{"de":"der Tisch","pron":"der tish","es":"la mesa"},{"de":"der Stuhl","pron":"der shtul","es":"la silla"},{"de":"das Bett","pron":"das bet","es":"la cama"}]}}],"p2":[{"t":"talk","items":[{"de":"Die Küche ist klein.","pron":"di küje ist klain","es":"La cocina es chica.","step":"la cocina"},{"de":"Das Bad ist neu.","pron":"das bat ist noi","es":"El baño es nuevo.","step":"el baño"},{"de":"Das Bett ist groß.","pron":"das bet ist gros","es":"La cama es grande.","step":"la cama"}]},{"t":"words"},{"t":"note","html":"Ojo con los géneros: mesa (<b>der Tisch</b>) y silla (<b>der Stuhl</b>) son masculinas en alemán, aunque en español sean femeninas."}]},"17":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"no (verbo/adjetivo)","de":"nicht","pron":"nijt","es":"no"},{"cue":"ningún (m/n)","de":"kein","pron":"kain","es":"ningún (m/n)"},{"cue":"ninguna (f)","de":"keine","pron":"káine","es":"ninguna (f)"},{"cue":"ningún (m con haben)","de":"keinen","pron":"káinen","es":"ningún (m con haben)"}]},{"t":"pairs","a":{"h":"nicht: todo lo demás","items":[{"de":"Das ist nicht teuer.","pron":"das ist nijt tóier","es":"Eso no es caro."},{"de":"Das ist nicht gut.","pron":"das ist nijt gut","es":"Eso no es bueno."}]},"b":{"h":"kein: sustantivos","items":[{"de":"Ich habe kein Auto.","pron":"ij jábe kain áuto","es":"No tengo auto."},{"de":"Ich habe keine Wohnung.","pron":"ij jábe káine wónung","es":"No tengo departamento."}]}}],"p2":[{"t":"talk","items":[{"de":"Ich habe kein Auto.","pron":"ij jábe kain áuto","es":"No tengo auto.","step":"sin auto"},{"de":"Ich habe keinen Hund.","pron":"ij jábe káinen junt","es":"No tengo perro.","step":"con keinen"},{"de":"Das ist nicht teuer.","pron":"das ist nijt tóier","es":"Eso no es caro.","step":"nicht"}]},{"t":"words"},{"t":"note","html":"<b>kein</b> niega sustantivos con ein o sin artículo; <b>nicht</b> niega verbos y adjetivos: <b>Ich komme nicht</b>, <b>Das ist nicht gut</b>."}]},"18":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"mi","de":"mein","pron":"main","es":"mi"},{"cue":"tu","de":"dein","pron":"dain","es":"tu"},{"cue":"su (de él)","de":"sein","pron":"zain","es":"su (de él)"},{"cue":"su (de ella)","de":"ihr","pron":"ir","es":"su (de ella)"}],"wide":{"cue":"nuestro","de":"unser","pron":"únser","es":"nuestro"}},{"t":"table","caption":"Los posesivos","columns":["Persona","masculino","femenino"],"rows":[["mi","mein Vater","meine Mutter"],["tu","dein Vater","deine Mutter"],["su (de él)","sein Vater","seine Mutter"],["su (de ella)","ihr Vater","ihre Mutter"],["nuestro","unser Vater","unsere Mutter"]]}],"p2":[{"t":"talk","items":[{"de":"Mein Name ist Valentin.","pron":"main náme ist valentín","es":"Mi nombre es Valentín.","step":"mi nombre"},{"de":"Deine Wohnung ist schön.","pron":"dáine wónung ist schön","es":"Tu departamento es lindo.","step":"tu casa"},{"de":"Ihre Schwester wohnt in Salta.","pron":"íre shvéster wónt in zálta","es":"Su hermana (de ella) vive en Salta.","step":"su hermana"}]},{"t":"words"},{"t":"note","html":"Funcionan como <b>ein</b>: con femenino y plural llevan <b>-e</b> (<b>meine Mutter</b>, <b>meine Kinder</b>)."}]},"19":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"lunes","de":"der Montag","pron":"der móntag","es":"el lunes"},{"cue":"miércoles","de":"der Mittwoch","pron":"der mítvoj","es":"el miércoles"},{"cue":"viernes","de":"der Freitag","pron":"der fráitag","es":"el viernes"},{"cue":"domingo","de":"der Sonntag","pron":"der sóntag","es":"el domingo"}],"wide":{"cue":"la semana","de":"die Woche","pron":"di vóje","es":"la semana"}},{"t":"pairs","a":{"h":"Hoy y mañana","items":[{"de":"Heute ist Montag.","pron":"hóite ist móntag","es":"Hoy es lunes."},{"de":"Morgen ist Dienstag.","pron":"mórguen ist dínstag","es":"Mañana es martes."}]},"b":{"h":"Con \"am\"","items":[{"de":"Am Mittwoch arbeite ich.","pron":"am mítvoj árbaite ij","es":"El miércoles trabajo."},{"de":"Am Donnerstag lerne ich.","pron":"am dónerstag lérne ij","es":"El jueves aprendo."}]}}],"p2":[{"t":"talk","items":[{"de":"Heute ist Montag.","pron":"hóite ist móntag","es":"Hoy es lunes.","step":"hoy"},{"de":"Morgen ist Dienstag.","pron":"mórguen ist dínstag","es":"Mañana es martes.","step":"mañana"},{"de":"Am Mittwoch arbeite ich.","pron":"am mítvoj árbaite ij","es":"El miércoles trabajo.","step":"el miércoles"}]},{"t":"words"},{"t":"note","html":"Todos los días son masculinos (<b>der Montag</b>). \"El lunes\" se dice <b>am Montag</b>."}]},"20":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"enero","de":"der Januar","pron":"der yánuar","es":"enero"},{"cue":"febrero","de":"der Februar","pron":"der fébruar","es":"febrero"},{"cue":"julio","de":"der Juli","pron":"der yúli","es":"julio"},{"cue":"diciembre","de":"der Dezember","pron":"der détsember","es":"diciembre"}],"wide":{"cue":"el mes","de":"der Monat","pron":"der mónat","es":"el mes"}},{"t":"pairs","a":{"h":"Con \"im\" (meses)","items":[{"de":"Im Januar ist es heiß.","pron":"im yánuar ist es jais","es":"En enero hace calor."},{"de":"Im Juli ist es kalt.","pron":"im yúli ist es kalt","es":"En julio hace frío."}]},"b":{"h":"La fecha de hoy","items":[{"de":"Heute ist der siebte Dezember.","pron":"hóite ist der sípte détsember","es":"Hoy es 7 de diciembre."}]}}],"p2":[{"t":"talk","items":[{"de":"Im Januar ist es heiß.","pron":"im yánuar ist es jais","es":"En enero hace calor.","step":"enero"},{"de":"Mein Geburtstag ist im Februar.","pron":"main gubúrts-tag ist im fébruar","es":"Mi cumpleaños es en febrero.","step":"cumpleaños"},{"de":"Heute ist der siebte Dezember.","pron":"hóite ist der sípte détsember","es":"Hoy es 7 de diciembre.","step":"la fecha"}]},{"t":"words"},{"t":"note","html":"\"En diciembre\" es <b>im Dezember</b>. La fecha lleva <b>-te</b>: erste (1º), zweite (2º), dritte (3º), siebte (7º)."}]},"21":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"el reloj / la hora","de":"die Uhr","pron":"di ur","es":"el reloj / hora"},{"cue":"la hora (duración)","de":"die Stunde","pron":"di shtúnde","es":"la hora (duración)"},{"cue":"el minuto","de":"die Minute","pron":"di minúte","es":"el minuto"},{"cue":"y media","de":"halb","pron":"jalp","es":"y media"}],"wide":{"cue":"a las (horario)","de":"um","pron":"um","es":"a las (horario)"}},{"t":"pairs","a":{"h":"Preguntar","items":[{"de":"Wie spät ist es?","pron":"vi shpet ist es","es":"¿Qué hora es?"},{"de":"Wie viel Uhr ist es?","pron":"vi fil ur ist es","es":"¿Qué hora es? (otra forma)"}]},"b":{"h":"Responder","items":[{"de":"Es ist drei Uhr.","pron":"es ist drai ur","es":"Son las tres."},{"de":"Es ist Viertel nach drei.","pron":"es ist fírtel naj drai","es":"Son las tres y cuarto."}]}}],"p2":[{"t":"talk","items":[{"de":"Wie spät ist es?","pron":"vi shpet ist es","es":"¿Qué hora es?","step":"la pregunta"},{"de":"Es ist drei Uhr.","pron":"es ist drai ur","es":"Son las tres.","step":"en punto"},{"de":"Es ist halb vier.","pron":"es ist jalp fir","es":"Son las tres y media.","step":"y media"}]},{"t":"words"},{"t":"note","html":"Ojo: <b>halb vier</b> es \"las tres y media\", literalmente \"la mitad hacia las cuatro\". Para horarios se usa <b>um</b>."}]},"22":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"levantarse","de":"aufstehen","pron":"áuf-shteen","es":"levantarse"},{"cue":"hacer compras","de":"einkaufen","pron":"áin-kaufen","es":"hacer compras"},{"cue":"empezar","de":"anfangen","pron":"án-fangen","es":"empezar"},{"cue":"venir con alguien","de":"mitkommen","pron":"mít-komen","es":"venir con alguien"}],"wide":{"cue":"llamar por teléfono","de":"anrufen","pron":"án-rufen","es":"llamar por teléfono"}},{"t":"pairs","a":{"h":"El prefijo se separa","items":[{"de":"Ich stehe um sieben Uhr auf.","pron":"ij shtée um síben ur auf","es":"Me levanto a las siete."}]},"b":{"h":"Con otro verbo","items":[{"de":"Er kauft am Samstag ein.","pron":"er kauft am sámstag ain","es":"Él hace las compras el sábado."}]}}],"p2":[{"t":"talk","items":[{"de":"Ich stehe um sieben Uhr auf.","pron":"ij shtée um síben ur auf","es":"Me levanto a las siete.","step":"aufstehen"},{"de":"Er kauft am Samstag ein.","pron":"er kauft am sámstag ain","es":"Él hace las compras el sábado.","step":"einkaufen"},{"de":"Der Kurs fängt um neun an.","pron":"der kurs fengt um nóin an","es":"El curso empieza a las nueve.","step":"anfangen"}]},{"t":"words"},{"t":"note","html":"El prefijo se va al final de la frase: <b>Ich stehe um sieben auf</b> (me levanto a las siete)."}]},"23":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"puedo / sé","de":"kann","pron":"kan","es":"puedo / sé"},{"cue":"podés / sabés","de":"kannst","pron":"kanst","es":"podés / sabés"},{"cue":"tengo que","de":"muss","pron":"mus","es":"tengo que"},{"cue":"tenés que","de":"musst","pron":"must","es":"tenés que"}]},{"t":"table","caption":"können y müssen","columns":["Persona","können","müssen"],"rows":[["ich","kann","muss"],["du","kannst","musst"],["er / sie / es","kann","muss"],["wir / sie / Sie","können","müssen"]]}],"p2":[{"t":"talk","items":[{"de":"Ich kann schwimmen.","pron":"ij kan shvímen","es":"Sé nadar.","step":"puedo nadar"},{"de":"Er kann Auto fahren.","pron":"er kan áuto fáren","es":"Él sabe manejar.","step":"puedo cocinar"},{"de":"Ich muss heute arbeiten.","pron":"ij mus hóite árbaiten","es":"Hoy tengo que trabajar.","step":"tengo que"}]},{"t":"words"},{"t":"note","html":"El verbo conjugado va segundo y el otro verbo al final en infinitivo: <b>Ich muss heute arbeiten</b>."}]},"24":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"quiero","de":"will","pron":"vil","es":"quiero"},{"cue":"puedo (permiso)","de":"darf","pron":"darf","es":"puedo (permiso)"},{"cue":"debo","de":"soll","pron":"zol","es":"debo"},{"cue":"me gusta","de":"mag","pron":"mag","es":"me gusta"}],"wide":{"cue":"quisiera","de":"möchte","pron":"mójte","es":"quisiera"}},{"t":"table","caption":"Los cuatro modales","columns":["Modal","ich","Sentido"],"rows":[["wollen","will","querer"],["dürfen","darf","permiso"],["sollen","soll","deber"],["mögen","mag","gustar"]]}],"p2":[{"t":"talk","items":[{"de":"Ich will Deutsch lernen.","pron":"ij vil doitch lérnen","es":"Quiero aprender alemán.","step":"querer"},{"de":"Darf ich hier parken?","pron":"darf ij jir párken","es":"¿Puedo estacionar acá?","step":"permiso"},{"de":"Du darfst hier nicht rauchen.","pron":"du darfst jir nijt ráujen","es":"No podés fumar acá.","step":"lo que te dicen"}]},{"t":"words"},{"t":"note","html":"<b>Ich möchte</b> es la forma amable de <b>will</b>: <b>Ich möchte einen Kaffee</b> (quisiera un café)."}]},"25":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"el pan","de":"das Brot","pron":"das brot","es":"el pan"},{"cue":"el agua","de":"das Wasser","pron":"das váser","es":"el agua"},{"cue":"el café","de":"der Kaffee","pron":"der káf-e","es":"el café"},{"cue":"el té","de":"der Tee","pron":"der te","es":"el té"}],"wide":{"cue":"la leche","de":"die Milch","pron":"di milj","es":"la leche"}},{"t":"pairs","a":{"h":"Comer","items":[{"de":"Ich esse Brot.","pron":"ij ése brot","es":"Como pan."},{"de":"Du isst einen Apfel.","pron":"du ist ainen ápfel","es":"Comés una manzana."}]},"b":{"h":"Tomar","items":[{"de":"Ich trinke Kaffee.","pron":"ij trínke káf-e","es":"Tomo café."},{"de":"Sie trinkt Tee.","pron":"si trinkt te","es":"Ella toma té."}]}}],"p2":[{"t":"talk","items":[{"de":"Ich esse Brot.","pron":"ij ése brot","es":"Como pan.","step":"comer"},{"de":"Du isst einen Apfel.","pron":"du ist ainen ápfel","es":"Comés una manzana.","step":"un apfel"},{"de":"Ich trinke Kaffee.","pron":"ij trínke káf-e","es":"Tomo café.","step":"tomar"}]},{"t":"words"},{"t":"note","html":"<b>essen</b> es irregular: ich esse, du isst, er isst. Y <b>trinken</b> es regular."}]},"26":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"el restaurante","de":"das Restaurant","pron":"das restorán","es":"el restaurante"},{"cue":"la mesa","de":"der Tisch","pron":"der tish","es":"la mesa"},{"cue":"la carta","de":"die Speisekarte","pron":"di shpáise-karte","es":"la carta/el menú"},{"cue":"la cuenta","de":"die Rechnung","pron":"di réjnung","es":"la cuenta"}],"wide":{"cue":"el mozo","de":"der Kellner","pron":"der kélner","es":"el mozo"}},{"t":"pairs","a":{"h":"Pedir","items":[{"de":"Ich möchte einen Kaffee.","pron":"ij mójte ainen káf-e","es":"Quisiera un café."},{"de":"Ich nehme das Frühstück.","pron":"ij néme das frü-shtük","es":"Pido el desayuno."}]},"b":{"h":"Si está rico","items":[{"de":"Das schmeckt gut.","pron":"das shmekt gut","es":"Esto está rico."}]}}],"p2":[{"t":"talk","items":[{"de":"Einen Tisch für zwei, bitte.","pron":"áinen tish fur tsvai bíte","es":"Una mesa para dos, por favor.","step":"al llegar"},{"de":"Ich möchte einen Kaffee.","pron":"ij mójte ainen káf-e","es":"Quisiera un café.","step":"pedir"},{"de":"Das schmeckt gut.","pron":"das shmekt gut","es":"Esto está rico.","step":"la cuenta"}]},{"t":"words"},{"t":"note","html":"Para pedir: <b>Ich möchte...</b> o <b>Ich nehme...</b>. Para pagar: <b>Die Rechnung, bitte</b>."}]},"27":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"rojo","de":"rot","pron":"rot","es":"rojo","color":"#b3261e"},{"cue":"azul","de":"blau","pron":"blau","es":"azul","color":"#2f6fed"},{"cue":"negro","de":"schwarz","pron":"shvarts","es":"negro","color":"#1c1b1a"},{"cue":"blanco","de":"weiß","pron":"vais","es":"blanco","color":"#9a958d"}]},{"t":"pairs","a":{"h":"La ropa","items":[{"de":"die Jacke","pron":"di yáke","es":"la campera"},{"de":"das Hemd","pron":"das jemd","es":"la camisa"},{"de":"die Hose","pron":"di jóse","es":"el pantalón"}]},"b":{"h":"Más prendas","items":[{"de":"der Pullover","pron":"der pulóver","es":"el pulóver"},{"de":"das Kleid","pron":"das klait","es":"el vestido"},{"de":"die Schuhe","pron":"di shúe","es":"los zapatos"}]}}],"p2":[{"t":"talk","items":[{"de":"Die Jacke ist blau.","pron":"di yáke ist blau","es":"La campera es azul.","step":"la campera"},{"de":"Das Hemd ist weiß.","pron":"das jemd ist vais","es":"La camisa es blanca.","step":"la camisa"},{"de":"Die Hose ist schwarz.","pron":"di jóse ist shvarts","es":"El pantalón es negro.","step":"el pantalón"}]},{"t":"words"},{"t":"note","html":"El color va delante del sustantivo y lleva terminación: <b>die blaue Jacke</b>, <b>eine blaue Jacke</b>."}]},"28":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"la cabeza","de":"der Kopf","pron":"der kopf","es":"la cabeza"},{"cue":"la panza","de":"der Bauch","pron":"der bauj","es":"la panza"},{"cue":"el diente","de":"der Zahn","pron":"der tsan","es":"el diente"},{"cue":"la espalda","de":"der Rücken","pron":"der rúken","es":"la espalda"}],"wide":{"cue":"el médico","de":"der Arzt","pron":"der artst","es":"el médico"}},{"t":"pairs","a":{"h":"Singular","items":[{"de":"Mein Kopf tut weh.","pron":"main kopf tut vé","es":"Me duele la cabeza."},{"de":"Mein Bauch tut weh.","pron":"main bauj tut vé","es":"Me duele la panza."}]},"b":{"h":"Plural","items":[{"de":"Meine Zähne tun weh.","pron":"máine tséne tun vé","es":"Me duelen los dientes."}]}}],"p2":[{"t":"talk","items":[{"de":"Mein Kopf tut weh.","pron":"main kopf tut vé","es":"Me duele la cabeza.","step":"me duele"},{"de":"Mein Zahn tut weh.","pron":"main tsan tut vé","es":"Me duele un diente.","step":"la espalda"},{"de":"Meine Zähne tun weh.","pron":"máine tséne tun vé","es":"Me duelen los dientes.","step":"plural"}]},{"t":"words"},{"t":"note","html":"La frase clave: <b>Mein Kopf tut weh</b> (me duele la cabeza). En plural: <b>Meine Zähne tun weh</b>."}]},"29":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"primavera","de":"der Frühling","pron":"der frú-ling","es":"la primavera"},{"cue":"verano","de":"der Sommer","pron":"der sómer","es":"el verano"},{"cue":"otoño","de":"der Herbst","pron":"der herpst","es":"el otoño"},{"cue":"invierno","de":"der Winter","pron":"der vínter","es":"el invierno"}],"wide":{"cue":"el clima","de":"das Wetter","pron":"das véter","es":"el clima"}},{"t":"pairs","a":{"h":"Hace calor","items":[{"de":"Es ist heiß heute.","pron":"es ist jais hóite","es":"Hoy hace calor."}]},"b":{"h":"Hace frío","items":[{"de":"Es ist kalt.","pron":"es ist kalt","es":"Hace frío."}]}}],"p2":[{"t":"talk","items":[{"de":"Wie ist das Wetter?","pron":"vi ist das véter","es":"¿Cómo está el clima?","step":"la pregunta"},{"de":"Es ist heiß heute.","pron":"es ist jais hóite","es":"Hoy hace calor.","step":"calor"},{"de":"Es regnet.","pron":"es réguet","es":"Llueve.","step":"llueve"}]},{"t":"words"},{"t":"note","html":"También: <b>Es schneit</b> (nieva) y <b>Die Sonne scheint</b> (brilla el sol)."}]},"30":{"s1":"Las palabras clave","s2":"En contexto y las 10 palabras","p1":[{"t":"cards","items":[{"cue":"el mes","de":"der Monat","pron":"der mónat","es":"el mes"},{"cue":"la lección","de":"die Lektion","pron":"di lek-tsión","es":"la lección"},{"cue":"la palabra","de":"das Wort","pron":"das vort","es":"la palabra"},{"cue":"la frase","de":"der Satz","pron":"der zats","es":"la frase/oración"}],"wide":{"cue":"practicar","de":"üben","pron":"úben","es":"practicar"}},{"t":"pairs","a":{"h":"Ya sabés decir","items":[{"de":"Ich heiße Valentin.","pron":"ij jáise valentín","es":"Me llamo Valentín."},{"de":"Ich komme aus Argentinien.","pron":"ij kóme aus arjentínien","es":"Soy de Argentina."}]},"b":{"h":"Y también","items":[{"de":"Ich kann schon viel sagen.","pron":"ij kan shon fil ságen","es":"Ya puedo decir mucho."},{"de":"Ich übe jeden Tag.","pron":"ij úbe yéden tag","es":"Practico todos los días."}]}}],"p2":[{"t":"talk","items":[{"de":"Ich lerne seit einem Monat Deutsch.","pron":"ij lérne zait áinem mónat doitch","es":"Aprendo alemán hace un mes.","step":"un mes de curso"},{"de":"Ich kann schon viel sagen.","pron":"ij kan shon fil ságen","es":"Ya puedo decir mucho.","step":"lo que ya podés"},{"de":"Ich übe jeden Tag.","pron":"ij úbe yéden tag","es":"Practico todos los días.","step":"tu rutina"}]},{"t":"words"},{"t":"note","html":"Mes 1 completo: saludos, artículos, números, <b>sein</b>, <b>haben</b>, verbos regulares y modales. Mañana empieza el mes 2."}]}};

  var FLAG_SVG = '<svg class="plate-flag" width="27" height="18" viewBox="0 0 27 18" aria-hidden="true">' +
    '<rect width="27" height="18" rx="2.5" fill="#1c1b1a"/>' +
    '<rect y="6" width="27" height="6" fill="#b3261e"/>' +
    '<rect y="12" width="27" height="6" fill="#e2b33c"/>' +
    '<rect width="27" height="18" rx="2.5" fill="none" stroke="rgba(28,27,26,.18)"/></svg>';

  var CUE_COLORS = ['#c8912c', '#2f6fed', '#b45f3b', '#4b4a6b'];
  var CLOCK_SVG = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/></svg>';

  function plateCards(b, label) {
    var h = label ? '<p class="plate-label">' + esc(label) + '</p>' : '';
    h += '<div class="tod">';
    if (b.wide) {
      h += '<div class="tod-card wide">' + (b.wide.icon === 'clock' ? CLOCK_SVG : '') +
        '<div class="txt"><span class="cue">' + esc(b.wide.cue) + '</span>' +
        '<span class="de">' + esc(b.wide.de) + '</span>' +
        '<span class="pr">se pronuncia: ' + esc(b.wide.pron) + '</span>' +
        '<span class="es">' + esc(b.wide.es) + '</span></div></div>';
    }
    h += b.items.map(function (w, i) {
      var col = w.color || CUE_COLORS[i % CUE_COLORS.length];
      return '<div class="tod-card" style="border-top-color:' + col + '">' +
        '<span class="cue" style="color:' + col + '"><i style="background:' + col + '"></i>' + esc(w.cue) + '</span>' +
        '<span class="de">' + esc(w.de) + '</span>' +
        '<span class="pr">se pronuncia: ' + esc(w.pron) + '</span>' +
        '<span class="es">' + esc(w.es) + '</span></div>';
    }).join('') + '</div>';
    return h;
  }

  function platePairs(b) {
    function col(c, cls) {
      return '<div class="ff-col ' + cls + '"><div class="ff-h"><span class="dot"></span>' + esc(c.h) + '</div>' +
        c.items.map(function (x) {
          return '<div class="ff-item"><span class="de">' + esc(x.de) + '</span><span class="pr">' + esc(x.pron) + '</span></div>';
        }).join('') + '</div>';
    }
    return '<div class="ff">' + col(b.a, 'a') + col(b.b, 'b') + '</div>';
  }

  function plateTable(b) {
    var pad = b.rows.length && b.rows[0].length === b.columns.length + 1 ? '<th></th>' : '';
    return '<div class="ptable-wrap"><table class="ptable"><caption>' + esc(b.caption) + '</caption><thead><tr>' + pad +
      b.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      b.rows.map(function (r) {
        return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function plateTalk(b) {
    return '<p class="plate-label">En contexto</p><div class="dlg">' + b.items.map(function (d, i) {
      return (i ? '<div class="step"><span class="ar">&#8595;</span>' + esc(d.step) + '</div>' : '') +
        '<div class="bub"><span class="de">' + esc(d.de) + '</span><span class="pr">' + esc(d.pron) + '</span>' +
        '<span class="es">' + esc(d.es) + '</span></div>';
    }).join('') + '</div>';
  }

  function plateWords(lesson) {
    return '<p class="plate-label">Las 10 palabras</p><div class="words">' +
      lesson.vocab.map(function (v, i) {
        return '<div class="word"><span class="n">' + (i + 1) + '</span><span class="b">' +
          '<span class="de">' + esc(v.de) + '</span><span class="pr">' + esc(v.pron) +
          ' <span class="es">&middot; ' + esc(v.es) + '</span></span></span></div>';
      }).join('') + '</div>';
  }

  function plateBlock(b, lesson, label) {
    if (b.t === 'cards') return plateCards(b, label);
    if (b.t === 'pairs') return platePairs(b);
    if (b.t === 'table') return plateTable(b);
    if (b.t === 'talk') return plateTalk(b);
    if (b.t === 'words') return plateWords(lesson);
    if (b.t === 'note') return '<div class="plate-note"><b>Ojo:</b> ' + b.html + '</div>';
    return '';
  }

  function plateHtml(lesson) {
    var p = PLATES[lesson.day];
    if (!p) return '';
    var out = '', i, j;
    for (i = 0; i < 2; i++) {
      var blocks = i === 0 ? p.p1 : p.p2;
      if (!blocks || !blocks.length) continue;
      var kicker = 'Infografía &middot; Día ' + lesson.day + ' &middot; ' + (i + 1) + ' de 2';
      out += '<div class="plate">';
      if (i === 0) {
        out += '<div class="plate-top"><div class="plate-kicker">' + kicker + '</div>' +
          '<div class="plate-head"><div><h3 class="plate-title">' + esc(lesson.title) +
          (p.de ? ' <span class="de">' + esc(p.de) + '</span>' : '') + '</h3>' +
          '<p class="plate-goal">' + esc(lesson.goal) + '</p></div>' + FLAG_SVG + '</div></div>';
      } else {
        out += '<div class="plate-top slim"><div class="plate-kicker">' + kicker + '</div>' +
          '<div class="plate-title-sm">' + esc(lesson.title) + '</div></div>';
      }
      out += '<div class="plate-body">';
      for (j = 0; j < blocks.length; j++) {
        out += plateBlock(blocks[j], lesson, blocks[j].t === 'cards' ? p.s1 : '');
      }
      out += '</div></div>';
    }
    return out + '<p class="plate-foot">Tu resumen del día en dos pantallas. Volvé a estas láminas cuando repases.</p>';
  }

  /* ---------- como en el examen: dictado (Hören) y lectura (Lesen) ---------- */
  var EXAM = {
  "1": {
    "dictado": [
      {
        "de": "Guten Morgen!",
        "pron": "guten mórguen",
        "es": "¡Buenos días!"
      },
      {
        "de": "Tschüss, bis morgen!",
        "pron": "tschüss, bis mórguen",
        "es": "¡Chau, hasta mañana!"
      },
      {
        "de": "Wie geht es Ihnen?",
        "pron": "vi guet es ínen",
        "es": "¿Cómo está usted?"
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Guten Abend!",
        "Ich heiße Valentín. Ich komme aus Argentinien.",
        "Danke. Auf Wiedersehen!"
      ],
      "qs": [
        {
          "q": "El mensaje es un saludo de la mañana.",
          "a": false,
          "why": "Empieza con \"Guten Abend\": es un saludo de la tarde o de la noche."
        },
        {
          "q": "Valentín dice de dónde es.",
          "a": true,
          "why": "\"Ich komme aus Argentinien\" = vengo de Argentina."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Guten Morgen! Ich heiße Anna.",
          "Wie geht es Ihnen?"
        ],
        "q": "¿Qué hace la persona que habla?",
        "opts": [
          "Saluda y pregunta cómo está.",
          "Se despide.",
          "Pide la cuenta."
        ],
        "i": 0,
        "why": "Empieza con \"Guten Morgen\" y después pregunta \"Wie geht es Ihnen?\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Guten Tag!"
          },
          {
            "sp": "B",
            "de": "Guten Tag! Wie geht es dir?"
          },
          {
            "sp": "A",
            "de": "Gut, danke. Und dir?"
          },
          {
            "sp": "B",
            "de": "Auch gut. Tschüss!"
          }
        ],
        "q": "¿Cómo está la segunda persona?",
        "opts": [
          "Bien.",
          "Mal.",
          "No lo dice."
        ],
        "i": 0,
        "why": "\"Auch gut\" quiere decir \"también bien\"."
      }
    },
    "signs": [
      {
        "de": "Guten Morgen!",
        "q": "¿Cuándo se dice?",
        "opts": [
          "A la mañana",
          "A la noche",
          "Al despedirse"
        ],
        "i": 0,
        "why": "\"Morgen\" es la mañana."
      },
      {
        "de": "Auf Wiedersehen!",
        "q": "¿Qué significa?",
        "opts": [
          "Hola",
          "Adiós",
          "Gracias"
        ],
        "i": 1,
        "why": "Es la despedida formal."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Anmeldung (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Land",
            "país",
            "Argentinien"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís a tu profesora de alemán para avisarle que empezás el curso.",
        "puntos": [
          "Saludala y decí tu nombre.",
          "Preguntale cómo está.",
          "Despedite."
        ],
        "words": 30,
        "hilfe": [
          "Guten Tag",
          "Ich heiße ...",
          "Wie geht es Ihnen?",
          "Auf Wiedersehen"
        ]
      }
    }
  },
  "2": {
    "dictado": [
      {
        "de": "Ich heiße Valentin.",
        "pron": "ij jáise valentín",
        "es": "Me llamo Valentín."
      },
      {
        "de": "Ich komme aus Argentinien.",
        "pron": "ij kóme aus arjentínien",
        "es": "Vengo de Argentina."
      },
      {
        "de": "Woher kommst du?",
        "pron": "vojér kómst du",
        "es": "¿De dónde sos?"
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich heiße Valentin.",
        "Mein Name ist Valentin. Ich komme aus Argentinien.",
        "Ich komme aus Salta. Und du?"
      ],
      "qs": [
        {
          "q": "El mensaje dice de dónde viene Valentín.",
          "a": true,
          "why": "\"Ich komme aus Argentinien\" = vengo de Argentina."
        },
        {
          "q": "El nombre del que escribe es Juan.",
          "a": false,
          "why": "Dice \"Mein Name ist Valentin\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich heiße Bruno. Ich komme aus Chile."
        ],
        "q": "¿De dónde viene Bruno?",
        "opts": [
          "De Chile.",
          "De Argentina.",
          "De Salta."
        ],
        "i": 0,
        "why": "Dice \"Ich komme aus Chile\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Woher kommst du?"
          },
          {
            "sp": "B",
            "de": "Ich komme aus Argentinien."
          },
          {
            "sp": "A",
            "de": "Und wie heißt du?"
          },
          {
            "sp": "B",
            "de": "Ich heiße Ana."
          }
        ],
        "q": "¿Cómo se llama la segunda persona?",
        "opts": [
          "Ana.",
          "Salta.",
          "Chile."
        ],
        "i": 0,
        "why": "Contesta \"Ich heiße Ana\"."
      }
    },
    "signs": [
      {
        "de": "Name: Farfan",
        "q": "¿Qué dato pide?",
        "opts": [
          "El apellido",
          "La edad",
          "El país"
        ],
        "i": 0,
        "why": "\"Name\" en un formulario es el apellido."
      },
      {
        "de": "Vorname: Valentin",
        "q": "¿Qué significa \"Vorname\"?",
        "opts": [
          "Nombre de pila",
          "Apellido",
          "Calle"
        ],
        "i": 0,
        "why": "\"Vorname\" es el nombre de pila."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Anmeldung (inscripción)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Land",
            "país",
            "Argentinien"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Te presentás en un grupo nuevo de alemán.",
        "puntos": [
          "Saludá y decí tu nombre.",
          "Decí de dónde sos.",
          "Preguntale a otra persona de dónde es."
        ],
        "words": 30,
        "hilfe": [
          "Hallo",
          "Mein Name ist ...",
          "Ich komme aus ...",
          "Woher kommst du?"
        ]
      }
    }
  },
  "3": {
    "dictado": [
      {
        "de": "Ich wohne in Salta.",
        "pron": "ij wóne in zálta",
        "es": "Vivo en Salta."
      },
      {
        "de": "Ich wohne in einem Haus.",
        "pron": "ij wóne in ainem jaus",
        "es": "Vivo en una casa."
      },
      {
        "de": "Wo wohnst du?",
        "pron": "vo wónst du",
        "es": "¿Dónde vivís?"
      }
    ],
    "lectura": {
      "tipo": "Mail",
      "lines": [
        "Ich wohne in Salta.",
        "Ich wohne in einem Haus. Das Haus ist klein.",
        "Ich wohne mit meiner Familie."
      ],
      "qs": [
        {
          "q": "Valentín vive en un departamento.",
          "a": false,
          "why": "Dice \"Ich wohne in einem Haus\": vive en una casa."
        },
        {
          "q": "Valentín vive con su familia.",
          "a": true,
          "why": "\"Ich wohne mit meiner Familie\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich wohne in Salta. Ich wohne in einem Haus."
        ],
        "q": "¿Dónde vive la persona?",
        "opts": [
          "En una casa.",
          "En un departamento.",
          "En un hotel."
        ],
        "i": 0,
        "why": "Dice \"Ich wohne in einem Haus\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wo wohnst du?"
          },
          {
            "sp": "B",
            "de": "Ich wohne in einer Wohnung. Und du?"
          },
          {
            "sp": "A",
            "de": "Und du?"
          },
          {
            "sp": "B",
            "de": "Ich wohne in einem Haus. Ich wohne mit meiner Familie."
          }
        ],
        "q": "¿Con quién vive la segunda persona?",
        "opts": [
          "Con su familia.",
          "Sola.",
          "Con un amigo."
        ],
        "i": 0,
        "why": "\"Ich wohne mit meiner Familie\" = vivo con mi familia."
      }
    },
    "signs": [
      {
        "de": "Wohnung in Salta",
        "q": "¿Qué se ofrece?",
        "opts": [
          "Un departamento",
          "Un auto",
          "Un perro"
        ],
        "i": 0,
        "why": "\"Wohnung\" es el departamento."
      },
      {
        "de": "Das Haus ist in Salta.",
        "q": "¿Dónde está la casa?",
        "opts": [
          "En Salta",
          "En Chile",
          "En un hotel"
        ],
        "i": 0,
        "why": "Dice \"in Salta\"."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Wohnung (datos del departamento)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Haus oder Wohnung",
            "casa o departamento",
            "Haus"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís a una inmobiliaria para contar dónde vivís.",
        "puntos": [
          "Decí en qué ciudad vivís.",
          "Decí si vivís en casa o en departamento.",
          "Decí con quién vivís."
        ],
        "words": 30,
        "hilfe": [
          "Ich wohne in ...",
          "in einem Haus",
          "in einer Wohnung",
          "mit meiner Familie"
        ]
      }
    }
  },
  "4": {
    "dictado": [
      {
        "de": "Wie schreibt man das?",
        "pron": "vi shráipt man das",
        "es": "¿Cómo se escribe eso?"
      },
      {
        "de": "Ich schreibe.",
        "pron": "ij shráibe",
        "es": "Escribo."
      },
      {
        "de": "Die Straße ist schön.",
        "pron": "di shtráse ist schön",
        "es": "La calle es linda."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Ich schreibe. Das ist eine Übung.",
        "Wie schreibt man \"Haus\"?",
        "Die Straße ist schön."
      ],
      "qs": [
        {
          "q": "En el texto alguien pregunta cómo se escribe una palabra.",
          "a": true,
          "why": "\"Wie schreibt man Haus?\" = ¿cómo se escribe \"casa\"?"
        },
        {
          "q": "El texto dice que la calle es fea.",
          "a": false,
          "why": "Dice \"Die Straße ist schön\": la calle es linda."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Wie schreibt man das? H-A-U-S."
        ],
        "q": "¿Qué palabra deletrea?",
        "opts": [
          "Haus",
          "Straße",
          "Übung"
        ],
        "i": 0,
        "why": "Deletrea H-A-U-S."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wie schreibt man \"Straße\"?"
          },
          {
            "sp": "B",
            "de": "S-T-R-A-S-S-E."
          },
          {
            "sp": "A",
            "de": "Danke."
          },
          {
            "sp": "B",
            "de": "Bitte."
          }
        ],
        "q": "¿Qué palabra se deletrea?",
        "opts": [
          "Straße",
          "Haus",
          "Name"
        ],
        "i": 0,
        "why": "La primera persona pregunta por \"Straße\"."
      }
    },
    "signs": [
      {
        "de": "ß = ss",
        "q": "¿Qué significa la ß?",
        "opts": [
          "Dos eses",
          "Una e",
          "Una ü"
        ],
        "i": 0,
        "why": "La ß se escribe como dos eses."
      },
      {
        "de": "Übung 4",
        "q": "¿Qué es?",
        "opts": [
          "El ejercicio 4",
          "La calle 4",
          "La letra 4"
        ],
        "i": 0,
        "why": "\"Übung\" es el ejercicio."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Straße",
            "calle",
            "San Martín 100"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís a un compañero para preguntarle cómo se escribe una palabra.",
        "puntos": [
          "Saludá.",
          "Preguntá cómo se escribe \"Straße\".",
          "Agradecé."
        ],
        "words": 30,
        "hilfe": [
          "Hallo",
          "Wie schreibt man ...?",
          "Danke",
          "Bitte"
        ]
      }
    }
  },
  "5": {
    "dictado": [
      {
        "de": "drei Häuser",
        "pron": "drai hóiser",
        "es": "tres casas"
      },
      {
        "de": "sieben Tage",
        "pron": "síben táge",
        "es": "siete días"
      },
      {
        "de": "zehn, elf, zwölf",
        "pron": "tsen, elf, tsvölf",
        "es": "10, 11, 12"
      }
    ],
    "lectura": {
      "tipo": "Lista",
      "lines": [
        "eins, zwei, drei, vier, fünf",
        "sechs, sieben, acht, neun, zehn",
        "elf, zwölf, dreizehn, vierzehn, fünfzehn"
      ],
      "qs": [
        {
          "q": "La lista empieza con el número cinco.",
          "a": false,
          "why": "Empieza con \"eins\", que es uno."
        },
        {
          "q": "La lista llega hasta el quince.",
          "a": true,
          "why": "La última línea termina en \"fünfzehn\", que es quince."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "eins, zwei, drei, vier, fünf"
        ],
        "q": "¿Hasta qué número llega?",
        "opts": [
          "Cinco",
          "Tres",
          "Diez"
        ],
        "i": 0,
        "why": "La última palabra es \"fünf\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Eins, zwei, drei?"
          },
          {
            "sp": "B",
            "de": "Nein: vier, fünf, sechs."
          },
          {
            "sp": "A",
            "de": "Danke."
          },
          {
            "sp": "B",
            "de": "Bitte."
          }
        ],
        "q": "¿Qué números dice la segunda persona?",
        "opts": [
          "4, 5 y 6",
          "1, 2 y 3",
          "7, 8 y 9"
        ],
        "i": 0,
        "why": "\"vier, fünf, sechs\" son 4, 5 y 6."
      }
    },
    "signs": [
      {
        "de": "Tag 7",
        "q": "¿Qué número es?",
        "opts": [
          "Siete",
          "Doce",
          "Dos"
        ],
        "i": 0,
        "why": "\"sieben\" es siete."
      },
      {
        "de": "Haus 3",
        "q": "¿Qué número es?",
        "opts": [
          "Tres",
          "Ocho",
          "Cinco"
        ],
        "i": 0,
        "why": "\"drei\" es tres."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Kurs (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Personen",
            "cantidad de personas",
            "1"
          ],
          [
            "Tag",
            "día",
            "Montag"
          ],
          [
            "Uhrzeit",
            "hora",
            "9 Uhr"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Le pasás tus datos a un amigo por escrito.",
        "puntos": [
          "Decí tu nombre.",
          "Dictá cinco números.",
          "Despedite."
        ],
        "words": 30,
        "hilfe": [
          "Mein Name ist ...",
          "eins, zwei, drei, vier, fünf",
          "Tschüss"
        ]
      }
    }
  },
  "6": {
    "dictado": [
      {
        "de": "Das kostet zehn Euro.",
        "pron": "das kóstet tsen óiro",
        "es": "Eso cuesta diez euros."
      },
      {
        "de": "Das kostet zwanzig Euro.",
        "pron": "das kóstet tsvántsij óiro",
        "es": "Eso cuesta veinte euros."
      },
      {
        "de": "dreißig Minuten",
        "pron": "dráisij minúten",
        "es": "treinta minutos"
      }
    ],
    "lectura": {
      "tipo": "Cartel",
      "lines": [
        "Das kostet zehn Euro.",
        "Das kostet zwanzig Euro.",
        "Das kostet hundert Euro."
      ],
      "qs": [
        {
          "q": "El precio más alto del cartel es de cien euros.",
          "a": true,
          "why": "La tercera línea dice \"hundert Euro\"."
        },
        {
          "q": "Los tres precios son iguales.",
          "a": false,
          "why": "Son diez, veinte y cien euros: distintos."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Das kostet fünfzig Euro."
        ],
        "q": "¿Cuánto cuesta?",
        "opts": [
          "50 euros",
          "15 euros",
          "100 euros"
        ],
        "i": 0,
        "why": "\"fünfzig\" es cincuenta."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Das kostet zwanzig Euro."
          },
          {
            "sp": "B",
            "de": "Und das?"
          },
          {
            "sp": "A",
            "de": "Das kostet dreißig Euro."
          },
          {
            "sp": "B",
            "de": "Danke."
          }
        ],
        "q": "¿Cuánto cuesta lo segundo?",
        "opts": [
          "30 euros",
          "20 euros",
          "13 euros"
        ],
        "i": 0,
        "why": "\"dreißig Euro\" son treinta euros."
      }
    },
    "signs": [
      {
        "de": "100 Euro",
        "q": "¿Qué número es?",
        "opts": [
          "Cien",
          "Cincuenta",
          "Mil"
        ],
        "i": 0,
        "why": "\"hundert\" es cien."
      },
      {
        "de": "30 Minuten",
        "q": "¿Cuánto tiempo es?",
        "opts": [
          "30 minutos",
          "13 minutos",
          "3 minutos"
        ],
        "i": 0,
        "why": "\"dreißig\" es treinta."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Rechnung (factura)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Personen",
            "cantidad de personas",
            "2"
          ],
          [
            "Euro",
            "importe",
            "50"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Preguntás precios en un negocio.",
        "puntos": [
          "Saludá.",
          "Preguntá cuánto cuesta algo.",
          "Agradecé."
        ],
        "words": 30,
        "hilfe": [
          "Guten Tag",
          "Was kostet das?",
          "Das kostet ... Euro",
          "Danke"
        ]
      }
    }
  },
  "7": {
    "dictado": [
      {
        "de": "Der Mann ist hier.",
        "pron": "der man ist jir",
        "es": "El hombre está acá."
      },
      {
        "de": "Die Frau ist hier.",
        "pron": "di frau ist jir",
        "es": "La mujer está acá."
      },
      {
        "de": "der Computer",
        "pron": "der kompjúter",
        "es": "la computadora"
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "der Mann, die Frau, das Kind",
        "der Tisch, die Lampe, das Haus",
        "Der Mann ist hier. Die Frau ist hier."
      ],
      "qs": [
        {
          "q": "En la lista hay palabras con der, die y das.",
          "a": true,
          "why": "Aparecen los tres artículos."
        },
        {
          "q": "\"Mann\" va con die.",
          "a": false,
          "why": "Va con der: \"der Mann\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Der Mann ist hier. Die Frau ist hier. Das Kind ist hier."
        ],
        "q": "¿Quiénes están?",
        "opts": [
          "Un hombre, una mujer y un chico",
          "Solo el hombre",
          "Nadie"
        ],
        "i": 0,
        "why": "Nombra a los tres."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wer ist das?"
          },
          {
            "sp": "B",
            "de": "Das ist der Mann."
          },
          {
            "sp": "A",
            "de": "Und das?"
          },
          {
            "sp": "B",
            "de": "Das ist die Frau."
          }
        ],
        "q": "¿A quién nombra al final?",
        "opts": [
          "A la mujer",
          "Al hombre",
          "Al chico"
        ],
        "i": 0,
        "why": "La última frase es \"Das ist die Frau\"."
      }
    },
    "signs": [
      {
        "de": "der Tisch",
        "q": "¿Qué artículo lleva?",
        "opts": [
          "der",
          "die",
          "das"
        ],
        "i": 0,
        "why": "\"Tisch\" es masculino: der."
      },
      {
        "de": "das Kind",
        "q": "¿Qué artículo lleva?",
        "opts": [
          "das",
          "der",
          "die"
        ],
        "i": 0,
        "why": "\"Kind\" es neutro: das."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Anmeldung (inscripción)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Land",
            "país",
            "Argentinien"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Describís tres cosas de tu casa con su artículo.",
        "puntos": [
          "Nombrá una cosa con der.",
          "Nombrá una con die.",
          "Nombrá una con das."
        ],
        "words": 30,
        "hilfe": [
          "der Tisch",
          "die Lampe",
          "das Haus"
        ]
      }
    }
  },
  "8": {
    "dictado": [
      {
        "de": "Das ist ein Haus.",
        "pron": "das ist ain jaus",
        "es": "Eso es una casa."
      },
      {
        "de": "Das ist eine Katze.",
        "pron": "das ist áine kátse",
        "es": "Eso es una gata."
      },
      {
        "de": "Das Auto ist neu.",
        "pron": "das áuto ist noi",
        "es": "El auto es nuevo."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Das ist ein Haus. Das Haus ist groß.",
        "Das ist ein Auto. Das Auto ist neu.",
        "Das ist eine Katze. Die Katze ist klein."
      ],
      "qs": [
        {
          "q": "El auto es nuevo.",
          "a": true,
          "why": "\"Das Auto ist neu\"."
        },
        {
          "q": "La gata es grande.",
          "a": false,
          "why": "Dice \"Die Katze ist klein\": es chica."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Das ist ein Auto. Das Auto ist neu."
        ],
        "q": "¿Cómo es el auto?",
        "opts": [
          "Nuevo",
          "Viejo",
          "Grande"
        ],
        "i": 0,
        "why": "Dice \"Das Auto ist neu\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Das ist eine Katze."
          },
          {
            "sp": "B",
            "de": "Die Katze ist klein."
          },
          {
            "sp": "A",
            "de": "Und das?"
          },
          {
            "sp": "B",
            "de": "Das ist kein Haus. Das ist ein Auto."
          }
        ],
        "q": "¿Qué es lo último que nombra?",
        "opts": [
          "Un auto",
          "Una casa",
          "Una gata"
        ],
        "i": 0,
        "why": "\"Das ist ein Auto\"."
      }
    },
    "signs": [
      {
        "de": "Das ist eine neue Lampe.",
        "q": "¿Qué es?",
        "opts": [
          "Una lámpara nueva",
          "Una casa nueva",
          "Una gata"
        ],
        "i": 0,
        "why": "\"Lampe\" es la lámpara."
      },
      {
        "de": "Kein Auto",
        "q": "¿Qué dice?",
        "opts": [
          "Que no hay auto",
          "Que hay un auto",
          "Que el auto es nuevo"
        ],
        "i": 0,
        "why": "\"kein\" niega: no hay auto."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ]
        ]
      },
      "msg": {
        "sit": "Le contás a un amigo qué hay en tu casa.",
        "puntos": [
          "Decí qué hay (ein o eine).",
          "Decí cómo es.",
          "Decí qué no hay (kein o keine)."
        ],
        "words": 30,
        "hilfe": [
          "Das ist ein ...",
          "Das ist eine ...",
          "Das ist kein ..."
        ]
      }
    }
  },
  "9": {
    "dictado": [
      {
        "de": "Ich habe einen Hund.",
        "pron": "ij jábe ainen junt",
        "es": "Tengo un perro."
      },
      {
        "de": "Ich habe eine Katze.",
        "pron": "ij jábe áine kátse",
        "es": "Tengo una gata."
      },
      {
        "de": "Ich wohne in einer Wohnung.",
        "pron": "ij wóne in ainer wónung",
        "es": "Vivo en un departamento."
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich habe einen Hund. Der Hund ist hier.",
        "Ich habe eine Katze und ein Auto.",
        "Ich wohne in einem Haus."
      ],
      "qs": [
        {
          "q": "La persona tiene un perro y una gata.",
          "a": true,
          "why": "\"Ich habe einen Hund\" y \"Ich habe eine Katze\"."
        },
        {
          "q": "La persona vive en un departamento.",
          "a": false,
          "why": "Dice \"Ich wohne in einem Haus\": vive en una casa."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich habe einen Hund. Ich habe eine Katze."
        ],
        "q": "¿Qué animales tiene?",
        "opts": [
          "Un perro y una gata",
          "Un perro y un auto",
          "Dos gatos"
        ],
        "i": 0,
        "why": "Nombra un perro y una gata."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Hast du einen Hund?"
          },
          {
            "sp": "B",
            "de": "Ja, ich habe einen Hund. Ich habe auch eine Katze."
          },
          {
            "sp": "A",
            "de": "Ich habe kein Auto."
          },
          {
            "sp": "B",
            "de": "Ich habe heute Zeit."
          }
        ],
        "q": "¿Qué tiene la segunda persona?",
        "opts": [
          "Un perro y una gata",
          "Un auto",
          "Nada"
        ],
        "i": 0,
        "why": "\"Ich habe einen Hund. Ich habe auch eine Katze\"."
      }
    },
    "signs": [
      {
        "de": "Ich habe heute Zeit.",
        "q": "¿Qué dice?",
        "opts": [
          "Hoy tengo tiempo",
          "Hoy no tengo tiempo",
          "Hoy trabajo"
        ],
        "i": 0,
        "why": "\"Zeit\" es el tiempo."
      },
      {
        "de": "Hier ist ein Hund.",
        "q": "¿Qué hay acá?",
        "opts": [
          "Un perro",
          "Un gato",
          "Un auto"
        ],
        "i": 0,
        "why": "\"Hund\" es el perro."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Anmeldung (inscripción)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Hund oder Katze",
            "perro o gato",
            "Hund"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ]
        ]
      },
      "msg": {
        "sit": "Le contás a un amigo qué tenés y dónde vivís.",
        "puntos": [
          "Decí qué animal tenés.",
          "Decí dónde vivís.",
          "Preguntale si tiene tiempo."
        ],
        "words": 30,
        "hilfe": [
          "Ich habe einen ...",
          "Ich wohne in einem ...",
          "Hast du Zeit?"
        ]
      }
    }
  },
  "10": {
    "dictado": [
      {
        "de": "Ich lerne Deutsch.",
        "pron": "ij lérne doitch",
        "es": "Yo aprendo alemán."
      },
      {
        "de": "Wir lernen Deutsch.",
        "pron": "vir lérnen doitch",
        "es": "Nosotros aprendemos alemán."
      },
      {
        "de": "Wer ist das?",
        "pron": "ver ist das",
        "es": "¿Quién es?"
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Ich lerne Deutsch. Du lernst Deutsch.",
        "Er lernt Deutsch. Sie lernt Deutsch.",
        "Wir lernen Deutsch. Wer ist das?"
      ],
      "qs": [
        {
          "q": "El verbo lernen aparece con distintas personas.",
          "a": true,
          "why": "ich lerne, du lernst, er lernt, sie lernt, wir lernen."
        },
        {
          "q": "El texto habla de comida.",
          "a": false,
          "why": "Habla de aprender alemán."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Wir lernen Deutsch. Ihr lernt Deutsch."
        ],
        "q": "¿Quiénes aprenden alemán?",
        "opts": [
          "Nosotros y ustedes",
          "Solo yo",
          "Ellos"
        ],
        "i": 0,
        "why": "\"wir\" es nosotros e \"ihr\" es ustedes."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wer ist das?"
          },
          {
            "sp": "B",
            "de": "Das ist Ana. Sie lernt Deutsch."
          },
          {
            "sp": "A",
            "de": "Und er?"
          },
          {
            "sp": "B",
            "de": "Er lernt auch Deutsch."
          }
        ],
        "q": "¿Qué hace Ana?",
        "opts": [
          "Aprende alemán",
          "Trabaja",
          "Vive en Salta"
        ],
        "i": 0,
        "why": "\"Sie lernt Deutsch\"."
      }
    },
    "signs": [
      {
        "de": "Wir sind hier.",
        "q": "¿Quiénes están?",
        "opts": [
          "Nosotros",
          "Ellos",
          "Usted"
        ],
        "i": 0,
        "why": "\"wir\" es nosotros."
      },
      {
        "de": "Seid ihr hier?",
        "q": "¿A quiénes les pregunta?",
        "opts": [
          "A ustedes (informal)",
          "A usted (formal)",
          "A él"
        ],
        "i": 0,
        "why": "\"ihr\" es ustedes informal."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Kurs (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Sprache",
            "idioma",
            "Deutsch"
          ],
          [
            "Tag",
            "día",
            "Montag"
          ],
          [
            "Uhrzeit",
            "hora",
            "9 Uhr"
          ]
        ]
      },
      "msg": {
        "sit": "Contás quién aprende alemán en tu grupo.",
        "puntos": [
          "Decí qué aprendés vos.",
          "Decí qué aprende otra persona.",
          "Preguntá quién es alguien."
        ],
        "words": 30,
        "hilfe": [
          "Ich lerne Deutsch",
          "Er lernt ...",
          "Wer ist das?"
        ]
      }
    }
  },
  "11": {
    "dictado": [
      {
        "de": "Ich bin Valentin.",
        "pron": "ij bin valentín",
        "es": "Yo soy Valentín."
      },
      {
        "de": "Du bist müde.",
        "pron": "du bist müde",
        "es": "Estás cansado."
      },
      {
        "de": "Sie ist Ärztin.",
        "pron": "si ist érts-tin",
        "es": "Ella es médica."
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich bin Valentin. Ich bin nicht krank.",
        "Du bist müde. Er ist hier.",
        "Sie ist Ärztin. Sie sind gesund."
      ],
      "qs": [
        {
          "q": "El que escribe dice que está enfermo.",
          "a": false,
          "why": "Dice \"Ich bin nicht krank\": no está enfermo."
        },
        {
          "q": "Una de las personas es médica.",
          "a": true,
          "why": "\"Sie ist Ärztin\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich bin Valentin. Ich bin nicht krank. Ich bin hier."
        ],
        "q": "¿Cómo está el que habla?",
        "opts": [
          "Bien, no está enfermo",
          "Enfermo",
          "Cansado"
        ],
        "i": 0,
        "why": "Dice \"Ich bin nicht krank\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Bist du müde?"
          },
          {
            "sp": "B",
            "de": "Ja, ich bin müde. Ich bin nicht krank."
          },
          {
            "sp": "A",
            "de": "Sie ist Ärztin."
          },
          {
            "sp": "B",
            "de": "Gut."
          }
        ],
        "q": "¿Qué es la mujer?",
        "opts": [
          "Médica",
          "Cansada",
          "Enferma"
        ],
        "i": 0,
        "why": "\"Sie ist Ärztin\" = ella es médica."
      }
    },
    "signs": [
      {
        "de": "Ich bin krank.",
        "q": "¿Qué dice?",
        "opts": [
          "Estoy enfermo",
          "Estoy cansado",
          "Estoy bien"
        ],
        "i": 0,
        "why": "\"krank\" es enfermo."
      },
      {
        "de": "Sie ist Ärztin.",
        "q": "¿Qué es ella?",
        "opts": [
          "Médica",
          "Maestra",
          "Cansada"
        ],
        "i": 0,
        "why": "\"Ärztin\" es médica."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Arzt (datos para el médico)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Geburtsdatum",
            "fecha de nacimiento",
            "14.2.1964"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís a un amigo para decir cómo estás.",
        "puntos": [
          "Decí cómo estás.",
          "Decí cómo está otra persona.",
          "Decí que no estás enfermo."
        ],
        "words": 30,
        "hilfe": [
          "Ich bin ...",
          "Du bist ...",
          "Ich bin nicht krank"
        ]
      }
    }
  },
  "12": {
    "dictado": [
      {
        "de": "Ich habe ein Auto.",
        "pron": "ij jábe ain áuto",
        "es": "Tengo un auto."
      },
      {
        "de": "Hast du Zeit?",
        "pron": "jast du tsait",
        "es": "¿Tenés tiempo?"
      },
      {
        "de": "Ich habe kein Geld.",
        "pron": "ij jábe kain guelt",
        "es": "No tengo plata."
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich habe ein Auto. Wir haben ein Haus.",
        "Er hat einen Hund. Sie hat eine Frage.",
        "Ich habe kein Geld. Hast du Zeit?"
      ],
      "qs": [
        {
          "q": "La persona dice que no tiene plata.",
          "a": true,
          "why": "\"Ich habe kein Geld\"."
        },
        {
          "q": "La persona tiene mucho dinero.",
          "a": false,
          "why": "Dice que no tiene plata: \"kein Geld\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich habe ein Auto. Ich habe ein Haus. Ich habe kein Geld."
        ],
        "q": "¿Qué tiene?",
        "opts": [
          "Un auto y una casa, y no tiene plata",
          "Solo plata",
          "Un perro"
        ],
        "i": 0,
        "why": "Nombra auto y casa, y después \"kein Geld\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Hast du Zeit?"
          },
          {
            "sp": "B",
            "de": "Ja, ich habe Zeit."
          },
          {
            "sp": "A",
            "de": "Haben Sie eine Frage?"
          },
          {
            "sp": "B",
            "de": "Nein, danke."
          }
        ],
        "q": "¿Tiene tiempo la segunda persona?",
        "opts": [
          "Sí",
          "No",
          "No lo dice"
        ],
        "i": 0,
        "why": "Contesta \"Ja, ich habe Zeit\"."
      }
    },
    "signs": [
      {
        "de": "Kein Geld",
        "q": "¿Qué dice?",
        "opts": [
          "Sin plata",
          "Con plata",
          "Un auto"
        ],
        "i": 0,
        "why": "\"kein\" niega: no hay plata."
      },
      {
        "de": "Wir haben ein Haus.",
        "q": "¿Qué tienen?",
        "opts": [
          "Una casa",
          "Un auto",
          "Tiempo"
        ],
        "i": 0,
        "why": "\"Haus\" es la casa."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Contás qué tenés y qué no tenés.",
        "puntos": [
          "Decí qué tenés.",
          "Decí qué no tenés.",
          "Preguntale si tiene tiempo."
        ],
        "words": 30,
        "hilfe": [
          "Ich habe ein ...",
          "Ich habe kein ...",
          "Hast du Zeit?"
        ]
      }
    }
  },
  "13": {
    "dictado": [
      {
        "de": "Ich lerne Deutsch.",
        "pron": "ij lérne doitch",
        "es": "Aprendo alemán."
      },
      {
        "de": "Wir machen eine Pause.",
        "pron": "vir májen áine páuse",
        "es": "Hacemos una pausa."
      },
      {
        "de": "Er arbeitet heute.",
        "pron": "er árbaitet hóite",
        "es": "Él trabaja hoy."
      }
    ],
    "lectura": {
      "tipo": "Mail",
      "lines": [
        "Ich lerne Deutsch. Du lernst jeden Tag.",
        "Er arbeitet heute. Sie kommt jetzt.",
        "Wir machen eine Pause. Ihr wohnt in Salta."
      ],
      "qs": [
        {
          "q": "Una persona trabaja hoy.",
          "a": true,
          "why": "\"Er arbeitet heute\"."
        },
        {
          "q": "El texto dice que ellos viven en Alemania.",
          "a": false,
          "why": "Dice \"Ihr wohnt in Salta\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich lerne Deutsch. Du lernst jeden Tag. Wir machen eine Pause."
        ],
        "q": "¿Qué hace el que habla?",
        "opts": [
          "Aprende alemán",
          "Trabaja",
          "Vive en Salta"
        ],
        "i": 0,
        "why": "\"Ich lerne Deutsch\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Was machst du?"
          },
          {
            "sp": "B",
            "de": "Ich lerne Deutsch."
          },
          {
            "sp": "A",
            "de": "Und er?"
          },
          {
            "sp": "B",
            "de": "Er arbeitet heute."
          }
        ],
        "q": "¿Qué hace él?",
        "opts": [
          "Trabaja hoy",
          "Aprende alemán",
          "Hace una pausa"
        ],
        "i": 0,
        "why": "\"Er arbeitet heute\"."
      }
    },
    "signs": [
      {
        "de": "Heute: Pause",
        "q": "¿Qué pasa hoy?",
        "opts": [
          "Hay pausa",
          "Hay curso",
          "Hay trabajo"
        ],
        "i": 0,
        "why": "\"Pause\" es la pausa."
      },
      {
        "de": "Wir lernen Deutsch.",
        "q": "¿Qué hacen?",
        "opts": [
          "Aprenden alemán",
          "Trabajan",
          "Viven en Salta"
        ],
        "i": 0,
        "why": "\"lernen\" es aprender."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Kurs (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Kurs",
            "curso",
            "Deutsch"
          ],
          [
            "Tag",
            "día",
            "Montag"
          ],
          [
            "Uhrzeit",
            "hora",
            "9 Uhr"
          ]
        ]
      },
      "msg": {
        "sit": "Contás tu rutina de estudio.",
        "puntos": [
          "Decí qué aprendés.",
          "Decí cuándo.",
          "Decí qué hacen en la pausa."
        ],
        "words": 30,
        "hilfe": [
          "Ich lerne Deutsch",
          "jeden Tag",
          "Wir machen eine Pause"
        ]
      }
    }
  },
  "14": {
    "dictado": [
      {
        "de": "Wer ist das?",
        "pron": "ver ist das",
        "es": "¿Quién es?"
      },
      {
        "de": "Wo wohnst du?",
        "pron": "vo wónst du",
        "es": "¿Dónde vivís?"
      },
      {
        "de": "Warum lernst du Deutsch?",
        "pron": "varúm lernst du doitch",
        "es": "¿Por qué aprendés alemán?"
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Was machst du? Wo wohnst du?",
        "Woher kommst du? Wann kommst du?",
        "Warum lernst du Deutsch? Wie geht's?"
      ],
      "qs": [
        {
          "q": "Todas las líneas son preguntas.",
          "a": true,
          "why": "Cada frase empieza con una palabra interrogativa: was, wo, woher, wann, warum, wie."
        },
        {
          "q": "El mensaje habla del clima.",
          "a": false,
          "why": "Pregunta qué hace, dónde vive y de dónde viene: nada de clima."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Was machst du? Wo wohnst du? Wann kommst du?"
        ],
        "q": "¿Cuántas preguntas hace?",
        "opts": [
          "Tres",
          "Dos",
          "Una"
        ],
        "i": 0,
        "why": "Son tres frases y las tres son preguntas."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Woher kommst du?"
          },
          {
            "sp": "B",
            "de": "Ich komme aus Argentinien."
          },
          {
            "sp": "A",
            "de": "Wo wohnst du?"
          },
          {
            "sp": "B",
            "de": "Ich wohne in Salta."
          }
        ],
        "q": "¿Qué pregunta la primera persona?",
        "opts": [
          "De dónde viene y dónde vive",
          "Cuántos años tiene",
          "Qué come"
        ],
        "i": 0,
        "why": "Pregunta \"Woher kommst du?\" y \"Wo wohnst du?\"."
      }
    },
    "signs": [
      {
        "de": "Wann?",
        "q": "¿Qué pregunta?",
        "opts": [
          "¿Cuándo?",
          "¿Dónde?",
          "¿Quién?"
        ],
        "i": 0,
        "why": "\"wann\" es cuándo."
      },
      {
        "de": "Warum?",
        "q": "¿Qué pregunta?",
        "opts": [
          "¿Por qué?",
          "¿Cómo?",
          "¿A dónde?"
        ],
        "i": 0,
        "why": "\"warum\" es por qué."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Land",
            "país",
            "Argentinien"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Sprache",
            "idioma",
            "Deutsch"
          ]
        ]
      },
      "msg": {
        "sit": "Le hacés cuatro preguntas a un compañero nuevo.",
        "puntos": [
          "Preguntá de dónde es.",
          "Preguntá dónde vive.",
          "Preguntá por qué aprende alemán."
        ],
        "words": 30,
        "hilfe": [
          "Woher kommst du?",
          "Wo wohnst du?",
          "Warum lernst du Deutsch?"
        ]
      }
    }
  },
  "15": {
    "dictado": [
      {
        "de": "Das ist mein Vater.",
        "pron": "das ist main fáter",
        "es": "Este es mi padre."
      },
      {
        "de": "Meine Familie ist groß.",
        "pron": "máine famílie ist gros",
        "es": "Mi familia es grande."
      },
      {
        "de": "Ich habe eine Tochter.",
        "pron": "ij jábe áine tójter",
        "es": "Tengo una hija."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Meine Familie ist groß.",
        "Das ist mein Vater, das ist meine Mutter.",
        "Ich habe einen Sohn und eine Tochter."
      ],
      "qs": [
        {
          "q": "La familia es chica.",
          "a": false,
          "why": "Dice \"Meine Familie ist groß\": es grande."
        },
        {
          "q": "La persona tiene un hijo y una hija.",
          "a": true,
          "why": "\"einen Sohn und eine Tochter\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Meine Familie ist groß. Ich habe einen Sohn und eine Tochter."
        ],
        "q": "¿Cómo es su familia?",
        "opts": [
          "Grande",
          "Chica",
          "No lo dice"
        ],
        "i": 0,
        "why": "\"Meine Familie ist groß\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Hast du Geschwister?"
          },
          {
            "sp": "B",
            "de": "Ja, ich habe einen Bruder und eine Schwester."
          },
          {
            "sp": "A",
            "de": "Wo wohnen sie?"
          },
          {
            "sp": "B",
            "de": "Meine Eltern wohnen in Salta."
          }
        ],
        "q": "¿Dónde viven sus padres?",
        "opts": [
          "En Salta",
          "En Chile",
          "No lo dice"
        ],
        "i": 0,
        "why": "\"Meine Eltern wohnen in Salta\"."
      }
    },
    "signs": [
      {
        "de": "Meine Familie ist groß.",
        "q": "¿Qué dice de su familia?",
        "opts": [
          "Que es grande",
          "Que es chica",
          "Que vive en Salta"
        ],
        "i": 0,
        "why": "\"groß\" es grande."
      },
      {
        "de": "Das ist mein Vater.",
        "q": "¿Quién es?",
        "opts": [
          "Mi padre",
          "Mi hermano",
          "Mi hijo"
        ],
        "i": 0,
        "why": "\"Vater\" es el padre."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Familie (datos de la familia)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Kinder",
            "cantidad de hijos",
            "2"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ]
        ]
      },
      "msg": {
        "sit": "Presentás a tu familia.",
        "puntos": [
          "Decí cómo es tu familia.",
          "Nombrá dos personas.",
          "Decí dónde viven."
        ],
        "words": 30,
        "hilfe": [
          "Meine Familie ist ...",
          "Das ist mein ...",
          "Meine Eltern wohnen in ..."
        ]
      }
    }
  },
  "16": {
    "dictado": [
      {
        "de": "Die Küche ist klein.",
        "pron": "di küje ist klain",
        "es": "La cocina es chica."
      },
      {
        "de": "Das Bett ist groß.",
        "pron": "das bet ist gros",
        "es": "La cama es grande."
      },
      {
        "de": "Das Haus hat drei Zimmer.",
        "pron": "das jaus jat drai tsímer",
        "es": "La casa tiene tres habitaciones."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Die Küche ist klein. Das Bad ist neu.",
        "Das Bett ist groß. Der Tisch ist alt.",
        "Das Haus hat drei Zimmer."
      ],
      "qs": [
        {
          "q": "La cocina es grande.",
          "a": false,
          "why": "Dice \"Die Küche ist klein\": es chica."
        },
        {
          "q": "La casa tiene tres habitaciones.",
          "a": true,
          "why": "\"Das Haus hat drei Zimmer\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Das Haus hat drei Zimmer. Die Küche ist klein. Das Bad ist neu."
        ],
        "q": "¿Cuántas habitaciones tiene la casa?",
        "opts": [
          "Tres",
          "Dos",
          "Cuatro"
        ],
        "i": 0,
        "why": "\"drei Zimmer\" son tres habitaciones."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Das Bett ist groß."
          },
          {
            "sp": "B",
            "de": "Ja, und der Tisch ist alt."
          },
          {
            "sp": "A",
            "de": "Die Tür ist offen."
          },
          {
            "sp": "B",
            "de": "Gut."
          }
        ],
        "q": "¿Cómo es la mesa?",
        "opts": [
          "Vieja",
          "Nueva",
          "Grande"
        ],
        "i": 0,
        "why": "\"Der Tisch ist alt\"."
      }
    },
    "signs": [
      {
        "de": "Zimmer 3",
        "q": "¿Qué número tiene la habitación?",
        "opts": [
          "Tres",
          "Dos",
          "Cinco"
        ],
        "i": 0,
        "why": "\"drei\" es tres."
      },
      {
        "de": "Die Tür ist offen.",
        "q": "¿Cómo está la puerta?",
        "opts": [
          "Abierta",
          "Cerrada",
          "Nueva"
        ],
        "i": 0,
        "why": "\"offen\" es abierta."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Wohnung (datos del departamento)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Zimmer",
            "cantidad de habitaciones",
            "3"
          ],
          [
            "Haus oder Wohnung",
            "casa o departamento",
            "Haus"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ]
        ]
      },
      "msg": {
        "sit": "Describís tu casa o departamento.",
        "puntos": [
          "Decí cuántas habitaciones tiene.",
          "Nombrá dos muebles.",
          "Decí cómo es la cocina."
        ],
        "words": 30,
        "hilfe": [
          "Das Haus hat ... Zimmer",
          "Der Tisch ist ...",
          "Die Küche ist ..."
        ]
      }
    }
  },
  "17": {
    "dictado": [
      {
        "de": "Ich habe kein Auto.",
        "pron": "ij jábe kain áuto",
        "es": "No tengo auto."
      },
      {
        "de": "Das ist nicht teuer.",
        "pron": "das ist nijt tóier",
        "es": "Eso no es caro."
      },
      {
        "de": "Ich komme morgen.",
        "pron": "ij kóme mórguen",
        "es": "Vengo mañana."
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich habe kein Auto und keine Wohnung.",
        "Ich habe keinen Hund. Ich komme heute nicht, ich komme morgen.",
        "Das ist nicht teuer."
      ],
      "qs": [
        {
          "q": "La persona viene hoy.",
          "a": false,
          "why": "Dice \"Ich komme heute nicht, ich komme morgen\": viene mañana."
        },
        {
          "q": "La persona dice que eso no es caro.",
          "a": true,
          "why": "\"Das ist nicht teuer\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich habe kein Auto. Ich komme heute nicht. Ich komme morgen."
        ],
        "q": "¿Cuándo viene?",
        "opts": [
          "Mañana",
          "Hoy",
          "No viene"
        ],
        "i": 0,
        "why": "\"Ich komme morgen\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Hast du kein Geld?"
          },
          {
            "sp": "B",
            "de": "Nein, ich habe kein Geld."
          },
          {
            "sp": "A",
            "de": "Das ist nicht teuer."
          },
          {
            "sp": "B",
            "de": "Gut."
          }
        ],
        "q": "¿Por qué no compra?",
        "opts": [
          "No tiene plata",
          "Es caro",
          "No tiene tiempo"
        ],
        "i": 0,
        "why": "Contesta \"ich habe kein Geld\"."
      }
    },
    "signs": [
      {
        "de": "Nicht teuer",
        "q": "¿Qué significa?",
        "opts": [
          "No es caro",
          "Es caro",
          "Es nuevo"
        ],
        "i": 0,
        "why": "\"nicht\" niega: no es caro."
      },
      {
        "de": "Heute nicht",
        "q": "¿Qué dice?",
        "opts": [
          "Hoy no",
          "Hoy sí",
          "Mañana"
        ],
        "i": 0,
        "why": "\"heute\" es hoy y \"nicht\" niega."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís a un amigo para decir que hoy no vas.",
        "puntos": [
          "Decí que hoy no vas.",
          "Decí cuándo vas.",
          "Decí qué no tenés."
        ],
        "words": 30,
        "hilfe": [
          "Ich komme heute nicht",
          "Ich komme morgen",
          "Ich habe kein ..."
        ]
      }
    }
  },
  "18": {
    "dictado": [
      {
        "de": "Mein Hund heißt Rex.",
        "pron": "main junt jaist reks",
        "es": "Mi perro se llama Rex."
      },
      {
        "de": "Unser Haus ist klein.",
        "pron": "únser jaus ist klain",
        "es": "Nuestra casa es chica."
      },
      {
        "de": "Ist das dein Auto?",
        "pron": "ist das dain áuto",
        "es": "¿Ese es tu auto?"
      }
    ],
    "lectura": {
      "tipo": "Mail",
      "lines": [
        "Mein Name ist Valentin. Mein Hund heißt Rex.",
        "Meine Arbeit ist gut. Unser Haus ist klein.",
        "Ist das dein Auto? Ich sehe deinen Hund."
      ],
      "qs": [
        {
          "q": "El perro se llama Rex.",
          "a": true,
          "why": "\"Mein Hund heißt Rex\"."
        },
        {
          "q": "La casa de ellos es grande.",
          "a": false,
          "why": "Dice \"Unser Haus ist klein\": es chica."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Mein Name ist Valentin. Mein Hund heißt Rex. Unser Haus ist klein."
        ],
        "q": "¿Cómo se llama el perro?",
        "opts": [
          "Rex",
          "Valentin",
          "Juan"
        ],
        "i": 0,
        "why": "\"Mein Hund heißt Rex\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Ist das dein Auto?"
          },
          {
            "sp": "B",
            "de": "Nein, das ist sein Auto."
          },
          {
            "sp": "A",
            "de": "Und dein Hund?"
          },
          {
            "sp": "B",
            "de": "Mein Hund ist hier."
          }
        ],
        "q": "¿De quién es el auto?",
        "opts": [
          "De él",
          "De ella",
          "Mío"
        ],
        "i": 0,
        "why": "\"sein Auto\" es su auto, de él."
      }
    },
    "signs": [
      {
        "de": "Mein Name ist Juan.",
        "q": "¿De quién es ese nombre?",
        "opts": [
          "De él, el que habla",
          "De ella",
          "Tuyo"
        ],
        "i": 0,
        "why": "\"mein\" es mi."
      },
      {
        "de": "Unser Haus ist klein.",
        "q": "¿De quién es la casa?",
        "opts": [
          "Nuestra",
          "Tuya",
          "Suya, de ella"
        ],
        "i": 0,
        "why": "\"unser\" es nuestro."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Anmeldung (inscripción)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Land",
            "país",
            "Argentinien"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Presentás a tu familia y tus cosas.",
        "puntos": [
          "Decí tu nombre.",
          "Decí cómo se llama tu perro.",
          "Decí cómo es la casa de ustedes."
        ],
        "words": 30,
        "hilfe": [
          "Mein Name ist ...",
          "Mein Hund heißt ...",
          "Unser Haus ist ..."
        ]
      }
    }
  },
  "19": {
    "dictado": [
      {
        "de": "Heute ist Montag.",
        "pron": "hóite ist móntag",
        "es": "Hoy es lunes."
      },
      {
        "de": "Am Samstag kaufe ich ein.",
        "pron": "am sámstag káufe ij ain",
        "es": "El sábado hago compras."
      },
      {
        "de": "Die Woche hat sieben Tage.",
        "pron": "di vóje jat síben táge",
        "es": "La semana tiene siete días."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Heute ist Montag. Morgen ist Dienstag.",
        "Am Mittwoch arbeite ich. Am Donnerstag lerne ich.",
        "Am Samstag kaufe ich ein. Am Sonntag ruhe ich."
      ],
      "qs": [
        {
          "q": "El sábado hace compras.",
          "a": true,
          "why": "\"Am Samstag kaufe ich ein\"."
        },
        {
          "q": "El domingo trabaja.",
          "a": false,
          "why": "Dice \"Am Sonntag ruhe ich\": descansa."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Heute ist Montag. Morgen ist Dienstag. Am Samstag kaufe ich ein."
        ],
        "q": "¿Qué día es mañana?",
        "opts": [
          "Martes",
          "Lunes",
          "Sábado"
        ],
        "i": 0,
        "why": "\"Morgen ist Dienstag\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Am Mittwoch arbeite ich."
          },
          {
            "sp": "B",
            "de": "Und am Donnerstag?"
          },
          {
            "sp": "A",
            "de": "Am Sonntag ruhe ich."
          },
          {
            "sp": "B",
            "de": "Am Donnerstag lerne ich."
          }
        ],
        "q": "¿Qué hace el jueves?",
        "opts": [
          "Aprende",
          "Trabaja",
          "Descansa"
        ],
        "i": 0,
        "why": "\"Am Donnerstag lerne ich\"."
      }
    },
    "signs": [
      {
        "de": "Am Sonntag ruhe ich.",
        "q": "¿Qué hace el domingo?",
        "opts": [
          "Descansa",
          "Trabaja",
          "Aprende"
        ],
        "i": 0,
        "why": "\"ruhen\" es descansar."
      },
      {
        "de": "Die Woche hat sieben Tage.",
        "q": "¿Cuántos días tiene la semana?",
        "opts": [
          "Siete",
          "Cinco",
          "Diez"
        ],
        "i": 0,
        "why": "\"sieben\" es siete."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Kurs (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Tag",
            "día",
            "Mittwoch"
          ],
          [
            "Uhrzeit",
            "hora",
            "9 Uhr"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Contás tu semana.",
        "puntos": [
          "Decí qué hacés el lunes.",
          "Decí qué hacés el sábado.",
          "Decí qué hacés el domingo."
        ],
        "words": 30,
        "hilfe": [
          "Am Montag ...",
          "Am Samstag ...",
          "Am Sonntag ..."
        ]
      }
    }
  },
  "20": {
    "dictado": [
      {
        "de": "Mein Geburtstag ist im Februar.",
        "pron": "main gubúrts-tag ist im fébruar",
        "es": "Mi cumpleaños es en febrero."
      },
      {
        "de": "Im Januar ist es heiß.",
        "pron": "im yánuar ist es jais",
        "es": "En enero hace calor."
      },
      {
        "de": "Heute ist der siebte Dezember.",
        "pron": "hóite ist der sípte détsember",
        "es": "Hoy es 7 de diciembre."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Heute ist der siebte Dezember.",
        "Mein Geburtstag ist im Februar.",
        "Im Januar ist es heiß. Im Juli ist es kalt."
      ],
      "qs": [
        {
          "q": "El cumpleaños es en febrero.",
          "a": true,
          "why": "\"Mein Geburtstag ist im Februar\"."
        },
        {
          "q": "En julio hace calor.",
          "a": false,
          "why": "Dice \"Im Juli ist es kalt\": hace frío."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Mein Geburtstag ist im Februar. Im Januar ist es heiß."
        ],
        "q": "¿Cuándo es su cumpleaños?",
        "opts": [
          "En febrero",
          "En enero",
          "En julio"
        ],
        "i": 0,
        "why": "\"Mein Geburtstag ist im Februar\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wann ist dein Geburtstag?"
          },
          {
            "sp": "B",
            "de": "Mein Geburtstag ist im Juli."
          },
          {
            "sp": "A",
            "de": "Im Juli ist es kalt."
          },
          {
            "sp": "B",
            "de": "Ja."
          }
        ],
        "q": "¿Cuándo es el cumpleaños?",
        "opts": [
          "En julio",
          "En febrero",
          "En enero"
        ],
        "i": 0,
        "why": "\"Mein Geburtstag ist im Juli\"."
      }
    },
    "signs": [
      {
        "de": "Heute ist der siebte Dezember.",
        "q": "¿Qué fecha es?",
        "opts": [
          "7 de diciembre",
          "17 de diciembre",
          "9 de diciembre"
        ],
        "i": 0,
        "why": "\"siebte\" es séptimo."
      },
      {
        "de": "Der Monat hat dreißig Tage.",
        "q": "¿Cuántos días tiene el mes?",
        "opts": [
          "Treinta",
          "Trece",
          "Tres"
        ],
        "i": 0,
        "why": "\"dreißig\" es treinta."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Geburtsdatum",
            "fecha de nacimiento",
            "14.2.1964"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Datum",
            "fecha de hoy",
            "9.12.2026"
          ]
        ]
      },
      "msg": {
        "sit": "Escribís un aviso para tu cumpleaños.",
        "puntos": [
          "Decí cuándo es tu cumpleaños.",
          "Decí qué tiempo hace ese mes.",
          "Invitá a un amigo."
        ],
        "words": 30,
        "hilfe": [
          "Mein Geburtstag ist im ...",
          "Im ... ist es ...",
          "Kommst du?"
        ]
      }
    }
  },
  "21": {
    "dictado": [
      {
        "de": "Es ist halb vier.",
        "pron": "es ist jalp fir",
        "es": "Son las tres y media."
      },
      {
        "de": "Der Kurs beginnt um neun Uhr.",
        "pron": "der kurs beguínt um nóin ur",
        "es": "El curso empieza a las nueve."
      },
      {
        "de": "Es ist schon spät.",
        "pron": "es ist shon shpet",
        "es": "Ya es tarde."
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Es ist halb vier. Es ist schon spät.",
        "Der Kurs beginnt um neun Uhr.",
        "Am Morgen trinke ich Kaffee. Am Abend lerne ich."
      ],
      "qs": [
        {
          "q": "El curso empieza a las nueve.",
          "a": true,
          "why": "\"Der Kurs beginnt um neun Uhr\"."
        },
        {
          "q": "La persona toma café a la noche.",
          "a": false,
          "why": "Dice \"Am Morgen trinke ich Kaffee\": toma café a la mañana."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Es ist halb vier. Der Kurs beginnt um neun Uhr."
        ],
        "q": "¿A qué hora empieza el curso?",
        "opts": [
          "A las nueve",
          "A las tres y media",
          "A las cuatro"
        ],
        "i": 0,
        "why": "\"Der Kurs beginnt um neun Uhr\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wie spät ist es?"
          },
          {
            "sp": "B",
            "de": "Es ist drei Uhr."
          },
          {
            "sp": "A",
            "de": "Der Kurs beginnt um neun Uhr."
          },
          {
            "sp": "B",
            "de": "Es ist schon spät."
          }
        ],
        "q": "¿Qué hora es?",
        "opts": [
          "Las tres",
          "Las nueve",
          "Las cuatro"
        ],
        "i": 0,
        "why": "\"Es ist drei Uhr\"."
      }
    },
    "signs": [
      {
        "de": "Kurs: 9 Uhr",
        "q": "¿A qué hora es el curso?",
        "opts": [
          "A las nueve",
          "A las diecinueve",
          "A las tres"
        ],
        "i": 0,
        "why": "\"neun\" es nueve."
      },
      {
        "de": "Am Abend",
        "q": "¿Cuándo?",
        "opts": [
          "A la noche",
          "A la mañana",
          "Al mediodía"
        ],
        "i": 0,
        "why": "\"Abend\" es la noche."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Kurs (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Tag",
            "día",
            "Montag"
          ],
          [
            "Uhrzeit",
            "hora",
            "9 Uhr"
          ],
          [
            "Zimmer",
            "aula",
            "3"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís a un amigo para arreglar una hora.",
        "puntos": [
          "Preguntá qué hora es.",
          "Decí a qué hora empieza el curso.",
          "Despedite."
        ],
        "words": 30,
        "hilfe": [
          "Wie spät ist es?",
          "Der Kurs beginnt um ...",
          "Tschüss"
        ]
      }
    }
  },
  "22": {
    "dictado": [
      {
        "de": "Ich stehe um sieben Uhr auf.",
        "pron": "ij shtée um síben ur auf",
        "es": "Me levanto a las siete."
      },
      {
        "de": "Der Kurs fängt um neun an.",
        "pron": "der kurs fengt um nóin an",
        "es": "El curso empieza a las nueve."
      },
      {
        "de": "Kommst du mit?",
        "pron": "kómst du mit",
        "es": "¿Venís conmigo?"
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Der Kurs fängt um neun an und hört um zwölf auf.",
        "Ich stehe um sieben Uhr auf. Du stehst früh auf.",
        "Er kauft am Samstag ein. Kommst du mit?"
      ],
      "qs": [
        {
          "q": "El curso termina a las doce.",
          "a": true,
          "why": "\"... und hört um zwölf auf\"."
        },
        {
          "q": "El curso empieza a las siete.",
          "a": false,
          "why": "Empieza a las nueve: \"fängt um neun an\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Der Kurs fängt um neun an und hört um zwölf auf."
        ],
        "q": "¿Cuándo termina el curso?",
        "opts": [
          "A las doce",
          "A las nueve",
          "A las siete"
        ],
        "i": 0,
        "why": "\"hört um zwölf auf\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wann fängt der Kurs an?"
          },
          {
            "sp": "B",
            "de": "Der Kurs fängt um neun an."
          },
          {
            "sp": "A",
            "de": "Stehst du früh auf?"
          },
          {
            "sp": "B",
            "de": "Ja, ich stehe um sieben Uhr auf."
          }
        ],
        "q": "¿A qué hora se levanta?",
        "opts": [
          "A las siete",
          "A las nueve",
          "A las doce"
        ],
        "i": 0,
        "why": "\"Ich stehe um sieben Uhr auf\"."
      }
    },
    "signs": [
      {
        "de": "Der Kurs hört um zwölf auf.",
        "q": "¿Cuándo termina el curso?",
        "opts": [
          "A las doce",
          "A las nueve",
          "A las siete"
        ],
        "i": 0,
        "why": "\"zwölf\" es doce."
      },
      {
        "de": "Ich rufe meine Mutter an.",
        "q": "¿A quién llama?",
        "opts": [
          "A su madre",
          "A su padre",
          "Al curso"
        ],
        "i": 0,
        "why": "\"Mutter\" es la madre."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Kurs (inscripción al curso)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Kurs",
            "curso",
            "Deutsch"
          ],
          [
            "Tag",
            "día",
            "Samstag"
          ],
          [
            "Uhrzeit",
            "hora",
            "9 Uhr"
          ]
        ]
      },
      "msg": {
        "sit": "Contás tu día usando los verbos separables.",
        "puntos": [
          "Decí a qué hora te levantás.",
          "Decí cuándo empieza el curso.",
          "Preguntale si viene con vos."
        ],
        "words": 30,
        "hilfe": [
          "Ich stehe um ... auf",
          "Der Kurs fängt um ... an",
          "Kommst du mit?"
        ]
      }
    }
  },
  "23": {
    "dictado": [
      {
        "de": "Ich kann schwimmen.",
        "pron": "ij kan shvímen",
        "es": "Sé nadar."
      },
      {
        "de": "Ich muss heute arbeiten.",
        "pron": "ij mus hóite árbaiten",
        "es": "Hoy tengo que trabajar."
      },
      {
        "de": "Kannst du mir helfen?",
        "pron": "kanst du mir jélfen",
        "es": "¿Me podés ayudar?"
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich kann schwimmen und kochen.",
        "Ich muss heute arbeiten. Du musst lernen.",
        "Ich kann heute nicht kommen. Kannst du mir helfen?"
      ],
      "qs": [
        {
          "q": "La persona sabe nadar y cocinar.",
          "a": true,
          "why": "\"Ich kann schwimmen und kochen\"."
        },
        {
          "q": "La persona puede venir hoy.",
          "a": false,
          "why": "Dice \"Ich kann heute nicht kommen\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich kann schwimmen und kochen. Ich muss heute arbeiten."
        ],
        "q": "¿Qué puede hacer?",
        "opts": [
          "Nadar y cocinar",
          "Manejar",
          "Nada"
        ],
        "i": 0,
        "why": "\"Ich kann schwimmen und kochen\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Kannst du mir helfen?"
          },
          {
            "sp": "B",
            "de": "Ja, ich kann dir helfen."
          },
          {
            "sp": "A",
            "de": "Müssen wir jetzt gehen?"
          },
          {
            "sp": "B",
            "de": "Ja, wir müssen jetzt gehen."
          }
        ],
        "q": "¿Qué tienen que hacer?",
        "opts": [
          "Irse ahora",
          "Comer",
          "Nadar"
        ],
        "i": 0,
        "why": "\"Müssen wir jetzt gehen?\" = ¿tenemos que irnos ahora?"
      }
    },
    "signs": [
      {
        "de": "Ich kann heute nicht kommen.",
        "q": "¿Qué dice?",
        "opts": [
          "Que hoy no puede venir",
          "Que hoy viene",
          "Que hoy trabaja"
        ],
        "i": 0,
        "why": "\"nicht kommen\" es no venir."
      },
      {
        "de": "Du musst lernen.",
        "q": "¿Qué le dice?",
        "opts": [
          "Que tiene que aprender",
          "Que puede nadar",
          "Que tiene que trabajar"
        ],
        "i": 0,
        "why": "\"muss lernen\" es tener que aprender."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Contás qué podés y qué tenés que hacer.",
        "puntos": [
          "Decí qué sabés hacer.",
          "Decí qué tenés que hacer hoy.",
          "Pedile ayuda a alguien."
        ],
        "words": 30,
        "hilfe": [
          "Ich kann ...",
          "Ich muss heute ...",
          "Kannst du mir helfen?"
        ]
      }
    }
  },
  "24": {
    "dictado": [
      {
        "de": "Ich will Deutsch lernen.",
        "pron": "ij vil doitch lérnen",
        "es": "Quiero aprender alemán."
      },
      {
        "de": "Ich mag Kaffee.",
        "pron": "ij mag káf-e",
        "es": "Me gusta el café."
      },
      {
        "de": "Darf ich hier parken?",
        "pron": "darf ij jir párken",
        "es": "¿Puedo estacionar acá?"
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Ich will Deutsch lernen. Ich mag Kaffee.",
        "Ich möchte einen Kaffee. Darf ich hier parken?",
        "Du sollst mehr schlafen. Willst du mitkommen?"
      ],
      "qs": [
        {
          "q": "La persona quiere aprender alemán.",
          "a": true,
          "why": "\"Ich will Deutsch lernen\"."
        },
        {
          "q": "La persona pide permiso para fumar acá.",
          "a": false,
          "why": "Pide permiso para estacionar: \"Darf ich hier parken?\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich will Deutsch lernen. Ich mag Kaffee. Ich möchte einen Kaffee."
        ],
        "q": "¿Qué quiere tomar?",
        "opts": [
          "Un café",
          "Agua",
          "Té"
        ],
        "i": 0,
        "why": "\"Ich möchte einen Kaffee\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Darf ich hier parken?"
          },
          {
            "sp": "B",
            "de": "Nein, du darfst hier nicht parken."
          },
          {
            "sp": "A",
            "de": "Du sollst mehr schlafen."
          },
          {
            "sp": "B",
            "de": "Ich will lernen."
          }
        ],
        "q": "¿Puede estacionar?",
        "opts": [
          "No",
          "Sí",
          "No lo dice"
        ],
        "i": 0,
        "why": "\"du darfst hier nicht parken\" = no podés estacionar acá."
      }
    },
    "signs": [
      {
        "de": "Parken: nein",
        "q": "¿Se puede estacionar?",
        "opts": [
          "No",
          "Sí",
          "Solo de noche"
        ],
        "i": 0,
        "why": "\"nein\" es no."
      },
      {
        "de": "Ich mag Kaffee.",
        "q": "¿Qué le gusta?",
        "opts": [
          "El café",
          "El té",
          "El agua"
        ],
        "i": 0,
        "why": "\"mögen\" es gustar."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Café (pedido)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Kaffee oder Tee",
            "café o té",
            "Kaffee"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Pedís permiso y contás qué querés.",
        "puntos": [
          "Decí qué querés hacer.",
          "Pedí permiso para estacionar.",
          "Decí qué te gusta."
        ],
        "words": 30,
        "hilfe": [
          "Ich will ...",
          "Darf ich hier parken?",
          "Ich mag ..."
        ]
      }
    }
  },
  "25": {
    "dictado": [
      {
        "de": "Ich esse Brot.",
        "pron": "ij ése brot",
        "es": "Como pan."
      },
      {
        "de": "Ich trinke Kaffee.",
        "pron": "ij trínke káf-e",
        "es": "Tomo café."
      },
      {
        "de": "Ich esse kein Fleisch.",
        "pron": "ij ése kain flaish",
        "es": "No como carne."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Ich esse Brot und Käse. Ich trinke Kaffee.",
        "Ich esse kein Fleisch. Wir trinken Wasser.",
        "Du isst einen Apfel. Das Bier ist kalt."
      ],
      "qs": [
        {
          "q": "La persona come carne.",
          "a": false,
          "why": "Dice \"Ich esse kein Fleisch\": no come carne."
        },
        {
          "q": "La persona toma café.",
          "a": true,
          "why": "\"Ich trinke Kaffee\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich esse Brot und Käse. Ich trinke Kaffee. Ich esse kein Fleisch."
        ],
        "q": "¿Qué no come?",
        "opts": [
          "Carne",
          "Queso",
          "Pan"
        ],
        "i": 0,
        "why": "\"Ich esse kein Fleisch\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Trinkst du Milch?"
          },
          {
            "sp": "B",
            "de": "Nein, ich trinke Tee."
          },
          {
            "sp": "A",
            "de": "Isst du ein Ei?"
          },
          {
            "sp": "B",
            "de": "Ja, ich esse ein Ei."
          }
        ],
        "q": "¿Qué toma?",
        "opts": [
          "Té",
          "Leche",
          "Café"
        ],
        "i": 0,
        "why": "\"Ich trinke Tee\"."
      }
    },
    "signs": [
      {
        "de": "Brot und Käse",
        "q": "¿Qué ofrece?",
        "opts": [
          "Pan y queso",
          "Carne y pan",
          "Agua"
        ],
        "i": 0,
        "why": "\"Brot\" es pan y \"Käse\" es queso."
      },
      {
        "de": "Das Bier ist kalt.",
        "q": "¿Cómo está la cerveza?",
        "opts": [
          "Fría",
          "Caliente",
          "No hay"
        ],
        "i": 0,
        "why": "\"kalt\" es fría."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Frühstück (desayuno del hotel)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Zimmer",
            "habitación",
            "3"
          ],
          [
            "Frühstück",
            "desayuno",
            "ja"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Pedís el desayuno en un hotel.",
        "puntos": [
          "Decí qué comés.",
          "Decí qué tomás.",
          "Decí qué no comés."
        ],
        "words": 30,
        "hilfe": [
          "Ich esse ...",
          "Ich trinke ...",
          "Ich esse kein ..."
        ]
      }
    }
  },
  "26": {
    "dictado": [
      {
        "de": "Einen Tisch für zwei, bitte.",
        "pron": "áinen tish für tsvai bíte",
        "es": "Una mesa para dos, por favor."
      },
      {
        "de": "Die Rechnung, bitte.",
        "pron": "di réjnung bíte",
        "es": "La cuenta, por favor."
      },
      {
        "de": "Das schmeckt gut.",
        "pron": "das shmekt gut",
        "es": "Esto está rico."
      }
    ],
    "lectura": {
      "tipo": "Diálogo",
      "lines": [
        "Einen Tisch für zwei, bitte.",
        "Die Speisekarte, bitte. Ich nehme das Frühstück.",
        "Das schmeckt gut. Die Rechnung, bitte."
      ],
      "qs": [
        {
          "q": "Piden una mesa para dos.",
          "a": true,
          "why": "\"Einen Tisch für zwei, bitte\"."
        },
        {
          "q": "Piden la cena.",
          "a": false,
          "why": "Piden el desayuno: \"Ich nehme das Frühstück\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Einen Tisch für zwei, bitte. Die Speisekarte, bitte."
        ],
        "q": "¿Para cuántas personas es la mesa?",
        "opts": [
          "Dos",
          "Tres",
          "Una"
        ],
        "i": 0,
        "why": "\"für zwei\" = para dos."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Was möchten Sie?"
          },
          {
            "sp": "B",
            "de": "Ich nehme das Frühstück."
          },
          {
            "sp": "A",
            "de": "Das Abendessen ist um acht."
          },
          {
            "sp": "B",
            "de": "Die Rechnung, bitte."
          }
        ],
        "q": "¿Qué pide para comer?",
        "opts": [
          "El desayuno",
          "La cena",
          "La carta"
        ],
        "i": 0,
        "why": "\"Ich nehme das Frühstück\"."
      }
    },
    "signs": [
      {
        "de": "Frühstück um acht.",
        "q": "¿Cuándo es el desayuno?",
        "opts": [
          "A las ocho",
          "A las diez",
          "A las siete"
        ],
        "i": 0,
        "why": "\"acht\" es ocho."
      },
      {
        "de": "Zahlen, bitte.",
        "q": "¿Qué pide?",
        "opts": [
          "Pagar",
          "Comer",
          "La carta"
        ],
        "i": 0,
        "why": "\"zahlen\" es pagar."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Restaurant (reserva)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Personen",
            "cantidad de personas",
            "2"
          ],
          [
            "Zeit",
            "hora",
            "20 Uhr"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Pedís una mesa y después la cuenta.",
        "puntos": [
          "Pedí una mesa para dos.",
          "Pedí algo para comer.",
          "Pedí la cuenta."
        ],
        "words": 30,
        "hilfe": [
          "Einen Tisch für zwei, bitte",
          "Ich nehme ...",
          "Die Rechnung, bitte"
        ]
      }
    }
  },
  "27": {
    "dictado": [
      {
        "de": "Die Jacke ist blau.",
        "pron": "di yáke ist blau",
        "es": "La campera es azul."
      },
      {
        "de": "Die Hose ist schwarz.",
        "pron": "di jóse ist shvarts",
        "es": "El pantalón es negro."
      },
      {
        "de": "Die Schuhe sind neu.",
        "pron": "di shúe sint noi",
        "es": "Los zapatos son nuevos."
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Die Jacke ist blau. Die Hose ist schwarz.",
        "Der Pullover ist rot. Das Hemd ist weiß.",
        "Ich trage die blaue Jacke. Die Schuhe sind neu."
      ],
      "qs": [
        {
          "q": "La campera es azul.",
          "a": true,
          "why": "\"Die Jacke ist blau\"."
        },
        {
          "q": "Los zapatos son viejos.",
          "a": false,
          "why": "Dice \"Die Schuhe sind neu\": son nuevos."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Die Jacke ist blau. Die Hose ist schwarz. Die Schuhe sind neu."
        ],
        "q": "¿De qué color es la campera?",
        "opts": [
          "Azul",
          "Negra",
          "Roja"
        ],
        "i": 0,
        "why": "\"Die Jacke ist blau\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Welche Farbe magst du?"
          },
          {
            "sp": "B",
            "de": "Ich mag blau."
          },
          {
            "sp": "A",
            "de": "Die blaue Jacke ist teuer."
          },
          {
            "sp": "B",
            "de": "Ich trage die schwarze Hose."
          }
        ],
        "q": "¿Qué lleva puesto la segunda persona?",
        "opts": [
          "El pantalón negro",
          "La campera azul",
          "Los zapatos nuevos"
        ],
        "i": 0,
        "why": "\"Ich trage die schwarze Hose\"."
      }
    },
    "signs": [
      {
        "de": "Hemd: weiß",
        "q": "¿De qué color es la camisa?",
        "opts": [
          "Blanca",
          "Negra",
          "Azul"
        ],
        "i": 0,
        "why": "\"weiß\" es blanco."
      },
      {
        "de": "Schuhe neu",
        "q": "¿Qué dice?",
        "opts": [
          "Zapatos nuevos",
          "Zapatos viejos",
          "Sin zapatos"
        ],
        "i": 0,
        "why": "\"neu\" es nuevo."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Farbe",
            "color preferido",
            "blau"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Describís la ropa que llevás.",
        "puntos": [
          "Decí qué llevás puesto.",
          "Decí de qué color es.",
          "Decí qué color te gusta."
        ],
        "words": 30,
        "hilfe": [
          "Ich trage ...",
          "Die Jacke ist ...",
          "Welche Farbe magst du?"
        ]
      }
    }
  },
  "28": {
    "dictado": [
      {
        "de": "Mein Kopf tut weh.",
        "pron": "main kopf tut vé",
        "es": "Me duele la cabeza."
      },
      {
        "de": "Ich bin krank.",
        "pron": "ij bin krank",
        "es": "Estoy enfermo."
      },
      {
        "de": "Ich brauche einen Arzt.",
        "pron": "ij bráuje ainen artst",
        "es": "Necesito un médico."
      }
    ],
    "lectura": {
      "tipo": "Mensaje",
      "lines": [
        "Mir geht es nicht gut. Ich bin krank.",
        "Mein Kopf tut weh. Mein Rücken tut weh.",
        "Ich brauche einen Arzt."
      ],
      "qs": [
        {
          "q": "La persona dice que está enferma.",
          "a": true,
          "why": "\"Ich bin krank\"."
        },
        {
          "q": "Le duele la pierna.",
          "a": false,
          "why": "Le duele la cabeza y la espalda: \"Mein Kopf\", \"Mein Rücken\"."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Mir geht es nicht gut. Mein Kopf tut weh. Ich brauche einen Arzt."
        ],
        "q": "¿Qué le duele?",
        "opts": [
          "La cabeza",
          "La pierna",
          "El brazo"
        ],
        "i": 0,
        "why": "\"Mein Kopf tut weh\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Mein Rücken tut weh."
          },
          {
            "sp": "B",
            "de": "Du brauchst einen Arzt."
          },
          {
            "sp": "A",
            "de": "Ich bin krank."
          },
          {
            "sp": "B",
            "de": "Mir geht es auch nicht gut."
          }
        ],
        "q": "¿Qué le duele a la primera persona?",
        "opts": [
          "La espalda",
          "La cabeza",
          "El diente"
        ],
        "i": 0,
        "why": "\"Mein Rücken tut weh\"."
      }
    },
    "signs": [
      {
        "de": "Arzt: 9 Uhr",
        "q": "¿Qué hay a las nueve?",
        "opts": [
          "El médico",
          "El curso",
          "El desayuno"
        ],
        "i": 0,
        "why": "\"Arzt\" es el médico."
      },
      {
        "de": "Ich bin krank.",
        "q": "¿Cómo está?",
        "opts": [
          "Enfermo",
          "Bien",
          "Cansado"
        ],
        "i": 0,
        "why": "\"krank\" es enfermo."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Arzt (datos para el médico)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Geburtsdatum",
            "fecha de nacimiento",
            "14.2.1964"
          ],
          [
            "Telefon",
            "teléfono",
            "387 225 6865"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Le escribís al médico para pedir un turno.",
        "puntos": [
          "Decí qué te duele.",
          "Decí que estás enfermo.",
          "Pedí un turno con el médico."
        ],
        "words": 30,
        "hilfe": [
          "Mein Kopf tut weh",
          "Ich bin krank",
          "Ich brauche einen Arzt"
        ]
      }
    }
  },
  "29": {
    "dictado": [
      {
        "de": "Es ist kalt.",
        "pron": "es ist kalt",
        "es": "Hace frío."
      },
      {
        "de": "Es regnet.",
        "pron": "es réguet",
        "es": "Llueve."
      },
      {
        "de": "Die Sonne scheint.",
        "pron": "di sóne shaint",
        "es": "Brilla el sol."
      }
    ],
    "lectura": {
      "tipo": "Mail",
      "lines": [
        "Wie ist das Wetter? Es ist kalt. Es regnet.",
        "Im Sommer ist es heiß. Die Sonne scheint.",
        "Im Winter ist es kalt. Der Frühling ist schön."
      ],
      "qs": [
        {
          "q": "En verano hace calor.",
          "a": true,
          "why": "\"Im Sommer ist es heiß\"."
        },
        {
          "q": "El texto dice que nieva.",
          "a": false,
          "why": "Dice \"Es regnet\": llueve, no nieva."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Es ist kalt. Es regnet. Die Sonne scheint nicht."
        ],
        "q": "¿Qué tiempo hace?",
        "opts": [
          "Frío y llueve",
          "Calor y sol",
          "Nieva"
        ],
        "i": 0,
        "why": "\"kalt\" y \"Es regnet\"."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Wie ist das Wetter?"
          },
          {
            "sp": "B",
            "de": "Es ist heiß. Die Sonne scheint."
          },
          {
            "sp": "A",
            "de": "Im Winter ist es kalt."
          },
          {
            "sp": "B",
            "de": "Ja, und im Herbst regnet es."
          }
        ],
        "q": "¿Qué tiempo hace ahora?",
        "opts": [
          "Calor y sol",
          "Frío y lluvia",
          "Nieve"
        ],
        "i": 0,
        "why": "\"Es ist heiß. Die Sonne scheint\"."
      }
    },
    "signs": [
      {
        "de": "Im Winter: kalt",
        "q": "¿Cómo es el invierno?",
        "opts": [
          "Frío",
          "Caluroso",
          "Lluvioso"
        ],
        "i": 0,
        "why": "\"Winter\" es invierno."
      },
      {
        "de": "Es regnet.",
        "q": "¿Qué pasa?",
        "opts": [
          "Llueve",
          "Nieva",
          "Hay sol"
        ],
        "i": 0,
        "why": "\"regnen\" es llover."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Formular (formulario)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Ort",
            "ciudad",
            "Salta"
          ],
          [
            "Monat",
            "mes",
            "Dezember"
          ],
          [
            "Datum",
            "fecha",
            "9.12.2026"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Contás el tiempo que hace hoy.",
        "puntos": [
          "Decí qué tiempo hace.",
          "Decí qué tiempo hace en verano.",
          "Decí qué tiempo hace en invierno."
        ],
        "words": 30,
        "hilfe": [
          "Es ist kalt",
          "Im Sommer ist es heiß",
          "Im Winter ist es kalt"
        ]
      }
    }
  },
  "30": {
    "dictado": [
      {
        "de": "Ich übe jeden Tag.",
        "pron": "ij übe yéden tag",
        "es": "Practico todos los días."
      },
      {
        "de": "Ich verstehe ein bisschen.",
        "pron": "ij fer-shtée ain bís-jen",
        "es": "Entiendo un poquito."
      },
      {
        "de": "Deutsch macht Spaß!",
        "pron": "doitch majt shpas",
        "es": "¡El alemán es divertido!"
      }
    ],
    "lectura": {
      "tipo": "Nota",
      "lines": [
        "Ich lerne seit einem Monat Deutsch.",
        "Ich übe jeden Tag. Ich wiederhole die Wörter.",
        "Ich verstehe ein bisschen. Deutsch macht Spaß!"
      ],
      "qs": [
        {
          "q": "Aprende alemán desde hace un mes.",
          "a": true,
          "why": "\"Ich lerne seit einem Monat Deutsch\"."
        },
        {
          "q": "No entiende nada.",
          "a": false,
          "why": "Dice \"Ich verstehe ein bisschen\": entiende un poquito."
        }
      ]
    },
    "hoeren": {
      "ansage": {
        "lines": [
          "Ich lerne seit einem Monat Deutsch. Ich übe jeden Tag."
        ],
        "q": "¿Cuánto hace que aprende alemán?",
        "opts": [
          "Un mes",
          "Un año",
          "Una semana"
        ],
        "i": 0,
        "why": "\"seit einem Monat\" = hace un mes."
      },
      "dialog": {
        "lines": [
          {
            "sp": "A",
            "de": "Verstehst du das?"
          },
          {
            "sp": "B",
            "de": "Ich verstehe ein bisschen."
          },
          {
            "sp": "A",
            "de": "Deutsch macht Spaß?"
          },
          {
            "sp": "B",
            "de": "Ja, Deutsch macht Spaß!"
          }
        ],
        "q": "¿Cuánto entiende?",
        "opts": [
          "Un poquito",
          "Todo",
          "Nada"
        ],
        "i": 0,
        "why": "\"Ich verstehe ein bisschen\"."
      }
    },
    "signs": [
      {
        "de": "Ich übe jeden Tag.",
        "q": "¿Qué hace?",
        "opts": [
          "Practica todos los días",
          "Repasa una vez",
          "No practica"
        ],
        "i": 0,
        "why": "\"jeden Tag\" es todos los días."
      },
      {
        "de": "Der Satz ist leicht.",
        "q": "¿Cómo es la frase?",
        "opts": [
          "Fácil",
          "Difícil",
          "Larga"
        ],
        "i": 0,
        "why": "\"leicht\" es fácil."
      }
    ],
    "schreiben": {
      "form": {
        "title": "Anmeldung (inscripción al mes 2)",
        "fields": [
          [
            "Name",
            "apellido",
            "Farfan"
          ],
          [
            "Vorname",
            "nombre",
            "Valentin"
          ],
          [
            "Sprache",
            "idioma",
            "Deutsch"
          ],
          [
            "Monat",
            "mes",
            "Dezember"
          ],
          [
            "Unterschrift",
            "firma",
            "V. Farfan"
          ]
        ]
      },
      "msg": {
        "sit": "Hacés un balance de tu primer mes.",
        "puntos": [
          "Decí hace cuánto aprendés.",
          "Decí qué entendés.",
          "Decí qué te parece el alemán."
        ],
        "words": 30,
        "hilfe": [
          "Ich lerne seit einem Monat Deutsch",
          "Ich verstehe ein bisschen",
          "Deutsch macht Spaß!"
        ]
      }
    }
  }
};

  function examSpeak(text, rate) {
    if (!('speechSynthesis' in window)) { alert('Este navegador no tiene voz. Probá con Chrome.'); return; }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = rate || 0.9;
      window.speechSynthesis.speak(u);
    } catch (e) { alert('No se pudo reproducir el audio acá.'); }
  }

  /* normaliza una palabra: sin mayúsculas, sin acentos y sin puntuación.
     'plain' escribe la ü como u; 'translit' la escribe como ue (las dos formas se aceptan). */
  function foldWord(s, mode) {
    s = String(s).toLowerCase().replace(/ß/g, 'ss');
    if (mode === 'translit') s = s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
    else s = s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
    s = s.replace(/[áàâ]/g, 'a').replace(/[éèê]/g, 'e').replace(/[íìî]/g, 'i')
         .replace(/[óòô]/g, 'o').replace(/[úùû]/g, 'u');
    return s.replace(/[^a-z0-9]/g, '');
  }
  function tokForms(s) { return [foldWord(s, 'plain'), foldWord(s, 'translit')]; }
  function sameTok(a, b) {
    var fa = tokForms(a), fb = tokForms(b), i;
    for (i = 0; i < fa.length; i++) if (fb.indexOf(fa[i]) >= 0) return true;
    return false;
  }
  /* palabras de una frase, sin signos sueltos */
  function dictWords(s) {
    return String(s).trim().split(/\s+/).filter(function (t) {
      return t.replace(/[^A-Za-z0-9ÄÖÜäöüß]/g, '') !== '';
    });
  }

  function gradeDictado(expected, typed) {
    /* las palabras se muestran tal como se escriben en aleman; se comparan normalizadas */
    var shown = dictWords(expected), got = dictWords(typed);
    var used = [], marks = [], hits = 0, i, j;
    for (i = 0; i < got.length; i++) used[i] = false;
    for (i = 0; i < shown.length; i++) {
      var found = -1;
      for (j = 0; j < got.length; j++) { if (!used[j] && sameTok(got[j], shown[i])) { found = j; break; } }
      if (found >= 0) { used[found] = true; hits++; marks.push({ w: shown[i], ok: true }); }
      else marks.push({ w: shown[i], ok: false });
    }
    var extra = 0;
    for (i = 0; i < got.length; i++) if (!used[i]) extra++;
    return { marks: marks, hits: hits, total: shown.length, extra: extra };
  }

  function mountDictado(root, items) {
    var idx = 0, perfect = 0, checked = false;

    function paint() {
      var it = items[idx];
      root.innerHTML =
        '<div class="exam-head"><span class="tag">Hören</span>' +
        '<span class="exam-count">Dictado ' + (idx + 1) + ' de ' + items.length + '</span></div>' +
        '<p class="exam-note">Tocá <b>Escuchar</b>, escribí la frase y después <b>Revisar</b>. No hace falta poner las mayúsculas ni los acentos, y la ü la podés escribir como u o como ue.</p>' +
        '<div class="exam-actions">' +
        '<button class="btn small" data-play>Escuchar</button>' +
        '<button class="btn small" data-slow>Más lento</button></div>' +
        '<input type="text" data-input placeholder="Escribí lo que escuchás" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<div class="exam-result" data-result></div>' +
        '<div class="exam-actions"><button class="btn primary small" data-check>Revisar</button>' +
        '<button class="btn small" data-next hidden>Siguiente</button></div>';
      checked = false;
      var input = root.querySelector('[data-input]');
      root.querySelector('[data-play]').addEventListener('click', function () { examSpeak(it.de, 0.9); });
      root.querySelector('[data-slow]').addEventListener('click', function () { examSpeak(it.de, 0.6); });
      root.querySelector('[data-check]').addEventListener('click', check);
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); check(); } });
      root.querySelector('[data-next]').addEventListener('click', function () {
        if (idx + 1 < items.length) { idx++; paint(); } else { finish(); }
      });
      function check() {
        if (checked) return;
        var typed = input.value;
        if (!typed.trim()) { input.focus(); return; }
        checked = true;
        var g = gradeDictado(it.de, typed);
        var sameOrder = (function (a, b) {
          if (a.length !== b.length) return false;
          for (var k = 0; k < a.length; k++) if (!sameTok(a[k], b[k])) return false;
          return true;
        })(dictWords(it.de), dictWords(typed));
        var perfectLine = g.hits === g.total && g.extra === 0 && sameOrder;
        var allWords = g.hits === g.total && g.extra === 0 && !sameOrder;
        if (perfectLine) perfect++;
        var res = root.querySelector('[data-result]');
        res.innerHTML =
          '<div class="dict-mark">' + g.marks.map(function (m) {
            return '<span class="w ' + (m.ok ? 'ok' : 'no') + '">' + esc(m.w) + '</span>';
          }).join(' ') + '</div>' +
          '<p class="dict-verdict ' + (perfectLine ? 'right' : 'wrong') + '">' +
          (perfectLine ? 'Perfecto: ' + g.total + ' de ' + g.total + ' palabras.'
            : allWords ? 'Están las ' + g.total + ' palabras, pero en otro orden.'
            : 'Entendí ' + g.hits + ' de ' + g.total + ' palabras' + (g.extra ? ' (y ' + g.extra + ' de más)' : '') + '.') +
          '</p>' +
          '<p class="dict-answer"><b>' + esc(it.de) + '</b><br>se pronuncia: ' + esc(it.pron) + ' &middot; ' + esc(it.es) + '</p>';
        input.disabled = true;
        root.querySelector('[data-check]').hidden = true;
        var nx = root.querySelector('[data-next]');
        nx.hidden = false;
        nx.textContent = idx + 1 < items.length ? 'Siguiente' : 'Terminar';
      }
      function finish() {
        root.innerHTML =
          '<div class="exam-head"><span class="tag">Hören</span><span class="exam-count">Dictado terminado</span></div>' +
          '<p class="dict-verdict right">' + perfect + ' de ' + items.length + ' frases completas.</p>' +
          '<button class="btn small" data-again>Repetir el dictado</button>';
        root.querySelector('[data-again]').addEventListener('click', function () { idx = 0; perfect = 0; paint(); });
      }
    }
    paint();
  }

  function mountLectura(root, data) {
    var answered = 0, right = 0;
    root.innerHTML =
      '<div class="exam-head"><span class="tag">Lesen</span><span class="exam-count">' + esc(data.tipo) + '</span></div>' +
      '<div class="read">' + data.lines.map(function (l) { return '<span class="ln">' + esc(l) + '</span>'; }).join('') + '</div>' +
      data.qs.map(function (q, i) {
        return '<div class="tf" data-q="' + i + '">' +
          '<p class="tf-q"><b>' + (i + 1) + '.</b> ' + esc(q.q) + '</p>' +
          '<div class="tf-opts">' +
          '<button class="btn small" data-val="1">Verdadero</button>' +
          '<button class="btn small" data-val="0">Falso</button></div>' +
          '<p class="tf-why" hidden></p></div>';
      }).join('') +
      '<p class="exam-count" data-score></p>';

    root.querySelectorAll('.tf').forEach(function (box) {
      var i = parseInt(box.getAttribute('data-q'), 10);
      var q = data.qs[i];
      box.querySelectorAll('[data-val]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (box.getAttribute('data-done')) return;
          box.setAttribute('data-done', '1');
          var pick = b.getAttribute('data-val') === '1';
          var ok = pick === q.a;
          b.classList.add(ok ? 'right' : 'wrong');
          if (!ok) {
            box.querySelectorAll('[data-val]').forEach(function (x) {
              if ((x.getAttribute('data-val') === '1') === q.a) x.classList.add('right');
            });
          }
          box.querySelectorAll('[data-val]').forEach(function (x) { x.disabled = true; });
          var why = box.querySelector('.tf-why');
          why.innerHTML = '<b>' + (ok ? 'Correcto.' : 'No era esa.') + '</b> ' + esc(q.why);
          why.hidden = false;
          answered++;
          if (ok) right++;
          var sc = root.querySelector('[data-score]');
          sc.textContent = right + ' de ' + data.qs.length + ' bien' + (answered === data.qs.length ? '' : ' (' + answered + (answered === 1 ? ' contestada' : ' contestadas') + ')');
        });
      });
    });
  }

  /* ---------- voz: dos hablantes con una sola voz disponible ---------- */
  var DE_VOICES = null;
  function deVoices() {
    if (!('speechSynthesis' in window)) return [];
    if (DE_VOICES && DE_VOICES.length) return DE_VOICES;
    var all = window.speechSynthesis.getVoices() || [];
    DE_VOICES = all.filter(function (v) { return /^de/i.test(v.lang || ''); });
    return DE_VOICES;
  }
  if ('speechSynthesis' in window && typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
    window.speechSynthesis.onvoiceschanged = function () { DE_VOICES = null; deVoices(); };
  }

  /* Lee una lista de lineas. El hablante A usa un tono grave y B uno agudo;
     si el telefono tiene dos voces en aleman, se usan las dos. */
  function sayLines(lines, rate) {
    if (!('speechSynthesis' in window)) { alert('Este navegador no tiene voz. Probá con Chrome.'); return; }
    try {
      window.speechSynthesis.cancel();
      var vs = deVoices();
      lines.forEach(function (ln) {
        var u = new SpeechSynthesisUtterance(ln.de);
        u.lang = 'de-DE';
        if (ln.sp === 'B') { u.pitch = 1.3; u.rate = (rate || 0.95) * 1.02; }
        else { u.pitch = 0.8; u.rate = rate || 0.95; }
        if (vs.length > 1) u.voice = ln.sp === 'B' ? vs[1] : vs[0];
        else if (vs.length === 1) u.voice = vs[0];
        window.speechSynthesis.speak(u);
      });
    } catch (e) { alert('No se pudo reproducir el audio acá.'); }
  }

  /* ---------- Hören en formato examen: un aviso y un diálogo ---------- */
  function mountHoeren(root, data) {
    var items = [
      { label: 'Aviso', d: data.ansage, lines: data.ansage.lines.map(function (t) { return { sp: 'A', de: t }; }) },
      { label: 'Diálogo', d: data.dialog, lines: data.dialog.lines }
    ];
    var done = 0, right = 0;
    root.innerHTML =
      '<div class="exam-head"><span class="tag">Hören</span><span class="exam-count">Aviso y diálogo</span></div>' +
      '<p class="exam-note">Escuchá y elegí. Podés repetir las veces que quieras; no hay apuro.</p>' +
      items.map(function (it, n) {
        return '<div class="hoer-item" data-item="' + n + '">' +
          '<p class="sect-label">' + (n + 1) + '. ' + it.label + '</p>' +
          '<div class="exam-actions"><button class="btn small" data-play>Escuchar</button>' +
          '<button class="btn small" data-slow>Más lento</button></div>' +
          '<p class="tf-q"><b>' + (n + 1) + '.</b> ' + esc(it.d.q) + '</p>' +
          '<div class="opts">' + it.d.opts.map(function (o, k) {
            return '<button class="btn small" data-opt="' + k + '">' + esc(o) + '</button>';
          }).join('') + '</div>' +
          '<p class="tf-why" hidden></p></div>';
      }).join('') +
      '<p class="exam-count" data-score></p>';

    root.querySelectorAll('.hoer-item').forEach(function (box, n) {
      var it = items[n], d = it.d;
      box.querySelector('[data-play]').addEventListener('click', function () { sayLines(it.lines, 0.95); });
      box.querySelector('[data-slow]').addEventListener('click', function () { sayLines(it.lines, 0.7); });
      box.querySelectorAll('[data-opt]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (box.getAttribute('data-done')) return;
          box.setAttribute('data-done', '1');
          var k = parseInt(b.getAttribute('data-opt'), 10);
          var ok = k === d.i;
          b.classList.add(ok ? 'right' : 'wrong');
          if (!ok) box.querySelector('[data-opt="' + d.i + '"]').classList.add('right');
          box.querySelectorAll('[data-opt]').forEach(function (x) { x.disabled = true; });
          var why = box.querySelector('.tf-why');
          why.innerHTML = '<b>' + (ok ? 'Correcto.' : 'No era esa.') + '</b> ' + esc(d.why);
          why.hidden = false;
          done++; if (ok) right++;
          root.querySelector('[data-score]').textContent = right + ' de ' + items.length + ' bien' +
            (done === items.length ? '' : ' (' + done + (done === 1 ? ' contestada' : ' contestadas') + ')');
        });
      });
    });
  }

  /* ---------- avisos y carteles (como el Lesen corto del examen) ---------- */
  function mountSigns(root, signs) {
    var done = 0, right = 0;
    root.innerHTML =
      '<div class="exam-head"><span class="tag">Lesen</span><span class="exam-count">Avisos y carteles</span></div>' +
      '<p class="exam-note">Carteles cortos, como los del examen. Leelos y elegí qué significan.</p>' +
      signs.map(function (s, n) {
        return '<div class="sign-item" data-item="' + n + '">' +
          '<div class="sign">' + esc(s.de) + '</div>' +
          '<p class="tf-q"><b>' + (n + 1) + '.</b> ' + esc(s.q) + '</p>' +
          '<div class="opts">' + s.opts.map(function (o, k) {
            return '<button class="btn small" data-opt="' + k + '">' + esc(o) + '</button>';
          }).join('') + '</div>' +
          '<p class="tf-why" hidden></p></div>';
      }).join('') +
      '<p class="exam-count" data-score></p>';

    root.querySelectorAll('.sign-item').forEach(function (box, n) {
      var s = signs[n];
      box.querySelectorAll('[data-opt]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (box.getAttribute('data-done')) return;
          box.setAttribute('data-done', '1');
          var k = parseInt(b.getAttribute('data-opt'), 10);
          var ok = k === s.i;
          b.classList.add(ok ? 'right' : 'wrong');
          if (!ok) box.querySelector('[data-opt="' + s.i + '"]').classList.add('right');
          box.querySelectorAll('[data-opt]').forEach(function (x) { x.disabled = true; });
          var why = box.querySelector('.tf-why');
          why.innerHTML = '<b>' + (ok ? 'Correcto.' : 'No era esa.') + '</b> ' + esc(s.why);
          why.hidden = false;
          done++; if (ok) right++;
          root.querySelector('[data-score]').textContent = right + ' de ' + signs.length + ' bien' +
            (done === signs.length ? '' : ' (' + done + (done === 1 ? ' contestada' : ' contestadas') + ')');
        });
      });
    });
  }

  /* ---------- Schreiben: formulario y mensaje, con corrección del tutor ---------- */
  function mountSchreiben(root, data) {
    var f = data.form, m = data.msg;
    root.innerHTML =
      '<div class="exam-head"><span class="tag">Schreiben</span><span class="exam-count">Formular y mensaje</span></div>' +
      '<div class="tutor"><b>Esta parte la corrige tu tutor, no la app.</b> Escribila a mano en una hoja, sacale una foto y mandásela. La app te muestra la tarea y un ejemplo del formulario.</div>' +
      '<p class="sect-label">1. Formular: ' + esc(f.title) + '</p>' +
      '<p class="exam-note">Copiá el formulario en la hoja y completá los cinco datos con tus datos.</p>' +
      '<ul class="form-list">' + f.fields.map(function (fl) {
        return '<li><span><b>' + esc(fl[0]) + '</b> <span class="gloss">' + esc(fl[1]) + '</span></span></li>';
      }).join('') + '</ul>' +
      '<button class="btn small" data-model>Ver un ejemplo</button>' +
      '<div class="form-model" hidden>' + f.fields.map(function (fl) {
        return '<div><b>' + esc(fl[0]) + ':</b> ' + esc(fl[2]) + '</div>';
      }).join('') + '</div>' +
      '<p class="sect-label">2. Nachricht: unas ' + m.words + ' palabras</p>' +
      '<p class="msg-sit">' + esc(m.sit) + '</p>' +
      '<ul class="msg-points">' + m.puntos.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
      '<p class="exam-note">Apuntá a ' + m.words + ' palabras: entre ' + (m.words - 5) + ' y ' + (m.words + 5) + ' está bien. En el examen se cuentan las palabras, así que contalas al final.</p>' +
      '<div class="hilfe">' + m.hilfe.map(function (h) { return '<span>' + esc(h) + '</span>'; }).join('') + '</div>';

    var btn = root.querySelector('[data-model]');
    var box = root.querySelector('.form-model');
    btn.addEventListener('click', function () {
      box.hidden = !box.hidden;
      btn.textContent = box.hidden ? 'Ver un ejemplo' : 'Ocultar el ejemplo';
    });
  }

  function examHtml(lesson) {
    var e = EXAM[lesson.day];
    if (!e) return '';
    var h = '<p class="eyebrow">Como en el examen</p><h2>Escuchar y escribir</h2>' +
      '<p class="caption">La parte de Hören del Goethe A1 se escucha y se responde; el dictado entrena lo mismo: oído y ortografía.</p>' +
      '<div class="exam" id="dict-root"></div>' +
      '<h2>Escuchar como en el examen</h2>' +
      '<p class="caption">Un aviso y un diálogo cortos, con una pregunta y tres opciones, como en la parte de Hören.</p>' +
      '<div class="exam" id="hoer-root"></div>' +
      '<h2>Leer</h2>' +
      '<p class="caption">Un texto corto con dos preguntas de verdadero o falso, y después dos carteles con una pregunta cada uno.</p>' +
      '<div class="exam" id="read-root"></div>' +
      '<div class="exam" id="sign-root"></div>' +
      '<h2>Escribir</h2>' +
      '<p class="caption">Un formulario de cinco datos y un mensaje de ' + (e.schreiben ? e.schreiben.msg.words : 30) + ' palabras, como en la parte de Schreiben. Lo corrige tu tutor.</p>' +
      '<div class="exam" id="schreib-root"></div>';
    return h;
  }

  function mountExam(lesson) {
    var e = EXAM[lesson.day];
    if (!e) return;
    var d = document.getElementById('dict-root');
    var r = document.getElementById('read-root');
    var ho = document.getElementById('hoer-root');
    var sg = document.getElementById('sign-root');
    var sc = document.getElementById('schreib-root');
    if (d && e.dictado) mountDictado(d, e.dictado);
    if (ho && e.hoeren) mountHoeren(ho, e.hoeren);
    if (r && e.lectura) mountLectura(r, e.lectura);
    if (sg && e.signs) mountSigns(sg, e.signs);
    if (sc && e.schreiben) mountSchreiben(sc, e.schreiben);
  }

  function renderLesson(lesson) {
    var progress = loadProgress();
    var stored = progress[String(lesson.day)] || null;
    var next = null;
    for (var i = 0; i < lessons.length; i++) if (lessons[i].day === lesson.day + 1) next = lessons[i];

    app.innerHTML =
      '<h1>Día ' + lesson.day + ': ' + esc(lesson.title) + '</h1>' +
      '<p class="fact">' + esc(lesson.goal) + '</p>' +
      '<p class="intro">Lección ' + lesson.day + ' de ' + lessons.length + '. Unos 30 minutos: leé la explicación, escuchá y repetí las frases, y resolvé los ejercicios.</p>' +
      '<p class="caption pron-key"><b>ö</b> y <b>ü</b> no existen en español: <b>ö</b> es una "e" con los labios redondos de la "o"; <b>ü</b> es una "i" con los labios puestos en "u".</p>' +
      plateHtml(lesson) +
      '<p class="eyebrow">La base</p><h2>La explicación</h2>' +
      '<ul class="points">' + lesson.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
      (lesson.table ? tableHtml(lesson.table) : '') +
      '<p class="eyebrow">Escuchá</p><h2>Ejemplos</h2>' +
      lesson.examples.map(function (e) { return sayBlock(e, 0, false); }).join('') +
      '<p class="caption">Si el teléfono no reproduce los botones "Escuchar", avisame y te mando los audios por WhatsApp.</p>' +
      '<p class="eyebrow">Vocabulario</p><h2>Las 10 palabras del día</h2>' +
      lesson.vocab.map(vocabRow).join('') +
      '<p class="eyebrow">En contexto</p><h2>10 frases con tus palabras</h2>' +
      '<p class="caption">Tocá <strong>Escuchar</strong> para oír el modelo, después <strong>Repetir</strong> y decí la frase: la app te marca qué palabras entendió. Con <strong>Grabar</strong> te escuchás vos.</p>' +
      lesson.phrases.map(function (p, i2) { return sayBlock(p, i2 + 1, true); }).join('') +
      '<p class="eyebrow">Para recordar</p><h2>Conexiones entre palabras</h2>' +
      '<ul class="points">' + lesson.connections.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
      examHtml(lesson) +
      '<p class="eyebrow">A practicar</p><h2>Ejercicios</h2>' +
      '<div id="ex-root"></div><div id="ex-done"></div>' +
      '<p class="eyebrow">Con voz</p><h2>Práctica de conversación</h2>' +
      '<p>La conversación la practicamos por WhatsApp: escribime y te hago preguntas de esta lección con audios, y te corrijo.</p>' +
      '<p class="eyebrow">Extra</p>' +
      '<p><a href="' + DW_URL + '" target="_blank" rel="noopener">Video corto del día: curso Nicos Weg de Deutsche Welle (gratis)</a></p>' +
      '<p class="caption">Buscá el tema de hoy en el curso A1. Los videos duran 1 a 2 minutos.</p>' +
      '<div class="lesson-nav">' +
      '<a class="btn" href="#/">Todas las lecciones</a>' +
      (unitOf(lesson.day) ? '<a class="btn" href="#/unidad-' + unitOf(lesson.day).n + '">Video de la unidad</a>' : '') +
      (next ? '<a class="btn primary" href="#/dia-' + next.day + '">Siguiente: día ' + next.day + '</a>' : '') +
      '</div>';

    if (stored) showSaved(stored);
    mountExam(lesson);

    mountExercises(document.getElementById('ex-root'), lesson, function (score, total) {
      var d = new Date();
      var entry = { score: score, total: total, date: d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear() };
      var doneEl = document.getElementById('ex-done');
      doneEl.innerHTML = '<div class="complete"><p><strong>Lección terminada:</strong> ' + score + ' de ' + total +
        ' bien al primer intento.</p><button class="btn primary" id="save-btn">Guardar resultado</button></div>';
      document.getElementById('save-btn').addEventListener('click', function () {
        var p = loadProgress();
        var prev = p[String(lesson.day)];
        if (!prev || entry.score >= prev.score) { p[String(lesson.day)] = entry; saveProgress(p); }
        showSaved(p[String(lesson.day)] || entry);
        doneEl.innerHTML = '';
      });
      doneEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    window.scrollTo(0, 0);
  }

  function showSaved(stored) {
    document.getElementById('ex-done').innerHTML =
      '<div class="saved"><p class="t">Resultado guardado</p>' +
      stored.score + ' de ' + stored.total + ' bien al primer intento, el ' + esc(stored.date) +
      '. Podés repetir la lección cuando quieras: se guarda tu mejor resultado.</div>';
  }

  /* ---------- acciones globales (delegación) ---------- */
  app.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;

    var listen = t.getAttribute('data-listen');
    if (listen) { speak(listen, t); return; }

    var repeat = t.getAttribute('data-repeat');
    if (repeat) {
      var say = t.closest('.say');
      var status = say.querySelector('[data-status]');
      var result = say.querySelector('[data-result]');
      result.innerHTML = '';
      if (!SR) {
        status.textContent = 'El reconocimiento de voz no funciona en este navegador. Probá con Chrome en Android. Mientras tanto, usá "Grabar" para escucharte.';
        return;
      }
      t.disabled = true;
      t.classList.add('listening');
      t.textContent = 'Escuchando...';
      listenOnce(function (st) {
        t.disabled = false;
        t.classList.remove('listening');
        t.textContent = 'Repetir';
        if (st === 'listening') { status.textContent = 'Te escucho: decí la frase en alemán.'; return; }
        if (st === 'denied') { status.textContent = 'No tengo permiso de micrófono. Tocá el candado de la barra de direcciones y permitilo.'; return; }
        if (st === 'no-speech') { status.textContent = 'No te escuché. Acercá el teléfono y probá de nuevo.'; return; }
        status.textContent = 'Hubo un problema con el micrófono. Probá de nuevo.';
      }, function (said) {
        t.disabled = false;
        t.classList.remove('listening');
        t.textContent = 'Repetir';
        var cmp = compareWords(repeat, said);
        var line = cmp.marks.map(function (m) {
          return '<span class="w ' + (m.ok ? 'ok' : 'no') + '">' + esc(m.w) + '</span>';
        }).join(' ');
        result.innerHTML = '<div class="de-line">' + line + '</div>' +
          'Entendí ' + cmp.ok + ' de ' + cmp.total + ' palabras. Vos dijiste: "' + esc(said) + '"' +
          (cmp.ok === cmp.total ? ' ¡Perfecto!' : ' Probá de nuevo con las rojas.');
        status.textContent = '';
      });
      return;
    }

    if (t.hasAttribute('data-record')) {
      var say2 = t.closest('.say');
      toggleRecord(t, say2.querySelector('[data-status]'), say2.querySelector('[data-audio]'));
    }
  });

  /* ---------- Doblar: doblar el video con la propia voz ---------- */
  var DUB = (function () {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        if (!window.indexedDB) { rej(new Error('sin indexedDB')); return; }
        var r = indexedDB.open('aleman180', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('clips'); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
      return dbp;
    }
    function req(r) {
      return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; });
    }
    function store(mode) { return open().then(function (db) { return db.transaction('clips', mode).objectStore('clips'); }); }
    function key(u, k) { return 'u' + u + ':' + k; }
    return {
      key: key,
      get: function (u, k) { return store('readonly').then(function (s) { return req(s.get(key(u, k))); }); },
      put: function (u, k, v) { return store('readwrite').then(function (s) { return req(s.put(v, key(u, k))); }); },
      del: function (u, k) { return store('readwrite').then(function (s) { return req(s.delete(key(u, k))); }); },
      count: function (u) {
        return store('readonly').then(function (s) { return req(s.getAllKeys()); }).then(function (ks) {
          var pre = 'u' + u + ':', n = 0;
          ks.forEach(function (k) { if (String(k).indexOf(pre) === 0) n++; });
          return n;
        });
      },
      all: function (u) {
        return store('readonly').then(function (s) {
          return req(s.getAllKeys()).then(function (ks) {
            var pre = 'u' + u + ':';
            var mine = ks.filter(function (k) { return String(k).indexOf(pre) === 0; });
            return Promise.all(mine.map(function (k) {
              return req(s.get(k)).then(function (v) { return [k, v]; });
            })).then(function (pairs) {
              var out = {};
              pairs.forEach(function (p) { out[+String(p[0]).split(':')[1]] = p[1]; });
              return out;
            });
          });
        });
      },
      clearUnit: function (u) {
        return store('readwrite').then(function (s) {
          var pre = 'u' + u + ':';
          return req(s.getAllKeys()).then(function (ks) {
            return Promise.all(ks.filter(function (k) { return String(k).indexOf(pre) === 0; }).map(function (k) { return req(s.delete(k)); }));
          });
        });
      }
    };
  })();

  function tiempos(u) {
    var t = window.TIEMPOS && window.TIEMPOS[String(u.n)];
    return t && t.lineas && t.lineas.length ? t.lineas : null;
  }

  function dubCard(u) {
    var L = tiempos(u);
    if (!L) return '';
    return '<div class="dub" id="dub-card">' +
      '<p class="dub-k">Doblar</p>' +
      '<p class="dub-t">Poné tu voz en las ' + L.length + ' líneas del video</p>' +
      '<p class="dub-p">El video se para en cada línea, la leés en el globo y la grabás. Al final lo ves entero con tu voz. Todo queda en este teléfono.</p>' +
      '<p class="dub-prog" id="dub-prog">0 de ' + L.length + ' líneas dobladas</p>' +
      '<div class="dub-acts">' +
      '<a class="btn primary" href="#/doblar-' + u.n + '">Empezar a doblar</a>' +
      '<button class="btn" id="dub-watch" disabled>Ver con mi voz</button>' +
      '</div></div>';
  }

  function mountDubCard(u) {
    var card = document.getElementById('dub-card');
    if (!card) return;
    var prog = document.getElementById('dub-prog');
    var watch = document.getElementById('dub-watch');
    function paint(n, total) {
      prog.textContent = n + ' de ' + total + ' líneas dobladas' + (n === total ? ' · completa' : '');
      watch.disabled = n === 0;
    }
    DUB.count(u.n).then(function (n) { paint(n, tiempos(u).length); }).catch(function () { prog.textContent = 'No se pudo leer lo grabado'; });
    watch.addEventListener('click', function () { location.hash = '#/ver-' + u.n; });
  }

  function micError(e) {
    var n = e && e.name ? e.name : '';
    if (n === 'NotAllowedError' || n === 'SecurityError') {
      return 'Chrome no dejó usar el micrófono. Para activarlo: tocá el candado en la barra de direcciones → Permisos → Micrófono → Permitir, y volvé a intentar.';
    }
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') {
      return 'Este teléfono no tiene micrófono disponible para el navegador. Podés seguir practicando con el video y con la práctica de pronunciación de cada lección.';
    }
    if (n === 'NotReadableError') {
      return 'El micrófono está ocupado por otra app. Cerrá la otra app y volvé a intentar.';
    }
    return 'No se pudo abrir el micrófono. Probá de nuevo, o seguí con el video sin doblar.';
  }

  function renderDoblar(u) {
    var L = tiempos(u);
    if (!L) { location.hash = '#/unidad-' + u.n; return; }
    var st = { k: 0, mr: null, stream: null, timer: null, stopAt: 0, rec: false };
    app.innerHTML =
      '<p class="eyebrow">Doblar · Unidad ' + u.n + '</p>' +
      '<h1>' + esc(u.title) + '</h1>' +
      '<p class="fact">Grabá cada línea con tu voz</p>' +
      '<div class="video"><div class="video-wrap"><video playsinline disablepictureinpicture preload="metadata" poster="' + u.poster + '" src="' + u.video + '"></video></div></div>' +
      '<div class="dub-panel">' +
      '<p class="dub-line" id="dub-line">Línea 1 de ' + L.length + '</p>' +
      '<p class="dub-hint" id="dub-hint">Leé el globo y grabá. Si querés, primero escuchá cómo suena.</p>' +
      '<div class="dub-acts"><button class="btn" id="dub-listen">Escuchar la línea</button>' +
      '<button class="btn primary" id="dub-rec">Grabar</button></div>' +
      '<div class="dub-acts"><button class="btn small" id="dub-prev">Anterior</button>' +
      '<button class="btn small" id="dub-next">Siguiente</button></div>' +
      '<p class="dub-note" id="dub-note"></p>' +
      '<div class="dub-acts"><button class="btn" id="dub-done">Terminar</button>' +
      '<button class="btn" id="dub-wipe">Borrar lo grabado</button></div>' +
      '</div>';

    var video = app.querySelector('video');
    var lineEl = document.getElementById('dub-line');
    var hintEl = document.getElementById('dub-hint');
    var noteEl = document.getElementById('dub-note');
    var recBtn = document.getElementById('dub-rec');
    var prevBtn = document.getElementById('dub-prev');
    var nextBtn = document.getElementById('dub-next');
    var listenBtn = document.getElementById('dub-listen');
    var listenStop = null;

    function line() { return L[st.k]; }
    function seekTo(t) {
      function apply() { try { video.currentTime = t; } catch (e) {} }
      if (video.readyState >= 1) { apply(); return; }
      var once = function () { video.removeEventListener('loadedmetadata', once); apply(); };
      video.addEventListener('loadedmetadata', once);
      try { video.load(); } catch (e) {}
    }
    function go(k) {
      if (k < 0) k = 0;
      if (k > L.length - 1) k = L.length - 1;
      st.k = k;
      if (st.rec) return;
      var ini = L[k][0], fin = L[k][1];
      seekTo(ini + Math.min(0.25, (fin - ini) / 2));
      video.pause();
      lineEl.textContent = 'Línea ' + (k + 1) + ' de ' + L.length;
      prevBtn.disabled = k === 0;
      nextBtn.disabled = k === L.length - 1;
      DUB.get(u.n, k).then(function (v) { noteEl.textContent = v ? 'Esta línea ya está grabada. Podés repetirla.' : ''; });
    }

    function stopListen() { if (listenStop) { clearInterval(listenStop); listenStop = null; } }

    listenBtn.addEventListener('click', function () {
      stopListen();
      var k = st.k;
      video.muted = false;
      try { video.currentTime = Math.max(0, L[k][0] - 0.05); } catch (e) {}
      video.play().catch(function () {});
      listenStop = setInterval(function () {
        if (video.currentTime >= L[k][1] + 0.05) { video.pause(); stopListen(); }
      }, 80);
    });

    function ensureMic() {
      if (st.stream) return Promise.resolve(st.stream);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        var e = new Error('sin soporte'); e.name = 'NotFoundError'; return Promise.reject(e);
      }
      return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { st.stream = s; return s; });
    }

    function pickMime() {
      var c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      for (var i = 0; i < c.length; i++) { if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c[i])) return c[i]; }
      return '';
    }

    function stopRec() {
      if (st.timer) { clearTimeout(st.timer); st.timer = null; }
      if (st.mr && st.mr.state !== 'inactive') st.mr.stop();
    }

    function startRec() {
      ensureMic().then(function (stream) {
        var mime = pickMime();
        var mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        var chunks = [];
        var k = st.k;
        st.mr = mr; st.rec = true;
        mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onstop = function () {
          st.rec = false;
          recBtn.textContent = 'Grabar';
          recBtn.classList.remove('rec-on');
          hintEl.textContent = 'Leé el globo y grabá. Si querés, primero escuchá cómo suena.';
          hintEl.className = 'dub-hint';
          var blob = new Blob(chunks, { type: mime || 'audio/webm' });
          DUB.put(u.n, k, { blob: blob, ts: Date.now() }).then(function () {
            noteEl.textContent = 'Grabada. ' + (k === L.length - 1 ? 'Era la última línea.' : 'Va la siguiente.');
            setTimeout(function () { if (st.k === k) go(k + 1); }, 700);
          }).catch(function () { noteEl.textContent = 'No se pudo guardar la grabación en el teléfono.'; });
        };
        mr.start();
        hintEl.className = 'dub-hint';
        recBtn.textContent = 'Parar';
        recBtn.classList.add('rec-on');
        hintEl.textContent = 'Grabando… decí la línea.';
        var limit = ((L[k][1] - L[k][0]) + 0.4) * 1000;
        st.timer = setTimeout(stopRec, Math.max(1200, limit));
      }).catch(function (e) {
        hintEl.textContent = micError(e);
        hintEl.className = 'dub-hint dub-err';
      });
    }

    recBtn.addEventListener('click', function () {
      if (st.rec) { stopRec(); return; }
      startRec();
    });
    prevBtn.addEventListener('click', function () { stopListen(); go(st.k - 1); });
    nextBtn.addEventListener('click', function () { stopListen(); go(st.k + 1); });
    document.getElementById('dub-done').addEventListener('click', function () {
      if (st.stream) st.stream.getTracks().forEach(function (t) { t.stop(); });
      location.hash = '#/unidad-' + u.n;
    });
    document.getElementById('dub-wipe').addEventListener('click', function () {
      DUB.clearUnit(u.n).then(function () { noteEl.textContent = 'Borré lo grabado de esta unidad.'; });
    });

    go(0);
    window.scrollTo(0, 0);
  }

  function renderVer(u) {
    var L = tiempos(u);
    if (!L) { location.hash = '#/unidad-' + u.n; return; }
    app.innerHTML =
      '<p class="eyebrow">Doblar · Unidad ' + u.n + '</p>' +
      '<h1>' + esc(u.title) + '</h1>' +
      '<p class="fact">Con tu voz</p>' +
      '<div class="video"><div class="video-wrap"><video controls playsinline preload="none" poster="' + u.poster + '" src="' + u.video + '"></video></div>' +
      '<div class="video-foot"><span class="video-note" id="ver-note">Tocá play: en cada línea suena lo que grabaste.</span></div></div>' +
      '<p class="caption">Las líneas que no grabaste suenan con la voz original del video.</p>' +
      '<div class="lesson-nav"><a class="btn" href="#/unidad-' + u.n + '">Volver a la unidad</a>' +
      '<a class="btn" href="#/doblar-' + u.n + '">Seguir doblando</a></div>';

    var video = app.querySelector('video');
    var note = document.getElementById('ver-note');
    var audio = new Audio();
    audio.preload = 'auto';
    var clips = {}, urls = {}, played = {}, raf = null, cur = -1;

    function reset(from) {
      Object.keys(played).forEach(function (k) { if (+k >= from) delete played[k]; });
    }

    function playClip(i) {
      if (!clips[i]) return;
      if (!urls[i]) urls[i] = URL.createObjectURL(clips[i].blob);
      try { audio.pause(); } catch (e) {}
      audio.src = urls[i];
      audio.currentTime = 0;
      video.muted = true;
      audio.play().then(function () { cur = i; note.textContent = 'Tu voz · línea ' + (i + 1); }).catch(function () {
        video.muted = false;
        note.textContent = 'El teléfono no dejó reproducir tu grabación. Tocá play de nuevo.';
      });
    }

    audio.addEventListener('ended', function () { video.muted = false; cur = -1; });

    function tick() {
      var t = video.currentTime;
      if (!video.paused) {
        for (var i = 0; i < L.length; i++) {
          if (played[i] || !clips[i]) continue;
          if (t >= L[i][0] && t < L[i][1] + 1.2) { played[i] = 1; playClip(i); }
        }
        if (cur >= 0 && t > L[cur][1] + 2.5) { try { audio.pause(); } catch (e) {} video.muted = false; cur = -1; }
        if (cur < 0) video.muted = false;
      }
      raf = requestAnimationFrame(tick);
    }

    video.addEventListener('seeking', function () { reset(0); if (cur >= 0) { try { audio.pause(); } catch (e) {} cur = -1; } video.muted = false; });
    video.addEventListener('play', function () { if (cur >= 0) { try { audio.pause(); } catch (e) {} cur = -1; } });
    video.addEventListener('ended', function () { if (cur >= 0) { try { audio.pause(); } catch (e) {} } video.muted = false; note.textContent = 'Fin. Podés volver a verlo o seguir doblando.'; });

    DUB.all(u.n).then(function (c) {
      clips = c;
      var n = Object.keys(clips).length;
      note.textContent = n ? ('Tocá play: ' + n + ' de ' + L.length + ' líneas con tu voz.') : 'Todavía no grabaste ninguna línea de esta unidad.';
      raf = requestAnimationFrame(tick);
    }).catch(function () { note.textContent = 'No se pudieron leer tus grabaciones.'; });

    window.scrollTo(0, 0);
  }

  /* ---------- router ---------- */
  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/dia-(\d+)$/);
    if (m) {
      var day = parseInt(m[1], 10);
      var lesson = lessons.filter(function (l) { return l.day === day; })[0];
      if (lesson) { renderLesson(lesson); return; }
    }
    var md = h.match(/^#\/doblar-(\d+)$/);
    if (md) {
      var ud = UNITS.filter(function (x) { return x.n === parseInt(md[1], 10); })[0];
      if (ud) { renderDoblar(ud); return; }
    }
    var mv = h.match(/^#\/ver-(\d+)$/);
    if (mv) {
      var uv = UNITS.filter(function (x) { return x.n === parseInt(mv[1], 10); })[0];
      if (uv) { renderVer(uv); return; }
    }
    var mu = h.match(/^#\/unidad-(\d+)$/);
    if (mu) {
      var un = parseInt(mu[1], 10);
      var u = UNITS.filter(function (x) { return x.n === un; })[0];
      if (u) { renderUnidad(u); return; }
    }
    renderHome();
  }
  window.addEventListener('hashchange', route);
  route();
})();
