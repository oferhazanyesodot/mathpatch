// Synthetic quiz fragments that reproduce the broken structures seen on real
// Colman Moodle pages (the course text itself is not copied).
// Each fixture: html of the questions, and what the page must look like after the fix.
//   tex:      TeX of every formula in the questions, in document order (whitespace-insensitive)
//   display:  optional, display flags in the same order
//   keep:     selector -> count that must survive (formatting, form controls)
//   allow:    literal strings that must still be visible as text (negative cases)
//   inject:   html appended to the first .que after load (tests the observer)
//   reportHas: strings the report snapshot of the question must contain (the original markup)

const q = (inner) => `<div class="que multichoice"><div class="formulation">${inner}</div></div>`;
const answer = (...opts) => `<div class="answer">${opts.map((o, i) =>
  `<div class="r${i}"><input type="radio" name="q1" id="a${i}" value="${i}"><div class="d-flex"><span class="answernumber">${'אבגד'[i]}. </span><div class="flex-fill">${o}</div></div></div>`).join('')}</div>`;
const eq = (inner) => `<span class="filter_mathjaxloader_equation">${inner}</span>`;

module.exports = [
  {
    name: 'stray-delimiters-around-rendered-math',
    html: q(`<div class="qtext"><p>מבין הפסוקים הבאים <u><strong>מי לא שקול</strong></u> לפסוק הבא \\( ${eq('<span class="nolink">$$p \\leftrightarrow q$$</span>')} \\)</p></div>` +
      answer(
        `\\( ${eq('<span class="nolink">$$\\neg(p \\oplus q)$$</span>')} \\)`,
        eq(`right;"&gt;<span class="nolink">\\( <span class="nolink">$$\n(p \\wedge \\neg q) \\vee(\\neg p \\wedge q)\n$$</span> \\)</span>`)
      ) +
      `<div class="outcome"><div class="rightanswer">התשובה הנכונה: ${eq('right;"&gt;<span class="nolink">\\( <span class="nolink">$$\n(p \\wedge \\neg q)\n$$</span> \\)</span>')}</div></div>`),
    tex: ['p \\leftrightarrow q', '\\neg(p \\oplus q)', '(p \\wedge \\neg q) \\vee(\\neg p \\wedge q)', '(p \\wedge \\neg q)'],
    keep: { 'u strong': 1, 'input[type=radio]': 2 },
    reportHas: ['right;"&gt;', '\\( '],
  },
  {
    name: 'dollar-delimiters-split-across-spans-and-br',
    html: q(`<div class="qtext"><div class="clearfix"><p>מבין הפסוקים הבאים מי שקול לפסוק הבא:<br>$$<br><span>\\neg p \\wedge \\neg q</span><br>$$</p></div></div>` +
      answer(
        eq('<p><span><span class="nolink"><span>$$</span><span>p \\oplus q</span><span>$$</span></span></span></p>'),
        eq('<p><span class="nolink">$$</span><br><span>(p \\vee q) \\rightarrow \\neg(p \\vee q)</span><br><span>$$</span></p>')
      )),
    tex: ['\\neg p \\wedge \\neg q', 'p \\oplus q', '(p \\vee q) \\rightarrow \\neg(p \\vee q)'],
    keep: { 'input[type=radio]': 2 },
  },
  {
    name: 'bare-tex-in-hebrew-feedback',
    html: q(`<div class="qtext"><p>שאלה רגילה בלי נוסחאות.</p></div>` +
      `<div class="outcome"><div class="feedback"><div class="generalfeedback"><div class="clearfix">` +
      `<p>פתרון:&nbsp;</p>` +
      `<p>p \\leftrightarrow q \\equiv_{\\text {לפי הגדרה }}(p \\rightarrow q) \\wedge(q \\rightarrow p)</p>` +
      `<p>ולכן:&nbsp;&nbsp;<span>(p \\wedge \\neg q) \\vee(\\neg p \\wedge q) הוא <strong>שלילת</strong> הפסוק&nbsp;&nbsp;p \\leftrightarrow q ולכן אינו שקול לו&nbsp;</span></p>` +
      `</div></div></div></div>`),
    tex: [
      'p \\leftrightarrow q \\equiv_{\\text {לפי הגדרה }}(p \\rightarrow q) \\wedge(q \\rightarrow p)',
      '(p \\wedge \\neg q) \\vee(\\neg p \\wedge q)',
      'p \\leftrightarrow q',
    ],
    keep: { strong: 1 },
    allow: ['ולכן', 'שלילת', 'ולכן אינו שקול לו'],
  },
  {
    name: 'array-proof-with-br-lines',
    html: q(`<div class="outcome"><div class="generalfeedback"><p><span><span class="nolink">$$</span><br><span>\\begin{array}{r}</span><br>` +
      `<span>\\neg p \\wedge \\neg q \\equiv_{D.M} \\neg(p \\vee q) \\\\</span><br><span>(p \\vee q) \\rightarrow \\neg(p \\vee q)</span><br>` +
      `<span>\\end{array}</span><br><span>$$</span></span><br><span>להפרכת שאר הסעיפים:</span><br><span>הפרכת ב׳: p=T,q=T&nbsp;</span><br><span>הפרכת ג׳: p=F,q=T</span></p></div></div>`),
    tex: ['\\begin{array}{r} \\neg p \\wedge \\neg q \\equiv_{D.M} \\neg(p \\vee q) \\\\ (p \\vee q) \\rightarrow \\neg(p \\vee q) \\end{array}'],
    allow: ['p=T,q=T', 'p=F,q=T', 'להפרכת שאר הסעיפים'],
    keep: { 'p br': 3 },
  },
  {
    name: 'missing-opening-dollars-and-backslash',
    html: q(`<div class="qtext">${eq('<p><span>מי מבין הבאים שקול לביטוי </span><span><span class="nolink">$$</span><span>p \\vee q$$</span></span></p>')}</div>` +
      answer(
        eq('<p><span class="nolink">$$\\left( {\\left( {p \\downarrow p} \\right) \\downarrow \\left( {q \\downarrow q} \\right)} \\right)$$</span></p>'),
        '<p>left( {\\left( {p \\downarrow p} \\right) \\downarrow q} \\right) \\downarrow (\\left( {p \\downarrow \\left( {q \\downarrow q} \\right)} \\right)$$</p>',
        '<p>left( {\\left( {p \\downarrow p} \\right) \\downarrow q} \\right)$$</p>'
      )),
    tex: [
      'p \\vee q',
      '\\left( {\\left( {p \\downarrow p} \\right) \\downarrow \\left( {q \\downarrow q} \\right)} \\right)',
      '\\left( {\\left( {p \\downarrow p} \\right) \\downarrow q} \\right) \\downarrow (\\left( {p \\downarrow \\left( {q \\downarrow q} \\right)} \\right)',
      '\\left( {\\left( {p \\downarrow p} \\right) \\downarrow q} \\right)',
    ],
    keep: { 'input[type=radio]': 3 },
    reportHas: ['<p>left( {\\left( {p \\downarrow p} \\right)'],
  },
  {
    name: 'display-dollars-inside-a-sentence',
    html: q(`<div class="qtext">${eq('<p><span>נסמן <span class="nolink">$$\\alpha&nbsp; = q \\vee r$$</span> , <span class="nolink">$$\\beta&nbsp; = \\left( {p \\vee q} \\right) \\wedge \\left( {\\neg p \\vee r} \\right)$$</span></span><br><span>מה נכון?&nbsp;</span></p>')}</div>` +
      answer(
        eq('<p><span class="nolink">$$\\alpha $$</span> שקול ל- <span class="nolink">$$\\beta $$</span></p>'),
        eq('<p>הקבוצה <span class="nolink">$$\\left\\{ { \\wedge , \\vee , \\to } \\right\\}$$</span> שלמה.</p>'),
        eq('<p><span class="nolink">$$\\left\\{ { \\vee , \\to } \\right\\}$$</span></p>')
      )),
    tex: ['\\alpha = q \\vee r', '\\beta = \\left( {p \\vee q} \\right) \\wedge \\left( {\\neg p \\vee r} \\right)', '\\alpha', '\\beta', '\\left\\{ { \\wedge , \\vee , \\to } \\right\\}', '\\left\\{ { \\vee , \\to } \\right\\}'],
    display: [false, false, false, false, false, true],
    keep: { 'input[type=radio]': 3 },
  },
  {
    name: 'healthy-page-is-left-alone',
    html: q(`<div class="qtext">${eq('<p>מבין הפסוקים <u>הבאים</u> מי שקול ל־\\(p \\wedge q\\)?</p>')}</div>` +
      answer(eq('<p>\\(q \\wedge p\\)</p>'), eq('<p>\\(p \\vee q\\)</p>'))),
    tex: ['p \\wedge q', 'q \\wedge p', 'p \\vee q'],
    noEdits: true,
    keep: { u: 1, 'input[type=radio]': 2 },
  },
  {
    name: 'not-math-is-not-touched',
    html: q(`<div class="qtext"><p>הקובץ נמצא ב־C:\\Users\\noa\\Desktop ולא בתיקייה אחרת.</p>` +
      `<p>בתוכנה כותבים <code>\\(x\\)</code> כדי לפתוח נוסחה.</p>` +
      `<p>Choose the left (first) option.</p>` +
      `<p>השתמשו ב־\\( כדי לפתוח נוסחה.</p></div>` +
      `<div class="ablock"><textarea name="essay">$$\\neg p$$ טיוטה</textarea></div>`),
    tex: [],
    noEdits: true,
    allow: ['C:\\Users\\noa\\Desktop', '\\(x\\)', 'the left (first) option', 'השתמשו ב־\\( כדי'],
    keep: { textarea: 1, code: 1 },
    textarea: '$$\\neg p$$ טיוטה',
  },
  {
    name: 'bare-tex-next-to-english-words',
    html: q(`<div class="qtext"><p>Prove that for every x \\in A the set is not empty.</p>` +
      `<p>לפי חוק De Morgan: \\neg(p \\wedge q) \\equiv \\neg p \\vee \\neg q</p>` +
      `<p>נתון x \\in A and y \\in B</p>` +
      `<p>\\sin x dx \\le \\int_0^1 f(x) dx</p></div>`),
    tex: ['x \\in A', '\\neg(p \\wedge q) \\equiv \\neg p \\vee \\neg q', 'x \\in A', 'y \\in B', '\\sin x dx \\le \\int_0^1 f(x) dx'],
    allow: ['Prove that for every', 'the set is not empty', 'De Morgan', 'and'],
    reportHas: ['Prove that for every x \\in A the set is not empty.'],
  },
  {
    // seen on a real review page: a proof typed as bare TeX, one <br> line per step,
    // wrapped in equation + aligned. It must become one formula, not one per line.
    name: 'multi-line-environment-without-delimiters',
    html: q(`<div class="outcome clearfix"><div class="feedback"><div class="generalfeedback"><div class="clearfix"><p dir="rtl">` +
      `<span style="font-size: 0.9375rem;">\\begin{equation}</span><br>` +
      `<span style="font-size: 0.9375rem;">\\begin{aligned}</span><br>` +
      `<span style="font-size: 0.9375rem;">&amp;&nbsp;\\mathrm{p}&nbsp;\\vee&nbsp;\\mathrm{q}&nbsp;\\equiv&nbsp;\\neg(\\neg(\\mathrm{p}&nbsp;\\vee&nbsp;\\mathrm{q}))&nbsp;\\equiv(\\mathrm{p}&nbsp;\\uparrow&nbsp;\\mathrm{p})&nbsp;\\uparrow(\\mathrm{q}&nbsp;\\uparrow&nbsp;\\mathrm{q})&nbsp;\\\\</span><br>` +
      `<span style="font-size: 0.9375rem;">&amp;&nbsp;\\equiv_{\\neg&nbsp;\\mathrm{a}=\\mathrm{a}&nbsp;\\downarrow&nbsp;\\mathrm{a}}&nbsp;((\\mathrm{p}&nbsp;\\downarrow&nbsp;\\mathrm{p})&nbsp;\\downarrow&nbsp;\\mathrm{q})</span><br>` +
      `<span style="font-size: 0.9375rem;">\\end{aligned}</span><br>` +
      `<span style="font-size: 0.9375rem;">\\end{equation}</span></p></div></div></div>` +
      `<div class="rightanswer">התשובה הנכונה: ${eq('<p dir="rtl"><span class="nolink">$$p \\downarrow q$$</span></p>')}</div></div>`),
    tex: [
      '\\begin{aligned} & \\mathrm{p} \\vee \\mathrm{q} \\equiv \\neg(\\neg(\\mathrm{p} \\vee \\mathrm{q})) \\equiv(\\mathrm{p} \\uparrow \\mathrm{p}) \\uparrow(\\mathrm{q} \\uparrow \\mathrm{q}) \\\\ & \\equiv_{\\neg \\mathrm{a}=\\mathrm{a} \\downarrow \\mathrm{a}} ((\\mathrm{p} \\downarrow \\mathrm{p}) \\downarrow \\mathrm{q}) \\end{aligned}',
      'p \\downarrow q',
    ],
    display: [true, true],
    keep: { 'p br': 0 },
    reportHas: ['\\begin{equation}</span><br>'],
  },
  {
    name: 'feedback-added-after-load',
    html: q(`<div class="qtext"><p>שאלה ${eq('\\(p\\)')}</p></div>`),
    inject: `<div class="outcome"><div class="generalfeedback"><p>תשובה: $$\\neg p \\vee q$$ ולכן p \\rightarrow q נכון.</p></div></div>`,
    tex: ['p', '\\neg p \\vee q', 'p \\rightarrow q'],
    display: [false, false, false],
  },
];
