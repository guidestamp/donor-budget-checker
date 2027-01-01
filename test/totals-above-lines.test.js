import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runBudgetChecks } from '../docs/js/checker.js';
import { ar } from '../docs/js/i18n/ar.js';
import { en } from '../docs/js/i18n/en.js';
import { detectHeaderRow, guessColumnMapping } from '../docs/js/parser.js';

const BASE_CONFIG = {
  currency: 'USD',
  grantCeiling: 50000,
  overheadLimitPct: 10,
};

function runFromMatrix(matrix, config = BASE_CONFIG, extra = {}) {
  const headerRowIndex = detectHeaderRow(matrix);
  const mapping = guessColumnMapping(matrix[headerRowIndex], { matrix, headerRowIndex });
  return runBudgetChecks({ matrix, headerRowIndex, mapping, config, strings: en, ...extra });
}

describe('Section totals above their lines', () => {
  it('1. With Grand total 3,600: no findings and direct costs 3,600', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Total Personnel', 3000],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Total Travel', 600],
      ['Flights', 400],
      ['Taxi', 200],
      ['Grand total', 3600],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.statedGrandTotal, 3600);
    assert.equal(result.summary.lineCount, 4);
  });

  it('2. Without a grand total: no findings, direct costs 3,600, no line left out, Total Travel not grand total', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Total Personnel', 3000],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Total Travel', 600],
      ['Flights', 400],
      ['Taxi', 200],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.lineCount, 4);
    assert.equal(result.summary.statedGrandTotal, null);
    assert.equal(
      result.notices.some((n) => n.type === 'rows_below_grand_total'),
      false,
      'No line should be left out below a misdetected grand total'
    );
    assert.equal(
      result.notices.some((n) => n.type === 'no_grand_total'),
      true,
      'Expected no_grand_total notice when no grand total exists'
    );
  });

  it('3. With Total Personnel 3,500 and Grand total 3,600: exactly one finding (500 more than its lines)', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Total Personnel', 3500],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Total Travel', 600],
      ['Flights', 400],
      ['Taxi', 200],
      ['Grand total', 3600],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 1);
    const finding = result.findings[0];
    assert.equal(finding.check, 'subtotal');
    assert.equal(finding.group, 'fix');
    assert.equal(finding.amount, 500);
    assert.equal(finding.diff, 500);
    assert.equal(finding.expectedSum, 3000);
    assert.equal(finding.stated, 3500);
    assert.match(finding.summary, /Total Personnel/);
    assert.match(finding.summary, /500/);
    assert.match(finding.summary, /3,000/);
  });

  it('4. With Quantity and Unit cost columns, Overhead 10% of 360, and Grand total 3,960: no findings', () => {
    const rows = [
      ['Description', 'Quantity', 'Unit cost', 'Amount'],
      ['Total Personnel', '', '', 3000],
      ['Officer', 1, 2000, 2000],
      ['Guard', 1, 1000, 1000],
      ['Total Travel', '', '', 600],
      ['Flights', 2, 200, 400],
      ['Taxi', 4, 50, 200],
      ['Overhead 10%', '', '', 360],
      ['Grand total', '', '', 3960],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: 10,
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.chargedOverhead, 360);
    assert.equal(result.summary.recalcBudget, 3960);
    assert.equal(result.summary.statedGrandTotal, 3960);
  });

  it('5. Arabic budget with إجمالي الموظفين and إجمالي السفر above their lines and الإجمالي الكلي at the end: no findings', () => {
    const rows = [
      ['الوصف', 'المبلغ'],
      ['إجمالي الموظفين', 3000],
      ['موظف', 2000],
      ['حارس', 1000],
      ['إجمالي السفر', 600],
      ['تذاكر طيران', 400],
      ['تاكسي', 200],
      ['الإجمالي الكلي', 3600],
    ];
    const result = runFromMatrix(
      rows,
      {
        currency: 'USD',
        grantCeiling: 50000,
        overheadLimitPct: '',
      },
      { strings: ar }
    );
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.statedGrandTotal, 3600);
    assert.equal(result.summary.lineCount, 4);
  });

  it('6. Section totals below their lines keep existing behaviour', () => {
    const withGrand = [
      ['Description', 'Amount'],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Total Personnel', 3000],
      ['Flights', 400],
      ['Taxi', 200],
      ['Total Travel', 600],
      ['Grand total', 3600],
    ];
    const okWithGrand = runFromMatrix(withGrand, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(okWithGrand.findings.length, 0);
    assert.equal(okWithGrand.summary.recalcDirect, 3600);
    assert.equal(okWithGrand.summary.statedGrandTotal, 3600);
    assert.equal(okWithGrand.summary.lineCount, 4);

    // Matches existing main behaviour exactly when totals sit below their lines with no Grand total row.
    const withoutGrand = withGrand.slice(0, -1);
    const okWithoutGrand = runFromMatrix(withoutGrand, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(okWithoutGrand.findings.length, 0);
    assert.equal(okWithoutGrand.summary.recalcDirect, 3000);
    assert.equal(okWithoutGrand.summary.lineCount, 2);
    assert.equal(okWithoutGrand.summary.statedGrandTotal, 3000);
    assert.deepEqual(
      okWithoutGrand.notices.map((n) => n.type),
      ['rows_below_grand_total']
    );

    const offBy500 = structuredClone(withGrand);
    offBy500[3][1] = 3500;
    const badResult = runFromMatrix(offBy500, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(badResult.findings.length, 1);
    assert.equal(badResult.findings[0].check, 'subtotal');
    assert.equal(badResult.findings[0].amount, 500);
    assert.equal(badResult.findings[0].expectedSum, 3000);
    assert.equal(badResult.findings[0].stated, 3500);
    assert.match(badResult.findings[0].summary, /Total Personnel/);
  });

  it('7. Nested code prefixes with totals above their lines: no findings', () => {
    const rows = [
      ['Code', 'Description', 'Amount'],
      ['1', 'Personnel', 3000],
      ['1.1', 'Driver', 500],
      ['1.2', 'Local staff', 2500],
      ['1.2.1', 'Officer', 1500],
      ['1.2.2', 'Clerk', 1000],
      ['2', 'Travel', 600],
      ['2.1', 'Flights', 400],
      ['2.2', 'Taxi', 200],
      ['', 'Grand total', 3600],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3600);
    assert.equal(result.summary.statedGrandTotal, 3600);
  });

  it('8. Empty zero section Total Equipment 0 among totals above their lines: no findings', () => {
    const rows = [
      ['Description', 'Amount'],
      ['Total Personnel', 3000],
      ['Officer', 2000],
      ['Guard', 1000],
      ['Total Travel', 600],
      ['Flights', 400],
      ['Taxi', 200],
      ['Total Equipment', 0],
      ['Total Other', 100],
      ['Bank fees', 100],
      ['Grand total', 3700],
    ];
    const result = runFromMatrix(rows, {
      currency: 'USD',
      grantCeiling: 50000,
      overheadLimitPct: '',
    });
    assert.equal(result.findings.length, 0);
    assert.equal(result.summary.recalcDirect, 3700);
    assert.equal(result.summary.statedGrandTotal, 3700);
  });
});
