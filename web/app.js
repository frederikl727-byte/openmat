// OpenMat-dokumentet: linjer med tekst, matematik og grafer. Regningen ligger i engine.js.
'use strict';

const docEl = document.getElementById('doc');
const statusEl = document.getElementById('status');
const angleEl = document.getElementById('angle');
const digitsEl = document.getElementById('digits');
const STORE = 'openmat-doc';
const TAURI = window.__TAURI__; // sat, når OpenMat kører som desktop-app
let current = null; // sidst fokuserede blok
let filePath = null; // desktop-appen: filen dokumentet blev åbnet fra eller gemt i

// ---------- Matematik i en linje ----------

function exprOf(block) {
  return OM.toNerdamer(block.querySelector('math-field').getValue('ascii-math'), angleEl.value === 'deg');
}

// Definitioner over blokken `upto`.
function context(upto) {
  const defs = [];
  for (const b of docEl.querySelectorAll('.block.math[data-mode="def"]')) {
    if (b === upto) break;
    defs.push(exprOf(b));
  }
  return OM.context(defs);
}

function setResult(block, latex, isError) {
  block.dataset.result = latex || '';
  block.classList.toggle('error', !!isError);
  const r = block.querySelector('.result');
  r.innerHTML = '';
  if (latex) isError ? (r.textContent = latex) : (r.innerHTML = MathLive.convertLatexToMarkup(latex));
  save();
}

function needMath() {
  const a = document.activeElement?.closest?.('.block');
  if (a) current = a;
  if (current && current.classList.contains('math') && current.isConnected) return current;
  say('Klik først i en matematiklinje.');
  return null;
}

// Kører en regnehandling og viser resultat eller fejl i linjen.
function run(mode, fn, failText) {
  const b = needMath(); if (!b) return;
  setMode(b, mode);
  const e = exprOf(b);
  if (!e) return;
  try { setResult(b, fn(e, context(b), +digitsEl.value)); }
  catch (err) { setResult(b, err instanceof OM.MathError ? err.message : `${failText}: ${err.message}`, true); }
}

const calc = () => run('calc', OM.calc, 'Kan ikke beregne');
const solve = () => run('solve', (e, v, d) => '\\quad ' + OM.solve(e, v, d), 'Kan ikke løse');

function define() {
  const b = needMath(); if (!b) return;
  const name = OM.defName(exprOf(b));
  if (!name) return setResult(b, 'Skriv fx a=5 eller f(x)=2x+1 og tryk Definer.', true);
  setMode(b, 'def');
  setResult(b, '');
  say(`${name} er defineret og kan bruges i linjerne nedenfor.`);
}

function plot() {
  const b = needMath(); if (!b) return;
  try {
    const p = OM.plotFn(exprOf(b), context(b));
    let g = b.nextElementSibling;
    if (!g || !g.classList.contains('graph'))
      g = insertAfter(b, makeGraph({ fns: [], view: p.trigDeg ? { ...OM.TRIG_VIEW } : null }));
    if (b.classList.contains('error')) setResult(b, '');
    g.data.fns.push({ expr: p.expr, label: p.labelTex || b.querySelector('math-field').value });
    drawGraph(g);
    save();
  } catch (err) { setResult(b, err instanceof OM.MathError ? err.message : 'Kan ikke tegne: ' + err.message, true); }
}

function setMode(b, mode) {
  b.dataset.mode = mode;
  b.querySelector('.tag').textContent = mode === 'def' ? 'Definer:' : '';
}

// ---------- Blokke ----------

function blockShell(cls) {
  const d = document.createElement('div');
  d.className = 'block ' + cls;
  const del = document.createElement('button');
  del.className = 'del'; del.type = 'button'; del.title = 'Slet linje'; del.setAttribute('aria-label', 'Slet linje');
  del.textContent = '×';
  del.onclick = () => removeBlock(d);
  d.append(del);
  d.addEventListener('focusin', () => { current = d; });
  return d;
}

function makeText(html) {
  const d = blockShell('text');
  const t = document.createElement('div');
  t.className = 'txt'; t.contentEditable = 'true'; t.setAttribute('aria-label', 'Tekst');
  t.innerHTML = html || '';
  t.dataset.placeholder = 'Skriv tekst…';
  t.addEventListener('input', save);
  t.addEventListener('keydown', e => {
    if (e.key === 'Backspace' && !t.textContent && docEl.children.length > 1) { e.preventDefault(); removeBlock(d); }
  });
  d.append(t);
  return d;
}

