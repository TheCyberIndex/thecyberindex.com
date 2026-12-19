/* TheCyberIndex */
(function () {
  'use strict';
  var DATA = null, phase = 'all', query = '', library = 'all', showAllCategories = false, QTERMS = [];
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
    if (phase === 'library' && library !== 'all' && entry.id !== library) return false;
    return queryMatches(entry);
  }

  /* ---------- relevance engine ----------
     Results are SCORED, not bucketed. Every match gets a relevance score and the strongest float to the top of one
     single list, regardless of which category tab they belong to. A match in the title / alias / tool beats a word
     buried in prose; a contiguous phrase beats scattered words; a clean word beats a typo. A term with no literal
     match anywhere falls back to a bounded fuzzy token match (one edit/transposition for short words, two for long),
     so "spary" still finds "spraying". Everything is cached per entry, so scoring 500+ cards per keystroke is cheap. */
  function norm(s) { return String(s == null ? '' : s).toLowerCase(); }

  // Weighted fields, most authoritative first; built once per entry and cached on it (entry._idx).
  function entryIndex(entry) {
    if (entry._idx) return entry._idx;
    var groups = [
      [10, norm(entry.title)],
      [7, norm([(entry.aliases || []).join(' '), (entry.tags || []).join(' ')].join(' '))],
      [6, norm([entry.id, entry.tool, entry.area].filter(Boolean).join(' '))],
      [4, norm([entry.cmd, entry.syntax, entry.check, entry.fix].filter(Boolean).join(' '))],
      [3, norm([entry.desc, entry.symptom, entry.cause].filter(Boolean).join(' '))]
    ];
    var all = searchable(entry), toks = {};
    (all.match(/[a-z0-9]{3,}/g) || []).forEach(function (w) { toks[w] = 1; });
    entry._idx = { groups: groups, all: all, toks: Object.keys(toks) };
    return entry._idx;
  }

  // The complete lowercase blob — the coverage gate and the fuzzy token pool draw from every field.
  function searchable(entry) {
    var fields = ['id', 'title', 'desc', 'cmd', 'tool', 'phase', 'symptom', 'cause', 'check', 'fix', 'area', 'cat',
      'notes', 'shell', 'requirements', 'compatibility', 'risk', 'syntax', 'parameters', 'expected', 'interpretation',
      'troubleshooting', 'consequences', 'recovery', 'library'];
    var parts = fields.map(function (k) { return entry[k] || ''; });
    parts.push((entry.tags || []).join(' '), (entry.aliases || []).join(' '), (entry.steps || []).join(' '));
    (entry.rows || []).forEach(function (row) { parts.push(row.join(' ')); });
    var group = (DATA.phases || []).concat(DATA.tcats || []).filter(function (g) { return g.id === (entry.phase || entry.cat); })[0];
    if (group) parts.push(group.label);
    return parts.join(' ').toLowerCase();
  }

  // Restricted Damerau–Levenshtein (optimal string alignment): an adjacent transposition costs 1, so "spary"→"spray"
  // is distance 1. Bails out early once no cell can still beat the cap.
  function osa(a, b, max) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    var pp = [], p = [], c = [], i, j;
    for (j = 0; j <= lb; j++) p[j] = j;
    for (i = 1; i <= la; i++) {
      c[0] = i; var best = i;
      for (j = 1; j <= lb; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        var v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) v = Math.min(v, pp[j - 2] + 1);
        c[j] = v; if (v < best) best = v;
      }
      if (best > max) return max + 1;
      for (j = 0; j <= lb; j++) { pp[j] = p[j]; p[j] = c[j]; }
    }
    return p[lb];
  }
  function fuzzyCap(t) { return t.length <= 3 ? 0 : t.length <= 5 ? 1 : 2; }

  // Coverage gate: does the entry cover EVERY query term (literal substring, or a bounded fuzzy token)?
  // Returns null if not; otherwise {fuzzy:bool}. Precision-first — fuzzy is only tried when a term has no literal hit.
  function cover(idx, terms) {
    var fuzzy = false;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (idx.all.indexOf(t) !== -1) continue;
      var cap = fuzzyCap(t), hit = false;
      if (cap > 0) { for (var k = 0; k < idx.toks.length; k++) { if (osa(t, idx.toks[k], cap) <= cap) { hit = true; break; } } }
      if (!hit) return null;
      fuzzy = true;
    }
    return { fuzzy: fuzzy };
  }

  function queryMatches(entry) {
    if (!query) return true;
    return !!cover(entryIndex(entry), query.toLowerCase().split(/\s+/).filter(Boolean));
  }

  // Relevance score used only for ranking actual hits. -1 = doesn't cover the query (excluded).
  function scoreEntry(entry, terms, phrase) {
    var idx = entryIndex(entry), cov = cover(idx, terms);
    if (!cov) return -1;
    var s = 0, i, g, w, text, sq;
    for (i = 0; i < idx.groups.length; i++) {           // contiguous-phrase bonus, strongest in the title
      g = idx.groups[i]; w = g[0]; text = g[1]; if (!text || !phrase) continue;
      sq = text.replace(/[^a-z0-9]+/g, '');
      if (sq.indexOf(phrase) !== -1) { s += w * 14; if (w === 10 && sq === phrase) s += 300; }
    }
    terms.forEach(function (t) {                         // per term, credit its strongest field, word-boundary preferred
      var fieldW = 0;
      idx.groups.forEach(function (g) {
        var w = g[0], text = g[1]; if (!text) return;
        var at = text.indexOf(t);
        if (at !== -1) { var wb = at === 0 || /[^a-z0-9]/.test(text.charAt(at - 1)); var sc = w * (wb ? 3 : 1.4); if (sc > fieldW) fieldW = sc; }
      });
      s += fieldW;
    });
    if (cov.fuzzy) s -= 20;                              // typo-only matches rank below clean ones
    s -= Math.min(norm(entry.title).length, 80) * 0.03;  // gentle nudge toward tighter, more specific titles
    return s;
  }

  function groupLabel(entry) {
    var id = entry.phase || entry.cat;
    var g = (DATA.phases || []).concat(DATA.tcats || []).filter(function (x) { return x.id === id; })[0];
    return g ? g.label : '';
  }
  function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // Wrap the live query terms in <mark>. Text is escaped first, so the plain user words are safe to inject.
  function hl(text) {
    var out = esc(text);
    if (!QTERMS.length) return out;
    try { out = out.replace(new RegExp('(' + QTERMS.map(reEsc).join('|') + ')', 'gi'), '<mark>$1</mark>'); } catch (e) { }
    return out;
  }
  function markEl(tag, cls, text) { var e = el(tag, cls); e.innerHTML = hl(text); return e; }
  // When the match isn't visible in the title/desc, surface WHERE it matched with a short highlighted fragment.
  function whySnippet(entry) {
    if (!QTERMS.length) return null;
    var title = norm(entry.title), desc = norm(entry.desc || entry.cause || '');
    if (QTERMS.every(function (t) { return title.indexOf(t) !== -1 || desc.indexOf(t) !== -1; })) return null;
    var cand = [['command', entry.cmd], ['syntax', entry.syntax], ['notes', entry.notes], ['tags', (entry.tags || []).join(', ')],
      ['aliases', (entry.aliases || []).join(', ')], ['steps', (entry.steps || []).join(' ')], ['fix', entry.fix],
      ['check', entry.check], ['interpretation', entry.interpretation], ['expected', entry.expected]];
    for (var i = 0; i < cand.length; i++) {
      var label = cand[i][0], text = cand[i][1]; if (!text) continue;
      var low = norm(text), pos = -1;
      QTERMS.forEach(function (t) { var p = low.indexOf(t); if (p !== -1 && (pos === -1 || p < pos)) pos = p; });
      if (pos === -1) continue;
      var start = Math.max(0, pos - 36);
      var frag = (start > 0 ? '…' : '') + String(text).slice(start, pos + 64).replace(/\s+/g, ' ').trim() + (pos + 64 < String(text).length ? '…' : '');
      return { label: label, frag: frag };
    }
    return null;
  }
  function addCatChip(top, entry) {
    if (!QTERMS.length) return;                          // only in the ranked (search) view; the browse view already has category headers
    var l = groupLabel(entry); if (!l) return;
    var s = el('span', 'cat-chip', l); s.style.setProperty('--c', entry.phase ? phaseColor(entry.phase) : catColor(entry.cat)); top.appendChild(s);
  }
  function addWhy(card, entry) {
    var w = whySnippet(entry); if (!w) return;
    var d = el('div', 'why'); d.appendChild(el('span', 'why-k', 'matched in ' + w.label));
    var sp = el('span'); sp.innerHTML = hl(w.frag); d.appendChild(sp); card.appendChild(d);
  }

  function usageBadges(top, entry) {
    if (entry.shell && entry.shell !== 'Reference') top.appendChild(el('span', 'usage-badge', entry.shell));
    if (entry.risk) top.appendChild(el('span', 'usage-badge risk', entry.risk.replace(/-/g, ' ')));
  }

  function prerequisites(card, entry) {
    if (entry.requirements) {
      var p = el('p', 'requirements'); p.appendChild(el('strong', null, 'Before running: '));
      p.appendChild(document.createTextNode(entry.requirements)); card.appendChild(p);
    }
    if (entry.consequences) card.appendChild(el('p', 'consequences', entry.consequences));
  }

  function usageDetails(card, entry) {
    var fields = [['syntax', 'Syntax'], ['parameters', 'Parameters'], ['expected', 'Expected result'],
      ['interpretation', 'Interpretation'], ['compatibility', 'Compatibility'],
      ['troubleshooting', 'Troubleshooting'], ['recovery', 'Verification and recovery']];
    var has = fields.some(function (f) { return !!entry[f[0]]; });
    if (has || entry.reviewed) {
      var details = el('details', 'usage-details'); details.appendChild(el('summary', null, 'Usage and interpretation'));
      var list = el('dl');
      fields.forEach(function (f) { if (entry[f[0]]) { list.appendChild(el('dt', null, f[1])); list.appendChild(el('dd', null, entry[f[0]])); } });
      if (entry.reviewed) { list.appendChild(el('dt', null, 'Last reviewed')); list.appendChild(el('dd', null, entry.reviewed + ' — ' + (entry.verification || 'Editorial review; not an execution test.'))); }
      details.appendChild(list); card.appendChild(details);
    }
    if (entry.sources && entry.sources.length) {
      var sources = el('div', 'source-links');
      entry.sources.forEach(function (s) { var a = el('a', null, s.label); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; sources.appendChild(a); });
      card.appendChild(sources);
    }
    if (entry.related && entry.related.length) {
      var related = el('div', 'related'); related.appendChild(el('span', 'note-k', 'Related'));
      entry.related.forEach(function (id) {
        var target = DATA.entries.concat(DATA.troubleshooting || []).filter(function (e) { return e.id === id; })[0];
        if (!target) return;
        var a = el('a', null, target.title); a.href = '?q=' + encodeURIComponent(id);
        a.addEventListener('click', function (ev) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); phase = 'all'; library = 'all'; renderChips(); setQuery(id); });
        related.appendChild(a);
      });
      card.appendChild(related);
    }
  }

  function libraryTable(entry) {
    var wrap = el('div', 'library-table'); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', entry.title);
    var table = el('table'); table.appendChild(el('caption', 'sr-only', entry.title));
    var head = el('thead'), tr = el('tr');
    entry.columns.forEach(function (label) { var th = el('th', null, label); th.scope = 'col'; tr.appendChild(th); });
    head.appendChild(tr); table.appendChild(head);
    var body = el('tbody');
    entry.rows.forEach(function (row) { var r = el('tr'); row.forEach(function (value) { r.appendChild(el('td', null, value)); }); body.appendChild(r); });
    table.appendChild(body); wrap.appendChild(table); return wrap;
  }

  function cardFor(entry) {
    var c = el('div', 'card' + (entry.type === 'concept' ? ' concept' : '') + (entry.rows ? ' library-card' : ''));
    c.id = 'entry-' + entry.id;
    var top = el('div', 'card-top');
    var dot = el('span', 'ph'); dot.style.setProperty('--c', phaseColor(entry.phase)); top.appendChild(dot);
    top.appendChild(el('span', 'tool', entry.tool || (entry.type === 'concept' ? 'concept' : '')));
    addCatChip(top, entry);
    if (entry.danger) top.appendChild(el('span', 'danger', 'high-impact'));
    usageBadges(top, entry);
    c.appendChild(top);
    c.appendChild(markEl('h3', null, entry.title));
    c.appendChild(markEl('p', 'desc', entry.desc));
    addWhy(c, entry);
    prerequisites(c, entry);
    if (entry.ref) { var r = el('div', 'ref'); var a = el('a'); a.href = entry.ref; a.target = '_blank'; a.rel = 'noopener'; a.textContent = entry.ref.replace(/^https?:\/\//, ''); r.appendChild(a); c.appendChild(r); }
    // Each command is its own terminal line with its own copy button — copy THE line, not the block.
    if (entry.cmd) c.appendChild(codeBlock(entry.cmd, false));
    if (entry.rows && entry.columns) c.appendChild(libraryTable(entry));
    if (entry.notes) { var nt = el('div', 'note'); nt.appendChild(el('span', 'note-k', 'Notes')); nt.appendChild(document.createTextNode(' ' + entry.notes)); c.appendChild(nt); }
    usageDetails(c, entry);
    if (entry.tags && entry.tags.length) {
      var tags = el('div', 'tags');
      entry.tags.slice(0, 6).forEach(function (t) { var s = el('span', 'tag', t); s.addEventListener('click', function () { setQuery(t); }); tags.appendChild(s); });
      c.appendChild(tags);
    }
    return c;
  }
  function copyIcon() { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>'; }
  function checkIcon() { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>'; }

  // Browse view only (no query): cards grouped under their category heading. A query never reaches here — it takes
  // the single relevance-ranked list in render() instead.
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
    QTERMS = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];
    updateCategoryAvailability();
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
    // With a query, results are ONE relevance-ranked list across every category — the strongest match first, never
    // bucketed by tab order. Commands/concepts and troubleshooting guides are ranked together and interleaved by score.
    if (query) {
      var phrase = query.toLowerCase().replace(/[^a-z0-9]+/g, '');
      var ranked = cmdHits.map(function (x) { return { e: x, fn: cardFor, s: scoreEntry(x, QTERMS, phrase) }; })
        .concat(guideHits.map(function (x) { return { e: x, fn: tcardFor, s: scoreEntry(x, QTERMS, phrase) }; }));
      ranked.sort(function (a, b) { return b.s - a.s || a.e.title.toLowerCase().localeCompare(b.e.title.toLowerCase()); });
      var grid = el('div', 'grid'); ranked.forEach(function (r) { grid.appendChild(r.fn(r.e)); }); out.appendChild(grid);
      return;
    }
    // No query (browsing a category): keep the familiar grouped-by-category layout.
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
  function goHome() { phase = 'all'; library = 'all'; showAllCategories = false; renderChips(); setQuery(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  function renderChips() {
    var box = $('#chips'); box.innerHTML = '';
    var libraryBox = $('#libraryFilters'); libraryBox.innerHTML = ''; libraryBox.hidden = phase !== 'library';
    var categories = [{ id: 'troubleshooting', label: 'Troubleshooting' }].concat(DATA.phases);
    var more = el('span', 'more-categories'); more.id = 'moreCategories'; more.hidden = !showAllCategories;
    categories.forEach(function (ph, i) { (i < 5 ? box : more).appendChild(chip(ph.id, ph.label, ph.id === 'troubleshooting' ? '#ff6961' : phaseColor(ph.id))); });
    var all = el('button', 'chip' + (showAllCategories ? ' on' : ''), 'All'); all.type = 'button';
    all.setAttribute('aria-expanded', String(showAllCategories)); all.setAttribute('aria-controls', 'moreCategories');
    all.addEventListener('click', function () { showAllCategories = !showAllCategories; phase = 'all'; library = 'all'; renderChips(); render(); });
    box.appendChild(all); box.appendChild(more);
    if (phase === 'library') {
      var filters = el('div', 'library-filters'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Reference libraries');
      var libraries = [{ id: 'all', title: 'All libraries' }].concat(DATA.entries.filter(function (e) { return !!e.library; }));
      libraries.forEach(function (entry) {
        var b = el('button', 'chip' + (library === entry.id ? ' on' : ''), entry.library ? entry.library.split(':')[0] : entry.title);
        b.setAttribute('data-library', entry.id);
        b.type = 'button'; b.setAttribute('aria-pressed', library === entry.id ? 'true' : 'false');
        b.addEventListener('click', function () { library = entry.id; renderChips(); render(); }); filters.appendChild(b);
      });
      libraryBox.appendChild(filters);
    }
    function chip(id, label, color) {
      var c = el('button', 'chip' + (phase === id ? ' on' : '')); c.type = 'button'; c.setAttribute('aria-pressed', phase === id ? 'true' : 'false'); if (color) c.style.setProperty('--c', color);
      c.setAttribute('data-phase', id);
      if (color) { var d = el('span', 'dot'); d.style.setProperty('--c', color); c.appendChild(d); }
      c.appendChild(document.createTextNode(label));
      c.addEventListener('click', function () { phase = id; library = 'all'; renderChips(); render(); });
      return c;
    }
  }

  function updateCategoryAvailability() {
    // Count the query across the catalogue, independently of the selected filter.
    var counts = {}, libraryCounts = {};
    if (query) {
      DATA.entries.forEach(function (entry) {
        if (!queryMatches(entry)) return;
        counts[entry.phase] = (counts[entry.phase] || 0) + 1;
        if (entry.library) { libraryCounts[entry.id] = 1; libraryCounts.all = (libraryCounts.all || 0) + 1; }
      });
      counts.troubleshooting = (DATA.troubleshooting || []).filter(queryMatches).length;
    }
    [].forEach.call(document.querySelectorAll('#chips [data-phase], #libraryFilters [data-library]'), function (button) {
      var id = button.getAttribute('data-phase'), count = id ? counts[id] : libraryCounts[button.getAttribute('data-library')];
      var empty = !!query && !count;
      button.classList.toggle('no-results', empty);
      if (empty) button.title = 'No results for this search'; else button.removeAttribute('title');
    });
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
    return queryMatches(entry);
  }
  function tcardFor(entry) {
    var c = el('div', 'card fix-card');
    c.id = 'entry-' + entry.id;
    var top = el('div', 'card-top');
    var dot = el('span', 'ph'); dot.style.setProperty('--c', catColor(entry.cat)); top.appendChild(dot);
    top.appendChild(el('span', 'tool', entry.area || 'fix'));
    addCatChip(top, entry);
    if (entry.danger) top.appendChild(el('span', 'danger', 'high-impact'));
    usageBadges(top, entry);
    c.appendChild(top);
    c.appendChild(markEl('h3', null, entry.title));
    if (entry.symptom) { var sy = el('div', 'symptom'); sy.appendChild(el('span', 'sym-k', 'Symptom')); var sv = el('span'); sv.innerHTML = ' ' + hl(entry.symptom); sy.appendChild(sv); c.appendChild(sy); }
    if (entry.cause) c.appendChild(markEl('p', 'desc', entry.cause));
    addWhy(c, entry);
    prerequisites(c, entry);
    if (entry.check) { var cb = el('div', 'fix-block'); cb.appendChild(el('span', 'blk-k check', 'Check')); cb.appendChild(codeBlock(entry.check, true)); c.appendChild(cb); }
    if (entry.fix) { var fb = el('div', 'fix-block'); fb.appendChild(el('span', 'blk-k fix', 'Fix')); fb.appendChild(codeBlock(entry.fix, true)); c.appendChild(fb); }
    if (entry.steps && entry.steps.length) { var sb = el('div', 'fix-block'); sb.appendChild(el('span', 'blk-k steps', 'Steps')); var ol = el('ol', 'fix-steps'); entry.steps.forEach(function (s) { ol.appendChild(el('li', null, s)); }); sb.appendChild(ol); c.appendChild(sb); }
    if (entry.ref) { var r = el('div', 'ref'); var a = el('a'); a.href = entry.ref; a.target = '_blank'; a.rel = 'noopener'; a.textContent = entry.ref.replace(/^https?:\/\//, ''); r.appendChild(a); c.appendChild(r); }
    if (entry.notes) { var nt = el('div', 'note'); nt.appendChild(el('span', 'note-k', 'Notes')); nt.appendChild(document.createTextNode(' ' + entry.notes)); c.appendChild(nt); }
    usageDetails(c, entry);
    if (entry.tags && entry.tags.length) { var tags = el('div', 'tags'); entry.tags.slice(0, 6).forEach(function (t) { var s = el('span', 'tag', t); s.addEventListener('click', function () { setQuery(t); }); tags.appendChild(s); }); c.appendChild(tags); }
    return c;
  }

  /* ---------- pages (client-side, hash-routed — keeps the site a single static file) ---------- */
  // Add a page here (plus a <main class="page" id="page-<id>"> in index.html) to extend the Pages menu.
  var PAGES = [
    { id: 'home', label: 'Reference', hash: '', color: '#0a84ff' },
    { id: 'learn', label: 'Continued Learning', hash: 'learn', color: '#30d158' },
    { id: 'about', label: 'About', hash: 'about', color: '#64d2ff' }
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
    [].forEach.call(document.querySelectorAll('#pagesPop a, #gearPop a'), function (a) { a.classList.toggle('on', a.getAttribute('data-page') === pg.id); });
  }
  function goPage(id) {
    var pg = pageById(id); closeMenu();
    location.hash = pg.hash ? '#' + pg.hash : '';
    applyRoute();
    if (id === 'home') $('#q').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- page theme (dark moods; saved in localStorage) ---------- */
  var THEMES = [
    { id: 'midnight', label: 'Midnight', sw: 'linear-gradient(135deg,#5e5ce6 0%,#ff6a3d 38%,#ff377f 66%,#2cf2a8 100%)' },
    { id: 'carbon', label: 'Carbon', sw: 'linear-gradient(135deg,#7a8699,#9aa6b8,#5f6f88)' },
    { id: 'aurora', label: 'Aurora', sw: 'linear-gradient(135deg,#00ffaa,#00c8ff,#8c46ff)' },
    { id: 'space', label: 'Space', sw: 'radial-gradient(120% 120% at 70% 20%, #1b2b6b 0%, #0a1030 45%, #04060f 100%)' }
  ];
  function currentTheme() { try { return localStorage.getItem('tci.theme') || 'midnight'; } catch (e) { return 'midnight'; } }
  function applyTheme(id) {
    document.documentElement.setAttribute('data-theme', id);
    if (window.TCISpace) { if (id === 'space') window.TCISpace.start(); else window.TCISpace.stop(); }
  }
  function setTheme(id) { try { localStorage.setItem('tci.theme', id); } catch (e) { } applyTheme(id); paintThemeList(); }
  function paintThemeList() {
    var list = $('#themeList'); if (!list) return; var cur = currentTheme(); list.innerHTML = '';
    THEMES.forEach(function (t) {
      var b = el('button', 'theme-opt' + (t.id === cur ? ' on' : '')); b.type = 'button'; b.setAttribute('data-theme-id', t.id);
      var sw = el('span', 'sw'); sw.style.background = t.sw; b.appendChild(sw);
      b.appendChild(document.createTextNode(t.label));
      var tick = el('span', 'tick'); tick.innerHTML = checkIcon(); b.appendChild(tick);
      b.addEventListener('click', function () { setTheme(t.id); });
      list.appendChild(b);
    });
  }

  /* ---------- gear "bubble" menu + its secondary (settings) panel ---------- */
  function gearPanel(name, back) {
    var pop = $('#gearPop'); if (!pop) return;
    [].forEach.call(pop.querySelectorAll('.gear-panel'), function (p) {
      var show = p.getAttribute('data-panel') === name; p.hidden = !show;
      if (show) { p.classList.toggle('back', !!back); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; }
    });
  }
  function openGear() { gearPanel('main'); $('#gearPop').classList.add('open'); $('#gearBtn').setAttribute('aria-expanded', 'true'); }
  function closeGear() { var p = $('#gearPop'); if (p) p.classList.remove('open'); var b = $('#gearBtn'); if (b) b.setAttribute('aria-expanded', 'false'); }

  /* ---------- boot ---------- */
  function boot() {
    var q = $('#q');
    q.addEventListener('input', function () { query = q.value.trim(); $('#searchBox').classList.toggle('has', !!q.value); render(); });
    $('#clear').addEventListener('click', function () { setQuery(''); q.focus(); });
    $('#homeBtn').addEventListener('click', function () { goPage('home'); goHome(); q.focus(); });
    buildPagesMenu();
    $('#pagesBtn').addEventListener('click', function (e) { e.stopPropagation(); if ($('#pagesPop').hidden) openMenu(); else closeMenu(); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.menu-wrap')) closeMenu(); });
    // gear "bubble" menu
    $('#gearBtn').addEventListener('click', function (e) { e.stopPropagation(); if ($('#gearPop').classList.contains('open')) closeGear(); else openGear(); });
    [].forEach.call(document.querySelectorAll('#gearPop a[data-page]'), function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); closeGear(); goPage(a.getAttribute('data-page')); });
    });
    $('#gearPop').querySelector('[data-sub="settings"]').addEventListener('click', function (e) { e.stopPropagation(); gearPanel('settings'); });
    $('#gearPop').querySelector('[data-back]').addEventListener('click', function (e) { e.stopPropagation(); gearPanel('main', true); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.gear-wrap')) closeGear(); });
    applyTheme(currentTheme()); paintThemeList();
    window.addEventListener('hashchange', applyRoute);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMenu(); closeGear(); }
      if (e.key === '/' && document.activeElement !== q && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
        e.preventDefault(); goPage('home'); q.focus();
      }
      if (e.key === 'Escape' && document.activeElement === q) { setQuery(''); q.blur(); }
    });
    renderChips(); render(); renderTraining(); applyRoute();
    // Deep link: /?q=term runs that search on load (shareable links + the sitelinks search box).
    try { var pq = new URLSearchParams(location.search).get('q'); if (pq) { goPage('home'); setQuery(pq); } } catch (e) { }
  }

  // Data is loaded as a plain <script> (window.TCI_DATA) so the site stays fully static — no fetch, no server, works from file:// too.
  if (window.TCI_DATA && window.TCI_DATA.entries) { DATA = window.TCI_DATA; boot(); }
  else { $('#results').innerHTML = '<div class="empty"><b>Could not load the index.</b>data/snippets.js did not load.</div>'; }
})();
