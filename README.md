# MathPatch

A Chrome extension that fixes broken math (LaTeX) in Colman's Moodle quizzes.

Moodle quizzes sometimes show raw LaTeX like `\wedge` and `$$`, stray `\(` `\)` symbols, proofs split into one broken formula per line, or formulas reversed by right-to-left text. MathPatch fixes this automatically on every quiz page.

- **Automatic:** renders TeX that was never typeset, including TeX typed inside Hebrew or English sentences without delimiters, removes leftover delimiters and HTML residue, turns multi-line proofs (`\begin{equation}`, `\begin{aligned}`) into one formula, and shows formulas left-to-right next to the answer's radio button.
- **One switch:** off shows the quiz exactly as Moodle sent it.
- **Still broken?** Click the toolbar icon → "משהו עדיין שבור?" → pick the formula on the page. A [GitHub issue](https://github.com/oferhazanyesodot/mathpatch/issues/new?template=broken-formula.yml) opens with the original HTML of that part, without personal details, answers or grades, and with Hebrew words masked.

It only changes what you see. It never changes your answers, never sends anything by itself, and collects no data. See the [privacy policy](PRIVACY.md).

Not affiliated with Colman or Moodle. Moodle™ is a registered trademark of Moodle Pty Ltd.

## Install

From the Chrome Web Store, or unpacked: open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the `extension/` folder.

## Layout

```
extension/          what ships to the Web Store (only this is packed)
  manifest.json
  content.js        the fixer (runs in the page's world, next to MathJax)
  bridge.js         the switch and the report flow (runs in the extension's world)
  popup.*           the toolbar popup
  content.css       direction, alignment and scrolling of formulas
  icons/
test/
  fixtures.js       broken cases, rebuilt from the real page structures
  page.js           a Moodle-like page with MathJax 2 or 3, set up like Moodle's filter
  run.js            end-to-end tests in real Chrome with the extension loaded
  chrome.js         finds Chrome for Testing
tools/
  build.js          checks the manifest and packs dist/
  issue-fixture.js  turns a GitHub report into a fixture skeleton
  popup-shots.js    renders the popup in every state, light and dark
  screenshots.js    renders the store images from fixtures
  icons.py          draws the icons (cairocffi)
store/              texts and images for the Developer Dashboard
CLAUDE.md           instructions for agents that fix reports
```

## Development

```bash
npm install
npm test               # 11 cases × MathJax 2 and 3, plus popup and report tests
npm run test:shots     # the same, with screenshots in test/out/
npm run build          # tests, then dist/mathpatch-<version>.zip
npm run store-images   # store/screenshot-*.png and the promo tile
```

The tests need Chrome for Testing or Chromium: regular Chrome 137+ ignores `--load-extension`. They find Playwright's Chromium on their own (`npx playwright-core install chromium`), or set a path with `CHROME=/path/to/chrome npm test`.

## Publishing to the Chrome Web Store

Bump `"version"` in `extension/manifest.json` and push (or merge) to `main`. The [Publish workflow](.github/workflows/publish.yml) builds `dist/mathpatch-<version>.zip`, uploads it to the Chrome Web Store, submits it for review, then tags `v<version>` and makes a GitHub Release. Pushes that don't change the version publish nothing.

Google sign-in is keyless (Workload Identity Federation, service account `cws-publisher` in the "Chrome Web Store publishing" Google Cloud project; only this account's repos, on `main`, can use it). The repository variables `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `CWS_PUBLISHER_ID` and `CWS_EXTENSION_ID` hold the IDs; there are no secrets. Store listing text and images are still edited in the dashboard.

## How it works

1. Waits for Moodle's MathJax (version 2 or 3) to load, and gives Moodle's filter a second to finish.
2. Turns every block (`p`, `div`, `li`, ...) inside a `.que` into a string: text, `\n` for `<br>`, a placeholder for an already rendered formula, and a "wall" for nested blocks and form controls, so no match can cross them.
3. Searches that string with regular expressions for:
   - `$$..$$`, `\(..\)`, `\[..\]` that were never rendered
   - orphan delimiters next to a rendered formula
   - HTML residue such as `right;">`
   - environments written over several lines with no delimiters, from `\begin{x}` to its `\end{x}`
   - LaTeX with no delimiters inside Hebrew or English prose. It only counts if it uses a known math command, so `C:\Users\...` is left alone.
4. Turns each finding into a DOM Range that is replaced with a formula. Edits are applied from last to first, so formatting and elements outside the range survive. A range that contains a form control is never edited.
5. A `$$` (display) formula in the middle of a sentence becomes an inline formula.
6. A `MutationObserver` reruns the pass on content added later. The pass is idempotent: a second pass always changes nothing, and a test checks that.

Every change is recorded with what it replaced, so switching off puts the page back exactly as it was, and a report can carry the original broken HTML.

## When something new breaks

The easy way: the report button opens an issue with the original HTML. Then `node tools/issue-fixture.js <number>` prints a fixture skeleton, and [CLAUDE.md](CLAUDE.md) explains the rest to an agent.

By hand:

1. Copy the page's HTML structure (DevTools → Copy outerHTML of the `.que`) and replace the text with synthetic text.
2. Add a fixture to `test/fixtures.js` with the formulas that must render (`tex`).
3. `npm test`: the new test must fail. Fix `content.js` until every test passes.
4. Bump the version in `extension/manifest.json`, run `npm run build` and upload the zip.

Don't commit real question text from the course. It belongs to the college.

---

<p align="center">Made With ❤️ By OferLH</p>
