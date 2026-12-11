/*
 * Quiz Math Fix - the extension side of the page (isolated world).
 *
 * content.js runs in the page's MAIN world, where chrome.* APIs don't exist.
 * This script relays to it, through events on document:
 *   - the toolbar on/off switch (chrome.storage.local "enabled")
 * and runs the "report a broken formula" picker and dialog, which open a
 * prefilled GitHub issue that the user reviews and submits there.
 * Nothing is sent anywhere by this script.
 */
(() => {
  'use strict';
  if (window.__qmfBridge) return;
  window.__qmfBridge = true;

  const REPO = 'https://github.com/oferhazanyesodot/quiz-math-fix';
  const MAX_URL = 7500; // GitHub refuses much longer prefilled issue URLs
  const root = document.documentElement;
  const VERSION = chrome.runtime.getManifest().version;

  const send = (name, detail) =>
    document.dispatchEvent(new CustomEvent('quiz-math-fix:' + name, { detail: JSON.stringify(detail || {}) }));

  // ------------------------------------------------------------ the switch

  const applyEnabled = (on) => {
    root.setAttribute('data-qmf-enabled', on ? '1' : '0');
    send('set', { enabled: on });
  };
  chrome.storage.local.get({ enabled: true }, (s) => applyEnabled(s.enabled !== false));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.enabled) applyEnabled(changes.enabled.newValue !== false);
  });

  // ------------------------------------------------------------ popup messages

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'state') {
      reply({
        enabled: root.getAttribute('data-qmf-enabled') !== '0',
        original: root.getAttribute('data-qmf-original') === '1',
        edits: +(root.getAttribute('data-qmf-edits') || 0),
        questions: document.querySelectorAll('.que').length,
        mathjax: +(root.getAttribute('data-qmf-mathjax') || 0),
      });
    } else if (msg.type === 'pick') {
      startPicker();
      reply({ ok: true });
    }
  });

  // ------------------------------------------------------------ UI host
  // Our own UI lives in a shadow root so Moodle's CSS can't reach it.

  const UI_CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
    .ui {
      --brand: #3d50cf;
      --surface: #ffffff; --bg: #f5f6fb; --text: #171a2c; --muted: #6b7088; --line: #e6e8f2; --soft: #eef0fb; --code: #f5f6fb;
    }
    @media (prefers-color-scheme: dark) {
      .ui { --brand: #5b6cf0; --surface: #1b1e30; --bg: #111320; --text: #eef0fa; --muted: #9298b3; --line: #2a2e45; --soft: #232742; --code: #111320; }
    }
    svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

    /* picker hint: a floating brand pill */
    .tip {
      position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 2147483647;
      display: flex; align-items: center; gap: 10px; direction: rtl; max-width: 92vw;
      padding: 8px 8px 8px 14px; border-radius: 999px; color: #fff; font-size: 13px; line-height: 1.3;
      background: #1d1f2b;
      box-shadow: 0 8px 24px rgba(0,0,0,.25);
      user-select: none; animation: rise .25s cubic-bezier(.3,.7,.3,1);
    }
    .tip .dot { width: 28px; height: 28px; border-radius: 50%; background: var(--brand); display: grid; place-items: center; }
    .tip .dot svg { width: 15px; height: 15px; }
    .tip b { font-weight: 650; }
    .tip .keys { opacity: .75; font-size: 12px; white-space: nowrap; }
    .tip button {
      border: 0; border-radius: 999px; padding: 6px 14px; font-size: 12.5px; font-weight: 600;
      background: rgba(255,255,255,.14); color: #fff; cursor: pointer; pointer-events: auto;
    }
    @keyframes rise { from { opacity: 0; transform: translate(-50%, 8px); } }

    /* report sheet */
    .backdrop {
      position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: center; justify-content: center;
      padding: 20px; background: rgba(17,19,32,.45); animation: fade .2s ease;
    }
    @keyframes fade { from { opacity: 0; } }
    .sheet {
      direction: rtl; width: min(460px, 100%); max-height: calc(100vh - 40px); overflow: auto;
      border-radius: 14px; color: var(--text); background: var(--bg);
      box-shadow: 0 20px 50px rgba(0,0,0,.3); font-size: 13px; line-height: 1.45;
      animation: pop .28s cubic-bezier(.3,.7,.3,1);
    }
    @keyframes pop { from { opacity: 0; transform: translateY(8px) scale(.98); } }
    .head {
      display: flex; gap: 12px; align-items: center; padding: 16px 18px; color: #fff;
      background-color: #3d50cf;
      background-image: linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px);
      background-size: 14px 14px; background-position: -1px -1px;
    }
    .icon { width: 38px; height: 38px; border-radius: 10px; background: rgba(255,255,255,.18); display: grid; place-items: center; flex: none; }
    .icon svg { width: 21px; height: 21px; }
    h2 { margin: 0 0 2px; font-size: 16px; font-weight: 700; }
    .head p { margin: 0; font-size: 12.5px; opacity: .9; }
    .body { padding: 14px 16px 16px; }
    .warn {
      display: flex; gap: 8px; align-items: flex-start; margin: 0 0 12px; padding: 10px 12px; border-radius: 12px;
      background: #fff4e5; color: #8a4b00; font-size: 12.5px;
    }
    @media (prefers-color-scheme: dark) { .warn { background: #3a2a12; color: #ffcf8a; } }
    .warn svg { width: 16px; height: 16px; margin-top: 1px; }
    .field-label { display: block; margin: 0 2px 6px; font-size: 12px; font-weight: 600; color: var(--muted); }
    .group { background: var(--surface); border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line); overflow: hidden; margin-bottom: 12px; }
    textarea {
      display: block; width: 100%; min-height: 72px; resize: none; border: 0; outline: 0; padding: 11px 12px;
      background: transparent; color: var(--text); font-size: 13.5px; line-height: 1.45; direction: rtl;
    }
    .group.input:focus-within { box-shadow: inset 0 0 0 1.5px var(--brand); }
    textarea::placeholder { color: var(--muted); opacity: .7; }
    .row { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 12px; }
    .row + .row { border-top: 1px solid var(--line); }
    .row .label { flex: 1; font-size: 13px; }
    .row .label small { display: block; color: var(--muted); font-size: 11.5px; }
    .row.disclose { cursor: pointer; }
    .row.disclose:hover { background: var(--soft); }
    .row.disclose .count { color: var(--muted); font-size: 12px; }
    .chev { width: 14px; height: 14px; color: var(--muted); transition: transform .2s ease; }
    .open .chev { transform: rotate(-90deg); }
    pre {
      display: none; direction: ltr; text-align: left; margin: 0; max-height: 180px; overflow: auto;
      padding: 10px 12px; border-top: 1px solid var(--line); background: var(--code); color: var(--text);
      font: 11px/1.5 ui-monospace, "SF Mono", Menlo, Consolas, monospace; white-space: pre-wrap; word-break: break-all;
    }
    .open pre { display: block; }
    .switch {
      appearance: none; -webkit-appearance: none; margin: 0; flex: none; cursor: pointer;
      width: 40px; height: 24px; border-radius: 12px; position: relative; background: var(--line); transition: background-color .2s ease; direction: ltr;
    }
    .switch::after {
      content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff;
      box-shadow: 0 1px 3px rgba(0,0,0,.3); transition: transform .2s cubic-bezier(.3,.7,.3,1);
    }
    .switch:checked { background: var(--brand); }
    .switch:checked::after { transform: translateX(16px); }
    .note { display: none; margin: 0 0 12px; padding: 10px 12px; border-radius: 12px; background: var(--soft); font-size: 12.5px; }
    .btns { display: flex; gap: 8px; justify-content: flex-start; }
    .btns button {
      height: 38px; padding: 0 18px; border: 0; border-radius: 11px; font-size: 13.5px; font-weight: 600; cursor: pointer;
      background: var(--surface); color: var(--text); box-shadow: inset 0 0 0 1px var(--line);
    }
    .btns button.primary { display: inline-flex; align-items: center; gap: 8px; color: #fff; background: var(--brand); box-shadow: none; }
    .btns button.primary svg { width: 15px; height: 15px; }
    .btns button:active { transform: scale(.98); }
  `;

  let host = null;
  // Everything goes inside .ui, which carries the colors. Events from our UI stop
  // at it, so Moodle's own key and click handlers on the page never see (or block) them.
  let wrap = null;
  function ui() {
    if (host && host.isConnected && wrap) return wrap;
    host = document.createElement('qmf-ui');
    host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = UI_CSS;
    wrap = document.createElement('div');
    wrap.className = 'ui';
    for (const type of ['keydown', 'keypress', 'keyup', 'input', 'beforeinput', 'click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'focusin', 'focusout', 'wheel']) {
      wrap.addEventListener(type, (e) => { if (!e.target.closest || !e.target.closest('.tip')) e.stopPropagation(); });
    }
    host.shadowRoot.append(style, wrap);
    document.body.appendChild(host);
    return wrap;
  }

  // ------------------------------------------------------------ picker
  // Same feel as an element picker: hover to highlight, arrows to widen or narrow,
  // click or Enter to choose, Esc to cancel.

  let picking = false;
  function startPicker() {
    if (picking) return;
    picking = true;
    const sr = ui();
    const tip = document.createElement('div');
    tip.className = 'tip';
    sr.appendChild(tip);
    let target = null;

    tip.innerHTML = '<span class="dot"><svg viewBox="0 0 24 24"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg></span>' +
      '<span><b id="qmf-tip-text"></b> <span class="keys">↑ ↓ לשינוי הבחירה</span></span><button id="qmf-tip-cancel">ביטול</button>';
    const show = (el) => {
      if (target) target.classList.remove('qmf-pick-target');
      target = el && el.closest('.que') ? el : null;
      if (target) target.classList.add('qmf-pick-target');
      tip.querySelector('#qmf-tip-text').textContent = target ? 'לחצו על הנוסחה השבורה' : 'הצביעו על נוסחה בתוך שאלה';
    };
    const stop = () => {
      show(null);
      tip.remove();
      picking = false;
      document.removeEventListener('mouseover', onOver, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
    };
    const commit = () => {
      const el = target;
      stop();
      if (el) openReport(el);
    };
    const onOver = (e) => { if (e.target !== host) show(e.target); };
    const onClick = (e) => {
      if (e.target === host) { // our own pill: only its cancel button does anything
        if (e.composedPath().some((n) => n.id === 'qmf-tip-cancel')) stop();
        return;
      }
      e.preventDefault(); e.stopPropagation();
      if (target) commit();
    };
    const onKey = (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') stop();
      else if (e.key === 'Enter') commit();
      else if (e.key === 'ArrowUp' && target && target.parentElement && target.parentElement.closest('.que')) show(target.parentElement);
      else if (e.key === 'ArrowDown' && target && target.firstElementChild) show(target.firstElementChild);
    };
    show(null);
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  }

  // ------------------------------------------------------------ report dialog

  function takeSnapshot(el) {
    let result = null;
    const onResult = (e) => { try { result = JSON.parse(e.detail); } catch (err) { result = { error: 'bad result' }; } };
    document.addEventListener('quiz-math-fix:snapshot-result', onResult, { once: true });
    el.setAttribute('data-qmf-report-target', '');
    send('snapshot');
    el.removeAttribute('data-qmf-report-target');
    document.removeEventListener('quiz-math-fix:snapshot-result', onResult);
    return result;
  }

  function chromeVersion() {
    const m = navigator.userAgent.match(/Chrome\/(\d+)/);
    return m ? m[1] : '?';
  }

  function issueUrl(snap, what, html) {
    const q = new URLSearchParams({
      template: 'broken-formula.yml',
      title: 'נוסחה שבורה' + (snap.qtype ? ` (${snap.qtype})` : ''),
      what: what || '',
      html,
      fixed: snap.fixed && snap.fixed.length ? snap.fixed.join('\n') : '(התוסף לא שינה כלום בחלק הזה)',
      page: snap.path + (snap.qtype ? ' · ' + snap.qtype : ''),
      env: `Quiz Math Fix ${VERSION} · MathJax ${snap.mathjax || '?'} · Chrome ${chromeVersion()}`,
    });
    return `${REPO}/issues/new?${q}`;
  }

  function openReport(el) {
    const snap = takeSnapshot(el);
    if (!snap || snap.error) {
      alert('Quiz Math Fix: לא הצלחתי לקרוא את החלק הזה. נסו לבחור אזור גדול יותר.');
      return;
    }
    const sr = ui();
    const back = document.createElement('div');
    back.className = 'backdrop';
    back.innerHTML = `
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="qmf-h">
        <div class="head">
          <div class="icon"><svg viewBox="0 0 24 24"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg></div>
          <div>
            <h2 id="qmf-h">דיווח על נוסחה שבורה</h2>
            <p>נפתח דיווח ב־GitHub, ושם בודקים ושולחים.</p>
          </div>
        </div>
        <div class="body">
          ${snap.attempt ? '<div class="warn"><svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg><span>אתם באמצע ניסיון פתוח. עדיף לדווח מעמוד הסקירה אחרי ההגשה, כדי לא לפרסם שאלה של מבחן פתוח.</span></div>' : ''}
          <label class="field-label" for="qmf-what">מה לא נראה נכון? (לא חובה)</label>
          <div class="group input"><textarea id="qmf-what" placeholder="למשל: הנוסחה בתשובה ב׳ מופיעה כקוד"></textarea></div>
          <div class="group" id="qmf-box">
            <div class="row disclose" id="qmf-toggle" role="button" tabindex="0" aria-expanded="false">
              <span class="label">מה יישלח<small>בלי פרטים אישיים, תשובות או ציונים. המילים בעברית מוסתרות.</small></span><span class="count" id="qmf-meta"></span>
              <svg class="chev" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>
            </div>
            <pre id="qmf-preview"></pre>
          </div>
          <div class="note" id="qmf-note"></div>
          <div class="btns">
            <button class="primary" id="qmf-open">המשך ל־GitHub<svg viewBox="0 0 24 24"><path d="M17 7L7 17M9 7h8v8"/></svg></button>
            <button id="qmf-cancel">ביטול</button>
          </div>
        </div>
      </div>`;
    sr.appendChild(back);
    const $ = (id) => sr.querySelector('#' + id);
    const html = () => snap.masked; // Hebrew is always hidden: formulas and structure are what we need
    const refresh = () => {
      $('qmf-preview').textContent = html();
      $('qmf-meta').textContent = `${html().length.toLocaleString('he')} תווים`;
    };
    refresh();
    const disclose = () => {
      const open = $('qmf-box').classList.toggle('open');
      $('qmf-toggle').setAttribute('aria-expanded', String(open));
    };
    $('qmf-toggle').addEventListener('click', disclose);
    $('qmf-toggle').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); disclose(); } });

    const close = () => { back.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    $('qmf-cancel').addEventListener('click', close);
    $('qmf-open').addEventListener('click', async () => {
      const what = $('qmf-what').value.trim();
      let url = issueUrl(snap, what, html());
      if (url.length > MAX_URL) {
        // too long for a URL: put it on the clipboard and ask to paste it on GitHub
        try { await navigator.clipboard.writeText(html()); } catch (err) { /* shown below */ }
        url = issueUrl(snap, what, '<!-- ה־HTML ארוך מדי לקישור והועתק ללוח. מחקו שורה זו והדביקו כאן (Cmd+V / Ctrl+V) -->');
        $('qmf-note').textContent = 'ה־HTML ארוך מדי לקישור, אז הוא הועתק ללוח. בעמוד של GitHub הדביקו אותו בשדה HTML.';
        $('qmf-note').style.display = 'block';
        window.open(url, '_blank', 'noopener');
        setTimeout(close, 4000);
        return;
      }
      window.open(url, '_blank', 'noopener');
      close();
    });
    $('qmf-what').focus();
  }
})();
