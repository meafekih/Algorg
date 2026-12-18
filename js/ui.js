/* AlgoStudio V11 — ui.js : الواجهة (المحرر، التنفيذ عبر Worker، الإطارات، الملفات) */
(function () {
'use strict';
const AS = window.AS, L = AS.Lang, P = AS.Parser, E = AS.Engine, F = AS.Flow, I = AS.I18N;
const $ = id => document.getElementById(id), t = (k, ...a) => I.t(k, ...a), LH = 22, PAD = 14;
const S = { syntax: 'en', dark: false, view: 'split', dirty: false, undo: [], sess: 'none', names: [], types: {}, outLines: [], trace: [], autoTimer: null, actLine: 0, errLine: 0 };

/* ===================== أمثلة ===================== */
const SAMPLES = {
  gcd: { syn: 'en', n: 'GCD — PGCD', c: `Algorithm GCD\nVARIABLES\n  a, b, r : INTEGER\nBEGIN\n  PRINT "Enter two positive integers"\n  READ a, b\n  WHILE b ≠ 0 DO\n    r ← a MOD b\n    a ← b\n    b ← r\n  END_WHILE\n  PRINT "GCD =", a\nEND` },
  sum: { syn: 'en', n: 'Sum 1..n', c: `Algorithm Sum\nVARIABLES\n  n, i, total : INTEGER\nBEGIN\n  READ n\n  total ← 0\n  FOR i FROM 1 TO n DO\n    total ← total + i\n  END_FOR\n  PRINT "Sum =", total\nEND` },
  parity: { syn: 'en', n: 'Even / odd / sign', c: `Algorithm Parity\nVARIABLES\n  n : INTEGER\nBEGIN\n  READ n\n  IF n MOD 2 = 0 THEN\n    PRINT n, "is even"\n  ELSE\n    PRINT n, "is odd"\n  END_IF\n  IF n > 0 THEN\n    PRINT "positive"\n  ELSE IF n < 0 THEN\n    PRINT "negative"\n  ELSE\n    PRINT "zero"\n  END_IF\nEND` },
  types: { syn: 'en', n: 'Types, DIV, MOD', c: `Algorithm Types\nVARIABLES\n  n : INTEGER\n  x : REAL\n  c : CHAR\n  s : STRING\n  ok : BOOLEAN\nBEGIN\n  n ← 17\n  x ← n / 4\n  PRINT n DIV 4, n MOD 4, x\n  c ← 'A'\n  s ← "Hello"\n  ok ← (n MOD 2 ≠ 0) AND (x ≥ 4)\n  PRINT s, c, ok\nEND` },
  premier: { syn: 'fr', n: 'Nombre premier', c: `Algorithme Premier\nVar\n  n, d : Entier\n  ok : Booléen\nDébut\n  Lire(n)\n  ok ← VRAI\n  d ← 2\n  Tant que (d * d <= n) ET ok Faire\n    Si n MOD d = 0 Alors\n      ok ← FAUX\n    FinSi\n    d ← d + 1\n  FinTantQue\n  Si ok ET (n > 1) Alors\n    Écrire("Premier")\n  Sinon\n    Écrire("Non premier")\n  FinSi\nFin` },
  fact: { syn: 'fr', n: 'Factorielle (Répéter)', c: `Algorithme Factorielle\nVar\n  n, f, i : Entier\nDébut\n  Lire(n)\n  f ← 1\n  i ← 1\n  Répéter\n    f ← f * i\n    i ← i + 1\n  Jusqu'à i > n\n  Écrire("n! =", f)\nFin` },
  table: { syn: 'fr', n: 'Table (Pour … pas)', c: `Algorithme Table\nVar\n  n, i : Entier\nDébut\n  Lire(n)\n  Pour i de 1 à 10 Faire\n    Écrire(n, " × ", i, " = ", n * i)\n  FinPour\nFin` }
};

/* ===================== تفضيلات ===================== */
const PK = 'algostudio-v11-prefs';
function savePrefs() {
  try { localStorage.setItem(PK, JSON.stringify({ lang: I.lang, syntax: S.syntax, dark: S.dark, view: S.view, font: $('fontSelect').value, size: $('sizeSelect').value,
    ed: $('workspace').style.getPropertyValue('--ed-w'), side: $('workspace').style.getPropertyValue('--side-w') })); } catch (e) { /* ignore */ }
}
function loadPrefs() {
  let p = {}; try { p = JSON.parse(localStorage.getItem(PK) || '{}'); } catch (e) { p = {}; }
  I.lang = p.lang === 'fr' ? 'fr' : 'ar'; S.syntax = p.syntax === 'fr' ? 'fr' : 'en'; S.dark = !!p.dark; S.view = ['text', 'split', 'flow'].includes(p.view) ? p.view : 'split';
  if (p.font) $('fontSelect').value = p.font; if (p.size) $('sizeSelect').value = p.size;
  if (p.ed) $('workspace').style.setProperty('--ed-w', p.ed); if (p.side) $('workspace').style.setProperty('--side-w', p.side);
}

/* ===================== حالة عامة ===================== */
const setStatus = (k, ...a) => { $('status').textContent = typeof k === 'string' && I.D[I.lang][k] !== undefined ? t(k, ...a) : (k || ''); };
const errText = e => I.err(e);
const src = () => $('source').value;
const flowVisible = () => S.view !== 'text';

function applyI18n() {
  document.documentElement.lang = I.lang; document.documentElement.dir = I.lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(e => { e.title = t(e.dataset.i18nTitle); e.setAttribute('aria-label', e.title); });
  const ss = $('sampleSelect'); ss.textContent = '';
  const o0 = document.createElement('option'); o0.value = ''; o0.textContent = t('loadSample') + '…'; ss.appendChild(o0);
  Object.keys(SAMPLES).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = `${SAMPLES[k].n} (${SAMPLES[k].syn.toUpperCase()})`; ss.appendChild(o); });
  const h = $('helpBody'); h.textContent = '';
  t('help').forEach(([a, b]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; h.append(dt, dd); });
  document.querySelectorAll('#synSeg button').forEach(b => b.classList.toggle('on', b.dataset.syn === S.syntax));
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
  document.body.classList.toggle('dark', S.dark);
  refreshProjects(); F.renderPalette(); renderVars(); renderTrace(); setBadge();
}

