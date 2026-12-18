/* AlgoStudio V11 — lang.js : مفردات اللغة (إنجليزي/فرنسي مدرسي)، الأنواع، التحويل بين الصياغتين */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {};
const L = AS.Lang = {};

const FM = {'é':'e','è':'e','ê':'e','ë':'e','à':'a','â':'a','î':'i','ï':'i','ô':'o','ù':'u','û':'u','ç':'c',
  'É':'E','È':'E','Ê':'E','Ë':'E','À':'A','Â':'A','Î':'I','Ï':'I','Ô':'O','Ù':'U','Û':'U','Ç':'C','’':"'"};
L.fold = s => s.replace(/[éèêëàâîïôùûçÉÈÊËÀÂÎÏÔÙÛÇ’]/g, c => FM[c]);

L.TYPE_ALIAS = {
  ENTIER:'INTEGER', INTEGER:'INTEGER', INT:'INTEGER', 'صحيح':'INTEGER',
  REEL:'REAL', REAL:'REAL', FLOAT:'REAL', NUMBER:'REAL', NOMBRE:'REAL', 'حقيقي':'REAL',
  CAR:'CHAR', CARACTERE:'CHAR', CHAR:'CHAR', 'حرف':'CHAR',
  CHAINE:'STRING', STRING:'STRING', TEXTE:'STRING', 'سلسلة':'STRING', 'نص':'STRING',
  BOOLEEN:'BOOLEAN', BOOLEAN:'BOOLEAN', LOGIQUE:'BOOLEAN', 'منطقي':'BOOLEAN'
};
L.typeOf = w => L.TYPE_ALIAS[L.fold(String(w)).toUpperCase()] || null;
L.TYPES = ['INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN'];

L.KW = {
  en: { algo:'Algorithm', var:'VARIABLES', begin:'BEGIN', end:'END', if:'IF', then:'THEN', elseif:'ELSE IF', else:'ELSE',
    endif:'END_IF', while:'WHILE', do:'DO', endwhile:'END_WHILE', for:'FOR', from:'FROM', to:'TO', step:'STEP',
    endfor:'END_FOR', repeat:'REPEAT', until:'UNTIL', read:'READ', print:'PRINT',
    types:{INTEGER:'INTEGER',REAL:'REAL',CHAR:'CHAR',STRING:'STRING',BOOLEAN:'BOOLEAN'} },
  fr: { algo:'Algorithme', var:'Var', begin:'Début', end:'Fin', if:'Si', then:'Alors', elseif:'Sinon Si', else:'Sinon',
    endif:'FinSi', while:'Tant que', do:'Faire', endwhile:'FinTantQue', for:'Pour', from:'de', to:'à', step:'pas',
    endfor:'FinPour', repeat:'Répéter', until:"Jusqu'à", read:'Lire', print:'Écrire',
    types:{INTEGER:'Entier',REAL:'Réel',CHAR:'Caractère',STRING:'Chaîne',BOOLEAN:'Booléen'} }
};

/* أسماء الكتل تتبع لغة الكود الحالي */
L.BLOCKS = ['assign', 'read', 'print', 'if', 'while', 'for', 'repeat'];
L.BNAME = {
  en: { assign:'Assign', read:'Read', print:'Print', if:'If', elseif:'Else if', while:'While', for:'For', repeat:'Repeat' },
  fr: { assign:'Affecter', read:'Lire', print:'Écrire', if:'Si', elseif:'Sinon si', while:'Tant que', for:'Pour', repeat:'Répéter' }
};

L.detect = src => /^\s*(algorithme|d[eé]but|si\b|sinon|tant\s*_?que|pour\b|lire\b|[eé]crire|afficher|r[eé]p[eé]ter|fin\s*_?(si|pour|tant))/im.test(src) ? 'fr' : 'en';

