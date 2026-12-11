// Packs extension/ into dist/quiz-math-fix-<version>.zip for the Chrome Web Store.
// Checks the manifest first and refuses to pack anything that is not part of the extension.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');
const m = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));

const problems = [];
if (m.manifest_version !== 3) problems.push('manifest_version must be 3');
if (!/^\d+(\.\d+){0,3}$/.test(m.version)) problems.push('bad version ' + m.version);
if (m.description.length > 132) problems.push(`description is ${m.description.length} chars (max 132)`);
if (m.name.length > 75) problems.push('name too long');
for (const f of Object.values(m.icons)) if (!fs.existsSync(path.join(EXT, f))) problems.push('missing ' + f);
for (const cs of m.content_scripts) for (const f of [...(cs.js || []), ...(cs.css || [])]) {
  if (!fs.existsSync(path.join(EXT, f))) problems.push('missing ' + f);
}
for (const f of [m.action && m.action.default_popup, ...Object.values((m.action && m.action.default_icon) || {})]) {
  if (f && !fs.existsSync(path.join(EXT, f))) problems.push('missing ' + f);
}
const allowed = new Set(['manifest.json', ...Object.values(m.icons),
  ...m.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]),
  ...(m.action ? [m.action.default_popup, ...Object.values(m.action.default_icon || {})] : []),
  'popup.js', 'popup.css']);
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue; // .DS_Store and friends from Finder never get packed
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(path.relative(EXT, p));
  }
})(EXT);
files.filter((f) => !allowed.has(f)).forEach((f) => problems.push('unexpected file in extension/: ' + f));
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const out = path.join(ROOT, 'dist', `quiz-math-fix-${m.version}.zip`);
if (fs.existsSync(out)) fs.unlinkSync(out);
execFileSync('zip', ['-X', '-q', out, ...files], { cwd: EXT });
console.log(`${path.relative(ROOT, out)}  (${files.length} files, ${fs.statSync(out).size} bytes)`);
