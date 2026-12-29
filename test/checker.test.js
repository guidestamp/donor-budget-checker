import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

import { runBudgetChecks } from '../docs/js/checker.js';
import {
  buildBlankTemplateWorkbook,
  buildFindingsWorkbook,
} from '../docs/js/exporter.js';
import { en, STARTER_PACK_URL } from '../docs/js/i18n/en.js';
import {
  detectHeaderRow,
  guessColumnMapping,
  MAX_FILE_BYTES,
  parseCsvText,
  parseNumber,
  parseSpreadsheetInput,
  validateFile,
} from '../docs/js/parser.js';
import {
  SAMPLE_CONFIG,
  SAMPLE_CSV,
  SAMPLE_FILENAME,
} from '../docs/js/sampleData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function runFromMatrix(matrix, config = SAMPLE_CONFIG) {
  const headerRowIndex = detectHeaderRow(matrix);
  const mapping = guessColumnMapping(matrix[headerRowIndex]);
  return runBudgetChecks({ matrix, headerRowIndex, mapping, config, strings: en });
}

function assertExactEightSampleFindings(result) {
  assert.equal(result.findings.length, 8, `Expected exactly 8 findings, got ${result.findings.length}`);
  assert.equal(result.fixFindings.length, 4, 'Expected 4 findings in Fix');
  assert.equal(result.agreementFindings.length, 4, 'Expected 4 findings in Check with your agreement');

  const [f1, f2, f3, f4] = result.fixFindings;
  const [a1, a2, a3, a4] = result.agreementFindings;

  // 1. Line 2.2 is 500 too high (should be 3000).
  assert.equal(f1.check, 'line_math');
  assert.equal(f1.code, '2.2');
  assert.equal(f1.amount, 500);
  assert.equal(f1.expected, 3000);
  assert.equal(f1.stated, 3500);
  assert.match(f1.summary, /2\.2/);
  assert.match(f1.summary, /500/);
  assert.match(f1.summary, /3000/);

  // 2. The grand total is 100 more than its lines (111111).
  assert.equal(f2.check, 'grand_total');
  assert.equal(f2.amount, 100);
  assert.equal(f2.sumStatedLines, 111111);
  assert.equal(f2.statedGrandTotal, 111211);
  assert.match(f2.summary, /100/);
  assert.match(f2.summary, /111111/);

  // 3. Overhead is 1161 over the limit of 9950, and looks like 10% of the whole budget.
  assert.equal(f3.check, 'overhead');
  assert.equal(f3.amount, 1161);
  assert.equal(f3.allowedOverhead, 9950);
  assert.equal(f3.chargedOverhead, 11111);
  assert.equal(f3.looksLikeWholeBudget, true);
  assert.match(f3.summary, /1161/);
  assert.match(f3.summary, /9950/);
  assert.match(f3.summary, /whole budget/i);

  // 4. The recalculated budget of 110611 is 611 over the ceiling.
  assert.equal(f4.check, 'ceiling');
  assert.equal(f4.amount, 611);
  assert.equal(f4.recalcBudget, 110611);
  assert.equal(f4.ceiling, 110000);
  assert.match(f4.summary, /110611/);
  assert.match(f4.summary, /611/);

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

  // Every finding includes row label, numeric amount, and one-sentence action.
  for (const item of result.findings) {
    assert.ok(item.rowLabel.length > 0);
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
      { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } }, // Title banner across columns
      { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } }, // Merged Category "Staff"
      { s: { r: 2, c: 3 }, e: { r: 3, c: 3 } }, // Merged Type "direct"
      { s: { r: 5, c: 1 }, e: { r: 5, c: 7 } }, // Merged "GRAND TOTAL" label
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Budget');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const parsed = parseSpreadsheetInput({ name: 'merged.xlsx', arrayBuffer: buffer }, XLSX);
    const matrix = parsed.sheets[0].matrix;

    // Header row should skip row 0 banner and land on row 1.
    assert.equal(detectHeaderRow(matrix), 1);
    // Vertical string merges filled down.
    assert.equal(matrix[3][1], 'Staff');
    assert.equal(matrix[3][3], 'direct');
    // Horizontal merge did not duplicate GRAND TOTAL into numeric columns.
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
      // "Other" in category alone with a specific description must NOT flag as vague.
      ['1.1', 'Other', 'Solar water pump', 'direct', 'unit', 1, 1, 1000, 1000],
      // Both description ("Miscellaneous") and unit ("lump sum") match -> still ONLY 1 vague finding.
      ['1.2', 'Travel', 'Miscellaneous', 'direct', 'lump sum', 1, 1, 500, 500],
      // All 10 cost-to-question keywords.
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
      // Double count: direct lines flagged, overhead line NOT flagged.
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
    // Header + 8 findings + blank + disclaimer row = 11 rows.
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
});
