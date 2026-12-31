import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import XLSX, { version as xlsxVersion } from 'xlsx';

import { runBudgetChecks, stripLeadingNumbering } from '../docs/js/checker.js';
import {
  buildBlankTemplateWorkbook,
  buildFindingsWorkbook,
} from '../docs/js/exporter.js';
import { ar } from '../docs/js/i18n/ar.js';
import { en, STARTER_PACK_URL } from '../docs/js/i18n/en.js';
import {
  detectCsvDelimiter,
  detectHeaderRow,
  detectNumberFormat,
  guessColumnMapping,
  MAX_FILE_BYTES,
  normalizeArabicDigits,
  normalizeArabicText,
  parseCsvText,
  parseNumber,
  parsePercentCharged,
  parseRuleAmount,
  parseRulePercent,
  parseSpreadsheetInput,
  validateFile,
} from '../docs/js/parser.js';
import {
  SAMPLE_CONFIG,
  SAMPLE_CSV,
  SAMPLE_FILENAME,
} from '../docs/js/sampleData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE_CONFIG = {
  currency: 'USD',
  grantCeiling: 50000,
  overheadLimitPct: 10,
};

function makeBaseRows() {
  return [
    ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
    ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
    ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
    ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
    ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
    ['', '', 'GRAND TOTAL', '', '', '', '', '', 44000],
  ];
}

function runFromMatrix(matrix, config = SAMPLE_CONFIG, extra = {}) {
  const headerRowIndex = detectHeaderRow(matrix);
  const mapping = guessColumnMapping(matrix[headerRowIndex], { matrix, headerRowIndex });
  return runBudgetChecks({ matrix, headerRowIndex, mapping, config, strings: en, ...extra });
}

function assertExactEightSampleFindings(result) {
  assert.equal(result.findings.length, 8, `Expected exactly 8 findings, got ${result.findings.length}`);
  assert.equal(result.fixFindings.length, 4, 'Expected 4 findings in Fix');
  assert.equal(result.agreementFindings.length, 4, 'Expected 4 findings in Check with your agreement');

  const [f1, f2, f3, f4] = result.fixFindings;
  const [a1, a2, a3, a4] = result.agreementFindings;

  // 1. Line 2.2 is 500 too high (should be 3,000).
  assert.equal(f1.check, 'line_math');
  assert.equal(f1.code, '2.2');
  assert.equal(f1.amount, 500);
  assert.equal(f1.expected, 3000);
  assert.equal(f1.stated, 3500);
  assert.match(f1.summary, /2\.2/);
  assert.match(f1.summary, /500/);
  assert.match(f1.summary, /3,000/);
  assert.match(f1.summary, /3,500/);

  // 2. The grand total is 100 more than its lines (111,111).
  assert.equal(f2.check, 'grand_total');
  assert.equal(f2.amount, 100);
  assert.equal(f2.sumStatedLines, 111111);
  assert.equal(f2.statedGrandTotal, 111211);
  assert.match(f2.summary, /100/);
  assert.match(f2.summary, /111,111/);

  // 3. Overhead is 1,161 over the limit of 9,950, and looks like 10% of the whole budget.
  assert.equal(f3.check, 'overhead');
  assert.equal(f3.amount, 1161);
  assert.equal(f3.allowedOverhead, 9950);
  assert.equal(f3.chargedOverhead, 11111);
  assert.equal(f3.looksLikeWholeBudget, true);
  assert.match(f3.summary, /1,161/);
  assert.match(f3.summary, /9,950/);
  assert.match(f3.summary, /whole budget/i);

  // 4. The recalculated budget of 110,611 is 611 over the ceiling of 110,000.
  assert.equal(f4.check, 'ceiling');
  assert.equal(f4.amount, 611);
  assert.equal(f4.recalcBudget, 110611);
  assert.equal(f4.ceiling, 110000);
  assert.match(f4.summary, /110,611/);
  assert.match(f4.summary, /611/);
  assert.match(f4.summary, /110,000/);

  // 5. Lines 3.1 and 3.3 look like duplicates.
  assert.equal(a1.check, 'duplicate');
  assert.deepEqual(a1.lines, ['3.1', '3.3']);
  assert.equal(a1.amount, 6000);
  assert.match(a1.summary, /3\.1/);
  assert.match(a1.summary, /3\.3/);

  // 6. Line 3.2 is vague.
  assert.equal(a2.check, 'vague');
  assert.equal(a2.code, '3.2');
  assert.equal(a2.amount, 2500);
  assert.match(a2.summary, /3\.2/);

  // 7. Line 4.1 is a cost to question.
  assert.equal(a3.check, 'cost_to_question');
  assert.equal(a3.code, '4.1');
  assert.equal(a3.amount, 1000);
  assert.match(a3.summary, /4\.1/);

  // 8. Line 4.2 may already be covered by overhead.
  assert.equal(a4.check, 'possible_double_count');
  assert.equal(a4.code, '4.2');
  assert.equal(a4.amount, 5400);
  assert.match(a4.summary, /4\.2/);

  // Every finding includes row label, row badge, numeric amount, and one-sentence action.
  for (const item of result.findings) {
    assert.ok(item.rowLabel.length > 0);
    assert.ok(item.rowBadge.length > 0);
    assert.equal(typeof item.amount, 'number');
    assert.ok(item.action.length > 10);
  }
}

function collectStrings(obj, out = []) {
  if (typeof obj === 'string') {
    out.push(obj);
  } else if (Array.isArray(obj)) {
    for (const item of obj) {
      collectStrings(item, out);
    }
  } else if (obj && typeof obj === 'object') {
    for (const val of Object.values(obj)) {
      collectStrings(val, out);
    }
  }
  return out;
}

