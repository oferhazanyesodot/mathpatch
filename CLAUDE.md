# Quiz Math Fix: notes for agents

Chrome extension (MV3) that repairs broken LaTeX on Colman Moodle quiz pages. Read README.md for how the fixer works.

## Layout

- `extension/content.js`: the fixer. Runs in the page's MAIN world (it calls the page's MathJax 2 or 3). No chrome.* APIs here.
- `extension/bridge.js`: isolated world. Relays the on/off switch to content.js (off = show the page as Moodle sent it) through `quiz-math-fix:*` events on `document` (details are JSON strings), and runs the report picker and dialog.
- `extension/popup.*`: toolbar popup.
- `test/fixtures.js`: synthetic broken questions. `test/run.js`: end-to-end tests in real Chrome for Testing with the unpacked extension and real MathJax 2 and 3.

## Fixing a "broken-formula" issue

Issues come from the extension's report button and use `.github/ISSUE_TEMPLATE/broken-formula.yml`. The HTML field is the original markup of the broken part, before the extension changed anything. Hebrew letters are always masked as `א`, and personal attributes are stripped.

1. `node tools/issue-fixture.js <number>` prints a fixture skeleton from the issue.
2. Paste it into `test/fixtures.js` and make it reproduce the page:
   - A `<script type="math/tex...">` or `<mjx-container data-tex="...">` is a formula Moodle had already rendered. Write it back as `${eq('$$...$$')}` (or `\\(...\\)`) so the test page's MathJax renders it the same way.
   - Replace masked `א` text with short synthetic Hebrew. Never commit real question text from the course: it belongs to the college.
   - Set `tex` to every formula in document order as it should render, and `display` if it matters. Add `allow` for prose that must stay text, and `reportHas` for markup the report must keep.
3. `npm test -- --only=issue-<number>`: it must fail first, for the reason in the issue.
4. Fix `extension/content.js`, keeping every edit idempotent (the tests run a second pass and require 0 edits).
5. `npm test`: all fixtures × MathJax 2 and 3, plus the popup and report tests, must pass.
6. Bump `version` in `extension/manifest.json` and `package.json`. Open a PR that says `Fixes #<number>`.

## Rules

- Never add network requests, remote code, analytics or new permissions without asking: the store listing and PRIVACY.md promise none.
- Never change answers or form controls. Edits must not cross form controls, `code`/`pre`, or rendered formulas.
- `npm run build` packs `dist/quiz-math-fix-<version>.zip` for the Chrome Web Store, and refuses any file outside the manifest.
- `node tools/popup-shots.js` renders the popup in every state to `test/out/` for checking the design.
