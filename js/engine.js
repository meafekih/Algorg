/* AlgoStudio V11 — engine.js : المفسّر (مولّدات generators) + جلسة التنفيذ (تعمل داخل Web Worker) */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {}, E = AS.Engine = {};
const { AlgoError } = AS.Parser;
const MAXI = 2e6;
const rt = (c, ...a) => new AlgoError(c, a);
E.boolFr = false;

const tn = v => typeof v === 'number' ? (Number.isInteger(v) ? 'INTEGER' : 'REAL') : typeof v === 'boolean' ? 'BOOLEAN' : [...v].length === 1 ? 'CHAR' : 'STRING';
const fmt = E.fmt = v => typeof v === 'number' ? String(Number.isInteger(v) ? v : parseFloat(v.toPrecision(12)))
  : typeof v === 'boolean' ? (E.boolFr ? (v ? 'VRAI' : 'FAUX') : (v ? 'TRUE' : 'FALSE')) : String(v);
const join = a => { let s = ''; for (const v of a) { const x = fmt(v); if (s && !/\s$/.test(s) && !/^\s/.test(x)) s += ' '; s += x; } return s; };

function coerce(name, type, v) {
  const ok = type === 'INTEGER' ? (typeof v === 'number' && Number.isInteger(v))
    : type === 'REAL' ? (typeof v === 'number' && Number.isFinite(v))
    : type === 'CHAR' ? (typeof v === 'string' && [...v].length === 1)
    : type === 'STRING' ? typeof v === 'string' : typeof v === 'boolean';
  if (!ok) throw rt('errTypeMismatch', name, type, tn(v));
  return v;
}

const FN = { sqrt: Math.sqrt, racine: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  trunc: Math.trunc, random: Math.random, aleatoire: Math.random, pow: Math.pow, puissance: Math.pow, min: Math.min, max: Math.max };
const bad = n => rt('errBadExpr', n.s);

function ev(n, V) {
  switch (n.t) {
    case 'c': return n.v;
    case 'v': { const c = V[n.n]; if (c.value === null) throw rt('errUninit', n.n); return c.value; }
    case 'u': {
      const a = ev(n.a, V);
      if (n.o === '!') { if (typeof a !== 'boolean') throw bad(n); return !a; }
      if (typeof a !== 'number') throw bad(n);
      return n.o === '-' ? -a : a;
    }
    case 'f': {
      const a = n.args.map(x => ev(x, V));
      if (n.f === 'longueur' || n.f === 'length') { if (typeof a[0] !== 'string') throw bad(n); return [...a[0]].length; }
      if (!a.every(x => typeof x === 'number')) throw bad(n);
      const r = FN[n.f](...a);
      if (!Number.isFinite(r)) throw rt('errMath');
      return r;
    }
    default: return bin(n, V);
  }
}
function bin(n, V) {
  const o = n.o;
  if (o === '&&' || o === '||') {
    const a = ev(n.a, V); if (typeof a !== 'boolean') throw bad(n);
    if (o === '&&' ? !a : a) return a;
    const b = ev(n.b, V); if (typeof b !== 'boolean') throw bad(n);
    return b;
  }
  const a = ev(n.a, V), b = ev(n.b, V);
  if (o === '==' || o === '!=') { if (typeof a !== typeof b) throw bad(n); return o === '==' ? a === b : a !== b; }
  if (o === '<' || o === '>' || o === '<=' || o === '>=') {
    if (typeof a !== typeof b || typeof a === 'boolean') throw bad(n);
    return o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : a >= b;
  }
  if (o === '+' && (typeof a === 'string' || typeof b === 'string')) return fmt(a) + fmt(b);
  if (typeof a !== 'number' || typeof b !== 'number') throw bad(n);
  let r;
  switch (o) {
    case '+': r = a + b; break;
    case '-': r = a - b; break;
    case '*': r = a * b; break;
    case '/': if (b === 0) throw rt('errDivZero'); r = a / b; break;
    default:
      if (!Number.isInteger(a) || !Number.isInteger(b)) throw rt('errNotInt');
      if (b === 0) throw rt('errDivZero');
      r = o === 'div' ? Math.trunc(a / b) : a % b;
  }
  if (!Number.isFinite(r)) throw rt('errMath');
  return r;
}
E.evalExpr = ev;

