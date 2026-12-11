// Toolbar popup: one switch (fix math on all quiz pages; off shows pages as Moodle sent
// them) and "report a broken formula" for this tab. It talks to bridge.js in the tab.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  $('version').textContent = 'גרסה ' + chrome.runtime.getManifest().version;

  let tabId = null;
  let page = null; // state from bridge.js, null when this tab is not a quiz page

  const ask = (msg) => new Promise((resolve) => {
    if (tabId == null) return resolve(null);
    chrome.tabs.sendMessage(tabId, msg, (res) => {
      if (chrome.runtime.lastError) return resolve(null);
      resolve(res || null);
    });
  });

  // state: idle (not a quiz page) | off | none (nothing to fix) | fixed
  function show(state, num, what) {
    document.body.dataset.state = state;
    $('num').textContent = num;
    $('what').textContent = what;
  }

  function render(enabled) {
    $('enabled').checked = enabled;
    if (!enabled) show('off', '', 'כבוי. השאלונים מוצגים כמו שהמודל שלח אותם.');
    else if (!page) show('idle', '', 'פתחו שאלון במודל, והנוסחאות יתוקנו לבד.');
    else if (!page.questions || !page.mathjax) show('none', '', 'אין נוסחאות בעמוד הזה.');
    else if (page.edits) show('fixed', String(page.edits), page.edits === 1 ? 'תיקון בעמוד הזה' : 'תיקונים בעמוד הזה');
    else show('fixed', '', 'הכול נראה תקין בעמוד הזה.');
  }

  async function refresh() {
    const { enabled } = await chrome.storage.local.get({ enabled: true });
    page = await ask({ type: 'state' });
    render(enabled !== false);
  }

  $('enabled').addEventListener('change', async (e) => {
    render(e.target.checked); // answer the click at once
    await chrome.storage.local.set({ enabled: e.target.checked });
    setTimeout(refresh, 300);
  });

  $('report').addEventListener('click', async () => {
    await ask({ type: 'pick' });
    window.close();
  });

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    tabId = tabs && tabs[0] ? tabs[0].id : null;
    refresh();
  });
})();
