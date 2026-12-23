(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;

  var chooseBtn = $('choose-sample');
  var filenameEl = $('filename');
  var consent = $('consent');
  var runBtn = $('run-check');
  var statusEl = $('status');
  var resultEl = $('result');
  var resultPanel = $('result-panel');
  var examplePanel = $('example-panel');
  var dlWord = $('download-word');
  var dlPdf = $('download-pdf');
  var paletteSel = $('palette');
  var accToggle = $('account-toggle');
  var accPanel = $('account-panel');
  var accClose = $('account-close');
  var radios = Array.prototype.slice.call(document.querySelectorAll('input[name="tariff"]'));

  var TXT = {
    consent: 'Я ознакомился и согласен с условиями использования сервиса, даю согласие на сбор и обработку персональных данных, указанных в прикреплённом документе, с использованием технологий искусственного интеллекта, а также подтверждаю согласие на автоматизированный анализ загружаемого документа',
    warning: 'Внимание! Данный сервис предоставляет автоматизированный анализ договоров с использованием искусственного интеллекта и законодательства Республики Казахстан. Результаты проверки носят рекомендательный и информационный характер, не являются профессиональной юридической консультацией и не заменяют консультацию квалифицированного юриста. Окончательное решение об использовании рекомендаций пользователь принимает самостоятельно.',
    ephemeral: 'Внимание! Отчёт доступен только на текущей странице. При обновлении страницы или переходе на другую страницу результаты проверки будут удалены. Сохраните отчёт на своё устройство, чтобы не потерять результаты.',
    demo: 'ДЕМОНСТРАЦИЯ. Все данные вымышлены. Это не реальная проверка договора и не юридический вывод.',
    idle: 'Выберите демонстрационный договор и подтвердите согласие, затем нажмите «Проверить».',
    noSample: 'Образец не выбран',
    sampleName: 'Демонстрационный договор (вымышленный, встроенный)'
  };

  var DATA = {
    title: 'Вымышленный договор оказания услуг № ДЕМО',
    critical: [
      { n: 'п. 3.2', title: 'Срок оплаты', text: 'В вымышленном тексте не указан срок оплаты услуг.', rec: 'Демонстрационная рекомендация: добавить понятный срок и порядок оплаты.' },
      { n: 'п. 5.1', title: 'Ответственность сторон', text: 'В вымышленном тексте ответственность описана только для одной стороны.', rec: 'Демонстрационная рекомендация: обсудить равные правила ответственности для обеих сторон.' }
    ],
    medium: [
      { n: 'п. 4.3', title: 'Продление договора', text: 'В вымышленном тексте договор продлевается сам, без напоминания сторонам.', rec: 'Демонстрационная рекомендация: добавить уведомление перед продлением.' },
      { n: 'п. 7.2', title: 'Порядок споров', text: 'В вымышленном тексте не ясно, как стороны решают разногласия.', rec: 'Демонстрационная рекомендация: описать шаги обращения и сроки ответа.' }
    ],
    ok: ['п. 1.1', 'п. 2.1', 'п. 6.1'],
    unread: [{ n: 'п. 8.4', reason: 'Фрагмент демонстрационного текста намеренно сделан нечитаемым (имитация).' }],
    limited: { n: 'п. 9.1', text: 'Вывод по этому пункту ограничен. В демонстрации результат по нему не показан.' }
  };

  var STEPS = [
    'Подготовка встроенного демонстрационного текста',
    'Разбор структуры вымышленного договора',
    'Имитация сопоставления с демонстрационными правилами',
    'Распределение замечаний по уровням',
    'Сборка демонстрационного отчёта'
  ];
  var STEP_MS = 1200;

  var state = { sample: false, consent: false, tariff: 'free', running: false, done: false };
  var timers = [];
  var tickTimer = null;
  var startTime = 0;
  var chooseDefaultText = chooseBtn ? chooseBtn.textContent : '';
  var stepsBox = null;
  var elapsedEl = null;
  var printTimer = null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function setStatus(t) { if (statusEl) statusEl.textContent = t; }

  /* ---------- отчёт: вкладки ---------- */
  function finding(kind, badgeText, n, title, text, rec) {
    var a = el('article', 'finding ' + kind);
    var h = el('h4', '', n + (title ? ' — ' + title : ''));
    a.appendChild(h);
    a.appendChild(el('span', 'badge', badgeText));
    if (text) a.appendChild(el('p', '', text));
    if (rec) a.appendChild(el('p', '', rec));
    return a;
  }

  function buildReport(container, prefix, isResult) {
    container.textContent = '';
    var report = el('div', 'report');

    var meta = el('div', 'report-meta');
    meta.appendChild(el('p', '', TXT.demo));
    meta.appendChild(el('p', '', 'Документ: ' + DATA.title));
    if (isResult) meta.appendChild(el('p', '', TXT.ephemeral));
    meta.appendChild(el('p', '', TXT.warning));
    report.appendChild(meta);

    var tabsDef = [
      { id: 'overview', label: 'Общий обзор', cls: '' },
      { id: 'critical', label: 'Критические (' + DATA.critical.length + ')', cls: 'critical' },
      { id: 'medium', label: 'Средние (' + DATA.medium.length + ')', cls: 'medium' },
      { id: 'ok', label: 'Без замечаний (' + DATA.ok.length + ')', cls: 'ok' },
      { id: 'unread', label: 'Не распознаны (' + DATA.unread.length + ')', cls: 'unread' }
    ];

    var tablist = el('div', 'tabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Разделы демонстрационного отчёта');
    var tabEls = [];
    var panelEls = [];

    tabsDef.forEach(function (d, i) {
      var t = el('button', 'tab' + (d.cls ? ' ' + d.cls : ''), d.label);
      t.type = 'button';
      t.id = prefix + 'tab-' + d.id;
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-controls', prefix + 'panel-' + d.id);
      t.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      t.tabIndex = i === 0 ? 0 : -1;
      tabEls.push(t);
      tablist.appendChild(t);

      var p = el('div', 'tab-panel');
      p.id = prefix + 'panel-' + d.id;
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('aria-labelledby', t.id);
      p.tabIndex = 0;
      p.hidden = i !== 0;
      panelEls.push(p);
    });

    function activate(idx, focus) {
      tabEls.forEach(function (t, i) {
        var on = i === idx;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        panelEls[i].hidden = !on;
      });
      if (focus) tabEls[idx].focus();
    }

    tabEls.forEach(function (t, i) {
      t.addEventListener('click', function () { activate(i, false); });
      t.addEventListener('keydown', function (ev) {
        var n = tabEls.length, to = -1;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') to = (i + 1) % n;
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') to = (i - 1 + n) % n;
        else if (ev.key === 'Home') to = 0;
        else if (ev.key === 'End') to = n - 1;
        if (to >= 0) { ev.preventDefault(); activate(to, true); }
      });
    });

    // Общий обзор
    var ov = panelEls[0];
    var counts = el('div', 'risk-count');
    counts.appendChild(el('span', 'critical', 'Критические: ' + DATA.critical.length));
    counts.appendChild(el('span', 'medium', 'Средние: ' + DATA.medium.length));
    counts.appendChild(el('span', 'ok', 'Без замечаний: ' + DATA.ok.length));
    counts.appendChild(el('span', 'unread', 'Не распознаны: ' + DATA.unread.length));
    ov.appendChild(counts);
    ov.appendChild(el('p', '', 'Это вымышленный пример распределения. Числа заданы заранее, а не посчитаны по реальному тексту.'));
    ov.appendChild(el('p', '', 'Всего пунктов: 9; рассмотрены 8, из них по одному вывод ограничен; не распознан 1. Вид: вымышленный договор оказания услуг, совпадает с названием. Нормативные акты не использовались в демо.'));
    DATA.critical.forEach(function(f){ov.appendChild(finding('critical','Критично',f.n,f.title,f.text,f.rec));});
    DATA.medium.forEach(function(f){ov.appendChild(finding('medium','Средний риск',f.n,f.title,f.text,f.rec));});
    ov.appendChild(finding('limited', 'Ограничение вывода', DATA.limited.n, '', DATA.limited.text, ''));

    // Критические
    DATA.critical.forEach(function (f) {
      panelEls[1].appendChild(finding('critical', 'Критично', f.n, f.title, f.text, f.rec));
    });
    // Средние
    DATA.medium.forEach(function (f) {
      panelEls[2].appendChild(finding('medium', 'Средний риск', f.n, f.title, f.text, f.rec));
    });
    // Без замечаний: только номера
    DATA.ok.forEach(function (n) {
      panelEls[3].appendChild(el('p','ok-number',n));
    });
    // Не распознаны: номер и причина
    DATA.unread.forEach(function (f) {
      panelEls[4].appendChild(finding('unread', 'Не распознан', f.n, '', 'Причина: ' + f.reason, ''));
    });

    report.appendChild(tablist);
    panelEls.forEach(function (p) { report.appendChild(p); });
    container.appendChild(report);
  }

  /* ---------- состояние проверки ---------- */
  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); });
    timers = [];
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  }

  function syncUI() {
    if (runBtn) runBtn.disabled = state.running || !(state.sample && state.consent);
    if (chooseBtn) chooseBtn.disabled = state.running;
    if (consent) consent.disabled = state.running;
    radios.forEach(function (r) { r.disabled = state.running; });
    var canDl = state.done && !state.running && state.tariff === 'paid';
    [dlWord, dlPdf].forEach(function (b) {
      if (!b) return;
      b.disabled = !canDl;
      b.setAttribute('aria-disabled',String(!canDl));
      b.title = canDl ? '' : 'Скачивание доступно только в платном демонстрационном сценарии после завершения проверки';
    });
  }

  function renderSteps(current) {
    if (!stepsBox) return;
    var ol = stepsBox.querySelector('ol');
    ol.textContent = '';
    STEPS.forEach(function (s, i) {
      var mark = i < current ? '✓ ' : (i === current ? '▶ ' : '○ ');
      ol.appendChild(el('li', '', mark + s));
    });
  }

  function ensureStepsBox() {
    stepsBox = $('demo-steps');
    if (!stepsBox) {
      stepsBox = el('div', 'report-meta');
      stepsBox.id = 'demo-steps';
      if (statusEl && statusEl.parentNode) statusEl.parentNode.insertBefore(stepsBox, statusEl.nextSibling);
      else if (runBtn && runBtn.parentNode) runBtn.parentNode.appendChild(stepsBox);
    }
    stepsBox.textContent = '';
    stepsBox.appendChild(el('ol', ''));
    elapsedEl = el('p', '', '');
    stepsBox.appendChild(elapsedEl);
  }

  function hideSteps() {
    if (stepsBox) { stepsBox.textContent = ''; stepsBox.hidden = true; }
    elapsedEl = null;
  }

  function updateElapsed() {
    if (elapsedEl) elapsedEl.textContent = 'Прошло времени: ' + Math.round((Date.now() - startTime) / 1000) + ' с';
  }

  function resetCheck() {
    clearTimers();
    state.sample = false;
    state.consent = false;
    state.tariff = 'free';
    state.running = false;
    $('demo-progress').hidden=true;
    state.done = false;
    if (consent) consent.checked = false;
    radios.forEach(function (r) { r.checked = r.value === 'free'; });
    if (filenameEl) filenameEl.textContent = TXT.noSample;
    if (chooseBtn) { chooseBtn.textContent = chooseDefaultText; chooseBtn.setAttribute('aria-pressed', 'false'); }
    if (resultPanel) resultPanel.textContent = '';
    if (resultEl) resultEl.hidden = true;
    hideSteps();
    setStatus(TXT.idle);
    syncUI();
  }

  function runCheck() {
    if (state.running || !(state.sample && state.consent)) return;
    clearTimers();
    state.running = true;
    $('demo-progress').hidden=false;
    state.done = false;
    if (resultPanel) resultPanel.textContent = '';
    if (resultEl) resultEl.hidden = true;
    ensureStepsBox();
    stepsBox.hidden = false;
    startTime = Date.now();
    updateElapsed();
    renderSteps(0);
    setStatus('Демонстрация: шаг 1 из ' + STEPS.length + '. ' + STEPS[0] + '.');
    syncUI();
    tickTimer = setInterval(updateElapsed, 500);

    STEPS.forEach(function (s, i) {
      timers.push(setTimeout(function () {
        if (i < STEPS.length - 1) {
          renderSteps(i + 1);
          setStatus('Демонстрация: шаг ' + (i + 2) + ' из ' + STEPS.length + '. ' + STEPS[i + 1] + '.');
        } else {
          finish();
        }
      }, STEP_MS * (i + 1)));
    });
  }

  function finish() {
    clearTimers();
    updateElapsed();
    state.running = false;
    $('demo-progress').hidden=true;
    state.done = true;
    renderSteps(STEPS.length);
    buildReport(resultPanel, 'rp-', true);
    resultEl.hidden = false;
    var msg = 'Демонстрация завершена. Это не реальная проверка. ';
    msg += state.tariff === 'paid'
      ? 'Платный сценарий демонстрационный, оплата не выполняется. Скачивание доступно.'
      : 'Бесплатный тариф: скачивание отключено.';
    setStatus(msg);
    syncUI();
  }

  /* ---------- скачивание: DOCX ---------- */
  var crcTable = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function zipStore(files) {
    var enc = new TextEncoder();
    var locals = [], centrals = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name);
      var data = f.data;
      var crc = crc32(data);
      var lh = new Uint8Array(30 + name.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 33, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      lh.set(name, 30);

      var ch = new Uint8Array(46 + name.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 33, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(name, 46);

      locals.push(lh, data);
      centrals.push(ch);
      offset += lh.length + data.length;
    });
    var cdSize = 0;
    centrals.forEach(function (c) { cdSize += c.length; });
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var parts = locals.concat(centrals, [end]);
    var total = 0;
    parts.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total), pos = 0;
    parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  function xmlEsc(s) {
    return String(s).replace(/&/g, '&').replace(/</g, '&lt;').replace(/>/g, '>').replace(/"/g, '"');
  }

  function reportLines() {
    var L = [];
    L.push({ t: 'ДЕМОНСТРАЦИОННЫЙ ОТЧЁТ', b: true });
    L.push({ t: TXT.demo });
    L.push({ t: 'Документ: ' + DATA.title });
    L.push({ t: TXT.warning });
    L.push({ t: TXT.ephemeral });
    L.push({ t: 'Общий обзор', b: true });
    L.push({ t: 'Критические: ' + DATA.critical.length + '; средние: ' + DATA.medium.length + '; без замечаний: ' + DATA.ok.length + '; не распознаны: ' + DATA.unread.length + '.' });
    L.push({ t: 'Ограничение вывода — ' + DATA.limited.n + ': ' + DATA.limited.text });
    L.push({ t: 'Критические', b: true });
    DATA.critical.forEach(function (f) { L.push({ t: f.n + ' — ' + f.title + '. ' + f.text + ' ' + f.rec }); });
    L.push({ t: 'Средние', b: true });
    DATA.medium.forEach(function (f) { L.push({ t: f.n + ' — ' + f.title + '. ' + f.text + ' ' + f.rec }); });
    L.push({ t: 'Без замечаний', b: true });
    L.push({ t: DATA.ok.join(', ') });
    L.push({ t: 'Не распознаны', b: true });
    DATA.unread.forEach(function (f) { L.push({ t: f.n + '. Причина: ' + f.reason }); });
    return L;
  }

  function buildDocx() {
    var enc = new TextEncoder();
    var paras = reportLines().map(function (l) {
      return '<w:p><w:r>' + (l.b ? '<w:rPr><w:b/></w:rPr>' : '') +
        '<w:t xml:space="preserve">' + xmlEsc(l.t) + '</w:t></w:r></w:p>';
    }).join('');
    var head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    var headerNotice='ВНИМАНИЕ! Данный отчёт носит информационный и рекомендательный характер, не является юридической консультацией и не заменяет профессиональную помощь квалифицированного юриста';
    var headerXml=head+'<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>'+xmlEsc(headerNotice)+'</w:t></w:r></w:p></w:hdr>';
    var documentXml = head + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' +
      paras + '<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var types = head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>';
    var rels = head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    return zipStore([
      { name: '[Content_Types].xml', data: enc.encode(types) },
      { name: '_rels/.rels', data: enc.encode(rels) },
      { name: 'word/document.xml', data: enc.encode(documentXml) },
      { name: 'word/header1.xml', data: enc.encode(headerXml) },
      { name: 'word/_rels/document.xml.rels', data: enc.encode(head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>') }
    ]);
  }

  function downloadWord() {
    if (!(state.done && !state.running && state.tariff === 'paid')) return;
    try {
      var blob = new Blob([buildDocx()], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'demo-otchet.docx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      setStatus('Файл DOCX создан в браузере. Это демонстрационный отчёт с вымышленными данными.');
    } catch (e) {
      setStatus('Не удалось создать DOCX в этом браузере.');
    }
  }

  /* ---------- скачивание: PDF через печать ---------- */
  function ensurePrintStyle() {
    if ($('print-report-style')) return;
    var s = document.createElement('style');
    s.id = 'print-report-style';
    s.textContent = '@media print{' +
      'body[data-printing="report"] *{visibility:hidden!important}' +
      'body[data-printing="report"] #result,body[data-printing="report"] #result *{visibility:visible!important}' +
      'body[data-printing="report"] #result{position:absolute;left:0;top:0;width:100%}' +
      'body[data-printing="report"] #result [role="tabpanel"][hidden]{display:block!important}' +
      '}';
    document.head.appendChild(s);
  }

  function endPrint() {
    body.removeAttribute('data-printing');
    if (printTimer) { clearTimeout(printTimer); printTimer = null; }
  }

  function downloadPdf() {
    if (!(state.done && !state.running && state.tariff === 'paid')) return;
    if (typeof window.print !== 'function') {
      setStatus('В этом браузере печать недоступна, PDF создать нельзя. Используйте DOCX.');
      return;
    }
    body.setAttribute('data-printing', 'report');
    setStatus('Откроется окно печати. Выберите «Сохранить как PDF», если такой пункт есть. Отдельный файл PDF страница не создаёт.');
    printTimer = setTimeout(endPrint, 60000);
    window.print();
  }

  window.addEventListener('afterprint', endPrint);

  /* ---------- кабинет ---------- */
  function buildAccountContent() {
    if (!accPanel || accPanel.querySelector('[data-demo-account]')) return;
    var box = el('div', '');
    box.setAttribute('data-demo-account', '');
    box.appendChild(el('h2', '', 'Кабинет (демонстрация)'));
    box.appendChild(el('p', '', 'Тестовые данные. Реальная учётная запись не используется.'));
    var dl = el('dl', '');
    [
      ['Email', 'demo.user@example.test'],
      ['Тариф', 'Демонстрационный'],
      ['Лимит проверок', '3 демонстрационные проверки в месяц (условно)'],
      ['Использовано', '0 из 3 (условно)'],
      ['Срок доступа', 'до 31.12.2026 (условно)']
    ].forEach(function (r) {
      dl.appendChild(el('dt', '', r[0]));
      dl.appendChild(el('dd', '', r[1]));
    });
    box.appendChild(dl);
    var pw = el('button', '', 'Сменить пароль (демо)');
    pw.type = 'button';
    var note = el('p', '', '');
    note.setAttribute('role', 'status');
    pw.addEventListener('click', function () {
      note.textContent = 'Демонстрация: пароль не запрашивается, не передаётся и не сохраняется.';
    });
    box.appendChild(pw);
    box.appendChild(note);
    accPanel.insertBefore(box, accPanel.firstChild);
  }

  function setAccount(open) {
    if (!accPanel) return;
    accPanel.hidden = !open;
    if (accToggle) accToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /* ---------- подготовка страницы ---------- */
  function ensureStaticText() {
    if (consent && !(consent.labels && consent.labels.length && consent.labels[0].textContent.trim())) {
      var lab = el('label', '', TXT.consent);
      lab.htmlFor = 'consent';
      consent.parentNode.insertBefore(lab, consent.nextSibling);
    }
    if (runBtn && (body.textContent || '').indexOf('Внимание! Данный сервис') === -1) {
      var w = el('p', '', TXT.warning);
      w.id = 'ai-warning';
      w.setAttribute('role', 'note');
      runBtn.parentNode.insertBefore(w, runBtn);
    }
  }

  function init() {
    body.setAttribute('data-palette', 'neutral');
    if (paletteSel) paletteSel.value = 'neutral';
    if (accPanel) { setAccount(false); }
    $('demo-password').addEventListener('click',function(){ $('password-note').textContent='Демо: пароль не запрашивается и не сохраняется.'; });
    if (accToggle) {
      accToggle.setAttribute('aria-expanded', 'false');
      if (accPanel && accPanel.id) accToggle.setAttribute('aria-controls', accPanel.id);
    }
    ensureStaticText();
    if (chooseBtn) chooseBtn.setAttribute('aria-pressed', 'false');
    if (examplePanel) buildReport(examplePanel, 'ex-', false);
    resetCheck();
  }

  /* ---------- события ---------- */
  if (chooseBtn) chooseBtn.addEventListener('click', function () {
    if (state.running) return;
    if(window.location.hash !== '#check'){ history.replaceState(null,'','#check'); }
    state.sample = true;
    if (filenameEl) filenameEl.textContent = TXT.sampleName;
    chooseBtn.setAttribute('aria-pressed', 'true');
    setStatus(state.consent ? 'Можно запускать демонстрацию.' : 'Образец выбран. Подтвердите согласие.');
    syncUI();
  });

  if (consent) consent.addEventListener('change', function () {
    state.consent = consent.checked;
    if(!state.consent && state.done){state.done=false; resultEl.hidden=true;resultPanel.textContent='';hideSteps();setStatus(TXT.idle);}
    syncUI();
  });

  radios.forEach(function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      state.tariff = r.value === 'paid' ? 'paid' : 'free';
      if (state.done) {
        state.done=false; resultEl.hidden=true; resultPanel.textContent=''; hideSteps();
        setStatus('Тариф изменён. Запустите новую демонстрационную проверку.');
      }
      syncUI();
    });
  });

  if (runBtn) runBtn.addEventListener('click', runCheck);
  if (dlWord) dlWord.addEventListener('click', downloadWord);
  if (dlPdf) dlPdf.addEventListener('click', downloadPdf);

  if (paletteSel) paletteSel.addEventListener('change', function () {
    var v = paletteSel.value;
    if (v !== 'neutral' && v !== 'blue' && v !== 'green') v = 'neutral';
    body.setAttribute('data-palette', v);
  });

  if (accToggle) accToggle.addEventListener('click', function () {
    setAccount(accPanel ? accPanel.hidden : false);
  });
  if (accClose) accClose.addEventListener('click', function () {
    setAccount(false);
    if (accToggle) accToggle.focus();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && accPanel && !accPanel.hidden) {
      setAccount(false);
      if (accToggle) accToggle.focus();
    }
  });

  window.addEventListener('hashchange', function () {
    var h = window.location.hash;
    if (h && h !== '#check') resetCheck();
  });

  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) resetCheck();
  });

  init();
})();
