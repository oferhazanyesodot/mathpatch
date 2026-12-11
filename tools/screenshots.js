// Builds the Chrome Web Store images (1280x800 screenshots, 440x280 promo tile)
// from synthetic demo questions, rendered with and without the extension.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright-core');
const { page } = require('../test/page');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');
const OUT = path.join(ROOT, 'store');
const CHROME = require('../test/chrome').findChrome();
const eq = (inner) => `<span class="filter_mathjaxloader_equation">${inner}</span>`;
const opt = (i, html) => `<div><input type="radio" name="d" ${i === 0 ? 'checked' : ''}><div class="d-flex"><span>${'אבגד'[i]}. </span><div class="flex-fill">${html}</div></div></div>`;

const demos = {
  question: `<div class="que"><div class="formulation">
    <div class="qtext"><p>מבין הפסוקים הבאים <u><strong>מי לא שקול</strong></u> לפסוק הבא \\( ${eq('<span class="nolink">$$p \\leftrightarrow q$$</span>')} \\)</p></div>
    <div class="answer">
      ${opt(0, `\\( ${eq('<span class="nolink">$$\\neg(p \\oplus q)$$</span>')} \\)`)}
      ${opt(1, eq('<p><span class="nolink">$$</span><br><span>(p \\to q) \\wedge (q \\to p)</span><br><span>$$</span></p>'))}
      ${opt(2, '<p>left( {\\left( {p \\downarrow p} \\right) \\downarrow q} \\right)$$</p>')}
      ${opt(3, eq('<p>הקבוצה <span class="nolink">$$\\left\\{ { \\wedge , \\vee , \\to } \\right\\}$$</span> שלמה.</p>'))}
    </div></div></div>`,
  feedback: `<div class="que"><div class="formulation">
    <div class="outcome"><div class="generalfeedback">
      <p><strong>פתרון:</strong></p>
      <p>p \\leftrightarrow q \\equiv_{\\text {לפי הגדרה }}(p \\rightarrow q) \\wedge(q \\rightarrow p)</p>
      <p>ולכן:&nbsp;(p \\wedge \\neg q) \\vee(\\neg p \\wedge q) הוא שלילת הפסוק p \\leftrightarrow q ולכן אינו שקול לו.</p>
      <p><span><span class="nolink">$$</span><br><span>\\neg p \\wedge \\neg q \\equiv_{D.M} \\neg(p \\vee q)</span><br><span>$$</span></span></p>
    </div>
    <div class="rightanswer">התשובה הנכונה: ${eq('right;"&gt;<span class="nolink">\\( <span class="nolink">$$(p \\wedge \\neg q) \\vee(\\neg p \\wedge q)$$</span> \\)</span>')}</div>
    </div></div></div>`,
};

async function launch(withExt) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qmf-shot-'));
  const args = ['--headless=new', '--no-sandbox', '--lang=he', '--hide-scrollbars'];
  if (withExt) args.push(`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`);
  const ctx = await chromium.launchPersistentContext(dir, {
    executablePath: CHROME, headless: false, ignoreDefaultArgs: ['--disable-extensions'], args,
    viewport: { width: 600, height: 640 }, deviceScaleFactor: 2,
  });
  let body = '';
  await ctx.route('https://moodle.colman.ac.il/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/lib/mj2/')) return route.fulfill({ path: path.join(ROOT, 'node_modules/mathjax', u.pathname.slice(9)) });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
  });
  await ctx.route(/^(?!https:\/\/moodle\.colman\.ac\.il\/).*/, (r) => r.abort());
  return { ctx, set: (b) => { body = b; } };
}

async function shoot(env, html, file) {
  env.set(page({ name: 'demo', html }, 2).replace('max-width: 760px; margin: 24px auto;', 'max-width: 560px; margin: 16px auto;'));
  const p = await env.ctx.newPage();
  await p.goto('https://moodle.colman.ac.il/mod/quiz/attempt.php?demo=1');
  await p.waitForFunction(() => document.documentElement.dataset.moodleTypeset === '1');
  await p.waitForTimeout(2200);
  await p.locator('.que').screenshot({ path: file });
  await p.close();
}

const frame = (title, sub, before, after) => `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; font-family: "DejaVu Sans", sans-serif; background: #f5f6fb; display: flex; flex-direction: column; align-items: center; }
  h1 { margin: 34px 0 6px; font-size: 36px; color: #1f2a5c; }
  .sub { color: #4a5278; font-size: 19px; margin-bottom: 22px; }
  .cols { display: flex; gap: 28px; }
  .col { width: 596px; height: 620px; background: #fff; border-radius: 16px; box-shadow: 0 8px 28px rgba(31,42,92,.14); overflow: hidden; display: flex; flex-direction: column; }
  .tag { font-size: 20px; font-weight: bold; padding: 12px 20px; color: #fff; }
  .before .tag { background: #b84a4a; } .after .tag { background: #2f8a5b; }
  .img { flex: 1; display: flex; align-items: flex-start; justify-content: center; padding: 10px; overflow: hidden; }
  .img img { max-width: 576px; max-height: 560px; }
</style></head><body><h1>${title}</h1><div class="sub">${sub}</div>
<div class="cols"><div class="col before"><div class="tag">לפני</div><div class="img"><img src="${before}"></div></div>
<div class="col after"><div class="tag">אחרי</div><div class="img"><img src="${after}"></div></div></div></body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qmf-img-'));
  const plain = await launch(false);
  const fixed = await launch(true);
  for (const [k, html] of Object.entries(demos)) {
    await shoot(plain, html, path.join(tmp, `${k}-before.png`));
    await shoot(fixed, html, path.join(tmp, `${k}-after.png`));
  }
  await plain.ctx.close();
  await fixed.ctx.close();

  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const shots = [
    ['question', 'נוסחאות שבורות בשאלון? MathPatch מתקן אותן', 'קוד LaTeX גולמי, סימנים מיותרים ונוסחאות הפוכות – מוצגים כמו שצריך'],
    ['feedback', 'גם ההסברים אחרי ההגשה', 'LaTeX שנכתב בלי סימוני נוסחה מזוהה בתוך הטקסט העברי'],
  ];
  for (let i = 0; i < shots.length; i++) {
    const [k, t, s] = shots[i];
    const f = path.join(tmp, `${k}.html`);
    fs.writeFileSync(f, frame(t, s, `${k}-before.png`, `${k}-after.png`));
    await p.goto('file://' + f);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, `screenshot-${i + 1}.png`) });
  }
  // small promo tile 440x280
  const tile = path.join(tmp, 'tile.html');
  fs.copyFileSync(path.join(EXT, 'icons/icon128.png'), path.join(tmp, 'icon128.png'));
  fs.writeFileSync(tile, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { margin: 0; width: 440px; height: 280px; background-color: #3d50cf; background-image: linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px); background-size: 14px 14px; display: flex; align-items: center; justify-content: center; gap: 22px; font-family: "DejaVu Sans", sans-serif; color: #fff; }
    img { width: 112px; height: 112px; } h1 { margin: 0; font-size: 34px; } p { margin: 6px 0 0; font-size: 16px; opacity: .9; }
  </style></head><body><img src="icon128.png"><div><h1>MathPatch</h1><p>Readable math in Moodle quizzes</p></div></body></html>`);
  await p.setViewportSize({ width: 440, height: 280 });
  await p.goto('file://' + tile);
  await p.screenshot({ path: path.join(OUT, 'promo-small-440x280.png') });
  await b.close();
  console.log('store images written to', OUT);
})();