/* سطر واحد من الحمولة (payload) */
L.line = (kind, pl, syn) => {
  const K = L.KW[syn] || L.KW.en, p = String(pl).trim();
  switch (kind) {
    case 'assign': return p;
    case 'read': return syn === 'fr' ? `${K.read}(${p})` : `${K.read} ${p}`;
    case 'print': return syn === 'fr' ? `${K.print}(${p})` : `${K.print} ${p}`;
    case 'if': return `${K.if} ${p} ${K.then}`;
    case 'elseif': return `${K.elseif} ${p} ${K.then}`;
    case 'while': return `${K.while} ${p} ${K.do}`;
    case 'for': return `${K.for} ${p} ${K.do}`;
    case 'until': return `${K.until} ${p}`;
    default: return p;
  }
};
L.defaults = (kind, v, syn) => { const K = L.KW[syn] || L.KW.en; return ({
  assign: `${v} ← 0`, read: v, print: v, if: `${v} > 0`, while: `${v} > 0`,
  for: `${v} ${K.from} 1 ${K.to} 5`, repeat: `${v} > 5` })[kind]; };
L.block = (kind, pl, v, syn) => {
  const K = L.KW[syn] || L.KW.en, body = `  ${L.line('print', v, syn)}`;
  switch (kind) {
    case 'if': return [L.line('if', pl, syn), body, K.endif];
    case 'while': return [L.line('while', pl, syn), `  ${v} ← ${v} - 1`, K.endwhile];
    case 'for': return [L.line('for', pl, syn), body, K.endfor];
    case 'repeat': return [K.repeat, `  ${v} ← ${v} + 1`, L.line('until', pl, syn)];
    default: return [L.line(kind, pl, syn)];
  }
};
L.snippet = (kind, v, syn) => L.block(kind, L.defaults(kind, v, syn), v, syn);

const W_FR = {AND:'ET', OR:'OU', NOT:'NON', TRUE:'VRAI', FALSE:'FAUX'};
const W_EN = {ET:'AND', OU:'OR', NON:'NOT', VRAI:'TRUE', FAUX:'FALSE'};
L.swap = (s, syn) => {
  const m = syn === 'fr' ? W_FR : W_EN;
  return s.split(/("[^"]*"|'[^']*')/).map((p, i) => i % 2 ? p : p.replace(/[A-Za-z]+/g, w => m[w.toUpperCase()] || w)).join('');
};

/* تحويل البرنامج كاملاً من صياغة إلى أخرى */
L.convert = (src, syn) => {
  const P = AS.Parser, K = L.KW[syn];
  return src.split(/\r?\n/).map(raw => {
    const { code, comment } = P.splitComment(raw);
    if (!code) return raw;
    const ind = raw.match(/^\s*/)[0], c = P.classify(code), sw = s => L.swap(s, syn);
    let o;
    switch (c.k) {
      case 'algo': o = `${K.algo} ${c.name}`.trim(); break;
      case 'var': o = K.var + (c.rest ? ' ' + c.rest : ''); break;
      case 'begin': o = K.begin; break;
      case 'end': o = K.end; break;
      case 'decl': o = `${c.names.join(', ')} : ${K.types[L.typeOf(c.type)] || c.type}`; break;
      case 'assign': o = `${c.name} ← ${sw(c.expr)}`; break;
      case 'read': o = L.line('read', c.pl, syn); break;
      case 'print': o = L.line('print', sw(c.pl), syn); break;
      case 'if': o = L.line('if', sw(c.cond), syn); break;
      case 'elseif': o = L.line('elseif', sw(c.cond), syn); break;
      case 'else': o = K.else; break;
      case 'endif': o = K.endif; break;
      case 'while': o = L.line('while', sw(c.cond), syn); break;
      case 'endwhile': o = K.endwhile; break;
      case 'for': o = L.line('for', `${c.v} ${K.from} ${sw(c.a)} ${K.to} ${sw(c.b)}${c.step ? ` ${K.step} ${sw(c.step)}` : ''}`, syn); break;
      case 'endfor': o = K.endfor; break;
      case 'repeat': o = K.repeat; break;
      case 'until': o = L.line('until', sw(c.cond), syn); break;
      default: o = code;
    }
    return ind + o + (comment ? '  ' + comment : '');
  }).join('\n');
};
})(typeof globalThis !== 'undefined' ? globalThis : self);
