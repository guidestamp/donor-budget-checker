# Donor Budget Checker

A small, single-page, phone-friendly web app that helps NGO finance staff catch common mistakes in a grant budget before sending it to a donor.

**Live site:** https://guidestamp.github.io/donor-budget-checker/

## Privacy & Principles
- Runs **100% in the visitor's browser**. Budget files are never uploaded, stored, or logged.
- No sign-in, no database, no AI calls, and no API keys.
- Every check is plain, deterministic, tested JavaScript.
- Minimal dependency: `xlsx` (SheetJS), bundled locally at `docs/vendor/xlsx.full.min.js`.

## What It Checks
**Fix**
1. **Line math:** `quantity × months × unit cost` against the stated total.
2. **Grand total:** stated grand total against the sum of the stated lines.
3. **Overhead:** charged overhead against the allowed % of recalculated direct costs (and flags when it matches that % of the whole budget).
4. **Ceiling:** recalculated direct costs plus charged overhead against the grant ceiling.

**Check with your agreement**
5. **Duplicates:** same normalized description and same unit cost.
6. **Vague lines:** `miscellaneous`, `other`, `sundry`, `lump sum`, `various`.
7. **Costs to question:** `alcohol`, `entertainment`, `gifts`, `fines`, `penalties`, `interest`, `bad debt`, `lobbying`, `fundraising`, `contingency`.
8. **Possible double count:** direct lines that look like overhead (such as head office rent, head office utilities, or general administration).

Differences under `1` currency unit are ignored. Blank rows, subtotal rows, merged text cells, commas in numbers, and missing values are handled safely.

## Adding Arabic Later
All user-facing text lives in one file: `docs/js/i18n/en.js` (including `dir: 'ltr'` and `lang: 'en'`). Add an Arabic counterpart (`ar.js` with `dir: 'rtl'` and `lang: 'ar'`) to localize the entire app.

## Running Locally & Testing
```bash
bun install   # or: npm install
npm test
npm start     # optional local preview server on http://localhost:8080
```

## Note
This is a math and wording check. Your grant agreement decides what is allowed.
