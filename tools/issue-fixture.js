// Turns a "broken formula" GitHub issue into a fixture skeleton for test/fixtures.js.
//   node tools/issue-fixture.js <issue number>
// Needs the gh CLI. Prints the fixture; paste it into test/fixtures.js, replace the
// masked text (א) with short synthetic Hebrew, and fill in `tex` with what must render.
const { execFileSync } = require('child_process');

const num = process.argv[2];
if (!/^\d+$/.test(num || '')) { console.error('usage: node tools/issue-fixture.js <issue number>'); process.exit(1); }
const issue = JSON.parse(execFileSync('gh', ['issue', 'view', num, '--json', 'title,body,url'], { encoding: 'utf8' }));

// issue forms render each field as "### <label>\n\n<value>"; code fields are fenced
const sections = {};
issue.body.split(/^### /m).slice(1).forEach((s) => {
  const nl = s.indexOf('\n');
  sections[s.slice(0, nl).trim()] = s.slice(nl + 1).trim();
});
const unfence = (s) => (s || '').replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '').trim();
const html = unfence(sections['HTML מקורי']);
const fixed = unfence(sections['מה התוסף הציג']);
const page = sections['עמוד'] || '';
if (!html) { console.error('no HTML field in issue ' + num); process.exit(1); }

const jsString = (s) => '`' + s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
console.log(`  {
    // ${issue.url}  (${page})
    // the extension showed: ${fixed.replace(/\n/g, ' | ') || 'nothing'}
    name: 'issue-${num}',
    html: \`<div class="que multichoice">\` + ${jsString(html)} + \`</div>\`,
    tex: [/* TODO: every formula in document order, as it should render */],
  },`);
