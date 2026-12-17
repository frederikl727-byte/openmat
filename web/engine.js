// OpenMat-regnekernen: deles af appen og Word-tilføjelsen. Kræver nerdamer (global).
'use strict';

const OM = (() => {
  function matchParen(s, open) { // index for ')' der lukker s[open]
    let d = 0;
    for (let i = open; i < s.length; i++) {
      if (s[i] === '(') d++;
      else if (s[i] === ')' && --d === 0) return i;
    }
    return -1;
  }

  // Erstat hvert kald name(arg) med wrap(arg); arg behandles rekursivt.
  function rewriteCalls(s, re, wrap) {
    let out = '', i = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      const open = m.index + m[0].length - 1;
      const close = matchParen(s, open);
      if (close < 0) break;
      out += s.slice(i, m.index) + wrap(m, rewriteCalls(s.slice(open + 1, close), re, wrap));
      i = re.lastIndex = close + 1;
    }
    return out + s.slice(i);
  }

  // Lineær matematik (MathLives ascii-math eller tekst fra en Word-ligning) -> nerdamer.
  function toNerdamer(ascii, deg) {
    let s = ascii
      .replace(/[−–]/g, '-')         // Words minus
      .replace(/[⁡​⁢]/g, '')     // usynlige tegn fra Word
      .replace(/√/g, 'sqrt')
      .replace(/[≤]/g, '<=').replace(/[≥]/g, '>=')
      // "sin" skrevet som bogstaver giver "s i n": saml kendte funktionsnavne
      .replace(/\b(?:a ?r ?c ?)?(?:s ?i ?n|c ?o ?s|t ?a ?n|l ?o ?g|l ?n|s ?q ?r ?t|e ?x ?p|a ?b ?s)\b(?= ?[(\^]| [a-zA-Z0-9])/g, m => m.replace(/ /g, ''))
      .replace(/(\d),(\d)/g, '$1.$2')          // dansk decimalkomma
      .replace(/\bxx\b|·|⋅|×|∙/g, '*')
      .replace(/÷/g, '/')
      .replace(/π/g, 'pi')
      .replace(/\barc(sin|cos|tan)\b/g, 'a$1')
      .replace(/\b(sin|cos|tan)\s*\^\(?-1\)?/g, 'a$1')
      .replace(/\b(a?(?:sin|cos|tan)|log|ln|sqrt|abs|exp|root)\s+\(/g, '$1(') // "sin (x)"
      .replace(/\blog\b/g, 'log10')            // log er titalslogaritmen i dansk skole
      .replace(/\bln\b/g, 'log')
      .replace(/(\d)\s+(?=[a-zA-Z(])/g, '$1*')
      .replace(/\b(a?(?:sin|cos|tan)|log10|log|sqrt|abs|exp)\s+([a-zA-Z0-9.]+)/g, '$1($2)') // sin x -> sin(x)
      .replace(/([a-zA-Z0-9)])\s+(?=[a-zA-Z(])/g, '$1*'); // "a b" -> a*b
    s = s.replace(/root\((\d+)\)\(/g, 'nroot$1(');
    s = rewriteCalls(s, /nroot(\d+)\(/g, (m, a) => `nthroot(${a},${m[1]})`);
    if (deg) {
      s = rewriteCalls(s, /\b(a?)(sin|cos|tan)\(/g, (m, a) =>
        m[1] ? `(180/pi*a${m[2]}(${a}))` : `${m[2]}(pi/180*(${a}))`);
    }
    return s.trim();
  }

  function fmtNum(x, digits) {
    if (!isFinite(x)) return String(x);
    const r = Number(x.toPrecision(digits));
    const t = Math.abs(r) >= 1e12 || (r !== 0 && Math.abs(r) < 1e-6)
      ? r.toExponential(digits - 1).replace(/\.?0+e/, 'e').replace(/e([+-]\d+)/, '\\cdot 10^{$1}').replace('{+', '{')
      : String(r);
    return t.replace('.', '{,}');
  }

  function texOf(expr) {
    return nerdamer(expr).toTeX().replace(/(\d)\.(\d)/g, '$1{,}$2').replace(/\\cdot\s*\\left\(/g, '\\left(');
  }

  function approx(expr) { // tal eller null
    try {
      const t = nerdamer(expr).evaluate().text('decimals');
      const n = Number(t);
      return Number.isFinite(n) && /^-?[\d.e+-]+$/.test(t.trim()) ? n : null;
    } catch { return null; }
  }

  function splitEq(s) {
    const i = s.indexOf('=');
    return i < 0 ? null : [s.slice(0, i).trim(), s.slice(i + 1).trim()];
  }

  function freeVars(expr, vars) {
    try { return nerdamer(expr, vars).variables().filter(v => !(v in vars)); } catch { return []; }
  }

  const DEF_RE = /^[a-zA-Z]\w*(\([a-zA-Z](?:,[a-zA-Z])*\))?$/;

  // Navnet der defineres ("a" eller "f(x)"), eller null hvis e ikke er en definition.
  function defName(e) {
    const p = splitEq(e);
    return p && DEF_RE.test(p[0]) && p[1] ? p[0] : null;
  }

  // defs: nerdamer-strenge som "a=5" og "f(x)=a*x^2", i rækkefølge. Funktioner sættes globalt i nerdamer.
  function context(defs) {
    const vars = {};
    for (const d of defs) {
      const p = splitEq(d);
      if (!p) continue;
      const fm = p[0].match(/^([a-zA-Z]\w*)\(([a-zA-Z](?:,[a-zA-Z])*)\)$/);
      try {
        if (fm) nerdamer.setFunction(fm[1], fm[2].split(','), nerdamer(p[1], vars).toString());
        else if (/^[a-zA-Z]\w*$/.test(p[0])) vars[p[0]] = nerdamer(p[1], vars).toString();
      } catch { /* en forkert definition stopper ikke resten */ }
    }
    return vars;
  }

  class MathError extends Error {}

  // Beregn: returnerer LaTeX for resultatet, fx "=\frac{1}{2}\approx 0{,}5".
  function calc(e, vars, digits) {
    const parts = splitEq(e);
    if (parts) e = parts[1] || parts[0]; // "a = 2+3" beregner højresiden
    if (!e) throw new MathError('Der er ikke noget at beregne.');
    const exactStr = nerdamer(e, vars).toString(); // ikke simplify(): den laver √2 om til en lang brøk
    const n = freeVars(exactStr, {}).length ? null : approx(exactStr);
    if (n !== null && Math.abs(n - Math.round(n)) < 1e-9 * Math.max(1, Math.abs(n))) return '=' + fmtNum(Math.round(n), digits);
    if (n !== null && /\b(a?(sin|cos|tan)|log10|log)\(/.test(exactStr)) return '\\approx ' + fmtNum(n, digits); // ingen pæn eksakt form
    let out = '=' + texOf(exactStr);
    if (n !== null && !/^-?\d+$/.test(exactStr)) {
      const ap = fmtNum(n, digits);
      if (ap.replace('{,}', '.') !== exactStr) out += '\\approx ' + ap;
    }
    return out;
  }

  // Løs ligning: returnerer LaTeX som "\Leftrightarrow x=2 \vee x=-4".
  function solve(e, vars, digits, wanted) {
    const parts = splitEq(e);
    if (!parts) throw new MathError('Skriv en ligning med "=" for at løse den.');
    const free = freeVars(`(${parts[0]})-(${parts[1]})`, vars);
    if (!free.length) throw new MathError('Ligningen har ingen ukendt at løse for.');
    const v = wanted && free.includes(wanted) ? wanted : free.includes('x') ? 'x' : free[0];
    const lhs = nerdamer(parts[0], vars).toString(), rhs = nerdamer(parts[1], vars).toString();
    const seen = new Set();
    const sols = nerdamer.solve(`${lhs}=${rhs}`, v).symbol.elements
      .map(s => ({ s: s.toString(), n: approx(s.toString()) }))
      .filter(x => !/\bi\b/.test(nerdamer(x.s).evaluate().toString())) // kun reelle løsninger
      .filter(x => { const k = x.n === null ? x.s : x.n.toPrecision(8); return !seen.has(k) && seen.add(k); })
      .sort((a, b) => Math.abs(a.n ?? 0) - Math.abs(b.n ?? 0) || (a.n ?? 0) - (b.n ?? 0));
    if (!sols.length) throw new MathError(`Ingen reelle løsninger for ${v}.`);
    const MAX = 6; // shortcut: periodiske løsninger vises som de første få, ikke som generel løsning med n
    const shown = sols.slice(0, MAX).map(({ s, n }) => {
      if (n !== null && /\d{7,}/.test(s)) return `${v}\\approx ${fmtNum(n, digits)}`; // numerisk fundet
      return `${v}=${texOf(s)}` + (n !== null && !/^-?\d+$/.test(s) ? `\\approx ${fmtNum(n, digits)}` : '');
    });
    if (sols.length > MAX) shown.push('\\ldots');
    return '\\Leftrightarrow\\quad ' + shown.join('\\ \\vee\\ ');
  }

  // Graf: { expr, trigDeg, labelTex }. labelTex er null, når linjen selv er en god etiket.
  function plotFn(e, vars) {
    if (!e) throw new MathError('Skriv en funktion, fx x^2 eller f(x).');
    const parts = splitEq(e);
    const rhs = parts ? parts[1] : e;
    const expr = nerdamer(rhs, vars).toString();
    const bad = freeVars(expr, {}).filter(v => v !== 'x');
    if (bad.length) throw new MathError(`Kan ikke tegne: ${bad.join(', ')} er ikke defineret.`);
    const labelTex = parts && !/^[a-zA-Z]\w*(\(x\))?$/.test(parts[0]) ? texOf(expr) : null;
    return { expr, trigDeg: /pi\/180/.test(rhs), labelTex };
  }

  // ---------- Graf-tegning på et canvas ----------

  const COLORS = ['#c0392b', '#1f6fb2', '#2e8b57', '#8e44ad', '#d35400', '#16a085'];
  const DEFAULT_VIEW = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 };
  const TRIG_VIEW = { xmin: -360, xmax: 360, ymin: -2, ymax: 2 };

  function niceStep(range) {
    const raw = range / 10, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  }

  // Tegner akser og funktioner. W og H i CSS-pixels; scale er opløsning (fx devicePixelRatio).
  function drawPlot(cv, fns, v, W, H, scale) {
    cv.width = W * scale; cv.height = H * scale;
    const c = cv.getContext('2d');
    c.setTransform(scale, 0, 0, scale, 0, 0);
    const X = x => (x - v.xmin) / (v.xmax - v.xmin) * W, Y = y => (v.ymax - y) / (v.ymax - v.ymin) * H;
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.font = '11px "Segoe UI", system-ui, sans-serif'; c.lineWidth = 1;
    const sx = niceStep(v.xmax - v.xmin), sy = niceStep(v.ymax - v.ymin);
    const label = n => String(+n.toPrecision(6)).replace('.', ',');
    c.strokeStyle = '#e8e8e8'; c.fillStyle = '#666';
    const ax = Math.min(Math.max(X(0), 0), W - 1), ay = Math.min(Math.max(Y(0), 0), H - 1);
    for (let x = Math.ceil(v.xmin / sx) * sx; x <= v.xmax; x += sx) {
      c.beginPath(); c.moveTo(X(x), 0); c.lineTo(X(x), H); c.stroke();
      if (Math.abs(x) > sx / 2) c.fillText(label(x), X(x) + 2, Math.min(ay + 12, H - 3));
    }
    for (let y = Math.ceil(v.ymin / sy) * sy; y <= v.ymax; y += sy) {
      c.beginPath(); c.moveTo(0, Y(y)); c.lineTo(W, Y(y)); c.stroke();
      if (Math.abs(y) > sy / 2) c.fillText(label(y), Math.min(ax + 3, W - 30), Y(y) - 2);
    }
    c.strokeStyle = '#333'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(0, ay); c.lineTo(W, ay); c.moveTo(ax, 0); c.lineTo(ax, H); c.stroke();
    c.fillStyle = '#333';
    c.fillText('x', W - 10, ay - 4); c.fillText('y', ax + 5, 10);

    fns.forEach((f, i) => {
      let fn;
      try { fn = nerdamer(f.expr).buildFunction(['x']); } catch { return; }
      c.strokeStyle = COLORS[i % COLORS.length]; c.lineWidth = 2; c.beginPath();
      let pen = false, lastY = 0;
      for (let px = 0; px <= W; px += 0.5) {
        const y = fn(v.xmin + px / W * (v.xmax - v.xmin));
        const py = Y(y);
        if (!Number.isFinite(y) || (pen && Math.abs(py - lastY) > H)) { pen = false; continue; }
        pen ? c.lineTo(px, py) : c.moveTo(px, py);
        pen = true; lastY = py;
      }
      c.stroke();
    });
  }

  // Træk for at flytte, rul for at zoome, dobbeltklik for at nulstille. get/set læser og skriver visningen.
  function makeInteractive(cv, get, set, onEnd) {
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, v: { ...get() } }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      const v = drag.v, sx = (v.xmax - v.xmin) / cv.clientWidth, sy = (v.ymax - v.ymin) / cv.clientHeight;
      const dx = (e.clientX - drag.x) * sx, dy = (e.clientY - drag.y) * sy;
      set({ xmin: v.xmin - dx, xmax: v.xmax - dx, ymin: v.ymin + dy, ymax: v.ymax + dy });
    });
    cv.addEventListener('pointerup', () => { drag = null; onEnd(); });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const v = get(), k = e.deltaY > 0 ? 1.15 : 1 / 1.15, r = cv.getBoundingClientRect();
      const cx = v.xmin + (e.clientX - r.left) / r.width * (v.xmax - v.xmin);
      const cy = v.ymax - (e.clientY - r.top) / r.height * (v.ymax - v.ymin);
      set({ xmin: cx + (v.xmin - cx) * k, xmax: cx + (v.xmax - cx) * k, ymin: cy + (v.ymin - cy) * k, ymax: cy + (v.ymax - cy) * k });
      onEnd();
    }, { passive: false });
    cv.addEventListener('dblclick', () => { set(null); onEnd(); });
  }

  function selfTest() {
    const fails = [];
    const eq = (a, b, what) => { if (a !== b) fails.push(`${what}: fik ${a}, forventede ${b}`); };
    eq(toNerdamer('2,5+1', false), '2.5+1', 'decimalkomma');
    eq(toNerdamer('sin(30)', true), 'sin(pi/180*(30))', 'grader');
    eq(toNerdamer('arcsin(0.5)', true), '(180/pi*asin(0.5))', 'arcsin i grader');
    eq(toNerdamer('sin (30)', true), 'sin(pi/180*(30))', 'mellemrum før parentes');
    eq(toNerdamer('sin ^(-1)(0,5)', true), '(180/pi*asin(0.5))', 'sin^-1');
    eq(toNerdamer('s i n(x)', false), 'sin(x)', 'sin skrevet som bogstaver');
    eq(toNerdamer('pi r^2', false), 'pi*r^2', 'mellemrum er gange');
    eq(toNerdamer('a s', false), 'a*s', 'variabler der ligner sin');
    eq(toNerdamer('log(100)+ln(e)', false), 'log10(100)+log(e)', 'logaritmer');
    eq(toNerdamer('root(3)(8)', false), 'nthroot(8,3)', 'kubikrod');
    eq(toNerdamer('2x−3', false), '2x-3', 'Words minus');
    eq(approx(toNerdamer('sin(30)', true)), 0.5, 'sin 30 grader');
    eq(calc(toNerdamer('(3)/(4)+sqrt(2)', false), {}, 6), '=\\sqrt{2}+\\frac{3}{4}\\approx 2{,}16421', 'eksakt med kvadratrod');
    eq(calc('log10(1000)', {}, 6), '=3', 'heltal');
    eq(solve('x^2+2*x-8=0', {}, 6), '\\Leftrightarrow\\quad x=2\\ \\vee\\ x=-4', 'andengradsligning');
    eq(defName('f(x)=2*x'), 'f(x)', 'funktionsdefinition');
    eq(defName('x^2=4'), null, 'ligning er ikke definition');
    const v = context(['a=5', 'b=2*a']);
    eq(v.b, '10', 'definition bygger på definition');
    return fails;
  }

  return { toNerdamer, fmtNum, texOf, approx, splitEq, freeVars, defName, context, calc, solve, plotFn,
    MathError, COLORS, DEFAULT_VIEW, TRIG_VIEW, drawPlot, makeInteractive, selfTest };
})();