class Interp {
  constructor(prog) {
    this.p = prog; this.V = Object.create(null); this.out = []; this.changed = new Set();
    for (const d of prog.decls) this.V[d.name] = { type: d.type, value: null, prev: null };
  }
  set(name, val) { const c = this.V[name]; c.prev = c.value; c.value = coerce(name, c.type, val); this.changed.add(name); }
  cond(ast, text) { const c = ev(ast, this.V); if (typeof c !== 'boolean') throw rt('errCond', text); return c; }
  num(v, n) { if (typeof v !== 'number') throw bad(n); return v; }
  step(n, x) { return Object.assign({ k: 's', line: n.line, id: n.id }, x); }
  *main() { yield* this.list(this.p.body); }
  *list(nodes) { for (const n of nodes) yield* this.node(n); }
  *node(n) {
    this.changed.clear();
    try {
      switch (n.k) {
        case 'assign': { const v = ev(n.expr, this.V); this.set(n.name, v); yield this.step(n, { msg: `${n.name} ← ${fmt(v)}` }); break; }
        case 'print': { const s = join(n.args.map(a => ev(a, this.V))); this.out.push(s); yield this.step(n, { msg: '→ ' + s }); break; }
        case 'read': {
          for (const nm of n.names) { const val = yield { k: 'r', name: nm, type: this.V[nm].type, line: n.line, id: n.id }; this.set(nm, val); }
          yield this.step(n, { msg: n.names.join(', ') });
          break;
        }
        case 'if': {
          for (const br of n.branches) {
            const c = this.cond(br.cond, br.condText);
            yield { k: 's', line: br.line, id: br.id, cond: { t: br.condText, v: c } };
            if (c) { yield* this.list(br.body); return; }
          }
          if (n.elseBody) yield* this.list(n.elseBody);
          break;
        }
        case 'while': {
          for (let it = 0; ; it++) {
            this.changed.clear();
            const c = this.cond(n.cond, n.condText);
            yield this.step(n, { cond: { t: n.condText, v: c } });
            if (!c) break;
            if (it > MAXI) throw rt('errLoopLimit', 'WHILE');
            yield* this.list(n.body);
          }
          break;
        }
        case 'for': {
          const c = this.V[n.v];
          if (c.type !== 'INTEGER' && c.type !== 'REAL') throw rt('errForVar', n.v);
          const a = this.num(ev(n.a, this.V), n.a), b = this.num(ev(n.b, this.V), n.b), s = n.step ? this.num(ev(n.step, this.V), n.step) : 1;
          if (s === 0) throw rt('errForBounds');
          for (let k = 0; ; k++) {
            this.changed.clear();
            const cur = a + k * s, go = s > 0 ? cur <= b : cur >= b;
            if (go) this.set(n.v, cur);
            yield this.step(n, { cond: { t: `${n.v} = ${fmt(cur)} → ${fmt(b)}`, v: go } });
            if (!go) break;
            if (k > MAXI) throw rt('errLoopLimit', 'FOR');
            yield* this.list(n.body);
          }
          break;
        }
        case 'repeat': {
          for (let it = 0; ; it++) {
            yield* this.list(n.body);
            this.changed.clear();
            const c = this.cond(n.cond, n.condText);
            yield { k: 's', line: n.untilLine, id: n.untilId, cond: { t: n.condText, v: c } };
            if (c) break;
            if (it > MAXI) throw rt('errLoopLimit', 'REPEAT');
          }
          break;
        }
      }
    } catch (e) { if (e instanceof AlgoError && e.line == null) e.line = n.line; throw e; }
  }
}
E.Interp = Interp;

