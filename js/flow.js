/* AlgoStudio V11 — flow.js : المخطط الانسيابي (ترتيب شجري، توجيه أسهم متعامد، تحكم كامل بالعقد والأسهم) */
(function (G) {
'use strict';
const AS = G.AS, L = AS.Lang, P = AS.Parser, F = AS.Flow = {};
const SEP = '\u241F', NS = 'http://www.w3.org/2000/svg', GAPY = 40, GAPX = 60, STUB = 20;
const st = F.state = { pos: {}, ov: {}, custom: [], showHidden: false };
F.getState = () => JSON.parse(JSON.stringify({ pos: st.pos, ov: st.ov, custom: st.custom }));
F.setState = s => { s = s || {}; st.pos = s.pos || {}; st.ov = s.ov || {}; st.custom = s.custom || []; };

/* ===================== 1) بناء الرسم وتخطيطه شجرياً ===================== */
F.build = function (prog, syn) {
  const K = L.KW[syn] || L.KW.en, nodes = [], edges = [], byId = {};
  const add = n => { nodes.push(n); byId[n.id] = n; return n; };
  const dm = (kind, label) => {
    const c = label.length;
    if (kind === 'terminal') return { w: 150, h: 44 };
    if (kind === 'decision') return { w: Math.round(Math.max(190, Math.min(400, c * 7.4 + 80))), h: 74 };
    if (kind === 'io') return { w: Math.round(Math.max(150, Math.min(360, c * 7.2 + 56))), h: 48 };
    return { w: Math.round(Math.max(130, Math.min(360, c * 7.2 + 36))), h: 46 };
  };
  const kindOf = n => n.k === 'read' || n.k === 'print' ? 'io' : 'process';
  const mk = (id, kind, editKind, label, ast, cx, y, extra) => {
    const d = dm(kind, label);
    return add(Object.assign({ id, kind, editKind, label, ast, w: d.w, h: d.h, x: Math.round(cx - d.w / 2), y }, extra || {}));
  };
  const edge = (from, to, label, o) => edges.push(Object.assign({ from, to, label: label || '', fs: 'bottom', ts: 'top' }, o || {}));
  const conn = (inc, to) => inc.forEach(e => edge(e.id, to, e.label, { fs: e.fs || 'bottom', ts: 'top', lane: e.lane }));
  const wDec = t => dm('decision', t).w;

  const mS = s => {
    if (s.k === 'if') {
      const w = s.branches.map(b => Math.max(wDec(b.text), mSeq(b.body))), has = s.elseBody && s.elseBody.length;
      if (has) w.push(Math.max(mSeq(s.elseBody), 150));
      return w.reduce((a, b) => a + b, 0) + GAPX * (w.length - 1) + (has ? 0 : 70);
    }
    if (s.k === 'while' || s.k === 'for') return Math.max(wDec(s.text), mSeq(s.body)) + 90;
    if (s.k === 'repeat') return Math.max(wDec(s.untilText), mSeq(s.body)) + 90;
    return dm(kindOf(s), s.text).w;
  };
  const mSeq = l => l.reduce((m, s) => Math.max(m, mS(s)), 0);

  function seq(list, cx, y, inc) {
    for (const s of list) { const r = stmt(s, cx, y, inc); y = r.y; inc = r.exits; }
    return { y, exits: inc };
  }
  function stmt(s, cx, y, inc) {
    switch (s.k) {
      case 'if': {
        const cols = s.branches.map(b => ({ b, w: Math.max(wDec(b.text), mSeq(b.body)) }));
        const hasElse = s.elseBody && s.elseBody.length;
        if (hasElse) cols.push({ els: true, w: Math.max(mSeq(s.elseBody), 150) });
        const S = cols.reduce((a, c) => a + c.w, 0) + GAPX * (cols.length - 1);
        let x = cx - S / 2; cols.forEach(c => { c.cx = x + c.w / 2; x += c.w + GAPX; });
        let prev = null, bottom = y; const exits = [];
        s.branches.forEach((b, i) => {
          const c = cols[i], d = mk(b.id, 'decision', i ? 'elseif' : 'if', b.text, b, c.cx, y, { parent: s });
          if (i === 0) conn(inc, d.id); else edge(prev.id, d.id, 'FALSE', { fs: 'right', ts: 'left' });
          prev = d;
          if (b.body.length) {
            const r = seq(b.body, c.cx, y + d.h + GAPY, [{ id: d.id, label: 'TRUE' }]);
            bottom = Math.max(bottom, r.y - GAPY); exits.push(...r.exits);
          } else { exits.push({ id: d.id, label: 'TRUE' }); bottom = Math.max(bottom, y + d.h); }
        });
        if (hasElse) {
          const c = cols[cols.length - 1];
          const r = seq(s.elseBody, c.cx, y + prev.h + GAPY, [{ id: prev.id, label: 'FALSE', fs: 'right' }]);
          bottom = Math.max(bottom, r.y - GAPY); exits.push(...r.exits);
        } else exits.push({ id: prev.id, label: 'FALSE', fs: 'right', lane: Math.round(cx + S / 2 + 30) });
        return { y: bottom + GAPY, exits };
      }
      case 'while': case 'for': {
        const d = mk(s.id, 'decision', s.k, s.text, s, cx, y), Wd = Math.max(d.w, mSeq(s.body)) + 90;
        const ll = Math.round(cx - Wd / 2 + 14), rl = Math.round(cx + Wd / 2 - 14);
        conn(inc, d.id);
        let bottom = y + d.h;
        if (s.body.length) {
          const r = seq(s.body, cx, y + d.h + GAPY, [{ id: d.id, label: 'TRUE' }]);
          bottom = r.y - GAPY;
          r.exits.forEach(e => edge(e.id, d.id, e.label,
            e.fs === 'right' ? { fs: 'right', ts: 'top', lane: e.lane, kind: 'loop' } : { fs: e.fs || 'bottom', ts: 'left', lane: ll, kind: 'loop' }));
        }
        return { y: bottom + GAPY, exits: [{ id: d.id, label: 'FALSE', fs: 'right', lane: rl }] };
      }
      case 'repeat': {
        const Wd = Math.max(wDec(s.untilText), mSeq(s.body)) + 90, ll = Math.round(cx - Wd / 2 + 14);
        let r = { y, exits: inc }, first = null;
        if (s.body.length) { const n0 = nodes.length; r = seq(s.body, cx, y, inc); first = nodes[n0].id; }
        const u = mk(s.untilId, 'decision', 'until', s.untilText, s, cx, r.y);
        conn(r.exits, u.id);
        if (first) edge(u.id, first, 'FALSE', { fs: 'left', ts: 'left', lane: ll, kind: 'loop' });
        return { y: u.y + u.h + GAPY, exits: [{ id: u.id, label: 'TRUE' }] };
      }
      default: {
        const nd = mk(s.id, kindOf(s), s.k, s.text, s, cx, y);
        conn(inc, nd.id);
        return { y: y + nd.h + GAPY, exits: [{ id: nd.id }] };
      }
    }
  }
  const total = Math.max(mSeq(prog.body), 240), cx = Math.round(total / 2 + 40);
  mk('start', 'terminal', 'start', K.begin, null, cx, 24);
  const r = seq(prog.body, cx, 24 + 44 + GAPY, [{ id: 'start' }]);
  mk('end', 'terminal', 'end', K.end, null, cx, r.y);
  conn(r.exits, 'end');
  const occ = {}, pkOf = {};
  nodes.forEach(n => { const b = `${n.editKind}:${n.label}`; occ[b] = (occ[b] || 0) + 1; n.pk = `${b}#${occ[b]}`; n.ax = n.x; n.ay = n.y; pkOf[n.id] = n.pk; });
  const seen = {};
  edges.forEach(e => { let id = `${pkOf[e.from]}${SEP}${pkOf[e.to]}${SEP}${e.label}`; seen[id] = (seen[id] || 0) + 1; if (seen[id] > 1) id += SEP + seen[id]; e.id = id; });
  return { nodes, edges, byId, pkOf };
};

/* ===================== 2) توجيه الأسهم المتعامد ===================== */
const DIR = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
const portPt = (r, s) => s === 'top' ? { x: r.x + r.w / 2, y: r.y } : s === 'bottom' ? { x: r.x + r.w / 2, y: r.y + r.h }
  : s === 'left' ? { x: r.x, y: r.y + r.h / 2 } : { x: r.x + r.w, y: r.y + r.h / 2 };
F.route = function (p1, s1, p2, s2, lane) {
  const v1 = s1 === 'top' || s1 === 'bottom', v2 = s2 === 'top' || s2 === 'bottom', d1 = DIR[s1], d2 = DIR[s2];
  const a = { x: p1.x + d1[0] * 14, y: p1.y + d1[1] * 14 }, b = { x: p2.x + d2[0] * 26, y: p2.y + d2[1] * 26 };
  const has = lane != null; let pts, axis = null, handle = null;
  if (v1 && v2) {
    if (s1 !== s2 && ((s1 === 'bottom' && b.y >= a.y) || (s1 === 'top' && b.y <= a.y))) {
      const my = has ? lane : (a.y + b.y) / 2; pts = [p1, { x: p1.x, y: my }, { x: p2.x, y: my }, p2]; axis = 'y'; handle = { x: (p1.x + p2.x) / 2, y: my };
    } else {
      const lx = has ? lane : Math.max(p1.x, p2.x) + 110; pts = [p1, a, { x: lx, y: a.y }, { x: lx, y: b.y }, b, p2]; axis = 'x'; handle = { x: lx, y: (a.y + b.y) / 2 };
    }
  } else if (v1 && !v2) {
    const ok = (s1 === 'bottom' ? p2.y > p1.y + 4 : p2.y < p1.y - 4) && (s2 === 'left' ? p1.x < p2.x - 4 : p1.x > p2.x + 4);
    if (ok) pts = [p1, { x: p1.x, y: p2.y }, p2];
    else { const lx = has ? lane : (s2 === 'left' ? Math.min(p1.x, p2.x) - 110 : Math.max(p1.x, p2.x) + 110);
      pts = [p1, a, { x: lx, y: a.y }, { x: lx, y: p2.y }, p2]; axis = 'x'; handle = { x: lx, y: (a.y + p2.y) / 2 }; }
  } else if (!v1 && v2) {
    const ok = (s1 === 'left' ? p2.x < p1.x - 4 : p2.x > p1.x + 4) && (s2 === 'top' ? p2.y > p1.y + 4 : p2.y < p1.y - 4);
    if (ok) pts = [p1, { x: p2.x, y: p1.y }, p2];
    else { const lx = has ? lane : (s1 === 'left' ? Math.min(p1.x, p2.x) - 110 : Math.max(p1.x, p2.x) + 110);
      pts = [p1, { x: lx, y: p1.y }, { x: lx, y: b.y }, b, p2]; axis = 'x'; handle = { x: lx, y: (p1.y + b.y) / 2 }; }
  } else {
    if (s1 !== s2 && ((s1 === 'right' && p2.x > p1.x + STUB * 2) || (s1 === 'left' && p2.x < p1.x - STUB * 2))) {
      const mx = has ? lane : (p1.x + p2.x) / 2; pts = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2]; axis = 'x'; handle = { x: mx, y: (p1.y + p2.y) / 2 };
    } else {
      const lx = has ? lane : (s1 === 'left' ? Math.min(p1.x, p2.x) - 110 : Math.max(p1.x, p2.x) + 110);
      pts = [p1, { x: lx, y: p1.y }, { x: lx, y: p2.y }, p2]; axis = 'x'; handle = { x: lx, y: (p1.y + p2.y) / 2 };
    }
  }
  const out = pts.filter((p, i) => i === 0 || Math.abs(p.x - pts[i - 1].x) > 0.1 || Math.abs(p.y - pts[i - 1].y) > 0.1);
  return { pts: out, axis, handle };
};
function pathD(pts, r) {
  r = r || 8;
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y), k = Math.min(r, la / 2, lb / 2);
    d += ` L${p.x + (a.x - p.x) / la * k},${p.y + (a.y - p.y) / la * k} Q${p.x},${p.y} ${p.x + (b.x - p.x) / lb * k},${p.y + (b.y - p.y) / lb * k}`;
  }
  const e = pts[pts.length - 1]; return d + ` L${e.x},${e.y}`;
}
function headPts(tip, from) {
  const dx = tip.x - from.x, dy = tip.y - from.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  const bx = tip.x - ux * 10, by = tip.y - uy * 10;
  return `${tip.x},${tip.y} ${bx - uy * 5},${by + ux * 5} ${bx + uy * 5},${by - ux * 5}`;
}