/* ===================== المحرر ===================== */
const KWS = new Set('ALGORITHM ALGORITHME ALGO VAR VARS VARIABLE VARIABLES BEGIN DEBUT END FIN IF SI THEN ALORS ELSE SINON ELSEIF SINONSI ENDIF FINSI WHILE TANT QUE ENDWHILE FINTANTQUE FOR POUR FROM DE TO STEP PAS DO FAIRE ENDFOR FINPOUR REPEAT REPETER UNTIL READ LIRE PRINT WRITE DISPLAY AFFICHER ECRIRE AND OR NOT ET OU NON MOD DIV TRUE FALSE VRAI FAUX'.split(' '));
const HL = /(\/\/.*$)|(Jusqu['’][aà])|("[^"]*"?|'[^']*'?)|([\p{L}\p{M}_][\p{L}\p{M}\p{N}_]*)|(\d+(?:\.\d+)?)|(←|<-|≠|≤|≥|<=|>=|<>|!=|:=)/giu;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function hlTok(m) {
  const e = esc(m[0]);
  if (m[1]) return `<span class="syn-com">${e}</span>`;
  if (m[2]) return `<span class="syn-kw">${e}</span>`;
  if (m[3]) return `<span class="syn-str">${e}</span>`;
  if (m[5]) return `<span class="syn-num">${e}</span>`;
  if (m[6]) return `<span class="syn-op">${e}</span>`;
  if (m[4]) {
    if (m[0] === 'à' || m[0] === 'À') return `<span class="syn-kw">${e}</span>`;
    if (KWS.has(L.fold(m[0]).toUpperCase().replace(/_/g, ''))) return `<span class="syn-kw">${e}</span>`;
    if (L.typeOf(m[0])) return `<span class="syn-type">${e}</span>`;
  }
  return e;
}
function highlight(text) {
  return text.split('\n').map(line => {
    let out = '', last = 0, m; HL.lastIndex = 0;
    while ((m = HL.exec(line))) { out += esc(line.slice(last, m.index)) + hlTok(m); last = HL.lastIndex; }
    return out + esc(line.slice(last));
  }).join('\n') + '\n';
}
function syncEditor() {
  const v = src(); $('highlight').innerHTML = highlight(v);
  const n = v.split('\n').length; $('lineNums').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  syncScroll(); placeBars();
}
function syncScroll() { const s = $('source'); $('highlight').scrollTop = s.scrollTop; $('highlight').scrollLeft = s.scrollLeft; $('lineNums').scrollTop = s.scrollTop; placeBars(); }
function placeBars() {
  const s = $('source');
  [['errBar', S.errLine], ['actBar', S.actLine]].forEach(([id, ln]) => {
    const b = $(id); if (!ln) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden'); b.style.top = (PAD + (ln - 1) * LH - s.scrollTop) + 'px';
  });
}
function setSrc(text) { $('source').value = text; S.dirty = true; syncEditor(); setStatus('unsaved'); clearErr(); if (flowVisible()) F.render(); }
function insertSym(ch) {
  const a = document.activeElement, el = a && a.dataset && a.dataset.sym ? a : S.lastField;
  if (!el) return; el.focus();
  const s = el.selectionStart, e = el.selectionEnd; el.setRangeText(ch, s, e, 'end'); el.dispatchEvent(new Event('input', { bubbles: true }));
}
function indentFormat(text) {
  let ind = 0; const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const { code, comment } = P.splitComment(raw);
    if (!code) { out.push(comment ? '  '.repeat(ind) + comment : ''); continue; }
    const c = P.classify(code), k = c.k;
    if (['end', 'begin', 'elseif', 'else', 'endif', 'endwhile', 'endfor', 'until'].includes(k)) ind = Math.max(0, ind - 1);
    out.push('  '.repeat(ind) + code + (comment ? '  ' + comment : ''));
    if ((k === 'var' && !c.rest) || ['begin', 'if', 'elseif', 'else', 'while', 'for', 'repeat'].includes(k)) ind++;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
function onEnter(e) {
  const ta = e.target, pos = ta.selectionStart, before = ta.value.slice(0, pos), ls = before.lastIndexOf('\n') + 1, line = before.slice(ls);
  const ind = (line.match(/^\s*/) || [''])[0], c = P.classify(P.splitComment(line).code);
  const open = (c.k === 'var' && !c.rest) || ['begin', 'if', 'elseif', 'else', 'while', 'for', 'repeat'].includes(c.k);
  e.preventDefault(); ta.setRangeText('\n' + ind + (open ? '  ' : ''), pos, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true }));
}

/* ===================== تراجع ===================== */
function snapshot() { return { src: src(), syn: S.syntax, flow: F.getState() }; }
function undoPush() { S.undo.push(snapshot()); if (S.undo.length > 80) S.undo.shift(); }
function undo() {
  const s = S.undo.pop(); if (!s) { setStatus('nothingUndo'); return; }
  S.syntax = s.syn; F.setState(s.flow); $('source').value = s.src; S.dirty = true; syncEditor(); applyI18n(); if (flowVisible()) F.render(); setStatus('undone');
}

/* ===================== التنفيذ: Worker مع احتياط داخل الصفحة ===================== */
let portP = null;
function getPort() {
  if (portP) return portP;
  portP = new Promise(res => {
    let done = false;
    const local = () => {
      if (done) return; done = true;
      const sess = E.createSession(m => setTimeout(() => onMsg(m), 0));
      res({ post: m => setTimeout(() => sess.handle(m), 0) });
    };
    try {
      const w = new Worker('js/worker.js'), timer = setTimeout(() => { if (!done) { w.terminate(); local(); } }, 1200);
      w.onmessage = e => {
        if (e.data.type === 'hello' && !done) { done = true; clearTimeout(timer); res({ post: m => w.postMessage(m) }); }
        else if (done) onMsg(e.data);
      };
      w.onerror = () => { if (!done) { clearTimeout(timer); w.terminate(); local(); } };
    } catch (e) { local(); }
  });
  return portP;
}
const send = m => getPort().then(p => p.post(m));

function setBadge() {
  const map = { none: 'ready', ready: 'ready', running: 'running', waiting: 'waiting', done: 'done', stopped: 'stopped', error: 'ready' };
  $('stateBadge').textContent = t(map[S.sess] || 'ready');
  const live = S.sess === 'running' || S.sess === 'waiting';
  $('stopBtn').disabled = !live && !S.autoTimer;
}
function clearErr() { S.errLine = 0; $('errBox').classList.add('hidden'); placeBars(); }
function showErr(e) {
  const m = errText(e); $('errBox').textContent = m; $('errBox').classList.remove('hidden'); setStatus(m);
  S.errLine = e.line || 0; placeBars();
  if (e.line) { const ta = $('source'), top = (e.line - 1) * LH; if (top < ta.scrollTop || top > ta.scrollTop + ta.clientHeight - 60) ta.scrollTop = Math.max(0, top - 80); syncScroll(); }
}
function resetRunUI() {
  stopAuto(); S.sess = 'none'; S.outLines = []; S.trace = []; S.names = []; S.types = {}; S.actLine = 0;
  $('outBox').textContent = ''; $('condBox').classList.add('hidden'); $('readBox').classList.add('hidden'); clearErr();
  renderVars([]); renderTrace(); F.setActive(null); placeBars(); setBadge();
}
function fv(v) { return v === null ? '—' : E.fmt(v); }
function renderVars(list) {
  if (list) S.vars = list; const box = $('varsBox'); box.textContent = '';
  if (!S.vars || !S.vars.length) { const d = document.createElement('div'); d.className = 'empty'; d.textContent = t('noVars'); box.appendChild(d); return; }
  S.vars.forEach(v => {
    const d = document.createElement('div'); d.className = 'var' + (v.changed ? ' chg' : '');
    const a = document.createElement('b'), ty = document.createElement('span'), c = document.createElement('code');
    a.textContent = v.name; ty.className = 'ty'; ty.textContent = t('types')[v.type]; c.textContent = v.type === 'STRING' || v.type === 'CHAR' ? (v.value === null ? '—' : JSON.stringify(v.value)) : fv(v.value);
    d.append(a, ty, c); box.appendChild(d);
  });
}
function renderTrace() {
  const tb = $('traceTable'); tb.textContent = '';
  if (!S.trace.length) { const r = tb.insertRow(); const c = r.insertCell(); c.textContent = t('traceEmpty'); return; }
  const h = tb.insertRow(); [t('stepCol'), t('lineCol'), ...S.names].forEach(x => { const th = document.createElement('th'); th.textContent = x; h.appendChild(th); });
  S.trace.slice(-300).forEach(row => { const r = tb.insertRow(); [row.n, row.line, ...row.vals.map(fv)].forEach(x => { r.insertCell().textContent = x; }); });
}
function onMsg(m) {
  switch (m.type) {
    case 'ready': if (S.sess !== 'running') S.sess = 'ready'; S.names = m.names; renderVars(m.vars); setBadge(); break;
    case 'state': {
      if (m.out.length) { S.outLines.push(...m.out); if (S.outLines.length > 5000) S.outLines.splice(0, 1000); $('outBox').textContent = S.outLines.join('\n'); $('outBox').scrollTop = 1e9; }
      renderVars(m.vars); if (m.trace.length) { S.trace.push(...m.trace); if (S.trace.length > 2000) S.trace.splice(0, 500); if (!$('tabTrace').classList.contains('hidden')) renderTrace(); }
      if (m.step) {
        S.actLine = m.step.line; placeBars(); F.setActive(m.step.id);
        const cb = $('condBox'); if (m.step.cond) { cb.classList.remove('hidden', 't', 'f'); cb.classList.add(m.step.cond.v ? 't' : 'f'); $('condText').textContent = `${m.step.cond.t}  →  ${m.step.cond.v ? 'TRUE' : 'FALSE'}`; } else cb.classList.add('hidden');
        const ta = $('source'), top = (m.step.line - 1) * LH; if (top < ta.scrollTop || top > ta.scrollTop + ta.clientHeight - 40) { ta.scrollTop = Math.max(0, top - 100); syncScroll(); }
      }
      if (m.input) {
        S.sess = 'waiting'; $('readBox').classList.remove('hidden'); $('readLabel').textContent = `${m.input.name} : ${t('types')[m.input.type]} — ${t('readHint')}`;
        $('readErr').textContent = ''; $('readInput').value = ''; $('readInput').focus(); setStatus('waiting');
      } else if (S.sess === 'waiting') S.sess = 'running';
      setBadge(); break;
    }
    case 'inputError': $('readErr').textContent = t(m.code); $('readInput').select(); break;
    case 'done': S.sess = 'done'; stopAuto(); $('readBox').classList.add('hidden'); setStatus('done'); setBadge(); break;
    case 'stopped': S.sess = 'stopped'; stopAuto(); $('readBox').classList.add('hidden'); setStatus('stopped'); setBadge(); break;
    case 'error': S.sess = 'error'; stopAuto(); $('readBox').classList.add('hidden'); showErr(m); setBadge(); break;
  }
}
function begin(mode) {
  resetRunUI(); E.boolFr = S.syntax === 'fr'; S.sess = 'running'; setBadge();
  send({ cmd: 'start', src: src(), boolFr: S.syntax === 'fr' }); send({ cmd: mode });
}
function run() {
  if (S.sess === 'ready' || S.sess === 'running') { S.sess = 'running'; send({ cmd: 'run' }); setBadge(); } else if (S.sess === 'waiting') send({ cmd: 'run' }); else begin('run');
}
function step() {
  if (['none', 'done', 'error', 'stopped'].includes(S.sess)) begin('step'); else if (S.sess !== 'waiting') send({ cmd: 'step' });
}
function stopAuto() { if (S.autoTimer) { clearInterval(S.autoTimer); S.autoTimer = null; $('autoBtn').classList.remove('pri'); } }
function auto() {
  if (S.autoTimer) { stopAuto(); setBadge(); return; }
  $('autoBtn').classList.add('pri');
  S.autoTimer = setInterval(() => { if (['done', 'error', 'stopped'].includes(S.sess)) stopAuto(); else if (S.sess !== 'waiting') step(); }, +$('speedSelect').value);
  step(); setBadge();
}
function stop() { stopAuto(); send({ cmd: 'stop' }); }
function submitRead() { send({ cmd: 'input', value: $('readInput').value }); }

/* ===================== ملفات ومشاريع ===================== */
const PROJ = 'algostudio-v11-projects';
function payload() { return { app: 'AlgoStudio', version: 11, name: $('projectName').value, syntax: S.syntax, source: src(), flow: F.getState() }; }
function loadPayload(p) {
  if (!p || typeof p.source !== 'string') throw new Error('bad');
  $('projectName').value = p.name || t('untitled'); S.syntax = p.syntax === 'fr' || p.syntax === 'en' ? p.syntax : L.detect(p.source);
  F.setState(p.version >= 11 ? p.flow : null); $('source').value = p.source; S.undo = []; S.dirty = false; resetRunUI(); syncEditor(); applyI18n(); F.needFit(); if (flowVisible()) F.render(); F.closeBars();
}
function download() {
  const name = ($('projectName').value || 'algo').trim() || 'algo', blob = new Blob([JSON.stringify(payload(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.algo'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function saveLocal() {
  try { const all = JSON.parse(localStorage.getItem(PROJ) || '{}'), n = ($('projectName').value || t('untitled')).trim(); all[n] = payload(); localStorage.setItem(PROJ, JSON.stringify(all)); S.dirty = false; refreshProjects(n); setStatus('saved'); }
  catch (e) { setStatus('saveFail'); }
}
function refreshProjects(sel) {
  const s = $('projectsSelect'); s.textContent = ''; const o0 = document.createElement('option'); o0.value = ''; o0.textContent = t('projects') + '…'; s.appendChild(o0);
  let all = {}; try { all = JSON.parse(localStorage.getItem(PROJ) || '{}'); } catch (e) { all = {}; }
  Object.keys(all).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = k; s.appendChild(o); }); if (sel) s.value = sel;
}
function newProject() {
  if (S.dirty && !confirm(t('confirmNew'))) return;
  loadPayload({ name: t('untitled'), syntax: S.syntax, source: L.convert(SAMPLES.sum.c, S.syntax) });
}
function openFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const txt = String(rd.result); let p;
      if (/\.algo$/i.test(file.name)) { p = JSON.parse(txt); if (p.version < 11) p = { name: p.name, source: p.source, version: 10 }; } else p = { name: file.name.replace(/\.[^.]+$/, ''), source: txt };
      loadPayload(p); setStatus('opened');
    } catch (e) { setStatus('openFail'); }
  };
  rd.readAsText(file);
}