describe('Donor Budget Checker', () => {
  // === Existing 11 Tests ===
  it('finds the exact 8 expected findings and no others on the sample CSV dataset', () => {
    const parsed = parseSpreadsheetInput({ name: SAMPLE_FILENAME, text: SAMPLE_CSV }, XLSX);
    const matrix = parsed.sheets[parsed.defaultSheetIndex].matrix;
    const result = runFromMatrix(matrix, SAMPLE_CONFIG);

    assert.equal(result.summary.recalcDirect, 99500);
    assert.equal(result.summary.chargedOverhead, 11111);
    assert.equal(result.summary.allowedOverhead, 9950);
    assert.equal(result.summary.recalcBudget, 110611);
    assert.equal(result.summary.sumStatedLines, 111111);
    assert.equal(result.summary.statedGrandTotal, 111211);

    assertExactEightSampleFindings(result);
  });

  it('produces the exact same 8 findings when round-tripped through a real .xlsx buffer', () => {
    const aoa = parseCsvText(SAMPLE_CSV).map((row) =>
      row.map((cell) => {
        if (cell === '') return '';
        const n = Number(cell);
        return Number.isFinite(n) && /^\d+(\.\d+)?$/.test(cell) ? n : cell;
      })
    );
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, 'GrantBudget');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const parsed = parseSpreadsheetInput(
      { name: 'sample.xlsx', arrayBuffer: buffer },
      XLSX
    );
    const matrix = parsed.sheets[parsed.defaultSheetIndex].matrix;
    const result = runFromMatrix(matrix, SAMPLE_CONFIG);
    assertExactEightSampleFindings(result);
  });

  it('ignores differences under 1 currency unit and flags differences of 1 or more', () => {
    const withinTolerance = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Coordinator', 'direct', 'person', 1, 12, 1000, 12000.99],
      ['1.2', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 1200.9],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 13202.84],
    ];
    const cleanResult = runFromMatrix(withinTolerance, {
      currency: 'USD',
      grantCeiling: 13201.9,
      overheadLimitPct: 10,
    });
    assert.equal(cleanResult.findings.length, 0);

    const exactOneDiff = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Coordinator', 'direct', 'person', 1, 12, 1000, 12001],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 12001],
    ];
    const flaggedResult = runFromMatrix(exactOneDiff, {
      currency: 'USD',
      grantCeiling: 15000,
      overheadLimitPct: 10,
    });
    assert.equal(flaggedResult.findings.length, 1);
    assert.equal(flaggedResult.findings[0].check, 'line_math');
    assert.equal(flaggedResult.findings[0].amount, 1);
  });

  it('handles blank rows, section headings, and subtotal rows without crashing or double-counting', () => {
    const matrix = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['', '', '', '', '', '', '', '', ''],
      ['', 'Section A: Staff', '', '', '', '', '', '', ''],
      ['1.1', 'Staff', 'Project officer', 'direct', 'person', 1, 12, 1000, 12000],
      ['', '', 'Subtotal Staff', '', '', '', '', '', 12000],
      ['', '', '', '', '', '', '', '', ''],
      ['2.1', 'Activities', 'Community sessions', 'direct', 'event', 4, 1, 500, 2000],
      ['', '', 'Total Direct Costs', '', '', '', '', '', 14000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 1400],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 15400],
    ];
    const result = runFromMatrix(matrix, {
      currency: 'USD',
      grantCeiling: 20000,
      overheadLimitPct: 10,
    });
    assert.equal(result.summary.lineCount, 3);
    assert.equal(result.summary.sumStatedLines, 15400);
    assert.equal(result.summary.recalcDirect, 14000);
    assert.equal(result.summary.chargedOverhead, 1400);
    assert.equal(result.findings.length, 0);
  });

  it('expands vertical text merges safely without duplicating numbers or horizontal merges', () => {
    const aoa = [
      ['Project Grant Budget 2026', '', '', '', '', '', '', '', ''],
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Manager', 'direct', 'person', 1, 12, 1000, 12000],
      ['1.2', '', 'Assistant', '', 'person', 1, 12, 500, 6000],
      ['2.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 1800],
      ['', 'GRAND TOTAL', '', '', '', '', '', '', 19800],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
      { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
      { s: { r: 2, c: 3 }, e: { r: 3, c: 3 } },
      { s: { r: 5, c: 1 }, e: { r: 5, c: 7 } },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Budget');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const parsed = parseSpreadsheetInput({ name: 'merged.xlsx', arrayBuffer: buffer }, XLSX);
    const matrix = parsed.sheets[0].matrix;

    assert.equal(detectHeaderRow(matrix), 1);
    assert.equal(matrix[3][1], 'Staff');
    assert.equal(matrix[3][3], 'direct');
    assert.equal(matrix[5][2], '');

    const result = runFromMatrix(matrix, {
      currency: 'USD',
      grantCeiling: 20000,
      overheadLimitPct: 10,
    });
    assert.equal(result.summary.recalcDirect, 18000);
    assert.equal(result.summary.chargedOverhead, 1800);
    assert.equal(result.summary.statedGrandTotal, 19800);
    assert.equal(result.findings.length, 0);
  });

  it('parses commas, currency symbols, accounting negatives, and missing values safely', () => {
    assert.equal(parseNumber('28,800'), 28800);
    assert.equal(parseNumber('$28,800.00'), 28800);
    assert.equal(parseNumber('USD 1,500'), 1500);
    assert.equal(parseNumber('(500)'), -500);
    assert.equal(parseNumber(''), null);
    assert.equal(parseNumber('-'), null);
    assert.equal(parseNumber('N/A'), null);
    assert.equal(parseNumber(null), null);

    const matrix = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', '1', '12', '$2,400.00', '28,800'],
      ['1.2', 'Activities', 'Workshops', 'direct', 'event', '2', '1', 'USD 1,500', '3,000'],
      ['1.3', 'Operations', 'Bank charges', 'direct', 'month', '-', 'N/A', '', '200'],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', '$32,000.00'],
    ];
    const result = runFromMatrix(matrix, {
      currency: 'USD',
      grantCeiling: '40,000',
      overheadLimitPct: '10',
    });
    assert.equal(result.summary.recalcDirect, 32000);
    assert.equal(result.findings.length, 0);
  });

  it('distinguishes overhead overage with and without the whole-budget percentage mistake', () => {
    const notWholeBudget = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Manager', 'direct', 'person', 1, 10, 1000, 10000],
      ['2.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 2000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 12000],
    ];
    const resNoWhole = runFromMatrix(notWholeBudget, {
      currency: 'USD',
      grantCeiling: 15000,
      overheadLimitPct: 10,
    });
    assert.equal(resNoWhole.fixFindings.length, 1);
    assert.equal(resNoWhole.fixFindings[0].looksLikeWholeBudget, false);
    assert.doesNotMatch(resNoWhole.fixFindings[0].summary, /whole budget/i);

    const wholeBudget = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Manager', 'direct', 'person', 1, 9, 1000, 9000],
      ['2.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 1000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 10000],
    ];
    const resWhole = runFromMatrix(wholeBudget, {
      currency: 'USD',
      grantCeiling: 15000,
      overheadLimitPct: 10,
    });
    assert.equal(resWhole.fixFindings.length, 1);
    assert.equal(resWhole.fixFindings[0].looksLikeWholeBudget, true);
    assert.match(resWhole.fixFindings[0].summary, /whole budget/i);
  });

  it('checks vague wording, all 10 cost-to-question terms, and double-count rules accurately', () => {
    const matrix = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Other', 'Solar water pump', 'direct', 'unit', 1, 1, 1000, 1000],
      ['1.2', 'Travel', 'Miscellaneous', 'direct', 'lump sum', 1, 1, 500, 500],
      ['2.1', 'Events', 'Alcohol for launch', 'direct', 'event', 1, 1, 100, 100],
      ['2.2', 'Events', 'Team entertainment', 'direct', 'event', 1, 1, 100, 100],
      ['2.3', 'Events', 'Gifts for guests', 'direct', 'set', 1, 1, 100, 100],
      ['2.4', 'Ops', 'Parking fines', 'direct', 'item', 1, 1, 100, 100],
      ['2.5', 'Ops', 'Late tax penalties', 'direct', 'item', 1, 1, 100, 100],
      ['2.6', 'Finance', 'Loan interest', 'direct', 'month', 1, 1, 100, 100],
      ['2.7', 'Finance', 'Bad debt write-off', 'direct', 'item', 1, 1, 100, 100],
      ['2.8', 'Policy', 'Lobbying campaign', 'direct', 'item', 1, 1, 100, 100],
      ['2.9', 'Growth', 'Fundraising dinner', 'direct', 'event', 1, 1, 100, 100],
      ['2.10', 'Reserve', 'Contingency reserve', 'direct', 'item', 1, 1, 100, 100],
      ['3.1', 'Ops', 'Head office utilities', 'direct', 'month', 1, 1, 300, 300],
      ['3.2', 'Ops', 'General administration', 'direct', 'month', 1, 1, 400, 400],
      ['4.1', 'Overhead', 'General administration', 'overhead', '', '', '', '', 200],
    ];
    const result = runFromMatrix(matrix, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: 20,
    });

    const vague = result.agreementFindings.filter((f) => f.check === 'vague');
    assert.deepEqual(vague.map((f) => f.code), ['1.2']);

    const questioned = result.agreementFindings.filter((f) => f.check === 'cost_to_question');
    assert.equal(questioned.length, 10);

    const doubleCounts = result.agreementFindings.filter((f) => f.check === 'possible_double_count');
    assert.deepEqual(doubleCounts.map((f) => f.code), ['3.1', '3.2']);
  });

  it('validates file extension and 5 MB limit', () => {
    assert.equal(validateFile({ name: 'budget.xlsx', size: 1024 }).ok, true);
    assert.equal(validateFile({ name: 'budget.CSV', size: MAX_FILE_BYTES }).ok, true);
    assert.equal(validateFile({ name: 'budget.xlsx', size: MAX_FILE_BYTES + 1 }).errorKey, 'upload.errors.tooLarge');
    assert.equal(validateFile({ name: 'budget.pdf', size: 1024 }).errorKey, 'upload.errors.unsupportedType');
    assert.equal(validateFile({ name: 'notes.txt', size: 100 }).errorKey, 'upload.errors.unsupportedType');
  });

  it('exports valid Excel workbooks for both blank template and findings', () => {
    const templateWb = buildBlankTemplateWorkbook(XLSX, en);
    const templateBytes = XLSX.write(templateWb, { type: 'array', bookType: 'xlsx' });
    const rereadTemplate = XLSX.read(templateBytes, { type: 'array' });
    assert.deepEqual(rereadTemplate.SheetNames, ['Budget', 'Instructions']);

    const parsed = parseSpreadsheetInput({ name: SAMPLE_FILENAME, text: SAMPLE_CSV }, XLSX);
    const result = runFromMatrix(parsed.sheets[0].matrix, SAMPLE_CONFIG);
    const findingsWb = buildFindingsWorkbook(XLSX, result, en);
    const findingsBytes = XLSX.write(findingsWb, { type: 'array', bookType: 'xlsx' });
    const rereadFindings = XLSX.read(findingsBytes, { type: 'array' });

    assert.deepEqual(rereadFindings.SheetNames, ['Findings', 'Summary']);
    const findingRows = XLSX.utils.sheet_to_json(rereadFindings.Sheets.Findings, { header: 1 });
    assert.equal(findingRows.length, 11);
    assert.equal(findingRows[10][0], en.results.disclaimer);
  });

  it('never uses forbidden compliance/eligibility/approval wording and keeps required copy', () => {
    const allStrings = collectStrings(en);
    const forbidden = /\b(compliant|eligible|approved)\b/i;

    for (const str of allStrings) {
      assert.doesNotMatch(str, forbidden, `Forbidden wording found in en.js: "${str}"`);
    }

    const indexHtml = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
    assert.doesNotMatch(indexHtml, forbidden, 'Forbidden wording found in index.html');

    assert.equal(
      en.results.disclaimer,
      'This is a math and wording check. Your grant agreement decides what is allowed.'
    );
    assert.equal(en.results.starterPackButton, 'Get the free NGO finance Starter Pack');
    assert.equal(STARTER_PACK_URL, 'https://moalsarafandi.gumroad.com/l/ngo-finance');
  });

  // === New Tests A–K ===
  it('Test A: Base budget has 0 findings', () => {
    const result = runFromMatrix(makeBaseRows(), BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.summary.chargedOverhead, 4000);
    assert.equal(result.summary.recalcBudget, 44000);
    assert.equal(result.notices.length, 0);
  });

  it('Test B: Base with "TOTAL" in the code column has 0 findings and direct costs 40,000', () => {
    const rows = makeBaseRows();
    rows[5] = ['TOTAL', '', '', '', '', '', '', '', 44000];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.summary.statedGrandTotal, 44000);
    assert.equal(result.summary.lineCount, 4);
  });

  it('Test C: Base with quantity 6 on the grand total row has 0 findings', () => {
    const rows = makeBaseRows();
    rows[5] = ['', '', 'GRAND TOTAL', '', '', 6, '', '', 44000];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.summary.lineCount, 4);
  });

  it('Test D: Base plus section rows "1 Staff costs 36000" and "2 Activity costs 4000" has 0 findings and direct costs 40,000', () => {
    const rows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1', 'Staff', 'Staff costs', '', '', '', '', '', 36000],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['2', 'Activities', 'Activity costs', '', '', '', '', '', 4000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 44000],
    ];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.summary.lineCount, 4);

    // Off-by-1,000 section subtotal produces a Fix subtotal finding without double-counting.
    rows[1][8] = 35000;
    const offResult = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(offResult.summary.recalcDirect, 40000);
    assert.equal(offResult.findings.length, 1);
    assert.equal(offResult.findings[0].check, 'subtotal');
    assert.equal(offResult.findings[0].group, 'fix');
    assert.equal(offResult.findings[0].amount, 1000);
    assert.match(offResult.findings[0].summary, /1,000/);
    assert.match(offResult.findings[0].summary, /36,000/);
  });

  it('Test E: Base with "Total Staff 36000" row whose label is in the code column has 0 findings', () => {
    const rows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['Total Staff', '', '', '', '', '', '', '', 36000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 44000],
    ];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.summary.lineCount, 4);

    // Also verifies sum-match subtotal row with no code prefix or "Total" keyword.
    const sumMatchRows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['', 'Staff', 'Section summary', '', '', '', '', '', 36000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 44000],
    ];
    const sumMatchResult = runFromMatrix(sumMatchRows, BASE_CONFIG);
    assert.equal(sumMatchResult.findings.length, 0);
    assert.equal(sumMatchResult.summary.recalcDirect, 40000);
  });

  it('Test F: Workshops with blank months, total 4500, grand total 44500 produces exactly 1 finding (line 2.1 is 500 too high)', () => {
    const rows = makeBaseRows();
    rows[3] = ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, '', 1000, 4500];
    rows[5] = ['', '', 'GRAND TOTAL', '', '', '', '', '', 44500];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].check, 'line_math');
    assert.equal(result.findings[0].code, '2.1');
    assert.equal(result.findings[0].amount, 500);
    assert.equal(result.findings[0].expected, 4000);
    assert.match(result.findings[0].summary, /2\.1/);
    assert.match(result.findings[0].summary, /500/);
    assert.match(result.findings[0].summary, /too high/i);
  });

  it('Test G: Without Type column detects overhead labels, protects job titles, and warns when none found', () => {
    const rowsIndirect = [
      ['code', 'category', 'description', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'person', 1, 12, 1000, 12000],
      ['2.1', 'Activities', 'Workshops', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Support', 'Indirect costs (10%)', '', '', '', '', 8000],
      ['', '', 'GRAND TOTAL', '', '', '', '', 48000],
    ];
    const resIndirect = runFromMatrix(rowsIndirect, BASE_CONFIG);
    assert.equal(resIndirect.findings.length, 1);
    assert.equal(resIndirect.findings[0].check, 'overhead');
    assert.equal(resIndirect.findings[0].amount, 4000);
    assert.equal(resIndirect.findings[0].allowedOverhead, 4000);
    assert.match(resIndirect.findings[0].summary, /4,000/);

    const rowsAdmin = structuredClone(rowsIndirect);
    rowsAdmin[4][2] = 'Administrative costs 7%';
    const resAdmin = runFromMatrix(rowsAdmin, BASE_CONFIG);
    assert.equal(resAdmin.findings.length, 1);
    assert.equal(resAdmin.findings[0].check, 'overhead');
    assert.equal(resAdmin.findings[0].amount, 4000);
    assert.equal(resAdmin.findings[0].allowedOverhead, 4000);

    // "Overhead 7%" and "Support costs" also count as overhead; "Administrative assistant" does NOT.
    const rowsMixed = [
      ['code', 'category', 'description', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Support costs', 'Administrative assistant', 'person', 1, 12, 1000, 12000],
      ['2.1', 'Support', 'Overhead 7%', '', '', '', '', 600],
      ['2.2', 'Support', 'Support costs', '', '', '', '', 600],
      ['', '', 'GRAND TOTAL', '', '', '', '', 13200],
    ];
    const resMixed = runFromMatrix(rowsMixed, BASE_CONFIG);
    assert.equal(resMixed.summary.recalcDirect, 12000);
    assert.equal(resMixed.summary.chargedOverhead, 1200);
    assert.equal(resMixed.findings.length, 0);

    // Notice when overhead limit is entered and no overhead line is found.
    const rowsNoOverhead = [
      ['code', 'category', 'description', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Administrative assistant', 'person', 1, 12, 1000, 12000],
      ['', '', 'GRAND TOTAL', '', '', '', '', 12000],
    ];
    const resNotice = runFromMatrix(rowsNoOverhead, BASE_CONFIG);
    assert.equal(resNotice.summary.overheadLineCount, 0);
    assert.equal(resNotice.notices.length, 1);
    assert.equal(resNotice.notices[0].type, 'no_overhead_line');
    assert.match(resNotice.notices[0].message, /10%/);
  });

  it('Test H: Header on Excel row 5 (rows 1–4 blank) reports exact Excel row 6 and aligns merged cells', () => {
    const aoa = [
      ['', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', ''],
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 25000],
      ['1.2', '', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 45000],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Simulate Excel trimming leading blank rows in !ref while preserving !merges coordinates!
    ws['!ref'] = 'A5:I10';
    ws['!merges'] = [
      { s: { r: 5, c: 1 }, e: { r: 6, c: 1 } }, // Excel B6:B7 merged ("Staff")
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Budget');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const parsed = parseSpreadsheetInput({ name: 'shifted.xlsx', arrayBuffer: buffer }, XLSX);
    const matrix = parsed.sheets[0].matrix;

    assert.equal(detectHeaderRow(matrix), 4); // Excel row 5 (0-based 4)
    assert.equal(matrix[6][1], 'Staff'); // Vertical merge filled down to Excel row 7 (0-based 6)

    const result = runFromMatrix(matrix, BASE_CONFIG);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].check, 'line_math');
    assert.equal(result.findings[0].code, '1.1');
    assert.equal(result.findings[0].excelRow, 6);
    assert.equal(result.findings[0].amount, 1000);
    assert.match(result.findings[0].rowBadge, /Row 6/);
    assert.match(result.findings[0].summary, /1,000/);
  });

  it('Test I: Supports % charged column (0.5, 50, 50%, LOE, % of time)', () => {
    const rows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', '% charged', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, '50%', 2000, 12000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, '25%', 1000, 3000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, '100%', 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', '', 1900],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', '', 20900],
    ];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 19000);
    assert.equal(result.summary.chargedOverhead, 1900);
    assert.equal(result.summary.recalcBudget, 20900);

    // Check % charged parsing variants & header synonyms.
    assert.equal(parsePercentCharged(0.5), 0.5);
    assert.equal(parsePercentCharged(50), 0.5);
    assert.equal(parsePercentCharged('50'), 0.5);
    assert.equal(parsePercentCharged('50%'), 0.5);
    assert.equal(parsePercentCharged('100%'), 1);

    const loeMap = guessColumnMapping(['code', 'description', 'qty', 'months', 'LOE', 'unit cost', 'total']);
    assert.equal(loeMap.percentCharged, 4);
    assert.equal(loeMap.months, 3);

    const timeMap = guessColumnMapping(['code', 'description', 'qty', 'months', '% of time', 'unit cost', 'total']);
    assert.equal(timeMap.percentCharged, 4);
    assert.equal(timeMap.months, 3);
  });

  it('Test J: Parses semicolon CSV with European decimal numbers and flags ambiguous formats', () => {
    const csv = [
      'code;category;description;type;unit;quantity;months;unit cost;total',
      '1.1;Staff;Project manager;direct;person;1;12;1500,50;18006',
      ';;GRAND TOTAL;;;;;;18006',
    ].join('\n');

    assert.equal(detectCsvDelimiter(csv), ';');
    const parsed = parseSpreadsheetInput({ name: 'euro.csv', text: csv }, XLSX);
    const sheet = parsed.sheets[0];
    assert.equal(sheet.csvDelimiter, ';');

    const result = runFromMatrix(sheet.matrix, BASE_CONFIG, { csvDelimiter: sheet.csvDelimiter });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 18006);
    assert.equal(result.numberFormat, 'comma-decimal');

    // Also verifies full 1.500,50 European notation.
    assert.equal(parseNumber('1.500,50', 'comma-decimal'), 1500.5);
    assert.equal(parseNumber('1.500,50', 'auto'), 1500.5);

    // Ambiguous format detection when only 1.500 appears.
    const ambigMatrix = [
      ['code', 'description', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Supplies', '1', '1', '1.500', '1.500'],
    ];
    const ambigMap = guessColumnMapping(ambigMatrix[0]);
    const ambigInfo = detectNumberFormat(ambigMatrix, 0, ambigMap);
    assert.equal(ambigInfo.ambiguous, true);
    assert.equal(ambigInfo.example, '1.500');
  });

  it('Test K: Overhead limit "10%" produces identical results to "10", and unreadable rules error explicitly', () => {
    const rows = makeBaseRows();
    rows[4][8] = 6000;
    rows[5][8] = 46000;

    const resPlain = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: '50000',
      overheadLimitPct: '10',
    });
    const resPct = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: '50000',
      overheadLimitPct: '10%',
    });

    assert.deepEqual(resPct.findings, resPlain.findings);
    assert.equal(resPct.summary.allowedOverhead, 4000);
    assert.equal(resPct.findings.length, 1);

    // Unreadable ceiling / overhead limit must populate configErrors instead of skipping silently.
    const resBad = runFromMatrix(makeBaseRows(), {
      currency: 'USD',
      grantCeiling: 'abc',
      overheadLimitPct: '150%',
    });
    assert.equal(resBad.configErrors.length, 2);
    assert.deepEqual(
      resBad.configErrors.map((e) => e.field).sort(),
      ['grantCeiling', 'overheadLimitPct']
    );
  });

  // === Fixes 9 & 10 Regression Checks ===
  it('Fix 9: Uses SheetJS 0.20.3 vendored locally instead of npm 0.18.5', () => {
    assert.equal(xlsxVersion, '0.20.3');
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    assert.equal(pkg.dependencies.xlsx, 'file:./vendor/xlsx-0.20.3.tgz');
    assert.ok(fs.existsSync(path.join(__dirname, '../vendor/xlsx-0.20.3.tgz')));
    const bundle = fs.readFileSync(path.join(__dirname, '../docs/vendor/xlsx.full.min.js'), 'utf8');
    assert.ok(bundle.includes('0.20.3'));
    assert.ok(!bundle.includes('0.18.5'));
  });

  it('Fix 10: Makes zero external font or stylesheet requests', () => {
    const html = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '../docs/styles.css'), 'utf8');
    const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');

    for (const content of [html, css, server]) {
      assert.doesNotMatch(content, /fonts\.googleapis\.com/i);
      assert.doesNotMatch(content, /fonts\.gstatic\.com/i);
    }
  });

  // === New Tests L–R ===
  it('Test L: Description and Amount only (Rent 1000, Utilities 1000, Total 2000) gives 0 findings and direct costs 2,000', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Rent', 1000],
      ['Utilities', 1000],
      ['Total', 2000],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 2000);
    assert.equal(result.summary.lineCount, 2);
  });

  it('Test M: Code, Description, Total (A1 Rent 5000, A2 Vehicle 5000, A3 Fuel 2000, Grand total 12000) gives 0 findings and direct costs 12,000', () => {
    const rows = [
      ['Code', 'Description', 'Total'],
      ['A1', 'Rent', 5000],
      ['A2', 'Vehicle', 5000],
      ['A3', 'Fuel', 2000],
      ['', 'Grand total', 12000],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 12000);
    assert.equal(result.summary.lineCount, 3);
  });

  it('Test N: Description and Amount only (Fuel 300, Water 700, Rent 1000, Total 2000) gives 0 findings and direct costs 2,000', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Fuel', 300],
      ['Water', 700],
      ['Rent', 1000],
      ['Total', 2000],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 2000);
    assert.equal(result.summary.lineCount, 3);
  });

  it('Test O: Multiple bare "Total" rows treat earlier ones as subtotals (and last as grand total if no "Grand total" row)', () => {
    const rows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['', '', 'Total', '', '', '', '', '', 37000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['', '', 'Total', '', '', '', '', '', 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 44000],
    ];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].check, 'subtotal');
    assert.equal(result.findings[0].group, 'fix');
    assert.equal(result.findings[0].amount, 1000);
    assert.equal(result.findings[0].expectedSum, 36000);
    assert.match(result.findings[0].summary, /1,000/);
    assert.match(result.findings[0].summary, /36,000/);

    // Subtest: No "Grand total" row — last bare "Total" becomes the grand total.
    const noGrandRows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['', '', 'Total', '', '', '', '', '', 37000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'Total', '', '', '', '', '', 44000],
    ];
    const noGrandResult = runFromMatrix(noGrandRows, BASE_CONFIG);
    assert.equal(noGrandResult.summary.statedGrandTotal, 44000);
    assert.equal(noGrandResult.summary.recalcDirect, 40000);
    assert.equal(noGrandResult.findings.length, 1);
    assert.equal(noGrandResult.findings[0].check, 'subtotal');
    assert.equal(noGrandResult.findings[0].amount, 1000);
    assert.equal(noGrandResult.findings[0].expectedSum, 36000);
  });

  it('Test P: Unlabeled section rows above lines checked against lines under them (Staff costs 36500 -> 500 over 36,000)', () => {
    const rows = [
      ['code', 'category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['', 'Staff', 'Staff costs', '', '', '', '', '', 36500],
      ['1.1', 'Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['1.2', 'Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['', 'Activities', 'Activity costs', '', '', '', '', '', 4000],
      ['2.1', 'Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['3.1', 'Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', '', 'GRAND TOTAL', '', '', '', '', '', 44000],
    ];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].check, 'subtotal');
    assert.equal(result.findings[0].group, 'fix');
    assert.equal(result.findings[0].amount, 500);
    assert.equal(result.findings[0].expectedSum, 36000);
    assert.match(result.findings[0].summary, /Staff costs/);
    assert.match(result.findings[0].summary, /500/);
    assert.match(result.findings[0].summary, /36,000/);

    // Subtest Step 1c: With no grand total, adjacent rows without qty & unit cost stay lines.
    const noGrandNoQty = [
      ['Description', 'Amount'],
      ['Rent', 1000],
      ['Utilities', 1000],
    ];
    const step1cRes = runFromMatrix(noGrandNoQty, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(step1cRes.summary.recalcDirect, 2000);
    assert.equal(step1cRes.summary.lineCount, 2);
    assert.equal(step1cRes.findings.length, 0);
  });

  it('Test Q: "total budget" inside a description is not treated as a grand total (Audit 1% of total budget)', () => {
    const rows = [
      ['category', 'description', 'type', 'unit', 'quantity', 'months', 'unit cost', 'total'],
      ['Staff', 'Project manager', 'direct', 'person', 1, 12, 2000, 24000],
      ['Staff', 'Accountant', 'direct', 'person', 1, 12, 1000, 12000],
      ['Activities', 'Workshops', 'direct', 'event', 4, 1, 1000, 4000],
      ['Audit', 'Audit (1% of total budget)', 'direct', 'service', 1, 1, 400, 400],
      ['Overhead', 'Overhead', 'overhead', '', '', '', '', 4000],
      ['', 'GRAND TOTAL', '', '', '', '', '', 44400],
    ];
    const result = runFromMatrix(rows, BASE_CONFIG);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 40400);
    assert.equal(result.summary.statedGrandTotal, 44400);
  });

  it('Test R: Semicolon CSV with ceiling typed as 50000, 50,000, 50.000, and USD 50,000 parses independently of file format', () => {
    const csv = [
      'code;category;description;type;unit;quantity;months;unit cost;total',
      '1.1;Staff;Project manager;direct;person;1;12;1500,50;18006',
      ';;GRAND TOTAL;;;;;;18006',
    ].join('\n');

    const parsed = parseSpreadsheetInput({ name: 'euro.csv', text: csv }, XLSX);
    const sheet = parsed.sheets[0];

    for (const ceiling of ['50000', '50,000', '50.000', 'USD 50,000']) {
      const result = runFromMatrix(
        sheet.matrix,
        { currency: 'USD', grantCeiling: ceiling, overheadLimitPct: '' },
        { csvDelimiter: sheet.csvDelimiter }
      );
      assert.equal(result.findings.length, 0, `Expected 0 findings for ceiling "${ceiling}"`);
      assert.equal(result.configErrors.length, 0, `Expected 0 configErrors for ceiling "${ceiling}"`);
      assert.equal(result.summary.grantCeiling, 50000, `Expected ceiling 50000 for "${ceiling}"`);
      assert.equal(result.summary.recalcDirect, 18006);
    }
  });

  // === New Tests S–W (Round 4: donor-style layouts) ===
  it('Test S: EU layout (overhead limit 7) gives 0 findings, direct 36,000, overhead 2,520, and flags 38,620 as +100 grand total', () => {
    const rows = [
      ['Costs', 'Unit', '# of units', 'Unit value (in EUR)', 'Total Cost (in EUR)'],
      ['1. Human Resources', '', '', '', ''],
      ['1.1 Project manager', 'Per month', 12, 2000, 24000],
      ['1.2 Accountant', 'Per month', 12, 1000, 12000],
      ['Subtotal Human Resources', '', '', '', 36000],
      ['7. Subtotal direct eligible costs', '', '', '', 36000],
      ['8. Indirect costs (maximum 7% of 7)', '', '', '', 2520],
      ['9. Total eligible costs', '', '', '', 38520],
    ];
    const config = { currency: 'EUR', grantCeiling: 50000, overheadLimitPct: 7 };
    const result = runFromMatrix(rows, config);

    assert.equal(result.mappingError, null);
    assert.equal(result.hasResults, true);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 36000);
    assert.equal(result.summary.chargedOverhead, 2520);
    assert.equal(result.summary.statedGrandTotal, 38520);

    const offRows = structuredClone(rows);
    offRows[7][4] = 38620;
    const offResult = runFromMatrix(offRows, config);
    assert.equal(offResult.findings.length, 1);
    assert.equal(offResult.findings[0].check, 'grand_total');
    assert.equal(offResult.findings[0].amount, 100);
    assert.match(offResult.findings[0].summary, /100/);
    assert.match(offResult.findings[0].summary, /38,520/);
  });

  it('Test T: USAID layout (overhead limit 10) gives 0 findings and grand total 26,400', () => {
    const rows = [
      ['Line Item', 'Unit', 'Rate', 'Quantity', 'Total'],
      ['Project manager', 'month', 2000, 12, 24000],
      ['Total Direct Costs', '', '', '', 24000],
      ['NICRA 10%', '', '', '', 2400],
      ['Total Estimated Cost', '', '', '', 26400],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: 10,
    });

    assert.equal(result.mappingError, null);
    assert.equal(result.hasResults, true);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 24000);
    assert.equal(result.summary.chargedOverhead, 2400);
    assert.equal(result.summary.statedGrandTotal, 26400);
  });

  it('Test U: UN pooled fund layout (overhead limit 7) skips rate row and gives 0 findings, direct 30,000, overhead 2,100', () => {
    const rows = [
      ['Code', 'Budget Line Description', 'Unit Quantity', 'Unit Cost', 'Duration Recurrence', '% charged', 'Total Cost'],
      ['1.1', 'Project Manager', 1, 2000, 12, 100, 24000],
      ['1.2', 'Finance Officer', 1, 1000, 12, 50, 6000],
      ['', 'Section Total', '', '', '', '', 30000],
      ['', 'SubTotal', '', '', '', '', 30000],
      ['', 'PSC Cost Percent', '', '', '', '', 7],
      ['', 'PSC Amount', '', '', '', '', 2100],
      ['', 'Total Cost', '', '', '', '', 32100],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: 7,
    });

    assert.equal(result.mappingError, null);
    assert.equal(result.hasResults, true);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 30000);
    assert.equal(result.summary.chargedOverhead, 2100);
    assert.equal(result.summary.statedGrandTotal, 32100);
  });

  it('Test V: Row below grand total (Total NGO contribution 200) is excluded with a notice for row 4', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Rent', 1000],
      ['Total', 1000],
      ['Total NGO contribution', 200],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });

    assert.equal(result.mappingError, null);
    assert.equal(result.hasResults, true);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 1000);
    assert.ok(
      result.notices.some((n) => n.type === 'rows_below_grand_total' && /\b4\b/.test(n.message)),
      `Expected notice mentioning row 4, got ${JSON.stringify(result.notices)}`
    );
  });

  it('Test W: Blank amounts show no results and return the header/column error', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Rent', ''],
      ['Utilities', ''],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });

    assert.equal(result.hasResults, false);
    assert.ok(result.mappingError, 'Expected blocking mappingError');
    assert.equal(result.findings.length, 0);
    assert.equal(result.notices.length, 0);
    assert.match(result.mappingError, /header row/i);
    assert.match(result.mappingError, /column/i);
  });

  it('Fixes 1, 2 & 6: Strips leading numbering, matches # units / no units, and warns when grand total is missing', () => {
    assert.equal(stripLeadingNumbering('9. Total eligible costs'), 'Total eligible costs');
    assert.equal(stripLeadingNumbering('7. Subtotal direct costs'), 'Subtotal direct costs');
    assert.equal(stripLeadingNumbering('A) Total'), 'Total');
    assert.equal(stripLeadingNumbering('1.1 Project manager'), 'Project manager');
    assert.equal(stripLeadingNumbering('10% Overhead'), '10% Overhead');
    assert.equal(stripLeadingNumbering('A laptop'), 'A laptop');

    const synUnits1 = guessColumnMapping(['Item', '# units', 'Unit price', 'Total']);
    assert.equal(synUnits1.quantity, 1);
    assert.equal(synUnits1.unit, null);

    const synUnits2 = guessColumnMapping(['Item', 'no units', 'Unit price', 'Total']);
    assert.equal(synUnits2.quantity, 1);
    assert.equal(synUnits2.unit, null);

    const noGrand = [
      ['Description', 'Amount'],
      ['Rent', 1000],
      ['Utilities', 500],
    ];
    const noGrandResult = runFromMatrix(noGrand, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(noGrandResult.hasResults, true);
    assert.ok(
      noGrandResult.notices.some((n) => n.type === 'no_grand_total'),
      `Expected no_grand_total notice, got ${JSON.stringify(noGrandResult.notices)}`
    );
  });

  // === Arabic i18n (ar.js) ===
  it('ar.js has every key and placeholder token from en.js, uses RTL/ar, and keeps Western digits', () => {
    assert.equal(ar.dir, 'rtl');
    assert.equal(ar.lang, 'ar');

    function extractTokens(str) {
      return [...str.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    }

    function compareNodes(enNode, arNode, keyPath) {
      if (typeof enNode === 'string') {
        assert.equal(typeof arNode, 'string', `Expected string at ${keyPath}`);
        assert.ok(arNode.trim().length > 0, `Empty Arabic string at ${keyPath}`);
        assert.doesNotMatch(
          arNode,
          /[٠-٩٪]/,
          `Found Eastern Arabic-Indic digit or percent sign at ${keyPath}: "${arNode}"`
        );
        assert.deepEqual(
          extractTokens(arNode),
          extractTokens(enNode),
          `Placeholder mismatch at ${keyPath}: ar="${arNode}" vs en="${enNode}"`
        );
        return;
      }

      if (Array.isArray(enNode)) {
        assert.ok(Array.isArray(arNode), `Expected array at ${keyPath}`);
        assert.equal(arNode.length, enNode.length, `Array length mismatch at ${keyPath}`);
        for (let i = 0; i < enNode.length; i += 1) {
          compareNodes(enNode[i], arNode[i], `${keyPath}[${i}]`);
        }
        return;
      }

      assert.ok(
        enNode && typeof enNode === 'object' && arNode && typeof arNode === 'object',
        `Expected object at ${keyPath}`
      );
      const enKeys = Object.keys(enNode).sort();
      const arKeys = Object.keys(arNode).sort();
      assert.deepEqual(arKeys, enKeys, `Key mismatch at ${keyPath}`);
      for (const key of enKeys) {
        compareNodes(enNode[key], arNode[key], `${keyPath}.${key}`);
      }
    }

    compareNodes(en, ar, 'i18n');

    // Keep exact English column header names in the blank template instructions table.
    for (let i = 1; i < en.export.templateInstructions.length; i += 1) {
      assert.equal(
        ar.export.templateInstructions[i][0],
        en.export.templateInstructions[i][0],
        `Template header column mismatch at row ${i}`
      );
    }

    // Check key Arabic NGO finance terms and neutral disclaimer wording (avoid compliant/eligible/approved equivalents).
    const allArabicStrings = collectStrings(ar);
    for (const str of allArabicStrings) {
      assert.doesNotMatch(
        str,
        /(ممتثل|ممتثلة|مؤهل|مؤهلة|معتمد|معتمدة|موافق عليه|موافق عليها)/,
        `Avoid compliance/eligibility/approval wording in ar.js: "${str}"`
      );
    }
    assert.ok(ar.app.title.includes('موازنة'), 'Expected "موازنة" in Arabic title');
  });

  it('finds the exact same 8 findings in Arabic on the sample CSV dataset with Western digits', () => {
    const parsed = parseSpreadsheetInput({ name: SAMPLE_FILENAME, text: SAMPLE_CSV }, XLSX);
    const matrix = parsed.sheets[parsed.defaultSheetIndex].matrix;
    const enResult = runFromMatrix(matrix, SAMPLE_CONFIG, { strings: en });
    const arResult = runFromMatrix(matrix, SAMPLE_CONFIG, { strings: ar });

    assert.deepEqual(arResult.summary, enResult.summary);
    assert.equal(arResult.findings.length, 8);
    assert.equal(arResult.fixFindings.length, 4);
    assert.equal(arResult.agreementFindings.length, 4);

    const pickStructural = (f) => ({
      id: f.id,
      check: f.check,
      group: f.group,
      excelRow: f.excelRow,
      code: f.code,
      amount: f.amount,
      expected: f.expected,
      stated: f.stated,
      diff: f.diff,
      expectedSum: f.expectedSum,
      sumStatedLines: f.sumStatedLines,
      statedGrandTotal: f.statedGrandTotal,
      allowedOverhead: f.allowedOverhead,
      chargedOverhead: f.chargedOverhead,
      looksLikeWholeBudget: f.looksLikeWholeBudget,
      recalcBudget: f.recalcBudget,
      ceiling: f.ceiling,
      lines: f.lines,
      matchedTerm: f.matchedTerm,
    });

    assert.deepEqual(
      arResult.findings.map(pickStructural),
      enResult.findings.map(pickStructural)
    );

    const [f1, f2, f3, f4] = arResult.fixFindings;
    const [a1, a2, a3, a4] = arResult.agreementFindings;

    assert.match(f1.summary, /2\.2/);
    assert.match(f1.summary, /500/);
    assert.match(f1.summary, /3,000/);
    assert.match(f1.summary, /3,500/);
    assert.match(f2.summary, /100/);
    assert.match(f2.summary, /111,111/);
    assert.match(f3.summary, /1,161/);
    assert.match(f3.summary, /9,950/);
    assert.match(f3.summary, /كامل الموازنة/);
    assert.match(f4.summary, /110,611/);
    assert.match(f4.summary, /611/);
    assert.match(f4.summary, /110,000/);
    assert.match(a1.summary, /3\.1/);
    assert.match(a1.summary, /3\.3/);
    assert.match(a2.summary, /3\.2/);
    assert.match(a3.summary, /4\.1/);
    assert.match(a4.summary, /4\.2/);

    for (const item of arResult.findings) {
      for (const field of ['title', 'rowLabel', 'rowBadge', 'summary', 'action']) {
        assert.match(item[field], /[\u0600-\u06FF]/, `Expected Arabic text in ${item.check}.${field}`);
        assert.doesNotMatch(
          item[field],
          /[٠-٩٪]/,
          `Unexpected Eastern Arabic digits in ${item.check}.${field}: "${item[field]}"`
        );
      }
    }

    // Exported Excel workbooks localize sheet names and text in Arabic.
    const templateWb = buildBlankTemplateWorkbook(XLSX, ar);
    const templateBytes = XLSX.write(templateWb, { type: 'array', bookType: 'xlsx' });
    const rereadTemplate = XLSX.read(templateBytes, { type: 'array' });
    assert.deepEqual(rereadTemplate.SheetNames, [
      ar.export.templateBudgetSheet,
      ar.export.templateInstructionsSheet,
    ]);

    const findingsWb = buildFindingsWorkbook(XLSX, arResult, ar);
    const findingsBytes = XLSX.write(findingsWb, { type: 'array', bookType: 'xlsx' });
    const rereadFindings = XLSX.read(findingsBytes, { type: 'array' });
    assert.deepEqual(rereadFindings.SheetNames, [
      ar.export.findingsSheet,
      ar.export.summarySheet,
    ]);
    const findingRows = XLSX.utils.sheet_to_json(
      rereadFindings.Sheets[ar.export.findingsSheet],
      { header: 1 }
    );
    assert.equal(findingRows.length, 11);
    assert.equal(findingRows[10][0], ar.results.disclaimer);
  });

  it('keeps English as default, provides a language switch with persistence, and preserves CSP', () => {
    const html = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '../docs/js/app.js'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '../docs/styles.css'), 'utf8');

    assert.match(html, /<html lang="en" dir="ltr">/);
    assert.match(html, /data-lang="en"/);
    assert.match(html, /data-lang="ar"/);
    // Respect strict CSP script-src 'self' (no inline executable scripts).
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);

    assert.match(appJs, /localStorage\.getItem/);
    assert.match(appJs, /localStorage\.setItem/);
    assert.match(appJs, /:\s*'en'/);

    assert.match(css, /:root\[dir='rtl'\]/);
    assert.doesNotMatch(css, /fonts\.googleapis\.com/i);
  });

  // === Task 2: Arabic budget reading ===
  it('reads an Arabic budget CSV, guesses columns, and reports the exact 5 expected findings', () => {
    const csv = [
      'الرمز,الوصف,الكمية,الأشهر,تكلفة الوحدة,الإجمالي',
      '1.1,مدير المشروع,1,12,2000,24000',
      '1.2,محاسب,1,12,1000,12500',
      '2.1,نفقات متنوعة,1,1,4000,4000',
      '3.1,تكاليف غير مباشرة,,,,6000',
      ',الإجمالي العام,,,,47000',
    ].join('\n');

    const config = { currency: 'USD', grantCeiling: 40000, overheadLimitPct: 10 };
    const parsed = parseSpreadsheetInput({ name: 'arabic.csv', text: csv }, XLSX);
    const matrix = parsed.sheets[parsed.defaultSheetIndex].matrix;
    const headerRowIndex = detectHeaderRow(matrix);
    const mapping = guessColumnMapping(matrix[headerRowIndex], { matrix, headerRowIndex });

    assert.equal(headerRowIndex, 0);
    assert.equal(mapping.code, 0);
    assert.equal(mapping.description, 1);
    assert.equal(mapping.quantity, 2);
    assert.equal(mapping.months, 3);
    assert.equal(mapping.unitCost, 4);
    assert.equal(mapping.total, 5);

    const result = runBudgetChecks({ matrix, headerRowIndex, mapping, config, strings: en });

    assert.equal(result.mappingError, null);
    assert.equal(result.notices.length, 0);
    assert.equal(result.summary.recalcDirect, 40000);
    assert.equal(result.summary.chargedOverhead, 6000);
    assert.equal(result.summary.allowedOverhead, 4000);
    assert.equal(result.summary.recalcBudget, 46000);
    assert.equal(result.summary.sumStatedLines, 46500);
    assert.equal(result.summary.statedGrandTotal, 47000);

    assert.equal(result.findings.length, 5);
    assert.equal(result.fixFindings.length, 4);
    assert.equal(result.agreementFindings.length, 1);

    const [f1, f2, f3, f4] = result.fixFindings;
    const [a1] = result.agreementFindings;

    assert.equal(f1.check, 'line_math');
    assert.equal(f1.code, '1.2');
    assert.equal(f1.amount, 500);
    assert.equal(f1.expected, 12000);
    assert.equal(f1.stated, 12500);
    assert.match(f1.summary, /Line 1\.2 is 500 too high/);

    assert.equal(f2.check, 'grand_total');
    assert.equal(f2.amount, 500);
    assert.equal(f2.sumStatedLines, 46500);
    assert.equal(f2.statedGrandTotal, 47000);
    assert.match(f2.summary, /500 more than its lines \(46,500\)/);

    assert.equal(f3.check, 'overhead');
    assert.equal(f3.amount, 2000);
    assert.equal(f3.allowedOverhead, 4000);
    assert.equal(f3.chargedOverhead, 6000);
    assert.equal(f3.looksLikeWholeBudget, false);
    assert.match(f3.summary, /2,000 over the limit of 4,000/);

    assert.equal(f4.check, 'ceiling');
    assert.equal(f4.amount, 6000);
    assert.equal(f4.recalcBudget, 46000);
    assert.equal(f4.ceiling, 40000);
    assert.match(f4.summary, /budget of 46,000 is 6,000 over the ceiling/);

    assert.equal(a1.check, 'vague');
    assert.equal(a1.code, '2.1');
    assert.equal(a1.amount, 4000);
    assert.equal(a1.matchedTerm, 'متنوعة');
    assert.match(a1.summary, /Line 2\.1 is vague/);

    // Same findings with Arabic UI strings (Western digits in output).
    const arUiResult = runBudgetChecks({ matrix, headerRowIndex, mapping, config, strings: ar });
    assert.deepEqual(arUiResult.summary, result.summary);
    assert.equal(arUiResult.findings.length, 5);
    for (const item of arUiResult.findings) {
      assert.doesNotMatch(item.summary, /[٠-٩٪]/);
    }
  });

  it('produces the exact same result when every number in the Arabic CSV uses Arabic-Indic digits', () => {
    const westernCsv = [
      'الرمز,الوصف,الكمية,الأشهر,تكلفة الوحدة,الإجمالي',
      '1.1,مدير المشروع,1,12,2000,24000',
      '1.2,محاسب,1,12,1000,12500',
      '2.1,نفقات متنوعة,1,1,4000,4000',
      '3.1,تكاليف غير مباشرة,,,,6000',
      ',الإجمالي العام,,,,47000',
    ].join('\n');

    const indicCsv = westernCsv.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    assert.match(indicCsv, /[٠-٩]/);
    assert.doesNotMatch(indicCsv, /[0-9]/);

    const parsedWestern = parseSpreadsheetInput({ name: 'arabic-w.csv', text: westernCsv }, XLSX);
    const parsedIndic = parseSpreadsheetInput({ name: 'arabic-i.csv', text: indicCsv }, XLSX);

    const westernResult = runFromMatrix(parsedWestern.sheets[0].matrix, {
      currency: 'USD',
      grantCeiling: 40000,
      overheadLimitPct: 10,
    });
    const indicResult = runFromMatrix(parsedIndic.sheets[0].matrix, {
      currency: 'USD',
      grantCeiling: '٤٠٠٠٠',
      overheadLimitPct: '١٠٪',
    });

    assert.deepEqual(indicResult.summary, westernResult.summary);
    assert.deepEqual(indicResult.findings, westernResult.findings);
    assert.deepEqual(indicResult.notices, westernResult.notices);
    assert.equal(indicResult.findings.length, 5);

    // Verify Arabic-Indic decimal and thousands separators with the same CSV.
    const indicSepCsv = [
      'الرمز,الوصف,الكمية,الأشهر,تكلفة الوحدة,الإجمالي',
      '١٫١,مدير المشروع,١,١٢,٢٬٠٠٠,٢٤٬٠٠٠',
      '١٫٢,محاسب,١,١٢,١٬٠٠٠,١٢٬٥٠٠',
      '٢٫١,نفقات متنوعة,١,١,٤٬٠٠٠,٤٬٠٠٠',
      '٣٫١,تكاليف غير مباشرة,,,,٦٬٠٠٠',
      ',الإجمالي العام,,,,٤٧٬٠٠٠',
    ].join('\n');
    const parsedIndicSep = parseSpreadsheetInput({ name: 'arabic-sep.csv', text: indicSepCsv }, XLSX);
    const indicSepResult = runFromMatrix(parsedIndicSep.sheets[0].matrix, {
      currency: 'USD',
      grantCeiling: '٤٠٬٠٠٠',
      overheadLimitPct: '١٠',
    });
    assert.deepEqual(indicSepResult.summary, westernResult.summary);
    assert.deepEqual(indicSepResult.findings, westernResult.findings);
  });

  it('normalizes Arabic text and parses Arabic-Indic numbers, decimals, and thousands separators', () => {
    // Diacritics, tatweel, alef variants, word-final ة/ه, ى/ي, leading ال.
    assert.equal(normalizeArabicText('الإِجْمَـالِيّ العَامُ'), 'اجمالي عام');
    assert.equal(normalizeArabicText('اجمالي عام'), 'اجمالي عام');
    assert.equal(normalizeArabicText('أخرى'), normalizeArabicText('اخري'));
    assert.equal(normalizeArabicText('الأخرى'), normalizeArabicText('اخري'));
    assert.equal(normalizeArabicText('متنوّعة'), normalizeArabicText('متنوعه'));
    assert.equal(normalizeArabicText('المباشرة'), normalizeArabicText('مباشره'));
    assert.equal(normalizeArabicText('مصاريف إدارية'), normalizeArabicText('مصاريف اداريه'));
    assert.equal(normalizeArabicText('الأشهر'), 'اشهر');
    assert.equal(normalizeArabicText('إلى'), 'الي'); // Short word starting with ال is preserved.
    assert.equal(normalizeArabicText('ديون معدومة'), normalizeArabicText('الديون المعدومه'));

    // Digits, Arabic decimal ٫, Arabic thousands ٬, Arabic percent ٪.
    assert.equal(normalizeArabicDigits('١٬٥٠٠٫٥٠'), '1,500.50');
    assert.equal(parseNumber('١٬٥٠٠٫٥٠'), 1500.5);
    assert.equal(parseNumber('١٫٥٠٠'), 1.5);
    assert.equal(parseNumber('١٬٠٠٠'), 1000);
    assert.equal(parseNumber('١٬٢٣٤٬٥٦٧٫٨٩', 'comma-decimal'), 1234567.89);
    assert.equal(parseNumber('(٥٠٠)'), -500);
    assert.equal(parsePercentCharged('٥٠٪'), 0.5);
    assert.equal(parsePercentCharged('٠٫٢٥'), 0.25);
    assert.deepEqual(parseRuleAmount('٤٠٬٠٠٠٫٥٠'), { empty: false, valid: true, value: 40000.5 });
    assert.deepEqual(parseRuleAmount('١٫٥٠٠'), { empty: false, valid: true, value: 1.5 });
    assert.deepEqual(parseRulePercent('٧٫٥٪'), { empty: false, valid: true, value: 7.5 });

    // Unambiguous Arabic separators in semicolon CSV are detected as dot-decimal.
    const semiMatrix = [
      ['الوصف', 'الإجمالي'],
      ['بند', '١٬٠٠٠'],
      ['بند', '١٫٥٠٠'],
    ];
    const semiMap = guessColumnMapping(semiMatrix[0]);
    assert.deepEqual(detectNumberFormat(semiMatrix, 0, semiMap, { csvDelimiter: ';' }), {
      format: 'dot-decimal',
      ambiguous: false,
      example: null,
    });
  });

  it('guesses all Arabic column header synonyms including diacritics and hamza/ta-marbuta variants', () => {
    const map1 = guessColumnMapping([
      'الرمز',
      'الفئة',
      'الوصف',
      'النوع',
      'الوحدة',
      'الكمية',
      'الأشهر',
      'نسبة التحميل',
      'تكلفة الوحدة',
      'الإجمالي',
    ]);
    assert.deepEqual(map1, {
      code: 0,
      category: 1,
      description: 2,
      type: 3,
      unit: 4,
      quantity: 5,
      months: 6,
      percentCharged: 7,
      unitCost: 8,
      total: 9,
    });

    const map2 = guessColumnMapping([
      'رقم البند',
      'الفئه',
      'البيان',
      'نوع',
      'وحده',
      'العدد',
      'عدد الأشهر',
      'نسبة التحميل ٪',
      'سعر الوحدة',
      'المجموع',
    ]);
    assert.deepEqual(map2, {
      code: 0,
      category: 1,
      description: 2,
      type: 3,
      unit: 4,
      quantity: 5,
      months: 6,
      percentCharged: 7,
      unitCost: 8,
      total: 9,
    });

    const map3 = guessColumnMapping([
      'الرمز',
      'البيان',
      'الكمية',
      'المدة',
      'تكلفة الوحدة',
      'التكلفة الإجمالية',
    ]);
    assert.deepEqual(map3, {
      code: 0,
      category: null,
      description: 1,
      type: null,
      unit: null,
      quantity: 2,
      months: 3,
      percentCharged: null,
      unitCost: 4,
      total: 5,
    });
  });

  it('recognizes Arabic grand totals, subtotals, overhead variants, rate rows, and post-total rows', () => {
    // Subtotals (المجموع الفرعي, إجمالي التكاليف المباشرة), overhead (مصاريف إدارية), grand total (المجموع الكلي).
    const rows1 = [
      ['الرمز', 'الفئة', 'الوصف', 'الوحدة', 'الكمية', 'الأشهر', 'نسبة التحميل', 'تكلفة الوحدة', 'المجموع'],
      ['1.1', 'الرواتب', 'مدير المشروع', 'شهر', 1, 12, '50%', 2000, 12000],
      ['1.2', 'الرواتب', 'محاسب', 'شهر', 1, 12, '100%', 1000, 12000],
      ['', '', 'المجموع الفرعي', '', '', '', '', '', 24000],
      ['2.1', 'الأنشطة', 'ورش عمل', 'فعالية', 2, 1, '', 3000, 6000],
      ['', '', 'إجمالي التكاليف المباشرة', '', '', '', '', '', 30000],
      ['', '', 'نسبة تكاليف غير مباشرة', '', '', '', '', '', 10],
      ['3.1', '', 'مصاريف إدارية', '', '', '', '', '', 3000],
      ['', '', 'المجموع الكلي', '', '', '', '', '', 33000],
      ['', '', 'إجمالي مساهمة المنظمة', '', '', '', '', '', 500],
    ];
    const res1 = runFromMatrix(rows1, { currency: 'USD', grantCeiling: 40000, overheadLimitPct: 10 });
    assert.equal(res1.findings.length, 0);
    assert.equal(res1.summary.recalcDirect, 30000);
    assert.equal(res1.summary.chargedOverhead, 3000);
    assert.equal(res1.summary.statedGrandTotal, 33000);
    assert.ok(res1.notices.some((n) => n.type === 'rows_below_grand_total'));

    // إجمالي الموازنة works as grand total, while "إجمالي الموازنة" inside a description does not.
    // نفقات إدارية counts as overhead; مباشرة وغير مباشرة does not; mismatched subtotal is flagged.
    const rows2 = [
      ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'سعر الوحدة', 'التكلفة الإجمالية'],
      ['1.1', 'تدقيق (1% من إجمالي الموازنة)', 1, 1, 1000, 1000],
      ['1.2', 'تكاليف مباشرة وغير مباشرة للورشة', 1, 1, 9000, 9000],
      ['', 'إجمالي التكاليف المباشرة', '', '', '', 10500],
      ['2.1', 'نفقات إدارية', '', '', '', 1000],
      ['', 'إجمالي الموازنة', '', '', '', 11000],
    ];
    const res2 = runFromMatrix(rows2, { currency: 'USD', grantCeiling: 20000, overheadLimitPct: 10 });
    assert.equal(res2.summary.recalcDirect, 10000);
    assert.equal(res2.summary.chargedOverhead, 1000);
    assert.equal(res2.summary.statedGrandTotal, 11000);
    assert.equal(res2.findings.length, 1);
    assert.equal(res2.findings[0].check, 'subtotal');
    assert.equal(res2.findings[0].amount, 500);
    assert.equal(res2.findings[0].expectedSum, 10000);

    // Type column with Arabic غير مباشر / مباشر overrides description.
    const rows3 = [
      ['الرمز', 'الوصف', 'النوع', 'الإجمالي'],
      ['1.1', 'دعم مشروع', 'مباشر', 10000],
      ['2.1', 'رسوم إشراف', 'غير مباشر', 1000],
      ['', 'الإجمالي العام', '', 11000],
    ];
    const res3 = runFromMatrix(rows3, { currency: 'USD', grantCeiling: 20000, overheadLimitPct: 10 });
    assert.equal(res3.summary.recalcDirect, 10000);
    assert.equal(res3.summary.chargedOverhead, 1000);
    assert.equal(res3.findings.length, 0);
  });

  it('flags all Arabic vague terms, all 7 Arabic cost-to-question terms, and normalized duplicates', () => {
    const rows = [
      ['الرمز', 'الفئة', 'الوصف', 'الوحدة', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
      ['1.1', 'أخرى', 'مضخة مياه شمسية', 'وحدة', 1, 1, 1000, 1000], // category alone NOT vague
      ['1.2', 'تشغيل', 'بنود متنوّعة', 'خدمة', 1, 1, 100, 100],
      ['1.3', 'تشغيل', 'مواد اخري', 'خدمة', 1, 1, 100, 100],
      ['1.4', 'تشغيل', 'النثريات', 'خدمة', 1, 1, 100, 100],
      ['1.5', 'تشغيل', 'توريد معدات', 'مبلغ مقطوع', 1, 1, 100, 100],
      ['2.1', 'فعاليات', 'حفلة ترفيه', 'فعالية', 1, 1, 100, 100],
      ['2.2', 'هدايا', 'مستلزمات ضيوف', 'مجموعة', 1, 1, 100, 100],
      ['2.3', 'تشغيل', 'غرامات تأخير', 'بند', 1, 1, 100, 100],
      ['2.4', 'مالية', 'فوائد بنكية', 'بند', 1, 1, 100, 100],
      ['2.5', 'مالية', 'الديون المعدومه', 'بند', 1, 1, 100, 100],
      ['2.6', 'تمويل', 'حملة جمع التبرعات', 'فعالية', 1, 1, 100, 100],
      ['2.7', 'احتياط', 'احتياطي الطوارئ', 'بند', 1, 1, 100, 100],
      ['3.1', 'أجهزة', 'أجهزة حاسوب', 'جهاز', 1, 1, 500, 500],
      ['3.2', 'أجهزة', 'اجهزه حاسوب', 'جهاز', 1, 1, 500, 500],
      ['', '', 'الإجمالي العام', '', '', '', '', 3100],
    ];

    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });

    const vague = result.agreementFindings.filter((f) => f.check === 'vague');
    assert.deepEqual(
      vague.map((f) => f.code),
      ['1.2', '1.3', '1.4', '1.5']
    );
    assert.equal(vague[0].matchedTerm, 'متنوّعة');
    assert.equal(vague[3].matchedTerm, 'مبلغ مقطوع');

    const questioned = result.agreementFindings.filter((f) => f.check === 'cost_to_question');
    assert.deepEqual(
      questioned.map((f) => f.code),
      ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7']
    );

    const duplicates = result.agreementFindings.filter((f) => f.check === 'duplicate');
    assert.equal(duplicates.length, 1);
    assert.deepEqual(duplicates[0].lines, ['3.1', '3.2']);
    assert.equal(result.fixFindings.length, 0);
  });

  it('recognizes Arabic total-cost grand total labels without doubling direct costs', () => {
    const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };

    // Exact requested test: direct lines 24,000 + 12,000 + 4,000, overhead 4,000, last row "التكلفة الإجمالية" 44,000.
    const baseRows = (totalLabel, grandTotal = 44000, totalHeader = 'الإجمالي') => [
      ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', totalHeader],
      ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
      ['1.2', 'محاسب', 1, 12, 1000, 12000],
      ['2.1', 'ورش عمل', 4, 1, 1000, 4000],
      ['3.1', 'تكاليف غير مباشرة', '', '', '', 4000],
      ['', totalLabel, '', '', '', grandTotal],
    ];

    const primaryRes = runFromMatrix(baseRows('التكلفة الإجمالية'), config);
    assert.equal(primaryRes.findings.length, 0);
    assert.equal(primaryRes.notices.length, 0);
    assert.equal(primaryRes.summary.recalcDirect, 40000);
    assert.equal(primaryRes.summary.chargedOverhead, 4000);
    assert.equal(primaryRes.summary.statedGrandTotal, 44000);
    assert.equal(primaryRes.summary.lineCount, 4);

    // Same when the Total column header itself is "التكلفة الإجمالية".
    const sameHeaderRes = runFromMatrix(baseRows('التكلفة الإجمالية', 44000, 'التكلفة الإجمالية'), config);
    assert.equal(sameHeaderRes.findings.length, 0);
    assert.equal(sameHeaderRes.notices.length, 0);
    assert.equal(sameHeaderRes.summary.recalcDirect, 40000);
    assert.equal(sameHeaderRes.summary.chargedOverhead, 4000);
    assert.equal(sameHeaderRes.summary.statedGrandTotal, 44000);
    assert.equal(sameHeaderRes.summary.lineCount, 4);

    const grandTotalLabels = [
      'التكلفة الإجمالية',
      'تكلفة إجمالية',
      'الكلفة الإجمالية',
      'كلفة إجمالية',
      'التكلفة الكلية',
      'تكلفة كلية',
      'التكلفة الإجمالية للمشروع',
      'تكلفة إجمالية للمشروع',
    ];

    for (const label of grandTotalLabels) {
      const okRes = runFromMatrix(baseRows(label, 44000), config);
      assert.equal(okRes.findings.length, 0, `Expected 0 findings for "${label}"`);
      assert.equal(okRes.notices.length, 0, `Expected 0 notices for "${label}"`);
      assert.equal(okRes.summary.recalcDirect, 40000, `Expected direct 40000 for "${label}"`);
      assert.equal(okRes.summary.chargedOverhead, 4000, `Expected overhead 4000 for "${label}"`);
      assert.equal(okRes.summary.statedGrandTotal, 44000, `Expected grand total 44000 for "${label}"`);
      assert.equal(okRes.summary.lineCount, 4, `Expected 4 lines for "${label}"`);

      const offRes = runFromMatrix(baseRows(label, 44500), config);
      assert.equal(offRes.findings.length, 1, `Expected 1 finding for off-by-500 "${label}"`);
      assert.equal(offRes.findings[0].check, 'grand_total', `Expected grand_total finding for "${label}"`);
      assert.equal(offRes.findings[0].amount, 500);
      assert.equal(offRes.summary.recalcDirect, 40000);
    }
  });

  it('treats "إجمالي التكاليف المباشرة وغير المباشرة" as a grand total rather than a direct subtotal', () => {
    const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
    const makeRows = (grandTotal) => [
      ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
      ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
      ['1.2', 'محاسب', 1, 12, 1000, 12000],
      ['2.1', 'ورش عمل', 4, 1, 1000, 4000],
      ['', 'إجمالي التكاليف المباشرة', '', '', '', 40000],
      ['3.1', 'تكاليف غير مباشرة', '', '', '', 4000],
      ['', 'إجمالي التكاليف المباشرة وغير المباشرة', '', '', '', grandTotal],
    ];

    const okRes = runFromMatrix(makeRows(44000), config);
    assert.equal(okRes.findings.length, 0);
    assert.equal(okRes.notices.length, 0);
    assert.equal(okRes.summary.recalcDirect, 40000);
    assert.equal(okRes.summary.chargedOverhead, 4000);
    assert.equal(okRes.summary.statedGrandTotal, 44000);
    assert.equal(okRes.summary.lineCount, 4);

    const offRes = runFromMatrix(makeRows(44500), config);
    assert.equal(offRes.findings.length, 1);
    assert.equal(offRes.findings[0].check, 'grand_total');
    assert.equal(offRes.findings[0].amount, 500);
    assert.equal(offRes.summary.recalcDirect, 40000);
    assert.equal(offRes.summary.chargedOverhead, 4000);
    assert.equal(offRes.summary.statedGrandTotal, 44500);
  });

  it('recognizes all requested Arabic overhead labels with and without ال while keeping job titles direct', () => {
    const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
    const overheadLabels = [
      'المصاريف غير المباشرة',
      'مصاريف غير مباشرة',
      'النفقات غير المباشرة',
      'نفقات غير مباشرة',
      'المصروفات غير المباشرة',
      'مصروفات غير مباشرة',
      'التكاليف الإدارية',
      'تكاليف إدارية',
      'المصروفات الإدارية',
      'مصروفات إدارية',
      'الرسوم الإدارية',
      'رسوم إدارية',
      'الأعباء الإدارية',
      'أعباء إدارية',
      'رسوم الإدارة',
      'رسوم إدارة',
      'تكاليف الدعم',
      'تكاليف دعم',
      'النفقات العامة والإدارية',
      'نفقات عامة وإدارية',
      'المصاريف العمومية والإدارية',
      'مصاريف عمومية وإدارية',
    ];

    for (const label of overheadLabels) {
      const rowsOk = [
        ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
        ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
        ['1.2', 'محاسب', 1, 12, 1000, 12000],
        ['2.1', 'ورش عمل', 4, 1, 1000, 4000],
        ['3.1', label, '', '', '', 4000],
        ['', 'التكلفة الإجمالية', '', '', '', 44000],
      ];
      const okRes = runFromMatrix(rowsOk, config);
      assert.equal(okRes.findings.length, 0, `Expected 0 findings for overhead "${label}"`);
      assert.equal(okRes.notices.length, 0, `Expected 0 notices for overhead "${label}"`);
      assert.equal(okRes.summary.recalcDirect, 40000, `Expected direct 40000 for "${label}"`);
      assert.equal(okRes.summary.chargedOverhead, 4000, `Expected overhead 4000 for "${label}"`);
      assert.equal(okRes.summary.overheadLineCount, 1, `Expected 1 overhead line for "${label}"`);

      const rowsOver = structuredClone(rowsOk);
      rowsOver[4][5] = 6000;
      rowsOver[5][5] = 46000;
      const overRes = runFromMatrix(rowsOver, config);
      assert.equal(overRes.findings.length, 1, `Expected 1 overhead finding for "${label}" at 6000`);
      assert.equal(overRes.findings[0].check, 'overhead');
      assert.equal(overRes.findings[0].amount, 2000);
    }

    // Job titles mentioning administrative/support phrases must remain direct lines.
    const jobTitleRows = [
      ['الرمز', 'الفئة', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
      ['1.1', 'مصاريف إدارية', 'موظف مصاريف إدارية', 1, 12, 1000, 12000],
      ['1.2', 'الرواتب', 'مساعد تكاليف إدارية', 1, 12, 800, 9600],
      ['1.3', 'الرواتب', 'منسق تكاليف الدعم', 1, 12, 900, 10800],
      ['1.4', 'الرواتب', 'محاسب مصروفات إدارية', 1, 12, 1000, 12000],
      ['', '', 'التكلفة الإجمالية', '', '', '', 44400],
    ];
    const jobRes = runFromMatrix(jobTitleRows, config);
    assert.equal(jobRes.findings.length, 0);
    assert.equal(jobRes.summary.overheadLineCount, 0);
    assert.equal(jobRes.summary.directLineCount, 4);
    assert.equal(jobRes.summary.recalcDirect, 44400);
    assert.equal(jobRes.summary.chargedOverhead, 0);
    assert.ok(jobRes.notices.some((n) => n.type === 'no_overhead_line'));
  });

  it('maps newly requested Arabic column names for months, quantity, unit cost, and total', () => {
    const cases = [
      {
        headers: ['الرمز', 'الوصف', 'عدد الوحدات', 'الشهور', 'كلفة الوحدة', 'المبلغ'],
        expected: { code: 0, description: 1, quantity: 2, months: 3, unitCost: 4, total: 5 },
      },
      {
        headers: ['الرمز', 'الوصف', 'عدد الوحدات', 'عدد الشهور', 'التكلفة للوحدة', 'التكلفة الكلية'],
        expected: { code: 0, description: 1, quantity: 2, months: 3, unitCost: 4, total: 5 },
      },
      {
        headers: ['الرمز', 'الوصف', 'عدد الوحدات', 'المدة (شهر)', 'السعر', 'الكلفة الإجمالية'],
        expected: { code: 0, description: 1, quantity: 2, months: 3, unitCost: 4, total: 5 },
      },
      {
        headers: ['الرمز', 'الوصف', 'عدد الوحدات', 'المدة بالأشهر', 'السعر (دولار)', 'المبلغ'],
        expected: { code: 0, description: 1, quantity: 2, months: 3, unitCost: 4, total: 5 },
      },
    ];

    const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
    for (const { headers, expected } of cases) {
      const mapping = guessColumnMapping(headers);
      for (const [field, colIdx] of Object.entries(expected)) {
        assert.equal(mapping[field], colIdx, `Expected ${field} -> ${colIdx} for headers ${headers.join(', ')}`);
      }
      assert.equal(mapping.unit, null, `Expected unit to stay null for headers ${headers.join(', ')}`);

      const rows = [
        headers,
        ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
        ['1.2', 'محاسب', 1, 12, 1000, 12000],
        ['2.1', 'ورش عمل', 4, 1, 1000, 4000],
        ['3.1', 'تكاليف غير مباشرة', '', '', '', 4000],
        ['', 'التكلفة الإجمالية', '', '', '', 44000],
      ];
      const res = runFromMatrix(rows, config);
      assert.equal(res.findings.length, 0, `Expected 0 findings for headers ${headers.join(', ')}`);
      assert.equal(res.summary.recalcDirect, 40000);
      assert.equal(res.summary.chargedOverhead, 4000);
      assert.equal(res.summary.statedGrandTotal, 44000);
    }
  });

  it('parses amounts with Arabic currencies, Arabic comma U+060C, and bidi marks U+200E/U+200F', () => {
    // Arabic currencies (prefix and suffix, Western and Arabic-Indic, accounting negatives, currency-only -> null).
    assert.equal(parseNumber('24,000 دولار'), 24000);
    assert.equal(parseNumber('دولار 24,000'), 24000);
    assert.equal(parseNumber('12,000 دولار أمريكي'), 12000);
    assert.equal(parseNumber('4,000 دينار'), 4000);
    assert.equal(parseNumber('دينار أردني 4,000'), 4000);
    assert.equal(parseNumber('3,500 ريال'), 3500);
    assert.equal(parseNumber('ريال قطري 3,500'), 3500);
    assert.equal(parseNumber('1,250.50 د.أ'), 1250.5);
    assert.equal(parseNumber('د.أ 1,250.50'), 1250.5);
    assert.equal(parseNumber('٢٬٥٠٠ ر.ق'), 2500);
    assert.equal(parseNumber('ر.ق 2,500'), 2500);
    assert.equal(parseNumber('(500 دولار)'), -500);
    assert.equal(parseNumber('دولار'), null);
    assert.equal(parseNumber('د.أ'), null);
    assert.equal(parseNumber('ر.ق'), null);

    // Arabic comma U+060C between thousands (and invalid non-thousands rejected).
    assert.equal(parseNumber('24،000'), 24000);
    assert.equal(parseNumber('٢٤،٠٠٠'), 24000);
    assert.equal(parseNumber('1،234،567'), 1234567);
    assert.equal(parseNumber('24،000.50'), 24000.5);
    assert.equal(parseNumber('٢٤،٠٠٠٫٥٠'), 24000.5);
    assert.equal(parseNumber('24،000', 'comma-decimal'), 24000);
    assert.equal(parseNumber('1،50'), null);

    // Hidden direction marks U+200E and U+200F around and inside numbers/percentages/rules.
    assert.equal(parseNumber('\u200F24\u200E،000 دولار\u200E'), 24000);
    assert.equal(parseNumber('\u200F(500)\u200E'), -500);
    assert.equal(parseNumber('\u200E\u200F'), null);
    assert.equal(parsePercentCharged('\u200F50٪\u200E'), 0.5);
    assert.deepEqual(parseRulePercent('\u200E10%\u200F'), { empty: false, valid: true, value: 10 });
    assert.deepEqual(parseRuleAmount('\u200F40،000 ر.ق\u200E'), { empty: false, valid: true, value: 40000 });
    assert.deepEqual(parseRuleAmount('٤٠،٠٠٠ د.أ'), { empty: false, valid: true, value: 40000 });
    assert.deepEqual(parseRuleAmount('50،000 دينار'), { empty: false, valid: true, value: 50000 });
    assert.deepEqual(parseRuleAmount('د.أ'), { empty: false, valid: false, value: null });

    // Format detection treats valid Arabic comma thousands as dot-decimal, ignoring malformed 1،50.
    const validCommaMatrix = [
      ['الوصف', 'الإجمالي'],
      ['بند', '24،000'],
    ];
    assert.equal(
      detectNumberFormat(validCommaMatrix, 0, { description: 0, total: 1 }, { csvDelimiter: ';' }).format,
      'dot-decimal'
    );
    const invalidCommaMatrix = [
      ['الوصف', 'الإجمالي'],
      ['بند', '1،50'],
    ];
    assert.equal(
      detectNumberFormat(invalidCommaMatrix, 0, { description: 0, total: 1 }, { csvDelimiter: ';' }).format,
      'comma-decimal'
    );

    // End-to-end budget mixing all currencies, Arabic comma U+060C, and bidi marks.
    const mixedRows = [
      ['\u200Fالرمز\u200E', 'الوصف', 'الكمية', 'الأشهر', 'كلفة الوحدة', 'المبلغ'],
      ['1.1', '\u200Fمدير المشروع\u200E', '\u200E1', '12', '\u200F2،000 دولار\u200E', '\u200F24،000 دولار\u200E'],
      ['1.2', 'محاسب', '1', '12', '1،000 دينار', '12،000 د.أ'],
      ['2.1', 'ورش عمل', '4', '1', '1،000 ريال', '4،000 ر.ق'],
      ['3.1', '\u200Fتكاليف غير مباشرة\u200E', '', '', '', '\u200F4،000 ر.ق\u200E'],
      ['', '\u200Fالتكلفة الإجمالية\u200E', '', '', '', '\u200F44،000 ر.ق\u200E'],
    ];
    const mixedRes = runFromMatrix(mixedRows, {
      currency: 'QAR',
      grantCeiling: '\u200F50،000 ر.ق\u200E',
      overheadLimitPct: '\u200E10٪\u200F',
    });
    assert.equal(mixedRes.findings.length, 0);
    assert.equal(mixedRes.notices.length, 0);
    assert.equal(mixedRes.summary.recalcDirect, 40000);
    assert.equal(mixedRes.summary.chargedOverhead, 4000);
    assert.equal(mixedRes.summary.statedGrandTotal, 44000);
  });

  it('flags Arabic vague words متفرقات, متفرقة, and نثرية in description or unit (not category alone)', () => {
    const rows = [
      ['الرمز', 'الفئة', 'الوصف', 'الوحدة', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
      ['1.1', 'متفرقات', 'قرطاسية مكتبية', 'صندوق', 1, 1, 100, 100], // category alone NOT flagged
      ['1.2', 'تشغيل', 'متفرقات عامة', 'بند', 1, 1, 100, 100],
      ['1.3', 'تشغيل', 'مصاريف المتفرقات', 'بند', 1, 1, 100, 100],
      ['1.4', 'تشغيل', 'مواد متفرقة', 'بند', 1, 1, 100, 100],
      ['1.5', 'تشغيل', 'بنود المتفرقة', 'بند', 1, 1, 100, 100],
      ['1.6', 'تشغيل', 'مصروف نثرية', 'بند', 1, 1, 100, 100],
      ['1.7', 'تشغيل', 'معدات', 'النثرية', 1, 1, 100, 100],
      ['', '', 'التكلفة الإجمالية', '', '', '', '', 700],
    ];

    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });

    const vague = result.agreementFindings.filter((f) => f.check === 'vague');
    assert.deepEqual(
      vague.map((f) => f.code),
      ['1.2', '1.3', '1.4', '1.5', '1.6', '1.7']
    );
    assert.deepEqual(
      vague.map((f) => f.matchedTerm),
      ['متفرقات', 'متفرقات', 'متفرقة', 'متفرقة', 'نثرية', 'نثرية']
    );
    assert.equal(result.fixFindings.length, 0);
  });

  const englishSupportOverheadLabels = [
    'Support costs',
    'Program support costs',
    'Programme support costs',
    'PSC',
  ];

  for (const label of englishSupportOverheadLabels) {
    it(`treats whole-label "${label}" as overhead (with or without percentage/brackets)`, () => {
      const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
      const variants = [label, `${label} 7%`, `${label} (7%)`, `${label} [7%]`];

      for (const variant of variants) {
        const rowsOk = [
          ['code', 'description', 'quantity', 'months', 'unit cost', 'total'],
          ['1.1', 'Project manager', 1, 12, 2000, 24000],
          ['1.2', 'Accountant', 1, 12, 1000, 12000],
          ['2.1', 'Workshops', 4, 1, 1000, 4000],
          ['3.1', variant, '', '', '', 4000],
          ['', 'GRAND TOTAL', '', '', '', 44000],
        ];
        const okRes = runFromMatrix(rowsOk, config);
        assert.equal(okRes.findings.length, 0, `Expected 0 findings for "${variant}"`);
        assert.equal(okRes.summary.recalcDirect, 40000, `Expected direct 40000 for "${variant}"`);
        assert.equal(okRes.summary.chargedOverhead, 4000, `Expected overhead 4000 for "${variant}"`);
        assert.equal(okRes.summary.overheadLineCount, 1, `Expected 1 overhead line for "${variant}"`);

        const rowsOver = structuredClone(rowsOk);
        rowsOver[4][5] = 6000;
        rowsOver[5][5] = 46000;
        const overRes = runFromMatrix(rowsOver, config);
        assert.equal(overRes.findings.length, 1, `Expected 1 finding for "${variant}" at 6000`);
        assert.equal(overRes.findings[0].check, 'overhead', `Expected overhead finding for "${variant}"`);
        assert.equal(overRes.findings[0].amount, 2000);
      }
    });
  }

  const arabicSupportOverheadLabels = [
    'تكاليف الدعم',
    'تكاليف دعم البرامج',
    'تكاليف الدعم الإداري',
  ];

  for (const label of arabicSupportOverheadLabels) {
    it(`treats whole-label "${label}" as overhead (with or without percentage/brackets)`, () => {
      const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
      const variants = [
        label,
        `${label} 7%`,
        `${label} (7%)`,
        `${label} [7%]`,
        `${label} ٧٪`,
        `${label} (٧٪)`,
      ];

      for (const variant of variants) {
        const rowsOk = [
          ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
          ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
          ['1.2', 'محاسب', 1, 12, 1000, 12000],
          ['2.1', 'ورش عمل', 4, 1, 1000, 4000],
          ['3.1', variant, '', '', '', 4000],
          ['', 'التكلفة الإجمالية', '', '', '', 44000],
        ];
        const okRes = runFromMatrix(rowsOk, config);
        assert.equal(okRes.findings.length, 0, `Expected 0 findings for "${variant}"`);
        assert.equal(okRes.summary.recalcDirect, 40000, `Expected direct 40000 for "${variant}"`);
        assert.equal(okRes.summary.chargedOverhead, 4000, `Expected overhead 4000 for "${variant}"`);
        assert.equal(okRes.summary.overheadLineCount, 1, `Expected 1 overhead line for "${variant}"`);

        const rowsOver = structuredClone(rowsOk);
        rowsOver[4][5] = 6000;
        rowsOver[5][5] = 46000;
        const overRes = runFromMatrix(rowsOver, config);
        assert.equal(overRes.findings.length, 1, `Expected 1 finding for "${variant}" at 6000`);
        assert.equal(overRes.findings[0].check, 'overhead', `Expected overhead finding for "${variant}"`);
        assert.equal(overRes.findings[0].amount, 2000);
      }
    });
  }

  const englishDirectSupportLabels = [
    'Psychosocial support costs',
    'Support costs for schools',
  ];

  for (const label of englishDirectSupportLabels) {
    it(`keeps "${label}" as a direct line when there is no Type column`, () => {
      const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
      const rows = [
        ['code', 'description', 'quantity', 'months', 'unit cost', 'total'],
        ['1.1', 'Project manager', 1, 12, 2000, 24000],
        ['1.2', label, 1, 1, 6000, 6000],
        ['', 'GRAND TOTAL', '', '', '', 30000],
      ];
      const res = runFromMatrix(rows, config);
      assert.equal(res.findings.length, 0);
      assert.equal(res.summary.overheadLineCount, 0);
      assert.equal(res.summary.chargedOverhead, 0);
      assert.equal(res.summary.recalcDirect, 30000);
      assert.ok(res.notices.some((n) => n.type === 'no_overhead_line'));
    });
  }

  const arabicDirectSupportLabels = [
    'تكاليف الدعم النفسي والاجتماعي',
    'تكاليف الدعم النقدي للأسر',
    'تكاليف دعم المدارس',
  ];

  for (const label of arabicDirectSupportLabels) {
    it(`keeps "${label}" as a direct line when there is no Type column`, () => {
      const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
      const rows = [
        ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
        ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
        ['1.2', label, 1, 1, 6000, 6000],
        ['', 'التكلفة الإجمالية', '', '', '', 30000],
      ];
      const res = runFromMatrix(rows, config);
      assert.equal(res.findings.length, 0);
      assert.equal(res.summary.overheadLineCount, 0);
      assert.equal(res.summary.chargedOverhead, 0);
      assert.equal(res.summary.recalcDirect, 30000);
      assert.ok(res.notices.some((n) => n.type === 'no_overhead_line'));
    });
  }

  const extraOverheadLabels = [
    { label: 'Programme Support Costs (PSC) 7%', arabic: false },
    { label: 'PSC (7% of direct costs)', arabic: false },
    { label: 'Programme support 10%', arabic: false },
    { label: 'Indirect support costs (ISC) 6.5%', arabic: false },
    { label: 'Overheads / support costs', arabic: false },
    { label: 'تكاليف دعم البرامج (PSC) 7%', arabic: true },
  ];

  for (const { label, arabic } of extraOverheadLabels) {
    it(`treats "${label}" as overhead when there is no Type column`, () => {
      const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
      const rowsOk = arabic
        ? [
            ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
            ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
            ['1.2', 'محاسب', 1, 12, 1000, 12000],
            ['2.1', 'ورش عمل', 4, 1, 1000, 4000],
            ['3.1', label, '', '', '', 4000],
            ['', 'التكلفة الإجمالية', '', '', '', 44000],
          ]
        : [
            ['code', 'description', 'quantity', 'months', 'unit cost', 'total'],
            ['1.1', 'Project manager', 1, 12, 2000, 24000],
            ['1.2', 'Accountant', 1, 12, 1000, 12000],
            ['2.1', 'Workshops', 4, 1, 1000, 4000],
            ['3.1', label, '', '', '', 4000],
            ['', 'GRAND TOTAL', '', '', '', 44000],
          ];
      const okRes = runFromMatrix(rowsOk, config);
      assert.equal(okRes.findings.length, 0);
      assert.equal(okRes.summary.recalcDirect, 40000);
      assert.equal(okRes.summary.chargedOverhead, 4000);
      assert.equal(okRes.summary.overheadLineCount, 1);

      const rowsOver = structuredClone(rowsOk);
      rowsOver[4][5] = 6000;
      rowsOver[5][5] = 46000;
      const overRes = runFromMatrix(rowsOver, config);
      assert.equal(overRes.findings.length, 1);
      assert.equal(overRes.findings[0].check, 'overhead');
      assert.equal(overRes.findings[0].amount, 2000);
    });
  }

  const extraDirectLabels = [
    { label: 'Psychosocial support costs', arabic: false },
    { label: 'Support costs for schools', arabic: false },
    { label: 'Cash support costs', arabic: false },
    { label: 'تكاليف الدعم النفسي والاجتماعي', arabic: true },
  ];

  for (const { label, arabic } of extraDirectLabels) {
    it(`keeps "${label}" as a direct line when there is no Type column (revised patterns)`, () => {
      const config = { currency: 'USD', grantCeiling: 50000, overheadLimitPct: 10 };
      const rows = arabic
        ? [
            ['الرمز', 'الوصف', 'الكمية', 'الأشهر', 'تكلفة الوحدة', 'الإجمالي'],
            ['1.1', 'مدير المشروع', 1, 12, 2000, 24000],
            ['1.2', label, 1, 1, 6000, 6000],
            ['', 'التكلفة الإجمالية', '', '', '', 30000],
          ]
        : [
            ['code', 'description', 'quantity', 'months', 'unit cost', 'total'],
            ['1.1', 'Project manager', 1, 12, 2000, 24000],
            ['1.2', label, 1, 1, 6000, 6000],
            ['', 'GRAND TOTAL', '', '', '', 30000],
          ];
      const res = runFromMatrix(rows, config);
      assert.equal(res.findings.length, 0);
      assert.equal(res.summary.overheadLineCount, 0);
      assert.equal(res.summary.chargedOverhead, 0);
      assert.equal(res.summary.recalcDirect, 30000);
      assert.ok(res.notices.some((n) => n.type === 'no_overhead_line'));
    });
  }
});