/* ===================== 3) الحالة والرسم ===================== */
let App = null, svg, world, gE, gN, gO, vp, msgEl, styleEl;
let view = { x: 20, y: 20, k: 1 }, sel = null, drag = null, res = [], needFit = true, activeId = null, ghost = null, lastTap = 0;
const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const $ = id => document.getElementById(id);
const snap10 = v => Math.round(v / 10) * 10;

const PAL = {
  light: { bg: '#fbfcfe', tx: '#0f172a', mu: '#64748b', edge: '#64748b', t: '#16a34a', f: '#dc2626', loop: '#7c3aed', proc: ['#e6f0fa', '#2563eb'], io: ['#e0f5ee', '#0d9488'], dec: ['#fdf1d6', '#d97706'], start: ['#dcf3e2', '#16a34a'], end: ['#fbe0e3', '#e11d48'], act: '#f59e0b', sel: '#7c3aed' },
  dark: { bg: '#0d1528', tx: '#e6edf7', mu: '#93a4c3', edge: '#8aa0c4', t: '#4ade80', f: '#f87171', loop: '#a78bfa', proc: ['#14304f', '#60a5fa'], io: ['#0f3a38', '#2dd4bf'], dec: ['#4a3512', '#fbbf24'], start: ['#12361f', '#4ade80'], end: ['#4a1822', '#fb7185'], act: '#fbbf24', sel: '#c4b5fd' }
};
const pal = () => App && App.dark() ? PAL.dark : PAL.light;
function css() {
  const p = pal();
  return `.node .shape{stroke-width:2}.n-proc .shape{fill:${p.proc[0]};stroke:${p.proc[1]}}.n-io .shape{fill:${p.io[0]};stroke:${p.io[1]}}
.n-dec .shape{fill:${p.dec[0]};stroke:${p.dec[1]}}.n-start .shape{fill:${p.start[0]};stroke:${p.start[1]}}.n-end .shape{fill:${p.end[0]};stroke:${p.end[1]}}
.node{cursor:grab}.lbl{fill:${p.tx};font:600 12.5px Consolas,"Cascadia Mono",monospace;pointer-events:none;text-anchor:middle;dominant-baseline:central}
.node.active .shape{stroke:${p.act};stroke-width:4}.node.sel .shape{stroke:${p.sel};stroke-width:3.5}
.port{fill:${p.bg};stroke:${p.mu};stroke-width:1.5;opacity:0;cursor:crosshair}.node:hover .port,.node.sel .port,.dragging .port{opacity:1}.port.hot{fill:${p.sel};stroke:${p.sel};r:7}
.grip{cursor:grab;opacity:0}.node:hover .grip,.node.sel .grip{opacity:.9}.grip circle{fill:${p.bg};stroke:${p.mu}}.grip path{stroke:${p.mu};fill:none;stroke-width:1.6}
.epath{fill:none;stroke-width:2}.ehit{fill:none;stroke:transparent;stroke-width:14;cursor:pointer}.edge.sel .epath{stroke-width:3.5}.edge.hid{opacity:.35}
.elbl{font:700 11px "Segoe UI",Tahoma,sans-serif}.elbl.halo{fill:${p.bg};stroke:${p.bg};stroke-width:4px;stroke-linejoin:round}
.h-end{fill:${p.sel};stroke:${p.bg};stroke-width:2;cursor:move}.h-lane{fill:${p.act};stroke:${p.bg};stroke-width:2;cursor:move}.rub{stroke:${p.sel};stroke-width:2;stroke-dasharray:5 4;fill:none}`;
}
const nodeCls = n => n.kind === 'terminal' ? (n.id === 'start' ? 'n-start' : 'n-end') : n.kind === 'decision' ? 'n-dec' : n.kind === 'io' ? 'n-io' : 'n-proc';
function shapeEl(n, g) {
  const { w, h } = n;
  if (n.kind === 'process') return el('rect', { class: 'shape', width: w, height: h, rx: 8 }, g);
  const d = n.kind === 'decision' ? `M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`
    : n.kind === 'io' ? `M14,0 H${w} L${w - 14},${h} H0 Z`
    : `M${h / 2},0 H${w - h / 2} A${h / 2},${h / 2} 0 0 1 ${w - h / 2},${h} H${h / 2} A${h / 2},${h / 2} 0 0 1 ${h / 2},0 Z`;
  return el('path', { class: 'shape', d }, g);
}
const idOfPk = pk => { const n = F.graph.nodes.find(x => x.pk === pk); return n ? n.id : null; };
const edgeText = (l, syn) => syn === 'fr' ? ({ TRUE: 'VRAI', FALSE: 'FAUX' }[l] || l) : l;