function makeMath(latex, mode, result) {
  const d = blockShell('math');
  const tag = document.createElement('span'); tag.className = 'tag';
  const mf = document.createElement('math-field');
  mf.setAttribute('aria-label', 'Matematik');
  mf.value = latex || '';
  const r = document.createElement('span'); r.className = 'result';
  d.append(tag, mf, r);
  setMode(d, mode || 'calc');
  mf.addEventListener('input', () => { if (d.dataset.result) setResult(d, ''); save(); });
  if (result) {
    const isErr = !result.startsWith('=') && !result.startsWith('\\');
    setResult(d, result, isErr);
  }
  return d;
}

function insertAfter(ref, el) {
  if (ref && ref.isConnected) ref.after(el); else docEl.append(el);
  if (el.classList.contains('graph')) drawGraph(el);
  save();
  return el;
}

function focusBlock(b) {
  const el = b.querySelector('math-field, .txt') || b;
  current = b;
  document.activeElement?.blur(); // MathLive flytter fokus lidt forsinket: hurtige taster må ikke lande i den gamle linje
  el.focus();
}

function removeBlock(b) {
  const prev = b.previousElementSibling || b.nextElementSibling;
  b.remove();
  if (!docEl.children.length) docEl.append(makeMath());
  if (prev) focusBlock(prev);
  save();
}

// ---------- Graf ----------

function makeGraph(data) {
  const d = blockShell('graph');
  d.data = data;
  const cv = document.createElement('canvas');
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Graf');
  const legend = document.createElement('div'); legend.className = 'legend';
  const hint = document.createElement('div'); hint.className = 'hint';
  hint.textContent = 'Træk for at flytte · rul for at zoome · dobbeltklik for at nulstille';
  d.append(cv, legend, hint);
  d.tabIndex = -1;
  OM.makeInteractive(cv, () => d.data.view || OM.DEFAULT_VIEW, v => { d.data.view = v; drawGraph(d); }, save);
  return d;
}

function drawGraph(g) {
  const cv = g.querySelector('canvas');
  if (!cv.clientWidth) return;
  OM.drawPlot(cv, g.data.fns, g.data.view || OM.DEFAULT_VIEW, cv.clientWidth, cv.clientHeight, window.devicePixelRatio || 1);
  const legend = g.querySelector('.legend');
  legend.innerHTML = '';
  g.data.fns.forEach((f, i) => {
    const item = document.createElement('span');
    item.innerHTML = `<i style="background:${OM.COLORS[i % OM.COLORS.length]}"></i>` + MathLive.convertLatexToMarkup(f.label);
    const rm = document.createElement('button');
    rm.type = 'button'; rm.className = 'rm'; rm.textContent = '×'; rm.title = 'Fjern graf'; rm.setAttribute('aria-label', 'Fjern denne graf');
    rm.onclick = () => { g.data.fns.splice(i, 1); g.data.fns.length ? drawGraph(g) : removeBlock(g); save(); };
    item.append(rm);
    legend.append(item);
  });
}

// ---------- Gem og åbn ----------

function serialize() {
  return {
    app: 'OpenMat', version: 1,
    settings: { angle: angleEl.value, digits: digitsEl.value },
    blocks: [...docEl.children].map(b =>
      b.classList.contains('text') ? { type: 'text', html: b.querySelector('.txt').innerHTML }
      : b.classList.contains('math') ? { type: 'math', latex: b.querySelector('math-field').value, mode: b.dataset.mode, result: b.dataset.result || '' }
      : { type: 'graph', fns: b.data.fns, view: b.data.view })
  };
}

function load(data) {
  docEl.innerHTML = '';
  if (data.settings) { angleEl.value = data.settings.angle || 'deg'; digitsEl.value = data.settings.digits || '6'; }
  for (const b of data.blocks || []) {
    docEl.append(b.type === 'text' ? makeText(b.html)
      : b.type === 'graph' ? makeGraph({ fns: b.fns || [], view: b.view || null })
      : makeMath(b.latex, b.mode, b.result));
  }
  if (!docEl.children.length) docEl.append(makeMath());
  docEl.querySelectorAll('.graph').forEach(drawGraph);
}

function parseDoc(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data.blocks)) throw new Error('det er ikke en OpenMat-fil');
  return data;
}

let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(serialize())); }
    catch { say('Kunne ikke gemme automatisk. Brug "Gem" for at gemme som fil.'); }
  }, 300);
}

