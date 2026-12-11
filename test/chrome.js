// Finds a Chrome that can load an unpacked extension (shared by tests and tools).
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright-core');

// Regular Chrome 137+ ignores --load-extension, so prefer Chrome for Testing / Chromium.
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const candidates = [chromium.executablePath()];
  const cache = process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Caches/ms-playwright')
    : process.platform === 'win32' ? path.join(os.homedir(), 'AppData/Local/ms-playwright')
    : path.join(os.homedir(), '.cache/ms-playwright');
  if (fs.existsSync(cache)) {
    fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => b.split('-')[1] - a.split('-')[1])
      .forEach((d) => {
        const dir = path.join(cache, d);
        for (const sub of fs.readdirSync(dir)) {
          candidates.push(
            path.join(dir, sub, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
            path.join(dir, sub, 'chrome'), path.join(dir, sub, 'chrome.exe'));
        }
      });
  }
  candidates.push('/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome');
  const found = candidates.find((c) => { try { return fs.statSync(c).isFile(); } catch { return false; } });
  if (!found) {
    console.error('No Chrome for Testing found. Run "npx playwright-core install chromium" or set CHROME=/path/to/chrome');
    process.exit(1);
  }
  return found;
}

module.exports = { findChrome };