F.render = function () {
  let prog = null;
  try { prog = P.parse(App.src()); F.err = null; } catch (e) { F.err = e; }
  if (F.err) { msgEl.textContent = App.errText(F.err); msgEl.classList.remove('hidden'); svg.classList.add('stale'); if (!F.graph) return; }
  else { msgEl.classList.add('hidden'); svg.classList.remove('stale'); F.prog = prog; F.graph = F.build(prog, App.syntax()); }
  draw();
  if (needFit && !F.err) { needFit = false; F.fit(); }
};
function applyPos() { F.graph.nodes.forEach(n => { const o = st.pos[n.pk]; n.x = o ? o.x : n.ax; n.y = o ? o.y : n.ay; }); }
function draw() {
  if (!F.graph) return;
  styleEl.textContent = css(); applyPos();
  gN.textContent = '';
  F.graph.nodes.forEach(n => {
    const g = el('g', { class: `node ${nodeCls(n)}${sel && sel.type === 'node' && sel.id === n.id ? ' sel' : ''}${activeId === n.id ? ' active' : ''}`, 'data-id': n.id, transform: `translate(${n.x},${n.y})` }, gN);
    shapeEl(n, g);
    const max = Math.floor((n.w - (n.kind === 'decision' ? 76 : 26)) / 7.4);
    const t = el('text', { class: 'lbl', x: n.w / 2, y: n.h / 2 }, g);
    t.textContent = n.label.length > max ? n.label.slice(0, Math.max(1, max - 1)) + '…' : n.label;
    el('title', {}, g).textContent = n.label;
    ['top', 'right', 'bottom', 'left'].forEach(s => { const p = portPt({ x: 0, y: 0, w: n.w, h: n.h }, s); el('circle', { class: 'port', r: 5, cx: p.x, cy: p.y, 'data-side': s }, g); });
    if (n.ast && ['assign', 'read', 'print', 'if', 'while', 'for', 'until'].includes(n.editKind)) {
      const gr = el('g', { class: 'grip', transform: `translate(${n.w - 6},-6)` }, g);
      el('circle', { r: 9 }, gr); el('path', { d: 'M-3,-2 L0,-5 L3,-2 M-3,2 L0,5 L3,2' }, gr);
    }
  });
  refresh();
}
function refresh() { resolve(); drawEdges(); drawOverlay(); applyView(); const b = $('showHiddenBtn'); if (b) b.dataset.n = F.hiddenCount(); }
function resolve() {
  const g = F.graph; res = [];
  g.edges.forEach(e => {
    const ov = st.ov[e.id] || {};
    res.push({ id: e.id, struct: true, from: e.from, to: e.to, label: ('label' in ov) ? ov.label : e.label, fs: ov.fs || e.fs, ts: ov.ts || e.ts,
      lane: ('lane' in ov) ? (ov.lane == null ? undefined : ov.lane) : e.lane, style: ov.style || 'solid', head: ov.head || 'arrow', color: ov.color || '', kind: e.kind, hidden: !!ov.hidden, ref: ov, def: e });
  });
  st.custom.forEach(c => {
    const a = idOfPk(c.from), b = idOfPk(c.to); if (!a || !b) return;
    res.push({ id: c.id, struct: false, from: a, to: b, label: c.label || '', fs: c.fs, ts: c.ts, lane: c.lane == null ? undefined : c.lane, style: c.style || 'solid', head: c.head || 'arrow', color: c.color || '', kind: 'free', hidden: false, ref: c });
  });
  res.forEach(r => { r.route = F.route(portPt(g.byId[r.from], r.fs), r.fs, portPt(g.byId[r.to], r.ts), r.ts, r.lane); });
}
function colorOf(r) {
  if (r.color) return { green: '#16a34a', red: '#dc2626', blue: '#2563eb', orange: '#d97706', gray: '#64748b' }[r.color] || r.color;
  const p = pal(); return r.kind === 'loop' ? p.loop : r.label === 'TRUE' ? p.t : r.label === 'FALSE' ? p.f : p.edge;
}
function drawEdges() {
  gE.textContent = ''; const syn = App.syntax();
  res.forEach(r => {
    if (r.hidden && !st.showHidden) return;
    const pts = r.route.pts, col = colorOf(r), isSel = sel && sel.type === 'edge' && sel.id === r.id;
    const g = el('g', { class: `edge${isSel ? ' sel' : ''}${r.hidden ? ' hid' : ''}`, 'data-eid': r.id }, gE);
    el('path', { class: 'epath', d: pathD(pts), stroke: col, 'stroke-dasharray': r.style === 'dashed' ? '9 6' : r.style === 'dotted' ? '2 6' : '' }, g);
    el('path', { class: 'ehit', d: pathD(pts, 0) }, g);
    if (r.head !== 'none') el('polygon', { points: headPts(pts[pts.length - 1], pts[pts.length - 2]), fill: col }, g);
    if (r.head === 'both') el('polygon', { points: headPts(pts[0], pts[1]), fill: col }, g);
    const lab = r.struct ? edgeText(r.label, syn) : r.label;
    if (lab) {
      const a = pts[0], b = pts[1], sx = Math.sign(b.x - a.x), sy = Math.sign(b.y - a.y);
      const at = { x: a.x + sx * 14 + (sy ? 8 : 0), y: a.y + sy * 16 + (sx ? -6 : 4), 'text-anchor': sx < 0 ? 'end' : 'start' };
      el('text', Object.assign({ class: 'elbl halo' }, at), g).textContent = lab;
      el('text', Object.assign({ class: 'elbl', fill: col }, at), g).textContent = lab;
    }
  });
}
function drawOverlay() {
  gO.textContent = '';
  if (!sel || sel.type !== 'edge') return;
  const r = res.find(x => x.id === sel.id); if (!r) return;
  const pts = r.route.pts;
  el('circle', { class: 'h-end', r: 7, cx: pts[0].x, cy: pts[0].y, 'data-w': 'from' }, gO);
  el('circle', { class: 'h-end', r: 7, cx: pts[pts.length - 1].x, cy: pts[pts.length - 1].y, 'data-w': 'to' }, gO);
  if (r.route.handle) el('rect', { class: 'h-lane', x: r.route.handle.x - 6, y: r.route.handle.y - 6, width: 12, height: 12, rx: 3 }, gO);
}
function applyView() { world.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.k})`); const z = $('zoomLbl'); if (z) z.textContent = Math.round(view.k * 100) + '%'; }
function toWorld(e) { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k }; }
function bounds() {
  const ns = F.graph.nodes; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  ns.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  res.forEach(r => r.route.pts.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
F.fit = function () {
  if (!F.graph) return; const b = bounds(), r = svg.getBoundingClientRect();
  if (!r.width) { needFit = true; return; }
  const k = Math.min((r.width - 40) / b.w, (r.height - 40) / b.h, 1.1);
  view = { k, x: (r.width - b.w * k) / 2 - b.x * k, y: 20 - b.y * k + Math.max(0, (r.height - 40 - b.h * k) / 2) }; applyView();
};
F.zoom = f => { const r = svg.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2, k = Math.max(0.2, Math.min(2.5, view.k * f)); view.x = cx - (cx - view.x) * k / view.k; view.y = cy - (cy - view.y) * k / view.k; view.k = k; applyView(); };
F.setActive = function (id) {
  activeId = id; if (!F.graph) return;
  gN.querySelectorAll('.node').forEach(g => g.classList.toggle('active', g.dataset.id === id));
  const n = id && F.graph.byId[id]; if (!n) return;
  const r = svg.getBoundingClientRect(), sx = n.x * view.k + view.x, sy = n.y * view.k + view.y;
  if (sx < 0 || sy < 0 || sx + n.w * view.k > r.width || sy + n.h * view.k > r.height) { view.x = r.width / 2 - (n.x + n.w / 2) * view.k; view.y = r.height / 2 - (n.y + n.h / 2) * view.k; applyView(); }
};
F.resetLayout = function () {
  st.pos = {}; Object.keys(st.ov).forEach(k => { const o = st.ov[k]; delete o.fs; delete o.ts; delete o.lane; if (!Object.keys(o).length) delete st.ov[k]; });
  st.custom.forEach(c => { delete c.lane; }); draw(); F.fit();
};
F.toggleHidden = () => { st.showHidden = !st.showHidden; refresh(); return st.showHidden; };
F.hiddenCount = () => Object.values(st.ov).filter(o => o.hidden).length;

/* ===================== 4) أوامر الكود من المخطط ===================== */
const indentOf = s => (s.match(/^\s*/) || [''])[0];
const rangeOf = n => { const a = n.ast, k = n.editKind;
  if (k === 'if') return [n.parent.line, n.parent.endLine]; if (k === 'until') return [a.line, a.untilLine]; return [a.line, a.endLine]; };
const srcLine = n => n.editKind === 'until' ? n.ast.untilLine : n.ast.line;

function locFor(n, side) {
  const a = n.ast, k = n.editKind, p = F.prog;
  if (n.id === 'start') return side === 'bottom' ? { idx: p.beginLine, ref: p.beginLine - 1, inner: true } : null;
  if (n.id === 'end') return side === 'top' ? { idx: p.endLine - 1, ref: p.beginLine - 1, inner: true } : null;
  if (k === 'assign' || k === 'read' || k === 'print') return side === 'top' ? { idx: a.line - 1, ref: a.line - 1 } : { idx: a.line, ref: a.line - 1 };
  if (k === 'if' || k === 'elseif') {
    const pn = n.parent;
    if (side === 'bottom') return { idx: a.line, ref: a.line - 1, inner: true };
    if (side === 'top' && k === 'if') return { idx: pn.line - 1, ref: pn.line - 1 };
    if (side === 'left' && k === 'if') return { idx: pn.line - 1, ref: pn.line - 1 };
    if (side === 'right') return pn.elseLine ? { idx: pn.elseLine, ref: pn.line - 1, inner: true } : { idx: pn.endLine - 1, ref: pn.line - 1, inner: true, needElse: true };
    return null;
  }
  if (k === 'while' || k === 'for') {
    if (side === 'top') return { idx: a.line - 1, ref: a.line - 1 };
    if (side === 'bottom') return { idx: a.line, ref: a.line - 1, inner: true };
    if (side === 'right') return { idx: a.endLine, ref: a.line - 1 };
    return { idx: a.endLine - 1, ref: a.line - 1, inner: true };
  }
  if (k === 'until') {
    if (side === 'top') return { idx: a.untilLine - 1, ref: a.line - 1, inner: true };
    if (side === 'bottom') return { idx: a.untilLine, ref: a.line - 1 };
    if (side === 'left') return { idx: a.line - 1, ref: a.line - 1 };
  }
  return null;
}
function ensureVar(lines) {
  const d = F.prog.decls.find(x => x.type === 'INTEGER' || x.type === 'REAL') || F.prog.decls[0];
  if (d) return { name: d.name, at: -1, cnt: 0 };
  const K = L.KW[App.syntax()], at = F.prog.beginLine - 1, add = [];
  if (!F.prog.varLine) add.push(K.var);
  add.push(`  x : ${K.types.INTEGER}`);
  lines.splice(at, 0, ...add);
  return { name: 'x', at, cnt: add.length };
}
function shiftLoc(loc, v) { if (v.cnt) { if (loc.idx >= v.at) loc.idx += v.cnt; if (loc.ref >= v.at) loc.ref += v.cnt; } return loc; }
function insertAt(lines, loc, block) {
  const ind = indentOf(lines[loc.ref] || '') + (loc.inner ? '  ' : '');
  let out = block.map(l => ind + l);
  if (loc.needElse) out = [indentOf(lines[loc.ref]) + L.KW[App.syntax()].else, ...out];
  lines.splice(loc.idx, 0, ...out);
  return loc.idx + (loc.needElse ? 1 : 0) + 1;
}
function commit(lines, msgKey, selLine) {
  App.undoPush(); App.setSrc(lines.join('\n')); if (msgKey) App.status(msgKey);
  if (selLine && F.graph) { const nn = F.graph.nodes.find(n => n.ast && n.ast.line === selLine); if (nn) selectNode(nn, true); }
}
function dropBlock(kind, dst, side) {
  const loc0 = locFor(dst, side); if (!loc0) { App.status('moveFail'); return; }
  const lines = App.src().split(/\r?\n/), v = ensureVar(lines), loc = shiftLoc(loc0, v), syn = App.syntax();
  const ln = insertAt(lines, loc, L.snippet(kind, v.name, syn));
  commit(lines, 'blockAdded', ln);
}
function moveBlock(src, dst, side) {
  const loc = locFor(dst, side); if (!loc || src === dst) { App.status('moveFail'); return; }
  const [s, e] = rangeOf(src), s0 = s - 1, e0 = e - 1;
  if (loc.idx >= s0 && loc.idx <= e0 + 1) { App.status('moveFail'); return; }
  const lines = App.src().split(/\r?\n/), blk = lines.slice(s0, e0 + 1), base = indentOf(blk[0]).length;
  const refInd = indentOf(lines[loc.ref] || '') + (loc.inner ? '  ' : '');
  const re = blk.map(l => refInd + l.slice(Math.min(base, indentOf(l).length)));
  let idx = loc.idx; const refNeedElse = loc.needElse;
  lines.splice(s0, e0 - s0 + 1);
  if (idx > e0) idx -= (e0 - s0 + 1);
  if (refNeedElse) re.unshift(indentOf(lines[(loc.ref > e0 ? loc.ref - (e0 - s0 + 1) : loc.ref)] || '') + L.KW[App.syntax()].else);
  lines.splice(idx, 0, ...re);
  try { P.parse(lines.join('\n')); } catch (er) { App.status('moveFail'); return; }
  commit(lines, 'blockMoved', idx + (refNeedElse ? 2 : 1));
}
function deleteNode(n) {
  if (!n.ast || n.id === 'start' || n.id === 'end' || n.editKind === 'elseif') return;
  const [s, e] = rangeOf(n), lines = App.src().split(/\r?\n/);
  lines.splice(s - 1, e - s + 1); delete st.pos[n.pk]; sel = null; closeBars();
  commit(lines, 'blockDeleted');
}
function remapKey(oldP, newP) {
  if (oldP === newP) return;
  if (st.pos[oldP]) { st.pos[newP] = st.pos[oldP]; delete st.pos[oldP]; }
  const ov2 = {}; for (const k in st.ov) ov2[k.split(SEP).map(x => x === oldP ? newP : x).join(SEP)] = st.ov[k]; st.ov = ov2;
  st.custom.forEach(c => { if (c.from === oldP) c.from = newP; if (c.to === oldP) c.to = newP; });
}
function editNode(n, text) {
  text = text.trim(); if (!text || !n.ast) return;
  const lines = App.src().split(/\r?\n/), i = srcLine(n) - 1, raw = lines[i], cm = P.splitComment(raw).comment;
  lines[i] = indentOf(raw) + text + (cm ? '  ' + cm : '');
  const cnt = F.graph.nodes.filter(x => x.editKind === n.editKind && x.label === text).length;
  remapKey(n.pk, `${n.editKind}:${text}#${cnt + 1}`);
  commit(lines, 'blockSaved');
}

