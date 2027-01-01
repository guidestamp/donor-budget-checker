import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runBudgetChecks } from '../docs/js/checker.js';
import { ar } from '../docs/js/i18n/ar.js';
import { en } from '../docs/js/i18n/en.js';
import { detectHeaderRow, guessColumnMapping } from '../docs/js/parser.js';

const NO_OVERHEAD_CONFIG = {
  currency: 'USD',
  grantCeiling: 50000,
  overheadLimitPct: '',
};

function runFromMatrix(matrix, config = NO_OVERHEAD_CONFIG, extra = {}) {
  const headerRowIndex = detectHeaderRow(matrix);
  const mapping = guessColumnMapping(matrix[headerRowIndex], { matrix, headerRowIndex });
  return runBudgetChecks({ matrix, headerRowIndex, mapping, config, strings: en, ...extra });
}

describe('Grand total row above all budget lines', () => {
  it('1. First row Grand total 3,600: no findings, direct costs 3,600, 4 lines', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Grand total', 3600],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Flights', 400],
      ['Taxi', 200],
    ];
    const result = runFromMatrix(rows);
    assert.equal(result.hasResults, true);
    assert.equal(result.mappingError, null);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.lineCount, 4);
    assert.equal(result.summary.statedGrandTotal, 3600);
    assert.equal(
      result.notices.some((n) => n.type === 'rows_below_grand_total'),
      false
    );
  });

  it('2. Same with "Total budget" and with "Total" as the first row: same result', () => {
    for (const label of ['Total budget', 'Total']) {
      const rows = [
        ['Description', 'Amount'],
        [label, 3600],
        ['Officer', 2000],
        ['Guard', 1000],
        ['Flights', 400],
        ['Taxi', 200],
      ];
      const result = runFromMatrix(rows);
      assert.equal(result.hasResults, true, `Expected hasResults=true for "${label}"`);
      assert.equal(result.mappingError, null, `Expected no mappingError for "${label}"`);
      assert.equal(result.findings.length, 0, `Expected 0 findings for "${label}"`);
      assert.equal(result.summary.recalcDirect, 3600, `Expected direct 3600 for "${label}"`);
      assert.equal(result.summary.lineCount, 4, `Expected 4 lines for "${label}"`);
      assert.equal(result.summary.statedGrandTotal, 3600, `Expected grand total 3600 for "${label}"`);
      assert.equal(
        result.notices.some((n) => n.type === 'rows_below_grand_total'),
        false,
        `Did not expect rows_below_grand_total notice for "${label}"`
      );
    }
  });

  it('3. First row Grand total 3,700: exactly one finding (100 more than its lines)', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Grand total', 3700],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Flights', 400],
      ['Taxi', 200],
    ];
    const result = runFromMatrix(rows);
    assert.equal(result.hasResults, true);
    assert.equal(result.mappingError, null);
    assert.equal(result.findings.length, 1);
    const finding = result.findings[0];
    assert.equal(finding.check, 'grand_total');
    assert.equal(finding.group, 'fix');
    assert.equal(finding.amount, 100);
    assert.equal(finding.diff, 100);
    assert.equal(finding.sumStatedLines, 3600);
    assert.equal(finding.statedGrandTotal, 3700);
    assert.match(finding.summary, /100/);
    assert.match(finding.summary, /3,600/);
  });

  it('4. First row Grand total 3,600 with section totals above their lines: no findings, direct costs 3,600, 4 lines', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Grand total', 3600],
      ['Total Personnel', 3000],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Total Travel', 600],
      ['Flights', 400],
      ['Taxi', 200],
    ];
    const result = runFromMatrix(rows);
    assert.equal(result.hasResults, true);
    assert.equal(result.mappingError, null);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.lineCount, 4);
    assert.equal(result.summary.statedGrandTotal, 3600);
  });

  it('5. First row Grand total 3,960, four lines, then Overhead 10% 360 with limit 10: no findings', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Grand total', 3960],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Flights', 400],
      ['Taxi', 200],
      ['Overhead 10%', 360],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: 10,
    });
    assert.equal(result.hasResults, true);
    assert.equal(result.mappingError, null);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.chargedOverhead, 360);
    assert.equal(result.summary.recalcBudget, 3960);
    assert.equal(result.summary.statedGrandTotal, 3960);
  });

  it('6. Arabic with الإجمالي الكلي as the first row: no findings, direct costs 3,600', () => {
    const rows = [
      ['الوصف', 'المبلغ'],
      ['الإجمالي الكلي', 3600],
      ['موظف', 2000],
      ['حارس', 1000],
      ['تذاكر طيران', 400],
      ['تاكسي', 200],
    ];
    const result = runFromMatrix(rows, NO_OVERHEAD_CONFIG, { strings: ar });
    assert.equal(result.hasResults, true);
    assert.equal(result.mappingError, null);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.lineCount, 4);
    assert.equal(result.summary.statedGrandTotal, 3600);
  });

  it('7. Rule 2: rows with amounts but no budget line read return validationNoLinesRead, never "no findings"', () => {
    const onlyTotals = [
      ['Description', 'Amount'],
      ['Total Personnel', 3000],
      ['Total Travel', 600],
      ['Grand total', 3600],
    ];
    const enOnlyTotals = runFromMatrix(onlyTotals);
    assert.equal(enOnlyTotals.hasResults, false);
    assert.equal(enOnlyTotals.summary.lineCount, 0);
    assert.equal(enOnlyTotals.findings.length, 0);
    assert.equal(enOnlyTotals.mappingError, en.mapping.validationNoLinesRead);

    const arOnlyTotals = runFromMatrix(onlyTotals, NO_OVERHEAD_CONFIG, { strings: ar });
    assert.equal(arOnlyTotals.hasResults, false);
    assert.equal(arOnlyTotals.summary.lineCount, 0);
    assert.equal(arOnlyTotals.findings.length, 0);
    assert.equal(arOnlyTotals.mappingError, ar.mapping.validationNoLinesRead);

    const twoGrandTotalsOnTop = [
      ['Description', 'Amount'],
      ['Grand total', 3600],
      ['Total budget', 3600],
      ['Officer', 2000],
      ['Guard', 1000],
    ];
    const enTwoGrand = runFromMatrix(twoGrandTotalsOnTop);
    assert.equal(enTwoGrand.hasResults, false);
    assert.equal(enTwoGrand.summary.lineCount, 0);
    assert.equal(enTwoGrand.findings.length, 0);
    assert.equal(enTwoGrand.mappingError, en.mapping.validationNoLinesRead);

    const arTwoGrand = runFromMatrix(twoGrandTotalsOnTop, NO_OVERHEAD_CONFIG, { strings: ar });
    assert.equal(arTwoGrand.hasResults, false);
    assert.equal(arTwoGrand.summary.lineCount, 0);
    assert.equal(arTwoGrand.findings.length, 0);
    assert.equal(arTwoGrand.mappingError, ar.mapping.validationNoLinesRead);
  });

  it('8. Test 1 with Quantity and Unit cost columns: same result as today', () => {
    const rows = [
      ['Description', 'Quantity', 'Unit cost', 'Amount'],
      ['Grand total', '', '', 3600],
      ['Officer', 1, 2000, 2000],
      ['Guard', 1, 1000, 1000],
      ['Flights', 2, 200, 400],
      ['Taxi', 4, 50, 200],
    ];
    const result = runFromMatrix(rows);
    assert.equal(result.hasResults, true);
    assert.equal(result.mappingError, null);
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.lineCount, 4);
    assert.equal(result.summary.statedGrandTotal, 3600);
    assert.equal(result.notices.length, 0);
  });
});