/* ===================== الإطارات: عرض + فواصل قابلة للسحب ===================== */
function setView(v) {
  S.view = v; $('workspace').dataset.view = v;
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  if (v !== 'text') { F.needFit(); F.render(); } savePrefs();
}
function initSplitters() {
  document.querySelectorAll('.splitter').forEach(sp => sp.addEventListener('pointerdown', e => {
    e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add('on');
    const ws = $('workspace'), rtl = I.lang === 'ar', which = sp.dataset.split;
    const mv = ev => {
      const r = ws.getBoundingClientRect();
      if (which === 'editor') { const w = rtl ? r.right - ev.clientX : ev.clientX - r.left; ws.style.setProperty('--ed-w', Math.max(260, Math.min(r.width - 520, w - 8)) + 'px'); }
      else { const w = rtl ? ev.clientX - r.left : r.right - ev.clientX; ws.style.setProperty('--side-w', Math.max(260, Math.min(r.width * 0.5, w - 8)) + 'px'); }
    };
    const up = () => { sp.classList.remove('on'); sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); savePrefs(); if (flowVisible()) F.fit(); };
    sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up);
  }));
}

/* ===================== ربط الأحداث ===================== */
function setSyntax(s) { S.syntax = s; document.querySelectorAll('#synSeg button').forEach(b => b.classList.toggle('on', b.dataset.syn === s)); F.renderPalette(); if (flowVisible()) F.render(); savePrefs(); }
function bind() {
  const ta = $('source');
  ta.addEventListener('input', () => { S.dirty = true; syncEditor(); setStatus('unsaved'); clearErr(); clearTimeout(S.ft); S.ft = setTimeout(() => { if (flowVisible()) F.render(); }, 250); });
  ta.addEventListener('beforeinput', () => { const now = Date.now(); if (now - (S.lastTyped || 0) > 900) undoPush(); S.lastTyped = now; });
  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
    else if (e.key === 'Enter' && !e.ctrlKey && !e.shiftKey) onEnter(e);
  });
  document.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.sym) S.lastField = e.target; });
  document.addEventListener('mousedown', e => { if (e.target.closest('[data-sym]') && e.target.tagName === 'BUTTON') e.preventDefault(); });
  document.addEventListener('click', e => { const b = e.target.closest('button[data-sym]'); if (b) insertSym(b.dataset.sym); });

  $('newBtn').onclick = newProject; $('openBtn').onclick = () => $('fileInput').click(); $('saveBtn').onclick = saveLocal; $('downloadBtn').onclick = download; $('undoBtn').onclick = undo;
  $('fileInput').onchange = e => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; };
  $('projectsSelect').onchange = e => { const k = e.target.value; if (!k) return; try { loadPayload(JSON.parse(localStorage.getItem(PROJ) || '{}')[k]); } catch (er) { setStatus('openFail'); } };
  document.querySelectorAll('#viewSeg button').forEach(b => b.onclick = () => setView(b.dataset.view));
  document.querySelectorAll('#synSeg button').forEach(b => b.onclick = () => setSyntax(b.dataset.syn));
  $('convertBtn').onclick = () => { try { undoPush(); setSrc(L.convert(src(), S.syntax)); setStatus('converted'); } catch (e) { setStatus('openFail'); } };
  $('formatBtn').onclick = () => { undoPush(); setSrc(indentFormat(src())); setStatus('formatted'); };
  $('sampleSelect').onchange = e => { const s = SAMPLES[e.target.value]; if (!s) return; undoPush(); S.syntax = s.syn; F.setState(null); F.needFit(); applyI18n(); setSrc(s.c); $('projectName').value = s.n; setStatus('sampleLoaded'); e.target.value = ''; };
  $('helpBtn').onclick = () => $('helpModal').classList.remove('hidden'); $('helpClose').onclick = () => $('helpModal').classList.add('hidden');
  $('helpModal').onclick = e => { if (e.target.id === 'helpModal') e.target.classList.add('hidden'); };
  $('printBtn').onclick = () => window.print();
  $('langBtn').onclick = () => { I.lang = I.lang === 'ar' ? 'fr' : 'ar'; applyI18n(); if (flowVisible()) F.render(); savePrefs(); };
  $('themeBtn').onclick = () => { S.dark = !S.dark; document.body.classList.toggle('dark', S.dark); if (flowVisible()) F.render(); savePrefs(); };
  $('fontSelect').onchange = () => { applyFont(); savePrefs(); }; $('sizeSelect').onchange = () => { applyFont(); savePrefs(); };

  $('addBlockBtn').onclick = () => F.openAddBar(); $('layoutBtn').onclick = () => { undoPush(); F.resetLayout(); S.dirty = true; setStatus('layoutReset'); };
  $('showHiddenBtn').onclick = () => { F.toggleHidden(); $('showHiddenBtn').classList.toggle('pri'); };
  $('pngBtn').onclick = () => F.exportPng($('projectName').value || 'flowchart'); $('svgBtn').onclick = () => F.exportSvg($('projectName').value || 'flowchart');

  $('runBtn').onclick = run; $('stepBtn').onclick = step; $('autoBtn').onclick = auto; $('stopBtn').onclick = stop; $('resetBtn').onclick = () => { stop(); resetRunUI(); };
  $('readOk').onclick = submitRead; $('readInput').addEventListener('keydown', e => { if (e.key === 'Enter') submitRead(); });
  $('readCancel').onclick = stop;
  document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === b));
    $('tabOut').classList.toggle('hidden', b.dataset.tab !== 'out'); $('tabTrace').classList.toggle('hidden', b.dataset.tab !== 'trace'); if (b.dataset.tab === 'trace') renderTrace();
  });
  window.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); run(); }
    else if (e.key === 'F8') { e.preventDefault(); step(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveLocal(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); }
    else if ((e.key === 'Delete') && !typing) { if (F.deleteSelected()) e.preventDefault(); }
  });
  window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('resize', () => { if (flowVisible()) F.fit(); });
}
function applyFont() {
  const f = $('fontSelect').value, r = document.documentElement.style;
  r.setProperty('--mono', f === 'ui' ? '"Segoe UI",Tahoma,sans-serif' : f === 'serif' ? 'Georgia,serif' : 'Consolas,"Cascadia Mono","Courier New",monospace');
  r.setProperty('--fs', $('sizeSelect').value);
}

/* ===================== التشغيل الأول ===================== */
const App = { src, setSrc, undoPush, status: setStatus, syntax: () => S.syntax, t, dark: () => S.dark, mark: () => { S.dirty = true; setStatus('unsaved'); }, errText };
loadPrefs(); applyFont(); F.init(App); bind(); initSplitters();
$('workspace').dataset.view = S.view;
$('projectName').value = t('untitled');
$('source').value = L.convert(SAMPLES.sum.c, S.syntax); S.dirty = false;
applyI18n(); syncEditor(); setStatus('ready');
if (flowVisible()) requestAnimationFrame(() => { F.needFit(); F.render(); });
getPort();
window.AlgoStudio = { S, F, send };
})();
