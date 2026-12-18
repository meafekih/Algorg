/* AlgoStudio V11 — parser.js : المحلل (تصنيف الأسطر + شجرة التعابير + شجرة البرنامج) */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {}, P = AS.Parser = {}, L = AS.Lang;

class AlgoError extends Error {
  constructor(code, args, line) { super(code); this.code = code; this.args = args || []; this.line = line == null ? null : line; }
}
P.AlgoError = AlgoError;
const err = (c, a, l) => new AlgoError(c, a, l);

const LET = '[\\p{L}\\p{N}_]', ID = '[\\p{L}\\p{M}_][\\p{L}\\p{M}\\p{N}_]*', KE = `(?!${LET})`, LB = `(?<!${LET})`;
const R = s => new RegExp(s, 'iud');
const TH = `(?:\\s*${LB}(?:THEN|ALORS))?`, DOO = `(?:\\s*${LB}(?:DO|FAIRE))?`;
const RX = [
  ['algo', R(`^(?:ALGORITHME|ALGORITHM|ALGO)${KE}\\s*(.*)$`)],
  ['var', R(`^(?:VARIABLES|VARIABLE|VARS|VAR)${KE}\\s*:?\\s*(.*)$`)],
  ['begin', R('^(?:BEGIN|DEBUT)$')],
  ['end', R('^(?:END|FIN)$')],
  ['endif', R('^(?:END[ _]?IF|FIN[ _]?SI)$')],
  ['endwhile', R('^(?:END[ _]?WHILE|FIN[ _]?TANT[ _]?QUE)$')],
  ['endfor', R('^(?:END[ _]?FOR|FIN[ _]?POUR)$')],
  ['elseif', R(`^(?:ELSE[ _]?IF|SINON[ _]?SI)${KE}\\s*(.+?)${TH}$`)],
  ['else', R('^(?:ELSE|SINON)$')],
  ['if', R(`^(?:IF|SI)${KE}\\s*(.+?)${TH}$`)],
  ['while', R(`^(?:WHILE|TANT[ _]?QUE)${KE}\\s*(.+?)${DOO}$`)],
  ['for', R(`^(?:FOR|POUR)${KE}\\s*((${ID})(?:\\s+(?:FROM|DE)\\s+|\\s*(?:←|<-|:=|=)\\s*)(.+?)\\s+(?:TO|A)\\s+(.+?)(?:\\s+(?:STEP|PAS)\\s+(.+?))?${DOO})$`)],
  ['repeat', R('^(?:REPEAT|REPETER)$')],
  ['until', R(`^(?:UNTIL|JUSQU'?A)${KE}\\s*(.+)$`)],
  ['read', R(`^(?:READ|LIRE)${KE}\\s*(.*)$`)],
  ['print', R(`^(?:PRINT|WRITE|DISPLAY|AFFICHER|ECRIRE)${KE}\\s*(.*)$`)],
  ['decl', R(`^(${ID}(?:\\s*,\\s*${ID})*)\\s*:\\s*(${ID})$`)],
  ['assign', R(`^(${ID})\\s*(←|<-|:=|=(?!=))\\s*(.+)$`)]
];
const RES = new Set('IF SI THEN ALORS ELSE SINON WHILE TANT QUE FOR POUR FROM TO DO FAIRE STEP PAS REPEAT REPETER UNTIL READ LIRE PRINT WRITE DISPLAY AFFICHER ECRIRE BEGIN DEBUT END FIN VAR VARS VARIABLE VARIABLES ALGORITHM ALGORITHME AND OR NOT ET OU NON MOD DIV TRUE FALSE VRAI FAUX'.split(' '));
P.FUNCS = new Set(['sqrt', 'racine', 'abs', 'floor', 'ceil', 'round', 'trunc', 'random', 'aleatoire', 'pow', 'puissance', 'min', 'max', 'longueur', 'length']);

