/*
 * Quiz Math Fix - repairs broken LaTeX rendering in Moodle quiz pages.
 *
 * Runs in the page's MAIN world because it has to call the page's own MathJax.
 * It only touches text inside quiz questions (.que), never form controls, and
 * makes no network requests. bridge.js (isolated world) delivers the toolbar
 * switch, "show original" and report requests through events on document.
 *
 * How it works
 *   Every block (p, div, li, td, ...) inside a question is turned into a flat
 *   string model of its inline content:
 *     - text nodes        -> their text
 *     - <br>              -> "\n"
 *     - rendered formula  -> OBJ (U+FFFC)
 *     - nested blocks,
 *       form controls,
 *       code/pre          -> HARD (U+001D), nothing may match across it
 *   Problems are found with regexes on that string, turned into edits
 *   {start, end, replacement}, and applied with DOM Ranges from the last edit
 *   to the first, so formatting outside the edited ranges is preserved.
 */
(function () {
  'use strict';

  if (window.__quizMathFixLoaded) return;
  Object.defineProperty(window, '__quizMathFixLoaded', { value: true });

  var OBJ = '\ufffc';
  var HARD = '\u001d';
  var HEB = '\u0590-\u05ff\ufb1d-\ufb4f';

  var BLOCK_TAGS = /^(P|DIV|LI|UL|OL|TD|TH|TR|TABLE|TBODY|THEAD|TFOOT|H[1-6]|FIELDSET|LEGEND|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|FORM|DL|DT|DD|FIGURE|FIGCAPTION|CENTER)$/;
  var HARD_TAGS = /^(INPUT|TEXTAREA|SELECT|BUTTON|CODE|PRE|KBD|SAMP|SVG|MATH|IMG|VIDEO|AUDIO|IFRAME|OBJECT|CANVAS|NOSCRIPT|TEMPLATE)$/;
  // MathJax 2 output that is not the formula's identity (the script is)
  var MJ2_OUTPUT = /(^|\s)(MathJax|MathJax_Display|MathJax_Preview|MathJax_CHTML|MathJax_SVG|MathJax_SVG_Display|MathJax_PHTML|MJX_Assistive_MathML)(\s|$)/;
  var TEXT_CMD = /\\(text|mbox|mathrm|textrm|textbf|textit|operatorname)\s*\{[^{}]*\}/g;

  // ---------------------------------------------------------------- MathJax

  function mathJaxVersion() {
    var MJ = window.MathJax;
    if (!MJ) return 0;
    if (MJ.Hub && typeof MJ.Hub.Queue === 'function') return 2;
    if (MJ.startup && MJ.startup.promise && typeof MJ.typesetPromise === 'function') return 3;
    return 0;
  }

  function isMathScript(el) {
    return el.tagName === 'SCRIPT' && /^math\/tex/i.test(el.type || '');
  }

  function isObj(el) {
    return isMathScript(el) || el.tagName === 'MJX-CONTAINER';
  }

  function isMj2Output(el) {
    return typeof el.className === 'string' && MJ2_OUTPUT.test(el.className);
  }

  function isDisplayObj(el) {
    if (isMathScript(el)) return /mode\s*=\s*display/i.test(el.type);
    return el.getAttribute('display') === 'true';
  }

  // --------------------------------------------------------------- the model

  function buildModel(block) {
    var str = '';
    var entries = []; // {kind:'text'|'br'|'obj'|'hard', node, start, len}

    function walk(parent) {
      for (var n = parent.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          var t = n.nodeValue;
          if (t.length) {
            entries.push({ kind: 'text', node: n, start: str.length, len: t.length });
            str += t;
          }
        } else if (n.nodeType === 1) {
          var tag = n.tagName;
          if (isObj(n)) {
            entries.push({ kind: 'obj', node: n, start: str.length, len: 1 });
            str += OBJ;
          } else if (isMj2Output(n) || tag === 'SCRIPT' || tag === 'STYLE' || n.classList.contains('qmf-orig')) {
            // skipped: rendered output (its script stands for it) or non-content
          } else if (tag === 'BR') {
            entries.push({ kind: 'br', node: n, start: str.length, len: 1 });
            str += '\n';
          } else if (BLOCK_TAGS.test(tag) || HARD_TAGS.test(tag) || n.isContentEditable) {
            entries.push({ kind: 'hard', node: n, start: str.length, len: 1 });
            str += HARD;
          } else {
            walk(n);
          }
        }
      }
    }
    walk(block);
    return { block: block, str: str, entries: entries };
  }

  function entryAt(model, i) {
    var es = model.entries;
    for (var k = 0; k < es.length; k++) {
      if (i >= es[k].start && i < es[k].start + es[k].len) return es[k];
    }
    return null;
  }

  function setPoint(range, model, index, isEnd) {
    // isEnd: index is exclusive, so look at the char before it
    var e = entryAt(model, isEnd ? index - 1 : index);
    if (!e) return false;
    if (e.kind === 'text') {
      var off = index - e.start;
      if (isEnd) range.setEnd(e.node, off); else range.setStart(e.node, off);
    } else {
      if (isEnd) range.setEndAfter(e.node); else range.setStartBefore(e.node);
    }
    return true;
  }

  // ---------------------------------------------------------------- TeX text

  function repairTex(tex) {
    tex = tex
      .replace(/\u00a0/g, ' ')
      .replace(/\$\$/g, ' ')
      .replace(/(^|[^\\])\\[()]/g, '$1 ')          // stray \( \) inside, but not "\\("
      .replace(/(^|[^\\])\\[\[\]]/g, '$1 ')
      .replace(/(^|[^\\a-zA-Z])(left|right)(?=\s*(?:[()\[\]|.]|\\[{}]))/g, '$1\\$2')
      // top-level environments can't sit inside a formula: drop equation, make align aligned
      .replace(/\\(begin|end)\s*\{(?:equation|displaymath)\*?\}/g, ' ')
      .replace(/\\(begin|end)\s*\{(?:align|eqnarray)\*?\}/g, '\\$1{aligned}')
      .replace(/\\(begin|end)\s*\{gather\*?\}/g, '\\$1{gathered}')
      .replace(/\\(?:label|nonumber|notag)(?:\s*\{[^{}]*\})?/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var l = (tex.match(/\\left(?![a-zA-Z])/g) || []).length;
    var r = (tex.match(/\\right(?![a-zA-Z])/g) || []).length;
    if (l !== r) {
      tex = tex.replace(/\\(?:left|right)\s*(\\[{}]|[()\[\]|.])/g, function (_, d) { return d === '.' ? '' : d; });
    }
    return tex;
  }

  // Only treat undelimited text as TeX if it uses a real math command
  // (so things like  C:\Users\name  in a programming quiz are left alone)
  var MATH_CMDS = new RegExp('\\\\(?:' + [
    'wedge', 'vee', 'neg', 'lnot', 'land', 'lor', 'oplus', 'otimes', 'odot', 'uparrow', 'downarrow',
    'Uparrow', 'Downarrow', 'to', 'gets', 'rightarrow', 'leftarrow', 'leftrightarrow', 'Rightarrow',
    'Leftarrow', 'Leftrightarrow', 'longrightarrow', 'Longrightarrow', 'longleftrightarrow',
    'Longleftrightarrow', 'iff', 'implies', 'mapsto', 'equiv', 'sim', 'simeq', 'approx', 'cong',
    'ne', 'neq', 'le', 'leq', 'ge', 'geq', 'll', 'gg', 'pm', 'mp', 'times', 'div', 'cdot', 'circ',
    'bullet', 'in', 'notin', 'ni', 'subset', 'subseteq', 'supset', 'supseteq', 'subsetneq', 'cup',
    'cap', 'bigcup', 'bigcap', 'setminus', 'emptyset', 'varnothing', 'forall', 'exists', 'nexists',
    'mid', 'nmid', 'top', 'bot', 'models', 'vdash', 'infty', 'partial', 'nabla', 'sum', 'prod',
    'int', 'oint', 'lim', 'limsup', 'liminf', 'sup', 'inf', 'max', 'min', 'log', 'ln', 'exp', 'sin',
    'cos', 'tan', 'frac', 'dfrac', 'tfrac', 'binom', 'sqrt', 'left', 'right', 'big', 'Big', 'bigg',
    'overline', 'underline', 'bar', 'hat', 'tilde', 'vec', 'dot', 'mathbb', 'mathbf', 'mathcal',
    'mathrm', 'mathit', 'text', 'begin', 'end', 'ldots', 'cdots', 'dots', 'vdots', 'pmod', 'bmod',
    'mod', 'lfloor', 'rfloor', 'lceil', 'rceil', 'langle', 'rangle', 'lbrace', 'rbrace', 'aleph',
    'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'iota',
    'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'phi', 'varphi', 'chi', 'psi',
    'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Sigma', 'Phi', 'Psi', 'Omega'
  ].join('|') + ')(?![a-zA-Z])');

  function looksLikeTex(s) {
    return MATH_CMDS.test(s);
  }

  // English words in undelimited TeX: a run of 2+ words (one of them 3+ letters),
  // or a single connective. Words right after a command, "{", "_" or "^", or
  // right before "}", are TeX (\begin{array}, \mathrm{max}) and never count.
  var LATIN_WORD = '(?<![#{}A-Za-z0-9_^\\\\])[A-Za-z]{2,}(?![}A-Za-z0-9])';
  var LATIN_RUN = new RegExp(LATIN_WORD + '(?:[\\s\\u00a0.,:;\'"\\-]+' + LATIN_WORD + ')*', 'g');
  var STOPWORDS = /^(?:and|or|then|where|since|hence|thus|but|is|are|if|for|with|of|the|so|let|when)$/i;

  function hide(s) { return s.replace(/[^]/g, '#'); }

  function hasProse(s) {
    return new RegExp('[' + HEB + ']').test(s.replace(TEXT_CMD, ''));
  }

  // Is [start,end) the only real content on its line?
  function aloneOnLine(str, start, end) {
    var a = start, b = end;
    while (a > 0 && str[a - 1] !== '\n' && str[a - 1] !== HARD) a--;
    while (b < str.length && str[b] !== '\n' && str[b] !== HARD) b++;
    var rest = str.slice(a, start) + str.slice(end, b);
    return !/[^\s\u00a0.,:;]/.test(rest);
  }

  // ------------------------------------------------------------ finding edits

  function findEdits(model) {
    var str = model.str;
    var edits = [];
    var taken = [];

    function free(s, e) {
      for (var k = 0; k < taken.length; k++) if (s < taken[k][1] && e > taken[k][0]) return false;
      return true;
    }
    function add(s, e, rep) {
      if (e <= s || !free(s, e)) return;
      taken.push([s, e]);
      edits.push({ start: s, end: e, tex: rep && rep.tex, display: rep && rep.display });
    }

    var m, re;

    // 1. delimited formulas MathJax never rendered: $$..$$  \(..\)  \[..\]
    re = /\$\$([^\ufffc\u001d]*?)\$\$|\\\(([^\ufffc\u001d]*?)\\\)|\\\[([^\ufffc\u001d]*?)\\\]/g;
    while ((m = re.exec(str))) {
      var inner = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3];
      if (hasProse(inner)) { re.lastIndex = m.index + 2; continue; } // e.g. "$$ \u05e9\u05dc\u05d5\u05dd $$" between two formulas
      var tex = repairTex(inner);
      if (!tex) { add(m.index, re.lastIndex, null); continue; }
      add(m.index, re.lastIndex, { tex: tex, display: aloneOnLine(str, m.index, re.lastIndex) });
    }

    // 2. delimiters left behind next to a rendered formula
    re = /(\\\(|\\\[|\$\$)[ \t\u00a0\n]*(?=\ufffc)/g;
    while ((m = re.exec(str))) add(m.index, m.index + m[1].length, null);
    re = /\ufffc[ \t\u00a0\n]*(\\\)|\\\]|\$\$)/g;
    while ((m = re.exec(str))) {
      var ds = re.lastIndex - m[1].length;
      add(ds, re.lastIndex, null);
    }

    // 3. residue of a broken HTML attribute, e.g.  right;">
    re = /(?:text-align\s*:\s*)?(?:right|left|center|justify)\s*;\s*"\s*>/g;
    while ((m = re.exec(str))) add(m.index, re.lastIndex, null);

    // 4. an environment typed over several lines (<br>) with no delimiters, e.g. a proof:
    //    one formula from \begin{x} to its matching \end{x}, not one broken formula per line
    re = /\\begin\s*\{([a-zA-Z]+\*?)\}/g;
    while ((m = re.exec(str))) {
      var envEnd = matchingEnd(str, m[1], re.lastIndex);
      if (envEnd < 0) continue;
      var body = str.slice(m.index, envEnd);
      if (body.indexOf('\n') < 0 || /[\ufffc\u001d]/.test(body) || hasProse(body)) continue;
      var envTex = repairTex(body);
      if (envTex && free(m.index, envEnd)) {
        add(m.index, envEnd, { tex: envTex, display: aloneOnLine(str, m.index, envEnd) });
        re.lastIndex = envEnd;
      }
    }

    // 5. TeX written with no (or half) delimiters, split from the Hebrew prose
    var segRe = /[^\ufffc\u001d\n]+/g, seg;
    while ((seg = segRe.exec(str))) {
      findBareTex(seg[0], seg.index, str, add);
    }

    return edits;
  }

  // index just past the \end{name} that closes a \begin{name} ending at `from`, or -1
  function matchingEnd(str, name, from) {
    var esc = name.replace('*', '\\*');
    var tag = new RegExp('\\\\(begin|end)\\s*\\{' + esc + '\\}', 'g');
    tag.lastIndex = from;
    var depth = 1, t;
    while ((t = tag.exec(str))) {
      depth += t[1] === 'begin' ? 1 : -1;
      if (!depth) return tag.lastIndex;
    }
    return -1;
  }

  function findBareTex(text, offset, str, add) {
    if (!looksLikeTex(text)) return;
    // hide \text{...} so Hebrew inside it stays with the formula
    var masked = text.replace(TEXT_CMD, function (s) { return s.replace(/[^]/g, 'x'); });
    // prose separators: Hebrew runs, and English words (commands and \text{} hidden first)
    var seps = [], h;
    var heb = new RegExp('[' + HEB + ']+(?:[\\s\\u00a0.,:;\'"\\u05f3\\u05f4\\-]+[' + HEB + ']+)*', 'g');
    while ((h = heb.exec(masked))) seps.push([h.index, heb.lastIndex]);
    var latin = text.replace(TEXT_CMD, hide).replace(/\\[a-zA-Z]+/g, hide);
    while ((h = LATIN_RUN.exec(latin))) {
      var words = h[0].match(/[A-Za-z]+/g);
      var prose = words.length > 1 ? words.some(function (w) { return w.length > 2; }) : STOPWORDS.test(words[0]);
      if (prose) seps.push([h.index, LATIN_RUN.lastIndex]);
    }
    seps.sort(function (x, y) { return x[0] - y[0]; });
    var pieces = [], last = 0;
    seps.forEach(function (sp) {
      if (sp[0] > last) pieces.push([last, sp[0]]);
      last = Math.max(last, sp[1]);
    });
    if (last < masked.length) pieces.push([last, masked.length]);

    pieces.forEach(function (p) {
      var a = p[0], b = p[1];
      var piece = text.slice(a, b);
      if (!looksLikeTex(piece)) return;
      // trim prose punctuation and spaces at the edges
      while (a < b && /[\s\u00a0:;,.!?\-]/.test(text[a])) a++;
      while (b > a && /[\s\u00a0:;,!?\-]/.test(text[b - 1])) b--;
      var tex = repairTex(text.slice(a, b));
      if (!tex) return;
      var s = offset + a, e = offset + b;
      add(s, e, { tex: tex, display: aloneOnLine(str, s, e) });
    });
  }

  // ------------------------------------------------------------- applying
  //
  // Every change is recorded with what it replaced, so the page can be shown as it was
  // ("show original" / switched off) and a report can carry the original broken HTML.
  //   records[i] = {node, frag, report, ph}
  //     node    the element we inserted (a formula, or an empty marker for a pure removal)
  //     frag    a DocumentFragment that looks like what was there before
  //     report  optional HTML standing for the original in a report (display formulas)
  //     ph      the placeholder holding frag while the original is shown

  var records = [];

  function remember(node, frag, report) {
    node.setAttribute('data-qmf-id', String(records.length));
    records.push({ node: node, frag: frag, report: report || null, ph: null });
  }

  function makeMath(tex, display, version) {
    var wrap = document.createElement('span');
    wrap.className = 'qmf-math' + (display ? ' qmf-display' : '');
    if (version === 2) {
      var s = document.createElement('script');
      s.type = display ? 'math/tex; mode=display' : 'math/tex';
      s.text = tex;
      wrap.appendChild(s);
    } else {
      wrap.textContent = display ? '\\[' + tex + '\\]' : '\\(' + tex + '\\)';
    }
    return wrap;
  }

  function applyEdits(model, edits, version, created) {
    edits.sort(function (x, y) { return y.start - x.start; });
    var applied = 0;
    edits.forEach(function (ed) {
      var r = document.createRange();
      if (!setPoint(r, model, ed.start, false) || !setPoint(r, model, ed.end, true)) return;
      var frag = r.cloneContents();
      if (frag.querySelector && frag.querySelector('input,textarea,select,button,label input,[contenteditable]')) return;
      r.deleteContents();
      var node;
      if (ed.tex) {
        node = makeMath(ed.tex, ed.display, version);
        created.push(node);
      } else {
        node = document.createElement('span');
        node.className = 'qmf-removed';
      }
      r.insertNode(node);
      remember(node, frag);
      applied++;
    });
    return applied;
  }

  // A formula written with $$ (display) in the middle of a sentence: make it inline
  function inlineDisplayMath(model, version, created) {
    var changed = 0;
    model.entries.forEach(function (e) {
      if (e.kind !== 'obj' || !isDisplayObj(e.node)) return;
      if (aloneOnLine(model.str, e.start, e.start + 1)) return;
      var tex = getTex(e.node, version);
      if (tex == null) return;
      var node = makeMath(tex, false, version);
      var frag = document.createDocumentFragment();
      var report;
      if (version === 2) {
        // a static copy of the rendered display formula, for "show original"
        var outs = [];
        for (var p = e.node.previousSibling; p && p.nodeType === 1 && isMj2Output(p); p = p.previousSibling) outs.unshift(p);
        outs.forEach(function (o) { frag.appendChild(o.cloneNode(true)); });
        report = '<script type="math/tex; mode=display">' + escapeHtml(tex) + '</script>';
        removeMj2Output(e.node);
      } else {
        frag.appendChild(e.node.cloneNode(true));
        report = '<mjx-container display="true" data-tex="' + escapeHtml(tex) + '"></mjx-container>';
        try { window.MathJax.typesetClear([e.node]); } catch (err) { /* ignore */ }
      }
      e.node.parentNode.replaceChild(node, e.node);
      remember(node, frag, report);
      created.push(node);
      changed++;
    });
    return changed;
  }

  function getTex(obj, version) {
    if (version === 2) return obj.text;
    try {
      var items = window.MathJax.startup.document.getMathItemsWithin(obj);
      var it = items && (items[0] || (items.toArray && items.toArray()[0]));
      return it ? it.math : null;
    } catch (err) { return null; }
  }

  function removeMj2Output(script) {
    try {
      var jax = window.MathJax.Hub.getJaxFor(script);
      if (jax && jax.Remove) jax.Remove();
    } catch (err) { /* ignore */ }
    var prev = script.previousSibling;
    while (prev && prev.nodeType === 1 && isMj2Output(prev)) {
      var p = prev.previousSibling;
      prev.parentNode.removeChild(prev);
      prev = p;
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ------------------------------------------------------- showing the original

  var showingOriginal = false;

  function showOriginal() {
    if (showingOriginal) return;
    showingOriginal = true;
    for (var i = records.length - 1; i >= 0; i--) {
      var rec = records[i];
      if (!rec.node.isConnected) continue;
      var ph = document.createElement('span');
      // MathJax must not typeset the raw original again
      ph.className = 'qmf-orig tex2jax_ignore mathjax_ignore';
      ph.appendChild(rec.frag.cloneNode(true));
      rec.node.parentNode.replaceChild(ph, rec.node);
      rec.ph = ph;
    }
  }

  function hideOriginal() {
    if (!showingOriginal) return;
    showingOriginal = false;
    records.forEach(function (rec) {
      if (rec.ph && rec.ph.isConnected) rec.ph.parentNode.replaceChild(rec.node, rec.ph);
      rec.ph = null;
    });
  }

  // ------------------------------------------------------------------ report
  //
  // The original HTML of the question part around an element, with personal and
  // attempt details stripped, for a GitHub issue the user reviews before sending.

  var REPORT_REGION = '.answer > *, .qtext, .rightanswer, .specificfeedback, .generalfeedback, .numpartscorrect, .feedback, .formulation, .outcome, .que';
  var KEEP_ATTRS = /^(class|style|dir|lang|display|data-tex|colspan|rowspan|data-qmf-id)$/;
  var DROP = '.info, .questionflag, .im-feedback, img.icon, .accesshide, .sr-only, .visually-hidden, style, noscript, ' +
    'script:not([type^="math/tex"]), .MathJax_Preview, .MathJax, .MathJax_Display, .MathJax_CHTML, .MathJax_SVG, ' +
    '.MathJax_SVG_Display, .MathJax_PHTML, .MJX_Assistive_MathML';

  function snapshot(target, mask) {
    var version = mathJaxVersion();
    var region = target.closest(REPORT_REGION) || target;
    var que = region.closest('.que');
    var clone = region.cloneNode(true);

    // MathJax 3 output keeps no TeX in the DOM: put it back from MathJax
    if (version === 3) {
      var live = region.querySelectorAll('mjx-container');
      var copies = clone.querySelectorAll('mjx-container');
      for (var i = 0; i < copies.length && i < live.length; i++) {
        var tex = getTex(live[i], 3);
        var c = document.createElement('mjx-container');
        if (live[i].getAttribute('display') === 'true') c.setAttribute('display', 'true');
        if (tex != null) c.setAttribute('data-tex', tex);
        copies[i].parentNode.replaceChild(c, copies[i]);
      }
    }

    // put back what the extension replaced (records can nest, so repeat)
    var fixedTex = [];
    records.forEach(function (rec) {
      if (rec.node.isConnected && region.contains(rec.node)) {
        var s = rec.node.querySelector('script');
        var t = s ? s.text : (getTex(rec.node.querySelector('mjx-container') || rec.node, version) || '');
        if (t) fixedTex.push(t);
      }
    });
    Array.prototype.forEach.call(clone.querySelectorAll('.qmf-orig'), function (ph) {
      ph.replaceWith.apply(ph, Array.prototype.slice.call(ph.childNodes));
    });
    for (var round = 0; round < 20; round++) {
      var ours = clone.querySelectorAll('[data-qmf-id]');
      if (!ours.length) break;
      Array.prototype.forEach.call(ours, function (el) {
        var rec = records[+el.getAttribute('data-qmf-id')];
        if (!rec || !el.parentNode) { if (el.parentNode) el.parentNode.removeChild(el); return; }
        if (rec.report) {
          var tpl = document.createElement('template');
          tpl.innerHTML = rec.report;
          el.parentNode.replaceChild(tpl.content, el);
        } else {
          el.parentNode.replaceChild(rec.frag.cloneNode(true), el);
        }
      });
    }

    // strip what is personal or not needed
    Array.prototype.forEach.call(clone.querySelectorAll(DROP), function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    var all = [clone].concat(Array.prototype.slice.call(clone.querySelectorAll('*')));
    all.forEach(function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        var keep = KEEP_ATTRS.test(a.name) || (a.name === 'type' && /^(SCRIPT|INPUT)$/.test(el.tagName));
        if (!keep || a.name === 'data-qmf-id') el.removeAttribute(a.name);
      });
      if (el.hasAttribute('class')) {
        var cls = el.className.split(/\s+/).filter(function (c) {
          return c && !/^(qmf-|correct$|incorrect$|partiallycorrect$|notanswered$|answersaved$)/.test(c);
        }).join(' ');
        if (cls) el.setAttribute('class', cls); else el.removeAttribute('class');
      }
      if (el.tagName === 'TEXTAREA') el.textContent = '';
    });
    var walker = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
    var comments = [];
    while (walker.nextNode()) comments.push(walker.currentNode);
    comments.forEach(function (n) { n.parentNode.removeChild(n); });

    var html = clone.outerHTML;
    var masked = html.replace(/>([^<]*)</g, function (s, text) {
      return '>' + text.replace(new RegExp('[' + HEB + ']', 'g'), 'א') + '<';
    }).replace(/(data-tex="[^"]*")/g, function (s) { return s.replace(new RegExp('[' + HEB + ']', 'g'), 'א'); });

    return {
      html: html,
      masked: masked,
      fixed: fixedTex,
      qtype: que ? (que.className.split(/\s+/).filter(function (c) { return c && c !== 'que' && !/^(deferred|interactive|immediate|adaptive|notyet|complete|correct|incorrect|partially|answer|saved|not|state)/.test(c); }).join(' ')) : '',
      mathjax: version,
      attempt: /\/mod\/quiz\/attempt\.php/.test(location.pathname),
      path: location.pathname
    };
  }

  // ---------------------------------------------------------------- the pass

  function blocksIn(root) {
    var list = [root];
    root.querySelectorAll('*').forEach(function (el) {
      if (BLOCK_TAGS.test(el.tagName) && !el.closest('.MathJax, .MathJax_Display, mjx-container, [contenteditable], .qmf-orig')) list.push(el);
    });
    return list;
  }

  function pass() {
    var version = mathJaxVersion();
    if (!version || paused()) return { edits: 0, created: [] };
    var created = [];
    var count = 0;
    document.querySelectorAll('.que').forEach(function (que) {
      blocksIn(que).forEach(function (block) {
        var model = buildModel(block);
        if (!model.entries.length) return;
        var edits = findEdits(model);
        if (edits.length) {
          count += applyEdits(model, edits, version, created);
          model = buildModel(block);
        }
        count += inlineDisplayMath(model, version, created);
      });
    });
    return { edits: count, created: created };
  }

  // --------------------------------------------------------- scheduling

  var observer = null;
  var timer = null;
  var chain = Promise.resolve();
  var totalEdits = 0;
  var started = false;
  var enabled = true;        // the toolbar switch, delivered by bridge.js
  var wantOriginal = false;  // "show original" for this page

  function paused() { return !enabled || wantOriginal; }

  // Runs fn between MathJax jobs; fn gets a finish callback
  function serial(fn) {
    var version = mathJaxVersion();
    var MJ = window.MathJax;
    if (version === 2) {
      MJ.Hub.Queue(function () { fn(null); });
    } else if (version === 3) {
      // our own chain: calling typesetPromise from inside startup.promise would deadlock
      chain = chain
        .then(function () { return MJ.startup.promise; })
        .then(function () { return new Promise(function (resolve) { fn(resolve); }); })
        .catch(function () { /* keep the chain alive */ });
    } else {
      fn(null);
    }
  }

  // Runs one pass between MathJax jobs, then typesets what it created
  function runSerialized(done) {
    var version = mathJaxVersion();
    var MJ = window.MathJax;
    if (!version) { if (done) done(0); return; }
    serial(function (finish) {
      if (observer) observer.disconnect();
      var res;
      try { res = pass(); } catch (err) { res = { edits: 0, created: [] }; }
      totalEdits += res.edits;
      document.documentElement.setAttribute('data-qmf-edits', String(totalEdits));
      var after = function () {
        if (!paused()) observe();
        if (done) done(res.edits);
        if (finish) finish();
      };
      if (!res.created.length) { after(); return; }
      if (version === 2) {
        MJ.Hub.Queue(['Typeset', MJ.Hub, res.created], after);
      } else {
        MJ.typesetPromise(res.created).then(after, after);
      }
    });
  }

  function setMode(opts) {
    if (opts && 'enabled' in opts) enabled = opts.enabled !== false;
    if (opts && 'original' in opts) wantOriginal = !!opts.original;
    var show = paused();
    document.documentElement.setAttribute('data-qmf-original', show ? '1' : '0');
    if (!started) return;
    serial(function (finish) {
      if (show) {
        clearTimeout(timer);
        if (observer) observer.disconnect();
        showOriginal();
        if (finish) finish();
      } else {
        if (observer) observer.disconnect();
        hideOriginal();
        if (finish) finish();
        runSerialized(null); // also picks up anything added while it was off
      }
    });
  }

  function inQuestion(node) {
    var el = node && (node.nodeType === 1 ? node : node.parentElement);
    return !!(el && el.closest && el.closest('.que'));
  }

  function schedule(recs) {
    if (paused()) return;
    // ignore the quiz timer, navigation block, etc.
    if (recs && !recs.some(function (r) { return inQuestion(r.target); })) return;
    clearTimeout(timer);
    timer = setTimeout(function () { runSerialized(null); }, 250);
  }

  function observe() {
    if (!observer) observer = new MutationObserver(schedule);
    var target = document.getElementById('page-content') || document.body;
    observer.observe(target, { childList: true, subtree: true, characterData: true });
  }

  // ------------------------------------------------------------- events
  // bridge.js (the extension's isolated world) and the tests talk to this script
  // through events on document; details are JSON strings so they cross worlds.

  function parse(e) {
    try { return typeof e.detail === 'string' ? JSON.parse(e.detail) : (e.detail || {}); } catch (err) { return {}; }
  }

  // "quiz-math-fix:run" -> one serialized pass, answered by "quiz-math-fix:done" {edits}
  document.addEventListener('quiz-math-fix:run', function () {
    runSerialized(function (n) {
      document.dispatchEvent(new CustomEvent('quiz-math-fix:done', { detail: { edits: n } }));
    });
  });

  // "quiz-math-fix:set" {enabled?, original?}
  document.addEventListener('quiz-math-fix:set', function (e) { setMode(parse(e)); });

  // "quiz-math-fix:snapshot" -> report data for the element marked data-qmf-report-target,
  // answered synchronously by "quiz-math-fix:snapshot-result" (JSON string)
  document.addEventListener('quiz-math-fix:snapshot', function () {
    var target = document.querySelector('[data-qmf-report-target]');
    var res;
    try { res = target ? snapshot(target) : { error: 'no target' }; } catch (err) { res = { error: String(err && err.message || err) }; }
    document.dispatchEvent(new CustomEvent('quiz-math-fix:snapshot-result', { detail: JSON.stringify(res) }));
  });

  // the switch's stored value arrives from bridge.js a few ms after load
  function whenSettings(cb) {
    var n = 0;
    (function wait() {
      var root = document.documentElement;
      if (root.hasAttribute('data-qmf-enabled') || n++ > 20) {
        enabled = root.getAttribute('data-qmf-enabled') !== '0';
        cb();
      } else {
        setTimeout(wait, 100);
      }
    })();
  }

  function start() {
    var version = mathJaxVersion();
    var MJ = window.MathJax;
    // give Moodle's own MathJax filter a moment to queue its typesetting first
    var go = function () {
      setTimeout(function () {
        whenSettings(function () {
          started = true;
          document.documentElement.setAttribute('data-qmf-original', paused() ? '1' : '0');
          if (paused()) return;
          runSerialized(null);
          observe();
        });
      }, 1000);
    };
    if (version === 2) {
      MJ.Hub.Register.StartupHook('End', go);
    } else if (version === 3) {
      MJ.startup.promise.then(go, go);
    }
  }

  var tries = 0;
  (function waitForMathJax() {
    if (mathJaxVersion()) { document.documentElement.setAttribute('data-qmf-mathjax', String(mathJaxVersion())); start(); return; }
    // Moodle loads MathJax only on pages that have equations, sometimes late
    if (tries++ < 60) setTimeout(waitForMathJax, 250);
  })();
})();
