# Expenses

A private expense tracker that runs entirely on your iPhone. No server, no account, no AI service.

- Manual entries, recurring fixed expenses (auto-added on their due date), monthly budgets per category
- Receipt scanning: on-device text recognition (Tesseract.js, bundled in `vendor/`) fills in total, date and store
- Auto-categorization: built-in store keywords plus rules it learns from your choices
- Card statements: save PDFs to Dropbox › Apps › (your app) › credit card statements; the app picks up new ones when opened (pdf.js bundled in `vendor/pdfjs`)
- Data lives in the phone's browser storage (IndexedDB). Backups: automatic to Dropbox, or Save to Files / CSV export

## Hosting
It is a static site: any static host works (GitHub Pages, Netlify, Cloudflare Pages). It must be served over https.
No build step. Edit the files and re-upload. When you change files, bump `VERSION` in `sw.js` so phones get the update.

## Install on iPhone
Open the site in Safari → Share → Add to Home Screen.

## Files
- `js/app.js` screens, `js/logic.js` categories/rules/recurring, `js/receipt.js` OCR and parsing,
  `js/backup.js` export/import and Dropbox, `js/db.js` storage, `sw.js` offline cache.
