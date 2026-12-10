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
      '<span class="say-pron">Se lee: ' + esc(item.pron) + '</span>' +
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
      '<span class="pron">Se lee: ' + esc(item.pron) + '</span></span>' +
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

  function renderHome() {
    var progress = loadProgress();
    var done = lessons.filter(function (l) { return progress[String(l.day)]; }).length;
    var pct = Math.round((done / lessons.length) * 100);

    var items = lessons.map(function (l) {
      var p = progress[String(l.day)];
      return '<a class="lesson" href="#/dia-' + l.day + '">' +
        '<span class="num">' + l.day + '</span>' +
        '<span class="body"><span class="t">' + esc(l.title) + '</span>' +
        '<span class="g">' + esc(l.goal) + '</span></span>' +
        '<span class="state ' + (p ? 'done' : '') + '">' + (p ? p.score + '/' + p.total : 'Pendiente') + '</span></a>';
    }).join('');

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
      '<li>Cada lección trae 10 palabras y 10 frases del temario oficial del examen Goethe A1, todas con pronunciación escrita ("se lee") y botón para escucharlas.</li>' +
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
      '<p class="closing">Versión 3, 7 de diciembre de 2026. Con práctica de pronunciación por micrófono.</p>';
    window.scrollTo(0, 0);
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
      '<p class="eyebrow">A practicar</p><h2>Ejercicios</h2>' +
      '<div id="ex-root"></div><div id="ex-done"></div>' +
      '<p class="eyebrow">Con voz</p><h2>Práctica de conversación</h2>' +
      '<p>La conversación la practicamos por WhatsApp: escribime y te hago preguntas de esta lección con audios, y te corrijo.</p>' +
      '<p class="eyebrow">Extra</p>' +
      '<p><a href="' + DW_URL + '" target="_blank" rel="noopener">Video corto del día: curso Nicos Weg de Deutsche Welle (gratis)</a></p>' +
      '<p class="caption">Buscá el tema de hoy en el curso A1. Los videos duran 1 a 2 minutos.</p>' +
      '<div class="lesson-nav">' +
      '<a class="btn" href="#/">Todas las lecciones</a>' +
      (next ? '<a class="btn primary" href="#/dia-' + next.day + '">Siguiente: día ' + next.day + '</a>' : '') +
      '</div>';

    if (stored) showSaved(stored);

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

  /* ---------- router ---------- */
  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/dia-(\d+)$/);
    if (m) {
      var day = parseInt(m[1], 10);
      var lesson = lessons.filter(function (l) { return l.day === day; })[0];
      if (lesson) { renderLesson(lesson); return; }
    }
    renderHome();
  }
  window.addEventListener('hashchange', route);
  route();
})();
