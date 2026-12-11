// Builds a Moodle-like quiz page around a fixture, with MathJax 2 or 3 set up the way Moodle does.
function page(fx, mj) {
  const head = mj === 2 ? `
    <script type="text/x-mathjax-config">
      MathJax.Hub.Config({
        skipStartupTypeset: true, messageStyle: "none",
        TeX: { extensions: ["noErrors.js", "noUndefined.js", "AMSmath.js", "AMSsymbols.js"] },
        tex2jax: { inlineMath: [["\\\\(", "\\\\)"]], displayMath: [["$$", "$$"], ["\\\\[", "\\\\]"]], preview: "TeX" },
        "HTML-CSS": { imageFont: null }
      });
    </script>
    <script src="/lib/mj2/MathJax.js?config=TeX-AMS-MML_HTMLorMML"></script>
    <script>
      // what Moodle's MathJax filter does: typeset only the equation spans, a bit after load
      window.addEventListener('load', function () { setTimeout(function () {
        document.querySelectorAll('.filter_mathjaxloader_equation').forEach(function (n) {
          MathJax.Hub.Queue(['Typeset', MathJax.Hub, n]);
        });
        MathJax.Hub.Queue(function () { document.documentElement.dataset.moodleTypeset = '1'; });
      }, 300); });
    </script>` : `
    <script>
      window.MathJax = {
        tex: { inlineMath: [['\\\\(', '\\\\)']], displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']], packages: {'[+]': ['noerrors', 'noundefined']} },
        loader: { load: ['[tex]/noerrors', '[tex]/noundefined'] },
        startup: { typeset: false }
      };
    </script>
    <script src="/lib/mj3/tex-chtml.js"></script>
    <script>
      window.addEventListener('load', function () { setTimeout(function () {
        MathJax.startup.promise.then(function () {
          return MathJax.typesetPromise(Array.from(document.querySelectorAll('.filter_mathjaxloader_equation')));
        }).then(function () { document.documentElement.dataset.moodleTypeset = '1'; });
      }, 300); });
    </script>`;
  const inject = fx.inject ? `
    <script>
      setTimeout(function () {
        document.querySelector('.que .formulation').insertAdjacentHTML('beforeend', ${JSON.stringify(fx.inject)});
        document.documentElement.dataset.injected = '1';
      }, 1500);
    </script>` : '';
  return `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>${fx.name}</title>
    <style>
      body { font-family: "Noto Sans Hebrew", "DejaVu Sans", sans-serif; background: #f5f6f8; margin: 0; }
      #page-content { max-width: 760px; margin: 24px auto; }
      .que { background: #fff; border: 1px solid #dee2e6; border-radius: 8px; padding: 20px 24px; margin-bottom: 16px; }
      .answer > div { display: flex; gap: 8px; align-items: flex-start; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px 12px; margin: 8px 0; background: #fafafa; }
      .answer .d-flex { display: flex; gap: 6px; flex: 1; }
      .answer .flex-fill { flex: 1; }
      .outcome { background: #fcefdc; border-radius: 6px; padding: 12px 16px; margin-top: 12px; color: #6a4a14; }
      p { margin: 0.4em 0; }
    </style>${head}</head>
    <body><div id="page-content">${fx.html}</div>${inject}</body></html>`;
}

module.exports = { page };
