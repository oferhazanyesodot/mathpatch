// Renders the popup in each state (light and dark) with a stubbed chrome API,
// into test/out/popup-<state>-<scheme>.png, for checking the design by eye.
//   node tools/popup-shots.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'test/out');
const CHROME = process.env.CHROME || require('../test/chrome').findChrome();

const STATES = {
  fixed: { enabled: true, page: { questions: 3, mathjax: 2, edits: 17, original: false } },
  clean: { enabled: true, page: { questions: 3, mathjax: 2, edits: 0, original: false } },
  idle: { enabled: true, page: null },
  off: { enabled: false, page: null },
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new'] });
  for (const scheme of ['light', 'dark']) {
    for (const [name, st] of Object.entries(STATES)) {
      const ctx = await browser.newContext({ viewport: { width: 320, height: 600 }, deviceScaleFactor: 2, colorScheme: scheme, locale: 'he-IL' });
      const p = await ctx.newPage();
      await p.addInitScript((st) => {
        window.chrome = {
          runtime: { getManifest: () => ({ version: '2.1.0' }), lastError: null },
          storage: { local: { get: async () => ({ enabled: st.enabled }), set: async () => {} } },
          tabs: {
            query: (_q, cb) => cb([{ id: 1 }]),
            sendMessage: (_id, msg, cb) => cb(msg.type === 'state' ? st.page : { ok: true }),
          },
        };
      }, st);
      await p.goto('file://' + path.join(ROOT, 'extension/popup.html'));
      await p.waitForTimeout(300);
      const h = await p.evaluate(() => document.body.getBoundingClientRect().height);
      await p.screenshot({ path: path.join(OUT, `popup-${name}-${scheme}.png`), clip: { x: 0, y: 0, width: 320, height: Math.ceil(h) } });
      await ctx.close();
    }
  }
  await browser.close();
  console.log('saved to ' + path.relative(ROOT, OUT));
})();