/* ===================== 5) الاختيار والأشرطة ===================== */
function closeBars() { $('blockBar').classList.add('hidden'); $('edgeBar').classList.add('hidden'); }
F.closeBars = closeBars;
function selectNode(n, open) { sel = { type: 'node', id: n.id }; $('edgeBar').classList.add('hidden'); draw(); if (open) openBlockBar(n); }
function selectEdge(id) { sel = { type: 'edge', id }; $('blockBar').classList.add('hidden'); draw(); openEdgeBar(); }
function clearSel() { if (!sel) return; sel = null; closeBars(); draw(); }

let barMode = null;
function fillKinds(disabled, cur) {
  const s = $('bKind'), syn = App.syntax(); s.textContent = '';
  (disabled ? [cur] : L.BLOCKS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = (L.BNAME[syn][k] || k); s.appendChild(o); });
  s.disabled = !!disabled; s.value = cur;
}
function openBlockBar(n) {
  const bar = $('blockBar'); bar.classList.remove('hidden'); $('edgeBar').classList.add('hidden');
  if (n && n.ast && n.id !== 'start' && n.id !== 'end') {
    barMode = { t: 'edit', n }; fillKinds(true, n.editKind === 'until' ? 'repeat' : n.editKind === 'elseif' ? 'elseif' : n.editKind);
    $('bText').value = n.ast.text !== undefined ? (n.editKind === 'until' ? n.ast.untilText : n.ast.text) : n.label;
    $('bDelete').classList.toggle('hidden', n.editKind === 'elseif'); $('bText').disabled = false;
  } else openAddBar(n);
}
function openAddBar(at) {
  barMode = { t: 'add', n: at || null }; fillKinds(false, 'assign'); $('bText').value = ''; $('bText').disabled = false;
  $('bText').placeholder = L.defaults('assign', 'x', App.syntax()); $('bDelete').classList.add('hidden'); $('blockBar').classList.remove('hidden'); $('edgeBar').classList.add('hidden');
  $('bText').focus();
}
F.openAddBar = () => openAddBar(sel && sel.type === 'node' ? F.graph.byId[sel.id] : null);
function saveBar() {
  if (!barMode) return;
  const txt = $('bText').value;
  if (barMode.t === 'edit') { editNode(barMode.n, txt); return; }
  const kind = $('bKind').value, syn = App.syntax(), lines = App.src().split(/\r?\n/), v = ensureVar(lines);
  let loc = barMode.n && barMode.n.ast ? locFor(barMode.n, 'bottom') : null;
  if (!loc) loc = { idx: F.prog.endLine - 1, ref: F.prog.beginLine - 1, inner: true };
  loc = shiftLoc(loc, v);
  const pl = txt.trim() || L.defaults(kind, v.name, syn);
  const ln = insertAt(lines, loc, kind === 'assign' || kind === 'read' || kind === 'print' ? [L.line(kind, pl, syn)] : L.block(kind, pl, v.name, syn));
  commit(lines, 'blockAdded', ln);
}
function openEdgeBar() {
  const r = res.find(x => x.id === sel.id); if (!r) return; const bar = $('edgeBar'); bar.classList.remove('hidden');
  $('eLabel').value = r.struct ? edgeText(r.label, App.syntax()) : r.label; $('eStyle').value = r.style; $('eHead').value = r.head; $('eColor').value = r.color || '';
  $('eFrom').value = r.fs; $('eTo').value = r.ts; $('eReverse').classList.toggle('hidden', r.struct);
  $('eDelete').textContent = App.t(r.struct ? (r.hidden ? 'eRestore' : 'eHide') : 'eRemove'); $('eNote').textContent = App.t(r.struct ? 'eNoteStruct' : 'eNoteFree');
  $('eFrom').disabled = false; $('eTo').disabled = !r.struct && false;
}
function setProp(prop, val, extra) {
  if (!sel || sel.type !== 'edge') return;
  const r = res.find(x => x.id === sel.id); if (!r) return;
  App.undoPush();
  let o = r.ref; if (r.struct) { o = st.ov[r.id] = st.ov[r.id] || {}; }
  o[prop] = val; if (extra) Object.assign(o, extra);
  if (prop === 'fs' || prop === 'ts') o.lane = null;
  App.mark(); refresh(); openEdgeBar();
}
function deleteEdge() {
  if (!sel || sel.type !== 'edge') return; const r = res.find(x => x.id === sel.id); if (!r) return;
  App.undoPush();
  if (r.struct) { const o = st.ov[r.id] = st.ov[r.id] || {}; o.hidden = !o.hidden; }
  else st.custom = st.custom.filter(c => c.id !== r.id);
  if (r.struct && st.ov[r.id].hidden === false) delete st.ov[r.id].hidden;
  sel = null; closeBars(); App.mark(); draw(); const b = $('showHiddenBtn'); if (b) b.dataset.n = F.hiddenCount();
}
F.deleteSelected = function () {
  if (!sel) return false;
  if (sel.type === 'edge') { deleteEdge(); return true; }
  const n = F.graph.byId[sel.id]; if (n && n.ast && n.editKind !== 'elseif') { deleteNode(n); return true; } return false;
};

