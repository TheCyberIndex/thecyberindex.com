/* TheCyberIndex */
(function () {
  'use strict';
  var DATA = null, phase = 'all', query = '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 1600);
  }
  function copy(text, done) {
    var ok = function () { if (done) done(); toast('Copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
    function fallback() { var ta = el('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { } document.body.removeChild(ta); }
  }

  /* ---------- search + render ---------- */
  function phaseColor(id) { return getComputedStyle(document.documentElement).getPropertyValue('--' + id).trim() || '#4aa3ff'; }
  function catColor(id) { return getComputedStyle(document.documentElement).getPropertyValue('--t-' + id).trim() || '#4aa3ff'; }

  // Shared code renderer: one copyable terminal line per command. A line starting with "#" renders as a dim caption
  // (guidance, not a command) with no copy button. flush=true drops the bottom-align used on the reference cards.
  function codeBlock(text, flush) {
    var code = el('div', 'code' + (flush ? ' flush' : ''));
    String(text || '').split('\n').forEach(function (line) {
      if (!line.trim()) return;
      if (line.charAt(0) === '#') { code.appendChild(el('div', 'cmd-cap', line.replace(/^#\s?/, ''))); return; }
      var row = el('div', 'cmd-line');
      var pre = el('pre'); pre.textContent = line; row.appendChild(pre);
      var btn = el('button', 'copy'); btn.setAttribute('aria-label', 'Copy this line'); btn.innerHTML = copyIcon();
      (function (t, b) { b.addEventListener('click', function () { copy(t, function () { b.classList.add('done'); b.innerHTML = checkIcon(); setTimeout(function () { b.classList.remove('done'); b.innerHTML = copyIcon(); }, 1400); }); }); })(line, btn);
      row.appendChild(btn); code.appendChild(row);
    });
    return code;
  }

  function matches(entry) {
    if (phase !== 'all' && entry.phase !== phase) return false;
    if (!query) return true;
    var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    var hay = [entry.title, entry.desc, entry.cmd, entry.tool, (entry.tags || []).join(' '), entry.phase].join(' ').toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function cardFor(entry) {
    var c = el('div', 'card' + (entry.type === 'concept' ? ' concept' : ''));
    var top = el('div', 'card-top');
    var dot = el('span', 'ph'); dot.style.setProperty('--c', phaseColor(entry.phase)); top.appendChild(dot);
    top.appendChild(el('span', 'tool', entry.tool || (entry.type === 'concept' ? 'concept' : '')));
    if (entry.danger) top.appendChild(el('span', 'danger', 'high-impact'));
    c.appendChild(top);
    c.appendChild(el('h3', null, entry.title));
    c.appendChild(el('p', 'desc', entry.desc));
    if (entry.ref) { var r = el('div', 'ref'); var a = el('a'); a.href = entry.ref; a.target = '_blank'; a.rel = 'noopener'; a.textContent = entry.ref.replace(/^https?:\/\//, ''); r.appendChild(a); c.appendChild(r); }
    // Each command is its own terminal line with its own copy button — copy THE line, not the block.
    if (entry.cmd) c.appendChild(codeBlock(entry.cmd, false));
    if (entry.notes) { var nt = el('div', 'note'); nt.appendChild(el('span', 'note-k', 'Notes')); nt.appendChild(document.createTextNode(' ' + entry.notes)); c.appendChild(nt); }
    if (entry.tags && entry.tags.length) {
      var tags = el('div', 'tags');
      entry.tags.slice(0, 6).forEach(function (t) { var s = el('span', 'tag', t); s.addEventListener('click', function () { setQuery(t); }); tags.appendChild(s); });
      c.appendChild(tags);
    }
    return c;
  }
  function copyIcon() { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>'; }
  function checkIcon() { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>'; }

  function groupSection(out, groups, hits, colorFn, cardFn) {
    groups.forEach(function (g) {
      var inGroup = hits.filter(function (x) { return (x.phase || x.cat) === g.id; });
      if (!inGroup.length) return;
      var wrap = el('div', 'phase-wrap');
      var h = el('div', 'phase-h'); var tile = el('span', 'tile'); tile.style.setProperty('--c', colorFn(g.id)); h.appendChild(tile);
      h.appendChild(el('h2', null, g.label)); h.appendChild(el('p', null, g.about)); wrap.appendChild(h);
      var grid = el('div', 'grid'); inGroup.forEach(function (x) { grid.appendChild(cardFn(x)); }); wrap.appendChild(grid);
      out.appendChild(wrap);
    });
  }
  function render() {
    var out = $('#results'); out.innerHTML = '';
    document.body.classList.toggle('searching', !!query || phase !== 'all');
    // Landing state: keep the catalogue hidden until a search or filter is made.
    if (!query && phase === 'all') { $('#count').textContent = ''; return; }
    // One catalogue: commands/concepts AND troubleshooting guides. The 'troubleshooting' chip shows only guides;
    // a specific phase chip shows only its commands; 'All' (or a plain search) shows both.
    var showCmds = phase !== 'troubleshooting';
    var showGuides = phase === 'all' || phase === 'troubleshooting';
    var cmdHits = showCmds ? DATA.entries.filter(matches) : [];
    var guideHits = showGuides ? (DATA.troubleshooting || []).filter(guideMatches) : [];
    var total = cmdHits.length + guideHits.length;
    $('#count').textContent = total + (total === 1 ? ' result' : ' results') + (query ? ' for "' + query + '"' : '');
    if (!total) {
      var e = el('div', 'empty'); e.innerHTML = '<b>Nothing found.</b>Try fewer or different words — or clear the filters.';
      out.appendChild(e); return;
    }
    groupSection(out, DATA.phases, cmdHits, phaseColor, cardFor);
    if (guideHits.length) {
      if (cmdHits.length) { var dv = el('div', 'cat-divider'); dv.appendChild(el('span', null, 'Troubleshooting')); out.appendChild(dv); }
      groupSection(out, DATA.tcats || [], guideHits, catColor, tcardFor);
    }
  }

  function setQuery(q) {
    query = q; var input = $('#q'); input.value = q; $('#searchBox').classList.toggle('has', !!q); render();
    if (q) window.scrollTo({ top: $('#results').offsetTop - 90, behavior: 'smooth' });
  }
  function goHome() { phase = 'all'; renderChips(); setQuery(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  function renderChips() {
    var box = $('#chips'); box.innerHTML = '';
    box.appendChild(chip('all', 'All', null));
    box.appendChild(chip('troubleshooting', 'Troubleshooting', '#ff6961'));
    DATA.phases.forEach(function (ph) { box.appendChild(chip(ph.id, ph.label, phaseColor(ph.id))); });
    function chip(id, label, color) {
      var c = el('span', 'chip' + (phase === id ? ' on' : '')); if (color) c.style.setProperty('--c', color);
      if (color) { var d = el('span', 'dot'); d.style.setProperty('--c', color); c.appendChild(d); }
      c.appendChild(document.createTextNode(label));
      c.addEventListener('click', function () { phase = id; renderChips(); render(); });
      return c;
    }
  }

  function renderTraining() {
    var g = $('#trainGrid'); if (!g || !DATA.training) return;
    DATA.training.forEach(function (t) {
      var a = el('a', 'train-card'); a.href = t.url; a.target = '_blank'; a.rel = 'noopener';
      a.appendChild(el('b', null, t.name)); a.appendChild(el('span', null, t.note)); g.appendChild(a);
    });
  }

  /* ---------- troubleshooting guides (part of the main catalogue; rendered in the home results) ---------- */
  function guideMatches(entry) {
    if (!query) return true;
    var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    var hay = [entry.title, entry.symptom, entry.cause, entry.check, entry.fix, (entry.steps || []).join(' '), entry.area, (entry.tags || []).join(' '), entry.cat].join(' ').toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }
  function tcardFor(entry) {
    var c = el('div', 'card fix-card');
    var top = el('div', 'card-top');
    var dot = el('span', 'ph'); dot.style.setProperty('--c', catColor(entry.cat)); top.appendChild(dot);
    top.appendChild(el('span', 'tool', entry.area || 'fix'));
    if (entry.danger) top.appendChild(el('span', 'danger', 'high-impact'));
    c.appendChild(top);
    c.appendChild(el('h3', null, entry.title));
    if (entry.symptom) { var sy = el('div', 'symptom'); sy.appendChild(el('span', 'sym-k', 'Symptom')); sy.appendChild(document.createTextNode(' ' + entry.symptom)); c.appendChild(sy); }
    if (entry.cause) c.appendChild(el('p', 'desc', entry.cause));
    if (entry.check) { var cb = el('div', 'fix-block'); cb.appendChild(el('span', 'blk-k check', 'Check')); cb.appendChild(codeBlock(entry.check, true)); c.appendChild(cb); }
    if (entry.fix) { var fb = el('div', 'fix-block'); fb.appendChild(el('span', 'blk-k fix', 'Fix')); fb.appendChild(codeBlock(entry.fix, true)); c.appendChild(fb); }
    if (entry.steps && entry.steps.length) { var sb = el('div', 'fix-block'); sb.appendChild(el('span', 'blk-k steps', 'Steps')); var ol = el('ol', 'fix-steps'); entry.steps.forEach(function (s) { ol.appendChild(el('li', null, s)); }); sb.appendChild(ol); c.appendChild(sb); }
    if (entry.ref) { var r = el('div', 'ref'); var a = el('a'); a.href = entry.ref; a.target = '_blank'; a.rel = 'noopener'; a.textContent = entry.ref.replace(/^https?:\/\//, ''); r.appendChild(a); c.appendChild(r); }
    if (entry.notes) { var nt = el('div', 'note'); nt.appendChild(el('span', 'note-k', 'Notes')); nt.appendChild(document.createTextNode(' ' + entry.notes)); c.appendChild(nt); }
    if (entry.tags && entry.tags.length) { var tags = el('div', 'tags'); entry.tags.slice(0, 6).forEach(function (t) { var s = el('span', 'tag', t); s.addEventListener('click', function () { setQuery(t); }); tags.appendChild(s); }); c.appendChild(tags); }
    return c;
  }

  /* ---------- pages (client-side, hash-routed — keeps the site a single static file) ---------- */
  // Add a page here (plus a <main class="page" id="page-<id>"> in index.html) to extend the Pages menu.
  var PAGES = [
    { id: 'home', label: 'Reference', hash: '', color: '#0a84ff' },
    { id: 'learn', label: 'Keep Learning', hash: 'learn', color: '#30d158' }
  ];
  function pageById(id) { return PAGES.filter(function (p) { return p.id === id; })[0] || PAGES[0]; }
  function openMenu() { $('#pagesPop').hidden = false; $('#pagesBtn').setAttribute('aria-expanded', 'true'); }
  function closeMenu() { $('#pagesPop').hidden = true; $('#pagesBtn').setAttribute('aria-expanded', 'false'); }
  function buildPagesMenu() {
    var pop = $('#pagesPop'); pop.innerHTML = '';
    PAGES.forEach(function (p) {
      var a = el('a'); a.href = p.hash ? '#' + p.hash : '#'; a.setAttribute('data-page', p.id);
      var dot = el('span', 'mi'); if (p.color) dot.style.setProperty('--c', p.color); a.appendChild(dot);
      a.appendChild(document.createTextNode(p.label));
      a.addEventListener('click', function (e) { e.preventDefault(); goPage(p.id); });
      pop.appendChild(a);
    });
  }
  function applyRoute() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var pg = PAGES.filter(function (p) { return p.hash === h; })[0] || PAGES[0];
    PAGES.forEach(function (p) { var n = $('#page-' + p.id); if (n) n.hidden = (p.id !== pg.id); });
    var crumb = $('#crumb'); if (crumb) crumb.textContent = pg.label;
    [].forEach.call(document.querySelectorAll('#pagesPop a'), function (a) { a.classList.toggle('on', a.getAttribute('data-page') === pg.id); });
  }
  function goPage(id) {
    var pg = pageById(id); closeMenu();
    location.hash = pg.hash ? '#' + pg.hash : '';
    applyRoute();
    if (id === 'home') $('#q').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- boot ---------- */
  function boot() {
    var q = $('#q');
    q.addEventListener('input', function () { query = q.value.trim(); $('#searchBox').classList.toggle('has', !!q.value); render(); });
    $('#clear').addEventListener('click', function () { setQuery(''); q.focus(); });
    $('#homeBtn').addEventListener('click', function () { goPage('home'); goHome(); q.focus(); });
    buildPagesMenu();
    $('#pagesBtn').addEventListener('click', function (e) { e.stopPropagation(); if ($('#pagesPop').hidden) openMenu(); else closeMenu(); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.menu-wrap')) closeMenu(); });
    window.addEventListener('hashchange', applyRoute);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMenu(); }
      if (e.key === '/' && document.activeElement !== q && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
        e.preventDefault(); goPage('home'); q.focus();
      }
      if (e.key === 'Escape' && document.activeElement === q) { setQuery(''); q.blur(); }
    });
    renderChips(); render(); renderTraining(); applyRoute();
  }

  // Data is loaded as a plain <script> (window.TCI_DATA) so the site stays fully static — no fetch, no server, works from file:// too.
  if (window.TCI_DATA && window.TCI_DATA.entries) { DATA = window.TCI_DATA; boot(); }
  else { $('#results').innerHTML = '<div class="empty"><b>Could not load the index.</b>data/snippets.js did not load.</div>'; }
})();