/* فصل التعليق (//) مع مراعاة النصوص و Jusqu'à */
P.splitComment = raw => {
  let q = null;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (q) { if (c === q) q = null; }
    else if (c === '"') q = '"';
    else if (c === "'" && !/[\p{L}\p{N}_]/u.test(raw[i - 1] || ' ')) q = "'";
    else if (c === '/' && raw[i + 1] === '/') return { code: raw.slice(0, i).trim(), comment: raw.slice(i).trim() };
  }
  return { code: raw.trim(), comment: '' };
};
P.stripOuter = s => {
  s = s.trim();
  if (s[0] !== '(') return s;
  let d = 0, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '(') d++;
    else if (c === ')') { d--; if (d === 0) return i === s.length - 1 ? s.slice(1, -1).trim() : s; }
  }
  return s;
};
P.splitArgs = s => {
  const out = []; let d = 0, q = null, cur = '';
  for (const c of s) {
    if (q) { if (c === q) q = null; cur += c; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(') d++; else if (c === ')') d--;
    if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
};

/* تصنيف سطر واحد (بدون التعليق) */
P.classify = code => {
  const f = L.fold(code);
  for (const [k, re] of RX) {
    const m = re.exec(f);
    if (!m) continue;
    const g = n => m.indices[n] ? code.slice(m.indices[n][0], m.indices[n][1]).trim() : '';
    switch (k) {
      case 'algo': return { k, code, name: g(1) };
      case 'var': return { k, code, rest: g(1) };
      case 'if': case 'elseif': case 'while': return { k, code, cond: g(1), pl: g(1) };
      case 'until': return { k, code, cond: g(1), pl: g(1) };
      case 'for': return { k, code, pl: g(1).replace(/\s+(?:DO|FAIRE)$/i, ''), v: g(2), a: g(3), b: g(4), step: g(5) };
      case 'read': case 'print': return { k, code, pl: P.stripOuter(g(1)) };
      case 'decl': return { k, code, names: g(1).split(',').map(s => s.trim()), type: g(2) };
      case 'assign': return { k, code, name: g(1), op: g(2), expr: g(3), pl: `${g(1)} ${g(2)} ${g(3)}` };
      default: return { k, code };
    }
  }
  return { k: 'bad', code };
};

/* ===== التعابير ===== */
const TK = /\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|'([^']*)'|([\p{L}\p{M}_][\p{L}\p{M}\p{N}_]*)|(<=|>=|<>|!=|==|&&|\|\||[-+*/%()<>=,!≤≥≠×÷]))/uy;
const WOP = { AND:'&&', ET:'&&', OR:'||', OU:'||', NOT:'!', NON:'!', MOD:'mod', DIV:'div' };
const WBL = { TRUE:true, VRAI:true, FALSE:false, FAUX:false };
const OPMAP = { '=':'==', '≤':'<=', '≥':'>=', '≠':'!=', '<>':'!=', '×':'*', '÷':'/', '%':'mod' };

function tokenize(s, bad) {
  const out = []; let p = 0;
  while (p < s.length) {
    TK.lastIndex = p;
    const m = TK.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(p))) break; throw bad(); }
    p = TK.lastIndex;
    if (m[1] !== undefined) out.push({ k: 'n', v: parseFloat(m[1]) });
    else if (m[2] !== undefined) out.push({ k: 's', v: m[2] });
    else if (m[3] !== undefined) out.push({ k: 's', v: m[3] });
    else if (m[4] !== undefined) {
      const u = L.fold(m[4]).toUpperCase();
      if (u in WOP) out.push({ k: 'o', v: WOP[u] });
      else if (u in WBL) out.push({ k: 'b', v: WBL[u] });
      else out.push({ k: 'i', v: m[4] });
    } else out.push({ k: 'o', v: OPMAP[m[5]] || m[5] });
  }
  return out;
}