/* ===================== 6) تحرير نص داخل العقدة ===================== */
function inlineEdit(n) {
  if (!n.ast || n.id === 'start' || n.id === 'end') return;
  const old = document.querySelector('.inline-edit'); if (old) old.remove();
  const inp = document.createElement('input'); inp.className = 'inline-edit'; inp.dataset.sym = '1';
  inp.value = n.editKind === 'until' ? n.ast.untilText : n.ast.text;
  const w = Math.max(n.w, 220) * view.k;
  inp.style.cssText = `left:${(n.x + n.w / 2) * view.k + view.x - w / 2}px;top:${(n.y + n.h / 2) * view.k + view.y - 16}px;width:${w}px`;
  vp.appendChild(inp); inp.focus(); inp.select();
  let done = false;
  const fin = ok => { if (done) return; done = true; const v = inp.value; inp.remove(); if (ok && v.trim() !== inp.defaultValue) editNode(n, v); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); e.stopPropagation(); });
  inp.addEventListener('blur', () => fin(true));
}

/* ===================== 7) التفاعل بالمؤشر ===================== */
function portsNear(w, rad) {
  let best = null, bd = rad;
  F.graph.nodes.forEach(n => ['top', 'right', 'bottom', 'left'].forEach(s => {
    const p = portPt(n, s), d = Math.hypot(p.x - w.x, p.y - w.y); if (d < bd) { bd = d; best = { n, side: s }; }
  }));
  if (!best) F.graph.nodes.forEach(n => {
    if (w.x >= n.x && w.x <= n.x + n.w && w.y >= n.y && w.y <= n.y + n.h) {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, dx = (w.x - cx) / n.w, dy = (w.y - cy) / n.h;
      best = { n, side: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'bottom') };
    }
  });
  return best;
}
function hot(h) { gN.querySelectorAll('.port.hot').forEach(p => p.classList.remove('hot')); if (!h) return;
  const g = gN.querySelector(`.node[data-id="${h.n.id}"]`); const p = g && g.querySelector(`.port[data-side="${h.side}"]`); if (p) p.classList.add('hot'); }
