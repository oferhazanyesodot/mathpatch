# Chrome Web Store – Quiz Math Fix

Everything the Developer Dashboard asks for, ready to paste.

## Store listing

**Name:** Quiz Math Fix

**Summary** (132 chars max, same as the manifest description):
Fixes broken math (LaTeX) in Colman Moodle quizzes: raw code, stray symbols and reversed formulas.

**Category:** Education
**Language:** Hebrew (add English as a second language if you like)

**Description (Hebrew):**

שאלונים במודל של המכללה למינהל מציגים לפעמים נוסחאות שבורות: קוד LaTeX גולמי כמו `\wedge` ו־`$$`, סימנים מיותרים כמו `\(` ו־`\)`, נוסחאות שמתפרקות לכמה שורות או מתהפכות בגלל הכיווניות של העברית.

Quiz Math Fix מתקן את זה אוטומטית בכל עמוד שאלון:
• מציג כנוסחאות קוד LaTeX שלא עבר עיבוד, כולל קוד שנכתב בתוך משפט בעברית בלי סימוני נוסחה
• מסיר סימנים ושאריות HTML מיותרים שנשארו ליד נוסחאות
• מתקן שגיאות נפוצות, כמו `\` חסר לפני `left`
• מציג נוסחאות משמאל לימין ומיישר אותן ליד כפתור הבחירה
• עובד גם על ההסברים והמשוב אחרי ההגשה, כולל הוכחות שנכתבו על כמה שורות
• מתג אחד: כבוי מציג את השאלון בדיוק כמו שהמודל שלח אותו
• נוסחה עדיין שבורה? לוחצים "דווחו לנו", בוחרים אותה בעמוד, ונפתח דיווח ב־GitHub עם ה־HTML שלה, בלי פרטים אישיים

התוסף רק משנה את מה שמוצג במסך. הוא לא משנה תשובות, לא שולח שום דבר בעצמו ולא אוסף שום מידע.

התוסף לא קשור למכללה למינהל או ל־Moodle. Moodle™ הוא סימן מסחרי רשום של Moodle Pty Ltd.

**Description (English):**

Moodle quizzes at Colman sometimes show broken math: raw LaTeX like `\wedge` and `$$`, stray `\(` `\)` symbols, formulas split over several lines or reversed by right-to-left text.

Quiz Math Fix repairs this automatically on quiz pages:
• Renders LaTeX that was never typeset, including TeX typed inside Hebrew sentences with no delimiters
• Removes leftover delimiters and HTML residue next to formulas
• Fixes common authoring slips such as a missing backslash before "left"
• Shows formulas left-to-right and aligns them with the answer's radio button
• Works on feedback and explanations after submitting, including proofs typed over several lines
• One switch: off shows the quiz exactly as Moodle sent it
• Still broken? Click "report", pick the formula, and a GitHub issue opens with its HTML and no personal details

It only changes what you see. It never changes your answers, never sends anything by itself, and collects no data.

Not affiliated with Colman or Moodle. Moodle™ is a registered trademark of Moodle Pty Ltd.

**Graphics** (in this folder):
- `screenshot-1.png`, `screenshot-2.png` – 1280×800 screenshots
- `promo-small-440x280.png` – small promo tile
- Store icon: `extension/icons/icon128.png`

## Privacy practices tab

**Single purpose:**
Display mathematical formulas correctly on Colman Moodle quiz pages.

**Permission justification – host access** (content scripts on moodle.colman.ac.il/mod/quiz/*, /question/*):
The extension's content scripts run on these quiz pages to find math that the site failed to display and re-render it with the page's own MathJax. They run on no other sites.

**Permission justification – storage:**
Remembers one setting: whether automatic fixing is on.

**Remote code:** No, I am not using remote code. (The extension calls the MathJax library the page already loaded; it ships and loads no code of its own from anywhere.)

**Data usage:** tick **Website content** only, and explain: "Only when the user clicks Report and picks a part of a quiz page, that part's HTML (with IDs, form values, answers, grades and Hebrew words removed) is placed into a GitHub new-issue page that the user reviews and submits themselves. The extension sends nothing on its own." Certify all three:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://github.com/oferhazanyesodot/quiz-math-fix/blob/main/PRIVACY.md

## Notes for review

- The content script runs in the page's MAIN world (`"world": "MAIN"`, Chrome 111+) because it has to call the page's MathJax. That is a normal, supported setting and needs no permission.
- No background service worker and no network requests. One `chrome.storage.local` key (`enabled`).
- The report button only opens github.com/…/issues/new with prefilled fields; the user submits it.
- Keeping the host pattern narrow (one site, quiz paths only) usually makes review faster.
