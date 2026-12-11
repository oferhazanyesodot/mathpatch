# Quiz Math Fix – Privacy Policy

_Last updated: December 2026_

Quiz Math Fix does not collect, sell or share any personal data, and it never sends anything anywhere by itself.

## What it does

- It runs only on Colman Moodle quiz pages (`https://moodle.colman.ac.il/mod/quiz/*` and `https://moodle.colman.ac.il/question/*`).
- On those pages it changes only how mathematical formulas are displayed in your browser. It does not read or change your answers, and it does not submit anything.
- It makes no network requests and has no analytics or tracking.

## What it stores

- One setting, whether automatic fixing is on, in Chrome's local extension storage (`chrome.storage.local`) on your computer. Nothing else is stored.

## Reporting a broken formula (only if you choose to)

- When you click **"Report a broken formula"** and pick a part of a question, the extension prepares a report from that part of the page: its HTML before the extension's changes, the formulas the extension showed, the page path (without attempt or user IDs), and the extension, MathJax and Chrome versions.
- Before anything is built, it removes element IDs, names, form values, the answers you selected, grades, flags and question-state labels. It also replaces all Hebrew letters with a placeholder.
- You see the full report before continuing. Clicking **"Continue to GitHub"** opens a new GitHub issue page with the report filled in. The extension does not send it: you review it on GitHub and submit it yourself, under your own GitHub account, as a **public** issue. If you close that page, nothing is sent.
- GitHub's own privacy policy applies to anything you submit there.

## Permissions

| Permission | Why |
|---|---|
| Content scripts on Colman Moodle quiz pages | To find and fix broken math on those pages |
| `storage` | To remember whether automatic fixing is on |

It has no access to any other website, your browsing history or your tabs.

## Contact

Open an issue at https://github.com/oferhazanyesodot/quiz-math-fix/issues