P.expr = text => {
  const s = text.trim(), bad = () => err('errBadExpr', [s]);
  if (!s) throw bad();
  const tk = tokenize(s, bad), names = new Set(); let i = 0;
  const isO = (...v) => tk[i] && tk[i].k === 'o' && v.includes(tk[i].v);
  const mk = (o, a, b) => ({ t: 'b', o, a, b, s });
  const orE = () => { let a = andE(); while (isO('||')) { i++; a = mk('||', a, andE()); } return a; };
  const andE = () => { let a = notE(); while (isO('&&')) { i++; a = mk('&&', a, notE()); } return a; };
  const notE = () => { if (isO('!')) { i++; return { t: 'u', o: '!', a: notE(), s }; } return cmp(); };
  const cmp = () => { let a = add(); while (isO('==', '!=', '<', '>', '<=', '>=')) { const o = tk[i++].v; a = mk(o, a, add()); } return a; };
  const add = () => { let a = mul(); while (isO('+', '-')) { const o = tk[i++].v; a = mk(o, a, mul()); } return a; };
  const mul = () => { let a = un(); while (isO('*', '/', 'mod', 'div')) { const o = tk[i++].v; a = mk(o, a, un()); } return a; };
  const un = () => { if (isO('-', '+')) { const o = tk[i++].v; return { t: 'u', o, a: un(), s }; } return prim(); };
  const prim = () => {
    const x = tk[i++];
    if (!x) throw bad();
    if (x.k === 'n' || x.k === 's' || x.k === 'b') return { t: 'c', v: x.v, s };
    if (x.k === 'o' && x.v === '(') { const e = orE(); if (!isO(')')) throw bad(); i++; return e; }
    if (x.k !== 'i') throw bad();
    if (isO('(')) {
      i++; const args = [];
      if (!isO(')')) { do { args.push(orE()); } while (isO(',') && ++i); }
      if (!isO(')')) throw bad();
      i++;
      const f = L.fold(x.v).toLowerCase();
      if (!P.FUNCS.has(f)) throw err('errUnknownFunc', [x.v]);
      return { t: 'f', f, args, s };
    }
    names.add(x.v);
    return { t: 'v', n: x.v, s };
  };
  const ast = orE();
  if (i < tk.length) throw bad();
  return { ast, names, src: s };
};