function nodeOf(t) { const g = t.closest('.node'); return g ? F.graph.byId[g.dataset.id] : null; }

function onDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const t = e.target, w = toWorld(e);
  const port = t.closest('.port'), grip = t.closest('.grip'), he = t.closest('.h-end'), hl = t.closest('.h-lane'), nd = t.closest('.node'), eh = t.closest('.edge');
  if (grip) { e.preventDefault(); startGhost('move', nodeOf(grip), e); return; }
  svg.setPointerCapture(e.pointerId);
  if (port) { const n = nodeOf(port); drag = { t: 'link', n, side: port.dataset.side, rub: el('path', { class: 'rub' }, gO) }; selectKeep(); }
  else if (he) { App.undoPush(); drag = { t: 'end', which: he.dataset.w, r: res.find(x => x.id === sel.id) }; }
  else if (hl) { App.undoPush(); drag = { t: 'lane', r: res.find(x => x.id === sel.id) }; }
  else if (nd) { const n = nodeOf(nd); drag = { t: 'node', n, sx: w.x, sy: w.y, ox: n.x, oy: n.y, moved: false }; }
  else if (eh) { selectEdge(eh.dataset.eid); drag = null; }
  else { drag = { t: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false }; }
}
function selectKeep() { /* يحافظ على الاختيار أثناء سحب رابط */ }
function onMove(e) {
  if (!drag) return; const w = toWorld(e);
  if (drag.t === 'pan') { const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; view.x = drag.vx + dx; view.y = drag.vy + dy; applyView(); }
  else if (drag.t === 'node') {
    if (!drag.moved && Math.hypot(w.x - drag.sx, w.y - drag.sy) < 4) return; drag.moved = true;
    const n = drag.n; n.x = snap10(drag.ox + w.x - drag.sx); n.y = snap10(drag.oy + w.y - drag.sy); st.pos[n.pk] = { x: n.x, y: n.y };
    const g = gN.querySelector(`.node[data-id="${n.id}"]`); if (g) g.setAttribute('transform', `translate(${n.x},${n.y})`);
    resolve(); drawEdges(); drawOverlay();
  } else if (drag.t === 'link') {
    const p = portPt(drag.n, drag.side); drag.rub.setAttribute('d', `M${p.x},${p.y} L${w.x},${w.y}`); hot(portsNear(w, 28 / view.k));
  } else if (drag.t === 'end') {
    const r = drag.r, h = portsNear(w, 36 / view.k); hot(h); if (!h) return;
    const key = drag.which === 'from' ? 'fs' : 'ts', nk = drag.which === 'from' ? 'from' : 'to';
    if (r.struct) { if (h.n.id !== r[nk]) return; const o = st.ov[r.id] = st.ov[r.id] || {}; o[key] = h.side; o.lane = null; }
    else { r.ref[key] = h.side; r.ref[nk] = F.graph.pkOf[h.n.id]; r.ref.lane = null; }
    refresh();
  } else if (drag.t === 'lane') {
    const r = drag.r, ax = r.route.axis; if (!ax) return; const v = Math.round(ax === 'x' ? w.x : w.y);
    if (r.struct) { const o = st.ov[r.id] = st.ov[r.id] || {}; o.lane = v; } else r.ref.lane = v; refresh();
  }
}
function onUp(e) {
  const d = drag; drag = null; if (!d) return; hot(null);
  if (d.t === 'node') {
    if (d.moved) { App.mark(); }
    else { const now = Date.now(); selectNode(d.n, true); if (now - lastTap < 350 && lastTap) inlineEdit(d.n); lastTap = now; }
  } else if (d.t === 'pan') { if (!d.moved) clearSel(); }
  else if (d.t === 'link') {
    d.rub.remove(); const h = portsNear(toWorld(e), 36 / view.k);
    if (h && !(h.n.id === d.n.id && h.side === d.side)) {
      App.undoPush(); const id = 'c' + Date.now().toString(36);
      st.custom.push({ id, from: F.graph.pkOf[d.n.id], to: F.graph.pkOf[h.n.id], fs: d.side, ts: h.side, label: '', style: 'dashed', head: 'arrow', color: 'blue' });
      App.mark(); App.status('linkAdded'); draw(); selectEdge(id);
    } else refresh();
  } else if (d.t === 'end' || d.t === 'lane') { App.mark(); openEdgeBar(); }
}