function docName() {
  return (docEl.querySelector('.txt')?.textContent.trim().slice(0, 40) || 'dokument').replace(/[\\/:*?"<>|]/g, '') + '.omat';
}

const FILTERS = [{ name: 'OpenMat-dokument', extensions: ['omat'] }];

async function saveFile(saveAs) {
  const text = JSON.stringify(serialize(), null, 1);
  if (TAURI) {
    try {
      const path = (!saveAs && filePath) || await TAURI.dialog.save({ defaultPath: docName(), filters: FILTERS });
      if (!path) return;
      await TAURI.core.invoke('write_file', { path, contents: text });
      filePath = path;
      say('Gemt.');
    } catch (err) { say('Kunne ikke gemme: ' + err); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = docName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function openFile() {
  if (!TAURI) return document.getElementById('file').click();
  try {
    const path = await TAURI.dialog.open({ multiple: false, filters: FILTERS });
    if (path) await openPath(path);
  } catch (err) { say('Kunne ikke åbne filen: ' + (err.message || err)); }
}

async function openPath(path) {
  load(parseDoc(await TAURI.core.invoke('read_file', { path })));
  filePath = path; save(); say('Åbnede dokumentet.');
}

function openPicked(file) {
  file.text().then(t => { load(parseDoc(t)); save(); say(`Åbnede ${file.name}.`); })
    .catch(err => say('Kunne ikke åbne filen: ' + err.message));
}

function newDoc() {
  if (!confirm('Starte et nyt dokument? Det nuværende forsvinder, hvis du ikke har gemt det som fil.')) return;
  filePath = null;
  load({ blocks: [{ type: 'text', html: '' }, { type: 'math', latex: '' }] });
  save(); focusBlock(docEl.firstElementChild);
}

function say(msg) {
  statusEl.textContent = msg;
  statusEl.classList.add('show');
  clearTimeout(say.t);
  say.t = setTimeout(() => statusEl.classList.remove('show'), 3500);
}

// ---------- Start ----------

const ACTIONS = {
  new: newDoc, open: openFile, save: () => saveFile(false), print: () => window.print(),
  text: () => focusBlock(insertAfter(current, makeText())),
  math: () => focusBlock(insertAfter(current, makeMath())),
  calc, solve, def: define, plot,
};
const KEYS = { b: 'calc', l: 'solve', d: 'def', g: 'plot', m: 'math', t: 'text' };

document.querySelector('.ribbon').addEventListener('click', e => {
  const act = e.target.closest('button')?.dataset.act;
  if (act) ACTIONS[act]();
});
// Knapper må ikke tage fokus fra den linje, man arbejder i.
document.querySelector('.ribbon').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });

// Fanges før MathLive, som ellers selv bruger Enter og Backspace.
window.addEventListener('keydown', e => {
  const mf = e.target.closest?.('math-field');
  const d = mf?.closest('.block');
  const k = e.key.toLowerCase();
  if (d && e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey) {
    e.preventDefault(); e.stopPropagation();
    focusBlock(insertAfter(d, makeMath()));
  } else if (d && e.key === 'Backspace' && !mf.value && docEl.children.length > 1) {
    e.preventDefault(); e.stopPropagation(); removeBlock(d);
  } else if (e.altKey && !e.ctrlKey && KEYS[k]) { e.preventDefault(); e.stopPropagation(); ACTIONS[KEYS[k]](); }
  else if (e.ctrlKey && k === 's') { e.preventDefault(); saveFile(e.shiftKey); }
  else if (e.ctrlKey && k === 'o') { e.preventDefault(); openFile(); }
  else if (e.ctrlKey && k === 'p') { e.preventDefault(); window.print(); }
}, true);

document.getElementById('file').addEventListener('change', e => { if (e.target.files[0]) openPicked(e.target.files[0]); e.target.value = ''; });
angleEl.addEventListener('change', save);
digitsEl.addEventListener('change', save);
window.addEventListener('resize', () => docEl.querySelectorAll('.graph').forEach(drawGraph));
window.addEventListener('beforeprint', () => docEl.querySelectorAll('.graph').forEach(drawGraph));

const WELCOME = {
  blocks: [
    { type: 'text', html: '<h2>Velkommen til OpenMat</h2>Skriv matematik i en linje og tryk <b>Beregn</b> (Alt+B), <b>Løs ligning</b> (Alt+L), <b>Definer</b> (Alt+D) eller <b>Graf</b> (Alt+G). Enter giver en ny linje.' },
    { type: 'math', latex: '\\frac{3}{4}+\\sqrt{2}' },
    { type: 'math', latex: 'a=5', mode: 'def' },
    { type: 'math', latex: 'f(x)=a\\cdot x^2-3x', mode: 'def' },
    { type: 'math', latex: 'f(x)=0' },
    { type: 'math', latex: 'f(x)' },
  ],
};

function start() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(STORE)); } catch { /* tomt eller ødelagt: start forfra */ }
  load(data && Array.isArray(data.blocks) ? data : WELCOME);
  if (TAURI) TAURI.core.invoke('opened_file').then(p => p && openPath(p))
    .catch(err => say('Kunne ikke åbne filen: ' + (err.message || err)));
  if (location.hash === '#test') {
    const fails = OM.selfTest();
    console[fails.length ? 'error' : 'log'](fails.length ? fails.join('\n') : 'OpenMat selvtest: alt ok');
  }
}

customElements.whenDefined('math-field').then(start);
if (!TAURI && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
