// Oversættelse mellem Words ligninger (OMML) og OpenMat: OMML -> lineær tekst, og MathML -> OMML.
'use strict';

const OMML = (() => {
  const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const kids = el => [...el.children];
  const child = (el, name) => kids(el).find(c => c.namespaceURI === M && c.localName === name);
  const prop = (el, prName, name) => {
    const pr = child(el, prName), p = pr && child(pr, name);
    return p ? (p.getAttributeNS(M, 'val') ?? p.getAttribute('m:val')) : null;
  };
  const wrap = s => (/^[\w.]+$/.test(s) ? s : `(${s})`);

  class Unsupported extends Error {}

  // Et OMML-element (fx m:oMath) -> lineær tekst som "(1)/(2)+sqrt(x)^(2)".
  function toLinear(el) {
    if (el.namespaceURI !== M) return kids(el).map(toLinear).join('');
    const part = name => { const c = child(el, name); return c ? toLinear(c) : ''; };
    switch (el.localName) {
      case 'r': return kids(el).filter(c => c.localName === 't').map(t => t.textContent).join('');
      case 'f': return `(${part('num')})/(${part('den')})`;
      case 'rad': {
        const deg = part('deg').trim();
        return deg && prop(el, 'radPr', 'degHide') !== '1' && prop(el, 'radPr', 'degHide') !== 'on'
          ? `root(${deg})(${part('e')})` : `sqrt(${part('e')})`;
      }
      case 'sSup': return `${wrap(part('e'))}^(${part('sup')})`;
      case 'sSub': return `${part('e')}_${part('sub')}`;
      case 'sSubSup': return `${part('e')}_${part('sub')}^(${part('sup')})`;
      case 'd': {
        const beg = prop(el, 'dPr', 'begChr') ?? '(', end = prop(el, 'dPr', 'endChr') ?? ')';
        const inner = kids(el).filter(c => c.localName === 'e').map(toLinear).join(',');
        if (beg === '|' && end === '|') return `abs(${inner})`;
        return beg === '' && end === '' ? inner : `(${inner})`;
      }
      case 'func': return `${part('fName').trim()}(${part('e')})`;
      case 'nary': throw new Unsupported('Summer og integraler kan OpenMat ikke beregne endnu.');
      case 'm': case 'eqArr': throw new Unsupported('Matricer og ligningssystemer kan OpenMat ikke beregne endnu.');
      default:
        if (el.localName.endsWith('Pr')) return ''; // egenskaber, ikke indhold
        return kids(el).map(toLinear).join('');
    }
  }

  // Alle ligninger i et stykke OOXML (fra getOoxml) som lineær tekst.
  function equationsIn(ooxml) {
    const doc = new DOMParser().parseFromString(ooxml, 'application/xml');
    return [...doc.getElementsByTagNameNS(M, 'oMath')]
      .filter(m => !m.parentElement || m.parentElement.localName !== 'oMath')
      .map(toLinear);
  }

  // ---------- MathML -> OMML ----------

  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const run = (text, upright) =>
    `<m:r>${upright ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<m:t xml:space="preserve">${esc(text)}</m:t></m:r>`;

  function fromMathMl(el) {
    const c = kids(el).map(fromMathMl);
    switch (el.localName) {
      case 'mi': return run(el.textContent, el.textContent.length > 1 || el.getAttribute('mathvariant') === 'normal');
      case 'mn': return run(el.textContent.replace('.', ','), true); // dansk decimalkomma
      case 'mo': case 'mtext': return run(el.textContent, true);
      case 'mspace': return run(' ', true);
      case 'mfrac': return `<m:f><m:num>${c[0]}</m:num><m:den>${c[1]}</m:den></m:f>`;
      case 'msqrt': return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${c.join('')}</m:e></m:rad>`;
      case 'mroot': return `<m:rad><m:deg>${c[1]}</m:deg><m:e>${c[0]}</m:e></m:rad>`;
      case 'msup': return `<m:sSup><m:e>${c[0]}</m:e><m:sup>${c[1]}</m:sup></m:sSup>`;
      case 'msub': return `<m:sSub><m:e>${c[0]}</m:e><m:sub>${c[1]}</m:sub></m:sSub>`;
      case 'msubsup': return `<m:sSubSup><m:e>${c[0]}</m:e><m:sub>${c[1]}</m:sub><m:sup>${c[2]}</m:sup></m:sSubSup>`;
      case 'semantics': return c[0] || '';
      case 'annotation': case 'annotation-xml': return '';
      default: return c.join('');
    }
  }

  // LaTeX -> <m:oMath> via MathLives MathML.
  function latexToOmml(latex) {
    const mml = MathLive.convertLatexToMathMl(latex).replace(/&nbsp;/g, '<mspace/>'); // HTML-entitet, ikke gyldig XML
    const doc = new DOMParser().parseFromString(`<math xmlns="http://www.w3.org/1998/Math/MathML">${mml}</math>`, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('kunne ikke oversætte til en Word-ligning');
    return `<m:oMath>${fromMathMl(doc.documentElement)}</m:oMath>`;
  }

  // En OOXML-pakke med ét afsnit, til Word.Range.insertOoxml. body er indholdet af <w:p>.
  function pkg(body) {
    return '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">'
      + '<pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml"><pkg:xmlData>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
      + '</Relationships></pkg:xmlData></pkg:part>'
      + '<pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"><pkg:xmlData>'
      + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">'
      + `<w:body><w:p>${body}</w:p></w:body></w:document></pkg:xmlData></pkg:part></pkg:package>`;
  }

  function selfTest() {
    const fails = [];
    const eq = (a, b, what) => { if (a !== b) fails.push(`${what}: fik ${a}, forventede ${b}`); };
    const omath = inner => `<w:p xmlns:w="w" xmlns:m="${M}"><m:oMath>${inner}</m:oMath></w:p>`;
    const r = t => `<m:r><m:t>${t}</m:t></m:r>`;
    eq(equationsIn(omath(`<m:f><m:num>${r('1')}</m:num><m:den>${r('2')}</m:den></m:f>${r('+x')}`))[0], '(1)/(2)+x', 'brøk');
    eq(equationsIn(omath(`<m:sSup><m:e>${r('x')}</m:e><m:sup>${r('2')}</m:sup></m:sSup>${r('−4=0')}`))[0], 'x^(2)−4=0', 'potens');
    eq(equationsIn(omath(`<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${r('2')}</m:e></m:rad>`))[0], 'sqrt(2)', 'kvadratrod');
    eq(equationsIn(omath(`<m:func><m:fName>${r('sin')}</m:fName><m:e><m:d><m:e>${r('30')}</m:e></m:d></m:e></m:func>`))[0], 'sin((30))', 'funktion');
    eq(equationsIn(omath(`<m:d><m:dPr><m:begChr m:val="|"/><m:endChr m:val="|"/></m:dPr><m:e>${r('-3')}</m:e></m:d>`))[0], 'abs(-3)', 'numerisk værdi');
    const om = latexToOmml('\\frac{1}{2}+\\sqrt{x}');
    eq(/<m:f>.*<m:num>.*1.*<\/m:num>.*<m:den>.*2.*<\/m:den>.*<\/m:f>/.test(om) && om.includes('<m:rad>'), true, 'LaTeX til OMML');
    const back = equationsIn(`<w:p xmlns:w="w" xmlns:m="${M}">${latexToOmml('x=\\frac{3}{5}\\approx 0{,}6\\ \\vee\\ x^{2}')}</w:p>`)[0];
    eq(back, 'x=(3)/(5)≈0,6 ∨ x^(2)', 'frem og tilbage');
    return fails;
  }

  return { equationsIn, toLinear, latexToOmml, pkg, Unsupported, selfTest };
})();
