// Panelet i Word: indstillinger, knapper til ligningen ved markøren, og et felt man kan skrive i og indsætte fra.
'use strict';

const $ = id => document.getElementById(id);
const statusEl = $('status');
let inOffice = false;

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

async function act(fn, okText) {
  if (!inOffice) return say('Panelet virker kun inde i Word.', true);
  say('Arbejder…');
  try { await fn(); say(okText); }
  catch (err) { say(WM.message(err), true); }
}

const ACTS = {
  calc: () => act(WM.calc, 'Beregnet.'),
  solve: () => act(WM.solve, 'Løst.'),
  plot: () => act(WM.plot, 'Grafen er indsat under ligningen.'),
  define: () => act(WM.define, 'Defineret. Den kan bruges i ligningerne nedenfor.'),
};

function setup() {
  const angle = $('angle'), digits = $('digits'), input = $('input'), preview = $('preview');
  angle.value = localStorage.getItem('openmat-angle') || 'deg';
  digits.value = localStorage.getItem('openmat-digits') || '6';
  angle.onchange = () => localStorage.setItem('openmat-angle', angle.value);
  digits.onchange = () => localStorage.setItem('openmat-digits', digits.value);

  document.querySelectorAll('[data-act]').forEach(b => { b.onclick = ACTS[b.dataset.act]; });

  // Forhåndsvisning uden dokumentets definitioner: giver et hurtigt svar, mens man skriver.
  input.addEventListener('input', () => {
    preview.innerHTML = '';
    const { deg, digits: d } = WM.settings();
    const e = OM.toNerdamer(input.getValue('ascii-math'), deg);
    if (!e) return;
    try {
      const tex = OM.splitEq(e) && !OM.defName(e) ? OM.solve(e, {}, d) : OM.calc(e, {}, d);
      preview.innerHTML = MathLive.convertLatexToMarkup(tex);
    } catch { /* ufærdig ligning: ingen forhåndsvisning */ }
  });

  const insert = withResult => {
    if (!input.value.trim()) return say('Skriv først en ligning i feltet.', true);
    act(() => WM.insertLatex(input.value, input.getValue('ascii-math'), withResult), 'Indsat i Word.');
  };
  $('insert').onclick = () => insert(false);
  $('insertCalc').onclick = () => insert(true);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); insert(e.ctrlKey); } });
}

Promise.all([customElements.whenDefined('math-field'), Office.onReady()]).then(([, info]) => {
  inOffice = info && info.host === Office.HostType.Word;
  setup();
  if (!inOffice) say('Åbn panelet fra fanen OpenMat i Word for at bruge det.');
});