/* سحب كتلة من اللوحة أو نقل كتلة موجودة (قبضة ↕) إلى نقطة اتصال */
function startGhost(kind, src, e) {
  const g = document.createElement('div'); g.className = 'ghost'; g.textContent = kind === 'move' ? (src.label.slice(0, 28)) : (L.BNAME[App.syntax()][kind]);
  document.body.appendChild(g); svg.classList.add('dragging'); ghost = { kind, src, g, hot: null };
  const mv = ev => { g.style.left = ev.clientX + 12 + 'px'; g.style.top = ev.clientY + 12 + 'px'; ghost.hot = portsNear(toWorld(ev), 44 / view.k); hot(ghost.hot); };
  const up = () => {
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
    g.remove(); svg.classList.remove('dragging'); hot(null); const h = ghost.hot; const k = ghost.kind, s = ghost.src; ghost = null;
    if (!h) return; if (k === 'move') moveBlock(s, h.n, h.side); else dropBlock(k, h.n, h.side);
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); mv(e);
}
F.startPaletteDrag = (kind, e) => { if (F.graph) startGhost(kind, null, e); };

F.renderPalette = function () {
  const pal = $('palette'), syn = App.syntax(); pal.textContent = '';
  const icon = { assign: '▭', read: '▱', print: '▱', if: '◇', while: '◇', for: '◇', repeat: '◇' };
  L.BLOCKS.forEach(k => {
    const d = document.createElement('div'); d.className = 'pal'; d.dataset.kind = k; d.title = App.t('palTip');
    d.innerHTML = `<i>${icon[k]}</i>`; d.append(L.BNAME[syn][k]);
    d.addEventListener('pointerdown', e => { e.preventDefault(); F.startPaletteDrag(k, e); });
    pal.appendChild(d);
  });
};

