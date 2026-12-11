// End-to-end tests: real Chrome, the real unpacked extension, real MathJax 2 and 3.
// Pages are served at https://moodle.colman.ac.il/... through request interception,
// so the extension's own match patterns are exercised. No network is used.
//
//   node test/run.js            all fixtures, MathJax 2 and 3
//   node test/run.js --shots    also save screenshots to test/out/
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright-core');
const fixtures = require('./fixtures');
const { page } = require('./page');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');
const MJ2 = path.join(ROOT, 'node_modules/mathjax');
const MJ3 = path.join(ROOT, 'node_modules/mathjax3/es5');
const OUT = path.join(__dirname, 'out');
const SHOTS = process.argv.includes('--shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);

const CHROME = require('./chrome').findChrome();

async function inspect(p, mj) {
  return p.evaluate((mj) => {
    const ques = Array.from(document.querySelectorAll('.que'));
    // visible text with formulas taken out
    const textOf = (el) => {
      const c = el.cloneNode(true);
      c.querySelectorAll('script, style, .MathJax, .MathJax_Display, .MathJax_Preview, .MJX_Assistive_MathML, mjx-container, textarea').forEach((x) => x.remove());
      return c.textContent;
    };
    let tex = [], display = [];
    if (mj === 2) {
      ques.forEach((q) => q.querySelectorAll('script[type^="math/tex"]').forEach((s) => {
        tex.push(s.text); display.push(/display/.test(s.type));
      }));
    } else {
      const items = Array.from(MathJax.startup.document.math)
        .filter((it) => it.typesetRoot && it.typesetRoot.closest('.que') && document.contains(it.typesetRoot))
        .sort((a, b) => (a.typesetRoot.compareDocumentPosition(b.typesetRoot) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
      tex = items.map((it) => it.math);
      display = items.map((it) => !!it.display);
    }
    const errors = document.querySelectorAll('.que .noError, .que mjx-merror, .que .MathJax_Error, .que merror').length;
    const pending = mj === 2 ? Array.from(document.querySelectorAll('.que script[type^="math/tex"]')).filter((s) => !s.MathJax || s.MathJax.state !== 2).length : 0;
    return {
      text: ques.map(textOf).join('\n'),
      tex, display, errors, pending,
      edits: +(document.documentElement.dataset.qmfEdits || 0),
      count: (sel) => 0,
      html: document.getElementById('page-content').innerHTML,
    };
  }, mj);
}

function norm(s) { return s.replace(/[\s ]+/g, ''); }

async function runEvent(p) {
  return p.evaluate(() => new Promise((resolve) => {
    const t = setTimeout(() => resolve(-1), 5000);
    document.addEventListener('quiz-math-fix:done', (e) => { clearTimeout(t); resolve(e.detail.edits); }, { once: true });
    document.dispatchEvent(new CustomEvent('quiz-math-fix:run'));
  }));
}

async function setMode(p, mode) {
  await p.evaluate((m) => document.dispatchEvent(new CustomEvent('quiz-math-fix:set', { detail: JSON.stringify(m) })), mode);
  await p.waitForTimeout(400);
}

// Chrome's id for an unpacked extension: sha256 of its path, first 32 hex digits mapped to a-p
function extensionId(dir) {
  const hex = require('crypto').createHash('sha256').update(fs.realpathSync(dir)).digest('hex').slice(0, 32);
  return hex.replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
}

async function settle(p, fx) {
  await p.waitForFunction(() => document.documentElement.dataset.moodleTypeset === '1', null, { timeout: 15000 });
  if (fx.inject) await p.waitForFunction(() => document.documentElement.dataset.injected === '1', null, { timeout: 5000 });
  // let the extension's debounced pass and MathJax finish
  await p.waitForTimeout(1600);
  await runEvent(p); // a serialized pass that also waits for pending typesetting
  await p.waitForTimeout(200);
}

(async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qmf-'));
  const ctx = await chromium.launchPersistentContext(userDir, {
    executablePath: CHROME,
    headless: false,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-sandbox', '--lang=he'],
    viewport: { width: 1280, height: 800 },
  });
  let current = null;
  await ctx.route('https://moodle.colman.ac.il/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/lib/mj2/')) {
      const f = path.join(MJ2, url.pathname.slice(9));
      if (fs.existsSync(f)) return route.fulfill({ path: f });
      return route.fulfill({ status: 404, body: '' });
    }
    if (url.pathname.startsWith('/lib/mj3/')) {
      const f = path.join(MJ3, url.pathname.slice(9));
      if (fs.existsSync(f)) return route.fulfill({ path: f });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: current });
  });
  await ctx.route(/^(?!https:\/\/moodle\.colman\.ac\.il\/).*/, (route) => {
    const u = route.request().url();
    if (u.startsWith('chrome') || u.startsWith('data:')) return route.continue();
    return route.abort();
  });

  if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
  let failed = 0, passed = 0;

  for (const mj of [2, 3]) {
    for (const fx of fixtures) {
      if (ONLY && !fx.name.includes(ONLY)) continue;
      const label = `MathJax ${mj} | ${fx.name}`;
      const problems = [];
      const p = await ctx.newPage();
      const logs = [];
      p.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
      p.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
      try {
        current = page(fx, mj);
        await p.goto('https://moodle.colman.ac.il/mod/quiz/attempt.php?attempt=1&cmid=1');
        await settle(p, fx);
        const r = await inspect(p, mj);

        // 1. formulas
        const got = r.tex.map(norm), want = fx.tex.map(norm);
        if (JSON.stringify(got) !== JSON.stringify(want)) {
          problems.push(`formulas differ\n      want: ${JSON.stringify(fx.tex)}\n      got:  ${JSON.stringify(r.tex)}`);
        }
        if (fx.display && JSON.stringify(r.display) !== JSON.stringify(fx.display)) {
          problems.push(`display flags: want ${JSON.stringify(fx.display)} got ${JSON.stringify(r.display)}`);
        }
        if (r.errors) problems.push(`${r.errors} MathJax error box(es)`);
        if (r.pending) problems.push(`${r.pending} formula(s) never typeset`);

        // 2. no raw TeX / delimiters / HTML residue left in the visible text
        let text = r.text;
        const allow = (fx.allow || []).slice().sort((a, b) => b.length - a.length);
        allow.forEach((a) => {
          if (!r.text.includes(a)) problems.push(`expected text missing: ${a}\n      text: ${JSON.stringify(r.text.replace(/\s+/g, ' '))}`);
        });
        allow.forEach((a) => { text = text.split(a).join(' '); });
        const leftovers = text.match(/\$\$|\\\(|\\\)|\\\[|\\\]|\\[a-zA-Z]{2,}|right;\s*"\s*>/g);
        if (leftovers) problems.push(`raw leftovers in text: ${JSON.stringify(leftovers)}`);

        // 3. formatting and form controls survive
        for (const [sel, n] of Object.entries(fx.keep || {})) {
          const c = await p.locator(`.que ${sel}`).count();
          if (c !== n) problems.push(`"${sel}" count ${c}, want ${n}`);
        }
        if (fx.textarea != null) {
          const v = await p.locator('.que textarea').inputValue();
          if (v !== fx.textarea) problems.push(`textarea changed: ${v}`);
        }
        if (await p.locator('.que input[type=radio]').count()) {
          await p.locator('.que input[type=radio]').first().check();
          if (!(await p.locator('.que input[type=radio]').first().isChecked())) problems.push('radio no longer works');
        }

        // 4. healthy pages are not edited; and a second pass is always a no-op
        if (fx.noEdits && r.edits) problems.push(`made ${r.edits} edit(s) on a page that needed none`);
        const again = await runEvent(p);
        if (again !== 0) problems.push(`second pass made ${again} edit(s) (not idempotent)`);

        // 5. "show original" puts back exactly what was there, and switching back restores the fix
        await setMode(p, { original: true });
        const orig = await p.evaluate(() => ({
          fixed: Array.from(document.querySelectorAll('.que .qmf-math, .que .qmf-removed')).length,
          shown: document.querySelectorAll('.que .qmf-orig').length,
          flag: document.documentElement.dataset.qmfOriginal,
        }));
        if (orig.fixed) problems.push(`show original: ${orig.fixed} fixed element(s) still on the page`);
        if (r.edits && !orig.shown) problems.push('show original: nothing was put back');
        if (orig.flag !== '1') problems.push('show original: data-qmf-original not set');
        if (await runEvent(p) !== 0) problems.push('show original: a pass ran while the original was shown');
        await setMode(p, { original: false });
        await runEvent(p);
        const back = await inspect(p, mj);
        if (JSON.stringify(back.tex.map(norm)) !== JSON.stringify(want)) {
          problems.push(`after show original and back, formulas differ\n      got: ${JSON.stringify(back.tex)}`);
        }
        if (await p.locator('.que .qmf-orig').count()) problems.push('after show original and back, originals still on the page');

        // 6. the report snapshot carries the original markup and nothing personal
        const snap = await p.evaluate(() => {
          const el = document.querySelector('.que');
          el.setAttribute('data-qmf-report-target', '');
          let res = null;
          document.addEventListener('quiz-math-fix:snapshot-result', (e) => { res = JSON.parse(e.detail); }, { once: true });
          document.dispatchEvent(new CustomEvent('quiz-math-fix:snapshot'));
          el.removeAttribute('data-qmf-report-target');
          return res;
        });
        if (!snap || snap.error) problems.push('snapshot failed: ' + (snap && snap.error));
        else {
          const bad = snap.html.match(/qmf|\s(name|id|value|for|checked|href)=/g);
          if (bad) problems.push(`snapshot keeps ${JSON.stringify([...new Set(bad)])}`);
          if (/[ב-ת]/.test(snap.masked)) problems.push('masked snapshot still has Hebrew words');
          (fx.reportHas || []).forEach((s) => { if (!snap.html.includes(s)) problems.push(`snapshot lacks original ${JSON.stringify(s)}`); });
          if (r.edits && !snap.fixed.length) problems.push('snapshot lists none of the formulas the extension made');
        }

        logs.filter((l) => !/favicon|ERR_FAILED|net::/.test(l)).forEach((l) => problems.push(l));
        if (SHOTS) await p.screenshot({ path: path.join(OUT, `mj${mj}-${fx.name}.png`), fullPage: true });
      } catch (e) {
        problems.push('exception: ' + e.message.split('\n')[0]);
      }
      await p.close();
      if (problems.length) {
        failed++;
        console.log(`FAIL  ${label}`);
        problems.forEach((x) => console.log('    - ' + x));
      } else {
        passed++;
        console.log(`ok    ${label}`);
      }
    }
  }

  // ---------------------------------------------------------------- popup, switch, report
  if (!ONLY || 'popup'.includes(ONLY)) {
    const fx = fixtures[0]; // stray delimiters: it has raw text that must come back
    for (const [label, check] of [
      ['popup | switch off leaves pages alone, switch on fixes them', async (popup, p) => {
        const problems = [];
        await popup.locator('#enabled').uncheck();
        await popup.waitForTimeout(200);
        current = page(fx, 2);
        await p.goto('https://moodle.colman.ac.il/mod/quiz/review.php?attempt=1&cmid=1');
        await p.waitForFunction(() => document.documentElement.dataset.moodleTypeset === '1', null, { timeout: 15000 });
        await p.waitForTimeout(2200);
        const off = await p.evaluate(() => ({
          edits: +(document.documentElement.dataset.qmfEdits || 0),
          math: document.querySelectorAll('.qmf-math').length,
          flag: document.documentElement.dataset.qmfOriginal,
        }));
        if (off.edits || off.math) problems.push(`switched off but made ${off.edits} edit(s)`);
        if (off.flag !== '1') problems.push('switched off but data-qmf-original is ' + off.flag);
        await popup.locator('#enabled').check();
        await p.waitForTimeout(800);
        await runEvent(p);
        const on = await inspect(p, 2);
        if (JSON.stringify(on.tex.map(norm)) !== JSON.stringify(fx.tex.map(norm))) problems.push(`switched on, formulas: ${JSON.stringify(on.tex)}`);
        return problems;
      }],
      ['popup | report: pick an answer, preview, open a prefilled GitHub issue', async (popup, p) => {
        const problems = [];
        current = page(fx, 2);
        await p.goto('https://moodle.colman.ac.il/mod/quiz/review.php?attempt=1&cmid=1');
        await settle(p, fx);
        await p.bringToFront();
        // what the popup's report button does, sent to the quiz tab
        await popup.evaluate(async () => {
          // tab URLs are hidden without the "tabs" permission: find the tab whose bridge answers
          for (const tab of await chrome.tabs.query({})) {
            const ok = await chrome.tabs.sendMessage(tab.id, { type: 'state' }).catch(() => null);
            if (ok) { await chrome.tabs.sendMessage(tab.id, { type: 'pick' }); return; }
          }
          throw new Error('no quiz tab answered');
        });
        const optB = p.locator('.que .answer .r1 .flex-fill');
        await optB.hover();
        if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, 'report-picker.png') }); }
        if (!(await optB.evaluate((el) => !!(el.closest('.qmf-pick-target') || el.querySelector('.qmf-pick-target'))))) problems.push('hovered answer is not highlighted');
        const radioBefore = await p.locator('#a1').isChecked();
        await optB.click();
        if ((await p.locator('#a1').isChecked()) !== radioBefore) problems.push('picking clicked through to the answer');
        const dlg = p.locator('qmf-ui .sheet');
        await dlg.waitFor({ timeout: 3000 });
        const preview = await p.locator('qmf-ui #qmf-preview').textContent();
        if (!preview.includes('right;"&gt;')) problems.push('preview lacks the original broken text: ' + preview.slice(0, 200));
        if (/qmf|\sname=|\sid=/.test(preview)) problems.push('preview keeps extension or form attributes');
        if (/[ב-ת]/.test(preview)) problems.push('preview shows Hebrew words');
        // the sheet must be styled (opaque, colored) and usable with real keys and clicks
        const look = await p.locator('qmf-ui .sheet').evaluate((el) => {
          const cs = getComputedStyle(el);
          const btn = getComputedStyle(el.querySelector('#qmf-open'));
          return { bg: cs.backgroundColor, inUi: !!el.closest('.ui'), btn: btn.backgroundColor };
        });
        if (!look.inUi) problems.push('dialog is outside the styled .ui wrapper');
        if (/rgba\(0, 0, 0, 0\)|transparent/.test(look.bg)) problems.push('dialog background is transparent: ' + look.bg);
        if (/rgba\(0, 0, 0, 0\)|transparent/.test(look.btn)) problems.push('main button has no color: ' + look.btn);
        await p.locator('qmf-ui #qmf-what').click();
        await p.keyboard.type('abc');
        if ((await p.locator('qmf-ui #qmf-what').inputValue()) !== 'abc') problems.push('typing in the description does not work');
        await p.locator('qmf-ui #qmf-toggle').click();
        if (!(await p.locator('qmf-ui #qmf-preview').isVisible())) problems.push('clicking "what will be sent" does not show it');
        await p.locator('qmf-ui #qmf-toggle').click();
        await p.locator('qmf-ui #qmf-what').fill('הנוסחה בתשובה ב׳ מופיעה כקוד');
        if (SHOTS) {
          await p.locator('qmf-ui #qmf-toggle').click();
          await p.waitForTimeout(350);
          await p.screenshot({ path: path.join(OUT, 'report-dialog.png') });
          await p.locator('qmf-ui #qmf-toggle').click();
        }
        // the network is blocked in tests, so read the URL from the request the new tab makes
        const [req] = await Promise.all([
          ctx.waitForEvent('request', (r) => r.url().startsWith('https://github.com/')),
          p.locator('qmf-ui #qmf-open').click(),
        ]);
        const u = new URL(req.url());
        if (u.origin + u.pathname !== 'https://github.com/oferhazanyesodot/quiz-math-fix/issues/new') problems.push('opened ' + req.url());
        const q = u.searchParams;
        if (q.get('template') !== 'broken-formula.yml') problems.push('no issue template');
        if (!(q.get('html') || '').includes('\\vee')) problems.push('issue html lacks the formula');
        if (q.get('what') !== 'הנוסחה בתשובה ב׳ מופיעה כקוד') problems.push('issue lacks the description');
        if (!/^\/mod\/quiz\/review\.php/.test(q.get('page') || '') || /attempt=/.test(req.url())) problems.push('page field: ' + q.get('page'));
        if (!/Quiz Math Fix \d/.test(q.get('env') || '')) problems.push('env field: ' + q.get('env'));
        for (const pg of ctx.pages()) if (pg !== p && pg !== popup) await pg.close();
        if (await p.locator('qmf-ui .sheet').count()) problems.push('dialog still open after opening GitHub');
        return problems;
      }],
    ]) {
      const popup = await ctx.newPage();
      const p = await ctx.newPage();
      let problems;
      try {
        await popup.goto(`chrome-extension://${extensionId(EXT)}/popup.html`);
        problems = await check(popup, p);
      } catch (e) {
        problems = ['exception: ' + e.message.split('\n')[0]];
      }
      await popup.close();
      await p.close();
      if (problems.length) { failed++; console.log(`FAIL  ${label}`); problems.forEach((x) => console.log('    - ' + x)); }
      else { passed++; console.log(`ok    ${label}`); }
    }
  }

  await ctx.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