function parseIn(type, s) {
  switch (type) {
    case 'INTEGER': if (!/^\s*[+-]?\d+\s*$/.test(s)) throw rt('errInInt'); return parseInt(s, 10);
    case 'REAL': { const x = Number(s.trim().replace(',', '.')); if (s.trim() === '' || !Number.isFinite(x)) throw rt('errInReal'); return x; }
    case 'BOOLEAN': { const u = s.trim().toLowerCase();
      if (['true', 'vrai', '1', 'oui', 'نعم'].includes(u)) return true;
      if (['false', 'faux', '0', 'non', 'لا'].includes(u)) return false;
      throw rt('errInBool'); }
    case 'CHAR': if ([...s].length !== 1) throw rt('errInChar'); return s;
    default: return s;
  }
}

/* جلسة تنفيذ: تُستعمل داخل Worker أو في الصفحة (احتياطياً) بنفس البروتوكول */
E.createSession = function (post) {
  let it = null, gen = null, mode = 'step', token = 0, awaiting = null, sent = 0, pend = [], n = 0, names = [], last = null;
  const snap = extra => {
    const V = it.V, o = it.out.slice(sent); sent = it.out.length;
    const tr = pend; pend = [];
    return Object.assign({ type: 'state', names, out: o, trace: tr, n, step: last,
      vars: names.map(k => ({ name: k, type: V[k].type, value: V[k].value, prev: V[k].prev, changed: it.changed.has(k) })) }, extra || {});
  };
  const fail = e => {
    const a = e instanceof AlgoError;
    if (it) post(snap());
    post({ type: 'error', code: a ? e.code : 'errInternal', args: a ? e.args : [String(e && e.message || e)], line: a ? e.line : null, rt: true });
    gen = null; awaiting = null;
  };
  function pump(first, single) {
    const my = token, t0 = Date.now(); let send = first;
    for (;;) {
      let r;
      try { r = gen.next(send); } catch (e) { fail(e); return; }
      send = undefined;
      if (r.done) { post(snap()); post({ type: 'done' }); gen = null; return; }
      const ev = r.value;
      if (ev.k === 'r') { awaiting = ev; post(snap({ input: { name: ev.name, type: ev.type, line: ev.line } })); return; }
      n++; last = ev;
      pend.push({ n, line: ev.line, vals: names.map(k => it.V[k].value) });
      if (pend.length > 4000) pend.splice(0, 2000);
      if (single) { post(snap()); return; }
      if (Date.now() - t0 > 30) {
        post(snap());
        setTimeout(() => { if (my === token && mode === 'run' && gen && !awaiting) pump(undefined, false); }, 0);
        return;
      }
    }
  }
  function start(m) {
    token++; gen = null; awaiting = null; sent = 0; pend = []; n = 0; last = null; E.boolFr = !!m.boolFr;
    let prog;
    try { prog = AS.Parser.parse(m.src); }
    catch (e) { post({ type: 'error', code: e.code || 'errInternal', args: e.args || [String(e.message)], line: e.line, rt: false }); return; }
    it = new Interp(prog); names = Object.keys(it.V); gen = it.main(); mode = 'step';
    post(Object.assign(snap(), { type: 'ready' }));
  }
  function input(s) {
    if (!gen || !awaiting) return;
    let v;
    try { v = parseIn(awaiting.type, String(s)); }
    catch (e) { post({ type: 'inputError', code: e.code, args: e.args }); return; }
    awaiting = null;
    pump(v, mode === 'step');
  }
  return { handle(m) {
    switch (m.cmd) {
      case 'start': start(m); break;
      case 'run': mode = 'run'; if (gen && !awaiting) pump(undefined, false); break;
      case 'step': mode = 'step'; if (gen && !awaiting) pump(undefined, true); break;
      case 'pause': if (mode === 'run') { mode = 'step'; if (it) post(snap()); } break;
      case 'stop': token++; gen = null; awaiting = null; post({ type: 'stopped' }); break;
      case 'input': input(m.value); break;
    }
  } };
};
})(typeof globalThis !== 'undefined' ? globalThis : self);