/* ===================== 8) التصدير ===================== */
function svgString() {
  const b = bounds(), pad = 30, w = Math.ceil(b.w + pad * 2), h = Math.ceil(b.h + pad * 2), p = pal();
  const clone = world.cloneNode(true); clone.setAttribute('transform', `translate(${pad - b.x},${pad - b.y})`);
  clone.querySelectorAll('.port,.grip,.ehit,.rub').forEach(x => x.remove()); clone.querySelector('#gO').textContent = '';
  clone.querySelectorAll('.edge.hid').forEach(x => { if (!st.showHidden) x.remove(); });
  const body = new XMLSerializer().serializeToString(clone);
  return { s: `<svg xmlns="${NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>${css()}</style><rect width="100%" height="100%" fill="${p.bg}"/>${body}</svg>`, w, h };
}
function dl(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
F.exportSvg = name => { if (!F.graph) return; const o = svgString(); const u = URL.createObjectURL(new Blob([o.s], { type: 'image/svg+xml' })); dl(u, name + '.svg'); setTimeout(() => URL.revokeObjectURL(u), 3000); };
F.exportPng = name => {
  if (!F.graph) return; const o = svgString(), img = new Image(), u = URL.createObjectURL(new Blob([o.s], { type: 'image/svg+xml;charset=utf-8' }));
  img.onload = () => { const c = document.createElement('canvas'); c.width = o.w * 2; c.height = o.h * 2; const x = c.getContext('2d'); x.scale(2, 2); x.drawImage(img, 0, 0); dl(c.toDataURL('image/png'), name + '.png'); URL.revokeObjectURL(u); };
  img.src = u;
};

/* ===================== 9) التهيئة ===================== */
F.init = function (app) {
  App = app; svg = $('flowSvg'); world = $('world'); gE = $('gE'); gN = $('gN'); gO = $('gO'); vp = $('flowViewport'); msgEl = $('flowMsg'); styleEl = $('flowStyle');
  svg.addEventListener('pointerdown', onDown); svg.addEventListener('pointermove', onMove); svg.addEventListener('pointerup', onUp); svg.addEventListener('pointercancel', onUp);
  svg.addEventListener('dblclick', e => { const n = e.target.closest('.node') && nodeOf(e.target); if (n) inlineEdit(n); });
  svg.addEventListener('wheel', e => {
    e.preventDefault(); const r = svg.getBoundingClientRect(), k = Math.max(0.2, Math.min(2.5, view.k * (e.deltaY < 0 ? 1.1 : 0.9)));
    const mx = e.clientX - r.left, my = e.clientY - r.top; view.x = mx - (mx - view.x) * k / view.k; view.y = my - (my - view.y) * k / view.k; view.k = k; applyView();
  }, { passive: false });
  $('bSave').onclick = saveBar; $('bClose').onclick = closeBars;
  $('bDelete').onclick = () => { if (barMode && barMode.t === 'edit') deleteNode(barMode.n); };
  $('bText').addEventListener('keydown', e => { if (e.key === 'Enter') saveBar(); });
  $('eClose').onclick = clearSel; $('eDelete').onclick = deleteEdge;
  $('eLabel').addEventListener('change', e => setProp('label', e.target.value));
  $('eStyle').onchange = e => setProp('style', e.target.value); $('eHead').onchange = e => setProp('head', e.target.value);
  $('eColor').onchange = e => setProp('color', e.target.value);
  $('eFrom').onchange = e => setProp('fs', e.target.value); $('eTo').onchange = e => setProp('ts', e.target.value);
  $('eReverse').onclick = () => { const r = res.find(x => x.id === sel.id); if (!r || r.struct) return; App.undoPush(); const c = r.ref; [c.from, c.to] = [c.to, c.from]; [c.fs, c.ts] = [c.ts, c.fs]; c.lane = null; App.mark(); refresh(); openEdgeBar(); };
  $('eReset').onclick = () => { const r = res.find(x => x.id === sel.id); if (!r) return; App.undoPush(); if (r.struct) delete st.ov[r.id]; else { r.ref.lane = null; } App.mark(); refresh(); openEdgeBar(); };
  $('zoomIn').onclick = () => F.zoom(1.2); $('zoomOut').onclick = () => F.zoom(1 / 1.2); $('zoomFit').onclick = F.fit;
  F.renderPalette();
};
F.needFit = () => { needFit = true; };
})(typeof globalThis !== 'undefined' ? globalThis : self);