/* ===== البرنامج ===== */
P.parse = src => {
  const items = [];
  src.split(/\r?\n/).forEach((raw, i) => {
    const { code } = P.splitComment(raw);
    if (!code) return;
    const c = P.classify(code); c.line = i + 1; items.push(c);
  });
  let pos = 0, name = '', varLine = 0;
  const decls = [], seen = new Set();
  const addDecl = c => {
    for (const nm of c.names) {
      if (RES.has(L.fold(nm).toUpperCase()) || L.typeOf(nm)) throw err('errReserved', [nm], c.line);
      if (seen.has(nm)) throw err('errDuplicate', [nm], c.line);
      const ty = L.typeOf(c.type);
      if (!ty) throw err('errUnknownType', [c.type], c.line);
      seen.add(nm); decls.push({ name: nm, type: ty, line: c.line });
    }
  };
  if (items[pos] && items[pos].k === 'algo') { name = items[pos].name; pos++; }
  if (items[pos] && items[pos].k === 'var') {
    const v = items[pos++]; varLine = v.line;
    if (v.rest) { const c = P.classify(v.rest); if (c.k !== 'decl') throw err('errSyntax', [v.code], v.line); c.line = v.line; addDecl(c); }
  }
  while (items[pos] && items[pos].k === 'decl') addDecl(items[pos++]);
  const b = items[pos];
  if (!b || b.k !== 'begin') throw err('errNoBegin', [], b ? b.line : (items.length ? items[items.length - 1].line : 1));
  const beginLine = b.line; pos++;
  const lim = items.length - 1;
  if (lim < pos || items[lim].k !== 'end') throw err('errNoEnd', [], items[items.length - 1].line);

  const chk = (n, line) => { if (!seen.has(n)) throw err('errUndeclared', [n], line); };
  const pe = (t, line) => {
    try { const r = P.expr(t); r.names.forEach(n => chk(n, line)); return r; }
    catch (e) { if (e instanceof AlgoError && e.line == null) e.line = line; throw e; }
  };
  const stmts = stops => {
    const out = [];
    while (pos < lim) { if (stops.includes(items[pos].k)) break; out.push(stmt()); }
    return out;
  };
  const expect = (k, closer, open) => {
    if (pos >= lim || items[pos].k !== k) throw err('errMissing', [closer], open);
    return items[pos++].line;
  };
  function stmt() {
    const it = items[pos++], id = 'L' + it.line;
    switch (it.k) {
      case 'assign': {
        chk(it.name, it.line);
        return { k: 'assign', id, line: it.line, endLine: it.line, name: it.name, expr: pe(it.expr, it.line).ast, text: it.code };
      }
      case 'read': {
        const names = P.splitArgs(it.pl).filter(Boolean);
        if (!names.length) throw err('errSyntax', [it.code], it.line);
        names.forEach(n => { if (!new RegExp('^' + ID + '$', 'u').test(n)) throw err('errSyntax', [it.code], it.line); chk(n, it.line); });
        return { k: 'read', id, line: it.line, endLine: it.line, names, text: it.code };
      }
      case 'print': {
        const args = it.pl ? P.splitArgs(it.pl).map(a => pe(a, it.line).ast) : [];
        return { k: 'print', id, line: it.line, endLine: it.line, args, text: it.code };
      }
      case 'if': {
        const mkB = c => ({ cond: pe(c.cond, c.line).ast, condText: c.cond, line: c.line, id: 'L' + c.line, text: c.code, body: null });
        const branches = [], first = mkB(it);
        first.body = stmts(['elseif', 'else', 'endif']); branches.push(first);
        while (pos < lim && items[pos].k === 'elseif') { const e = items[pos++], bb = mkB(e); bb.body = stmts(['elseif', 'else', 'endif']); branches.push(bb); }
        let elseBody = null, elseLine = 0;
        if (pos < lim && items[pos].k === 'else') { elseLine = items[pos].line; pos++; elseBody = stmts(['endif']); }
        const endLine = expect('endif', 'END_IF / FinSi', it.line);
        return { k: 'if', id, line: it.line, endLine, branches, elseBody, elseLine, text: it.code };
      }
      case 'while': {
        const cond = pe(it.cond, it.line).ast, body = stmts(['endwhile']);
        const endLine = expect('endwhile', 'END_WHILE / FinTantQue', it.line);
        return { k: 'while', id, line: it.line, endLine, cond, condText: it.cond, body, text: it.code };
      }
      case 'for': {
        chk(it.v, it.line);
        const a = pe(it.a, it.line).ast, bb = pe(it.b, it.line).ast, step = it.step ? pe(it.step, it.line).ast : null;
        const body = stmts(['endfor']);
        const endLine = expect('endfor', 'END_FOR / FinPour', it.line);
        return { k: 'for', id, line: it.line, endLine, v: it.v, a, b: bb, step, body, text: it.code };
      }
      case 'repeat': {
        const body = stmts(['until']);
        if (pos >= lim || items[pos].k !== 'until') throw err('errMissing', ['UNTIL / Jusqu\'à'], it.line);
        const u = items[pos++];
        return { k: 'repeat', id, line: it.line, endLine: u.line, untilLine: u.line, untilId: 'L' + u.line, untilText: u.code,
          cond: pe(u.cond, u.line).ast, condText: u.cond, body, text: it.code };
      }
      case 'bad': throw err('errSyntax', [it.code], it.line);
      default: throw err('errUnexpected', [it.code], it.line);
    }
  }
  const body = stmts([]);
  if (pos !== lim) throw err('errUnexpected', [items[pos].code], items[pos].line);
  return { name, decls, body, beginLine, endLine: items[lim].line, varLine };
};
})(typeof globalThis !== 'undefined' ? globalThis : self);
