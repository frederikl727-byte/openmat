// OpenMat i Word: læser ligningen ved markøren, regner med engine.js og skriver resultatet ind som Word-ligning.
// Bruges både af knapperne i båndet (commands.js) og af panelet (taskpane.js).
'use strict';

const WM = (() => {
  const settings = () => ({
    deg: (localStorage.getItem('openmat-angle') || 'deg') === 'deg',
    digits: +(localStorage.getItem('openmat-digits') || 6),
  });
  const DEF_RE = /^\s*Definer\s*:?\s*/i;

  // Første ligning i et afsnit som nerdamer-udtryk. Uden ligning bruges afsnittets tekst.
  function exprFrom(ooxml, text, deg) {
    const eqs = OMML.equationsIn(ooxml);
    const linear = eqs.length ? eqs[0] : text.replace(DEF_RE, '');
    return OM.toNerdamer(linear.trim(), deg);
  }

  // Definitioner skrevet som "Definer: a=5" i afsnit før `para`.
  async function definitions(context, para, deg) {
    const paras = context.document.body.paragraphs;
    paras.load('items/text');
    await context.sync();
    const cands = paras.items.filter(p => DEF_RE.test(p.text) && OM.splitEq(p.text));
    const where = cands.map(p => p.getRange('Whole').compareLocationWith(para.getRange('Whole')));
    await context.sync();
    const before = cands.filter((p, i) => where[i].value === 'Before');
    const oxs = before.map(p => p.getOoxml());
    await context.sync();
    return OM.context(before.map((p, i) => exprFrom(oxs[i].value, p.text, deg)));
  }

  // Afsnittet med markøren, dets udtryk og definitionerne over det.
  async function prepare(context) {
    const { deg } = settings();
    const para = context.document.getSelection().paragraphs.getFirst();
    const ox = para.getOoxml();
    para.load('text');
    await context.sync();
    const e = exprFrom(ox.value, para.text, deg);
    if (!e) throw new OM.MathError('Sæt markøren i en ligning først (Alt+= laver en ny ligning i Word).');
    return { para, e, vars: await definitions(context, para, deg) };
  }

  async function appendResult(context, para, latex) {
    para.insertOoxml(OMML.pkg('<w:r><w:t xml:space="preserve"> </w:t></w:r>' + OMML.latexToOmml(latex)), 'End');
    await context.sync();
  }

  const calc = () => Word.run(async context => {
    const { para, e, vars } = await prepare(context);
    const tex = OM.calc(e, vars, settings().digits);
    await appendResult(context, para, e.endsWith('=') ? tex.replace(/^=/, '') : tex); // brugeren har selv skrevet "="
  });

  const solve = () => Word.run(async context => {
    const { para, e, vars } = await prepare(context);
    await appendResult(context, para, '\\quad ' + OM.solve(e, vars, settings().digits));
  });

  const define = () => Word.run(async context => {
    const { para, e } = await prepare(context);
    if (!OM.defName(e)) throw new OM.MathError('Skriv fx a=5 eller f(x)=2x+1 i ligningen og tryk Definer.');
    para.load('text');
    await context.sync();
    if (!DEF_RE.test(para.text)) para.insertText('Definer: ', 'Start');
    await context.sync();
  });

  function plotPng(p) {
    const cv = document.createElement('canvas');
    OM.drawPlot(cv, [p], p.trigDeg ? OM.TRIG_VIEW : OM.DEFAULT_VIEW, 480, 320, 2);
    return cv.toDataURL('image/png').split(',')[1];
  }

  const plot = () => Word.run(async context => {
    const { para, e, vars } = await prepare(context);
    const pic = para.insertParagraph('', 'After').insertInlinePictureFromBase64(plotPng(OM.plotFn(e, vars)), 'Start');
    pic.width = 360; pic.height = 240;
    await context.sync();
  });

  // Indsæt en ny ligning (LaTeX fra panelet) som nyt afsnit efter markøren, evt. med resultat.
  // ascii er samme ligning som lineær tekst (MathLives ascii-math), bruges til at regne.
  const insertLatex = (latex, ascii, withResult) => Word.run(async context => {
    const { deg, digits } = settings();
    const para = context.document.getSelection().paragraphs.getFirst();
    const np = para.insertParagraph('', 'After');
    let full = latex;
    if (withResult) {
      await context.sync();
      const e = OM.toNerdamer(ascii, deg);
      const vars = await definitions(context, np, deg);
      full += OM.splitEq(e) && !OM.defName(e) ? '\\quad ' + OM.solve(e, vars, digits) : OM.calc(e, vars, digits);
    }
    np.insertOoxml(OMML.pkg(OMML.latexToOmml(full)), 'Replace');
    np.select('End');
    await context.sync();
  });

  // Fejlbesked til brugeren. Tekniske fejl får en kort forklaring foran.
  function message(err) {
    if (err instanceof OM.MathError || err instanceof OMML.Unsupported) return err.message;
    return 'OpenMat kunne ikke gøre det: ' + (err.message || err);
  }

  return { calc, solve, define, plot, insertLatex, message, settings };
})();
