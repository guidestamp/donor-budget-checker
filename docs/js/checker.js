import { en, t } from './i18n/en.js';
import { parseNumber } from './parser.js';

const TOLERANCE = 1;
const EPS = 1e-9;

const GRAND_TOTAL_PATTERNS = [
  /\bgrand\s*total\b/i,
  /\btotal\s+(project\s+)?(budget|cost|costs|grant|expenditure)\b/i,
  /\boverall\s+total\b/i,
];

const SUBTOTAL_PATTERNS = [
  /\bsub[\s-]*total\b/i,
  /\btotal\s+direct(\s+costs?)?\b/i,
  /\bdirect\s+costs?\s+total\b/i,
  /\b(category|section)\s+total\b/i,
  /\btotal\s+(for|of)\b/i,
  /^total\s*[-:]/i,
];

const OVERHEAD_TYPE_PATTERN =
  /\b(overhead|indirect|icr|nicra|admin(?:istrative)?\s+fee|management\s+fee|support\s+costs?|psc|program(?:me)?\s+support)\b/i;

const DIRECT_TYPE_PATTERN = /\b(direct|program(?:me)?|activity|project)\b/i;

const OVERHEAD_LABEL_FALLBACK_PATTERN =
  /^(overhead|indirect\s+costs?|icr|nicra|program(?:me)?\s+support(\s+costs?)?|management\s+fee|overhead\s+rate)$/i;

const VAGUE_PATTERN =
  /\b(miscellaneous|misc|other|sundry|lump[\s-]*sum|lumpsum|various)\b/i;

const COST_TO_QUESTION_PATTERN =
  /\b(alcohol(?:ic)?|entertainment|gifts?|fines?|penalt(?:y|ies)|interest|bad\s+debts?|lobby(?:ing)?|fund[\s-]*raising|contingenc(?:y|ies))\b/i;

const DOUBLE_COUNT_PATTERN =
  /\b(head\s+office|hq\s+(rent|utilities|admin(?:istration|istrative)?|overhead|support|staff|costs?)|headquarters\s+(rent|utilities|admin(?:istration|istrative)?|overhead|support|staff|costs?)|general\s+admin(?:istration|istrative)?|general\s+overhead|indirect\s+(costs?|overhead|expenses?)|core\s+(admin(?:istration)?|overhead|management)|office\s+overhead|management\s+fee)\b/i;

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function cleanText(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/\s+/g, ' ').trim();
}

function getCell(row, colIndex) {
  if (!Array.isArray(row) || colIndex === null || colIndex === undefined || colIndex < 0) {
    return '';
  }
  return colIndex < row.length ? row[colIndex] : '';
}

function normalizeDescription(text) {
  return cleanText(text).toLowerCase();
}

export function formatAmount(value, currency = '') {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const abs = Math.abs(value);
  const rounded = Math.abs(abs - Math.round(abs)) < 0.005 ? Math.round(abs) : round2(abs);
  const numStr = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rounded);
  const signed = value < -0.005 ? `-${numStr}` : numStr;
  const curr = cleanText(currency).toUpperCase();
  return curr ? `${curr} ${signed}` : signed;
}

function formatPlainNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '0';
  }
  const rounded = Math.abs(value - Math.round(value)) < 0.005 ? Math.round(value) : round2(value);
  return String(rounded);
}

function rowLabelForLine(line, strings) {
  if (line.code) {
    return t(strings, 'results.lineWordSingular', { code: line.code });
  }
  return t(strings, 'results.rowWord', { row: line.excelRow });
}

function rowLabelForDuplicates(group, strings) {
  const andWord = strings.results?.andWord || 'and';
  const allHaveCodes = group.every((line) => line.code !== '');
  if (allHaveCodes) {
    const codes = group.map((line) => line.code);
    const joined =
      codes.length === 2
        ? `${codes[0]} ${andWord} ${codes[1]}`
        : `${codes.slice(0, -1).join(', ')} ${andWord} ${codes[codes.length - 1]}`;
    return t(strings, 'results.lineWordPlural', { codes: joined });
  }
  const labels = group.map((line) =>
    line.code
      ? t(strings, 'results.lineWordSingular', { code: line.code })
      : t(strings, 'results.rowWord', { row: line.excelRow })
  );
  return labels.length === 2
    ? `${labels[0]} ${andWord} ${labels[1]}`
    : `${labels.slice(0, -1).join(', ')} ${andWord} ${labels[labels.length - 1]}`;
}

function rowHasAnyContent(row) {
  if (!Array.isArray(row)) {
    return false;
  }
  return row.some((cell) => cleanText(cell) !== '');
}

function isGrandTotalText(textCells, code) {
  for (const text of textCells) {
    if (GRAND_TOTAL_PATTERNS.some((re) => re.test(text))) {
      return true;
    }
    if (!code && /^(total|budget total)$/i.test(text)) {
      return true;
    }
  }
  return false;
}

function isSubtotalText(textCells, code, typeText) {
  if (typeText && OVERHEAD_TYPE_PATTERN.test(typeText)) {
    return false;
  }
  for (const text of textCells) {
    if (SUBTOTAL_PATTERNS.some((re) => re.test(text))) {
      return true;
    }
    if (!code && /^total\s+\w+/i.test(text)) {
      return true;
    }
  }
  return false;
}

function classifyLineType(typeText, description, category) {
  if (typeText) {
    if (OVERHEAD_TYPE_PATTERN.test(typeText)) {
      return 'overhead';
    }
    if (DIRECT_TYPE_PATTERN.test(typeText)) {
      return 'direct';
    }
  }
  if (
    OVERHEAD_LABEL_FALLBACK_PATTERN.test(description) ||
    OVERHEAD_LABEL_FALLBACK_PATTERN.test(category)
  ) {
    return 'overhead';
  }
  return 'direct';
}

export function runBudgetChecks({
  matrix = [],
  headerRowIndex = 0,
  mapping = {},
  config = {},
  strings = en,
} = {}) {
  const currency = cleanText(config.currency || '').toUpperCase();
  const grantCeiling = parseNumber(config.grantCeiling);
  const overheadLimitPct = parseNumber(config.overheadLimitPct);

  const lines = [];
  let grandTotalRow = null;

  for (let i = headerRowIndex + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!rowHasAnyContent(row)) {
      continue;
    }

    const excelRow = i + 1;
    const code = cleanText(getCell(row, mapping.code));
    const category = cleanText(getCell(row, mapping.category));
    const description = cleanText(getCell(row, mapping.description));
    const typeText = cleanText(getCell(row, mapping.type));
    const unit = cleanText(getCell(row, mapping.unit));
    const quantity = parseNumber(getCell(row, mapping.quantity));
    const months = parseNumber(getCell(row, mapping.months));
    const unitCost = parseNumber(getCell(row, mapping.unitCost));
    const statedTotal = parseNumber(getCell(row, mapping.total));

    const textCells = row
      .map((cell) => cleanText(cell))
      .filter((txt) => txt !== '' && parseNumber(txt) === null);

    const hasMathInputs =
      quantity !== null || months !== null || unitCost !== null;

    if (!hasMathInputs && isGrandTotalText(textCells, code)) {
      grandTotalRow = {
        excelRow,
        label: description || category || t(strings, 'results.grandTotalLabel'),
        statedTotal,
      };
      continue;
    }

    if (!hasMathInputs && isSubtotalText(textCells, code, typeText)) {
      continue;
    }

    // Section headings with no numeric data in math or total columns are skipped.
    if (!hasMathInputs && statedTotal === null) {
      continue;
    }

    const monthsMapped = mapping.months !== null && mapping.months !== undefined;
    const canRecalc =
      quantity !== null && unitCost !== null && (months !== null || !monthsMapped);

    const expectedTotal = canRecalc
      ? round2(quantity * (months !== null ? months : 1) * unitCost)
      : null;

    const recalcTotal = expectedTotal !== null ? expectedTotal : (statedTotal ?? 0);
    const lineType = classifyLineType(typeText, description, category);

    lines.push({
      excelRow,
      code,
      category,
      description,
      typeText,
      lineType,
      unit,
      quantity,
      months,
      unitCost,
      statedTotal,
      canRecalc,
      expectedTotal,
      recalcTotal,
    });
  }

  const fixFindings = [];
  const agreementFindings = [];

  // Check 1: Line math (quantity × months × unit cost vs stated total).
  for (const line of lines) {
    if (!line.canRecalc) {
      continue;
    }
    const rowLabel = rowLabelForLine(line, strings);
    if (line.statedTotal === null) {
      if (Math.abs(line.expectedTotal) >= TOLERANCE - EPS) {
        fixFindings.push({
          id: `line_math_${line.excelRow}`,
          check: 'line_math',
          group: 'fix',
          excelRow: line.excelRow,
          code: line.code,
          rowLabel,
          title: t(strings, 'checks.line_math.title'),
          amount: round2(Math.abs(line.expectedTotal)),
          expected: line.expectedTotal,
          stated: null,
          summary: t(strings, 'checks.line_math.summaryMissing', {
            rowLabel,
            expected: formatPlainNumber(line.expectedTotal),
          }),
          action: t(strings, 'checks.line_math.action', {
            rowLabel,
            expected: formatPlainNumber(line.expectedTotal),
          }),
        });
      }
      continue;
    }

    const diff = round2(line.statedTotal - line.expectedTotal);
    if (Math.abs(diff) >= TOLERANCE - EPS) {
      const summaryKey =
        diff > 0 ? 'checks.line_math.summaryOver' : 'checks.line_math.summaryUnder';
      fixFindings.push({
        id: `line_math_${line.excelRow}`,
        check: 'line_math',
        group: 'fix',
        excelRow: line.excelRow,
        code: line.code,
        rowLabel,
        title: t(strings, 'checks.line_math.title'),
        amount: round2(Math.abs(diff)),
        diff,
        expected: line.expectedTotal,
        stated: line.statedTotal,
        summary: t(strings, summaryKey, {
          rowLabel,
          diff: formatPlainNumber(Math.abs(diff)),
          expected: formatPlainNumber(line.expectedTotal),
          stated: formatPlainNumber(line.statedTotal),
        }),
        action: t(strings, 'checks.line_math.action', {
          rowLabel,
          expected: formatPlainNumber(line.expectedTotal),
        }),
      });
    }
  }

  // Check 2: Grand total vs sum of stated lines.
  const sumStatedLines = round2(
    lines.reduce((sum, line) => sum + (line.statedTotal ?? 0), 0)
  );
  if (grandTotalRow && grandTotalRow.statedTotal !== null) {
    const diff = round2(grandTotalRow.statedTotal - sumStatedLines);
    if (Math.abs(diff) >= TOLERANCE - EPS) {
      const summaryKey =
        diff > 0 ? 'checks.grand_total.summaryOver' : 'checks.grand_total.summaryUnder';
      fixFindings.push({
        id: `grand_total_${grandTotalRow.excelRow}`,
        check: 'grand_total',
        group: 'fix',
        excelRow: grandTotalRow.excelRow,
        code: '',
        rowLabel: t(strings, 'results.rowWithLabel', {
          row: grandTotalRow.excelRow,
          label: t(strings, 'results.grandTotalLabel'),
        }),
        title: t(strings, 'checks.grand_total.title'),
        amount: round2(Math.abs(diff)),
        diff,
        sumStatedLines,
        statedGrandTotal: grandTotalRow.statedTotal,
        summary: t(strings, summaryKey, {
          diff: formatPlainNumber(Math.abs(diff)),
          sum: formatPlainNumber(sumStatedLines),
        }),
        action: t(strings, 'checks.grand_total.action', {
          sum: formatPlainNumber(sumStatedLines),
        }),
      });
    }
  }

  // Aggregate direct & overhead totals.
  const directLines = lines.filter((line) => line.lineType === 'direct');
  const overheadLines = lines.filter((line) => line.lineType === 'overhead');

  const recalcDirect = round2(directLines.reduce((sum, l) => sum + l.recalcTotal, 0));
  const statedDirect = round2(directLines.reduce((sum, l) => sum + (l.statedTotal ?? 0), 0));
  const chargedOverhead = round2(overheadLines.reduce((sum, l) => sum + l.recalcTotal, 0));

  const allowedOverhead =
    overheadLimitPct !== null && overheadLimitPct >= 0
      ? round2(recalcDirect * (overheadLimitPct / 100))
      : null;

  // Check 3: Overhead charged vs allowed % of recalculated direct costs.
  if (allowedOverhead !== null && chargedOverhead > 0) {
    const overage = round2(chargedOverhead - allowedOverhead);
    if (overage >= TOLERANCE - EPS) {
      const rate = overheadLimitPct / 100;
      const grandTotalValue = grandTotalRow?.statedTotal ?? null;

      const looksLikeWholeBudget =
        rate > 0 &&
        rate < 1 &&
        (Math.abs(chargedOverhead - (statedDirect + chargedOverhead) * rate) <= TOLERANCE ||
          Math.abs(chargedOverhead - (recalcDirect + chargedOverhead) * rate) <= TOLERANCE ||
          (grandTotalValue !== null &&
            Math.abs(chargedOverhead - grandTotalValue * rate) <= TOLERANCE));

      const rowLabel =
        overheadLines.length === 1
          ? rowLabelForLine(overheadLines[0], strings)
          : t(strings, 'results.overheadLinesLabel');

      fixFindings.push({
        id: 'overhead_limit',
        check: 'overhead',
        group: 'fix',
        excelRow: overheadLines.length === 1 ? overheadLines[0].excelRow : null,
        code: overheadLines.length === 1 ? overheadLines[0].code : '',
        rowLabel,
        title: t(strings, 'checks.overhead.title'),
        amount: overage,
        overage,
        allowedOverhead,
        chargedOverhead,
        looksLikeWholeBudget,
        summary: t(
          strings,
          looksLikeWholeBudget ? 'checks.overhead.summaryWholeBudget' : 'checks.overhead.summaryOver',
          {
            overage: formatPlainNumber(overage),
            allowed: formatPlainNumber(allowedOverhead),
            pct: formatPlainNumber(overheadLimitPct),
          }
        ),
        action: t(
          strings,
          looksLikeWholeBudget ? 'checks.overhead.actionWholeBudget' : 'checks.overhead.actionOver',
          {
            pct: formatPlainNumber(overheadLimitPct),
            direct: formatPlainNumber(recalcDirect),
            allowed: formatPlainNumber(allowedOverhead),
          }
        ),
      });
    }
  }

  // Check 4: Recalculated direct + charged overhead vs grant ceiling.
  const recalcBudget = round2(recalcDirect + chargedOverhead);
  if (grantCeiling !== null && grantCeiling > 0) {
    const overage = round2(recalcBudget - grantCeiling);
    if (overage >= TOLERANCE - EPS) {
      fixFindings.push({
        id: 'grant_ceiling',
        check: 'ceiling',
        group: 'fix',
        excelRow: null,
        code: '',
        rowLabel: t(strings, 'results.wholeBudgetLabel'),
        title: t(strings, 'checks.ceiling.title'),
        amount: overage,
        overage,
        recalcBudget,
        ceiling: grantCeiling,
        summary: t(strings, 'checks.ceiling.summary', {
          recalcBudget: formatPlainNumber(recalcBudget),
          overage: formatPlainNumber(overage),
          ceiling: formatPlainNumber(grantCeiling),
        }),
        action: t(strings, 'checks.ceiling.action', {
          overage: formatPlainNumber(overage),
          ceiling: formatPlainNumber(grantCeiling),
        }),
      });
    }
  }

  // Check 5: Duplicates (same normalized description and same unit cost).
  const dupGroups = new Map();
  for (const line of lines) {
    const normDesc = normalizeDescription(line.description);
    if (!normDesc || line.unitCost === null) {
      continue;
    }
    const key = `${normDesc}::${Number(line.unitCost.toFixed(4))}`;
    if (!dupGroups.has(key)) {
      dupGroups.set(key, []);
    }
    dupGroups.get(key).push(line);
  }

  for (const group of dupGroups.values()) {
    if (group.length < 2) {
      continue;
    }
    const groupTotal = group.reduce((sum, l) => sum + l.recalcTotal, 0);
    const duplicateAmount = round2(groupTotal - group[0].recalcTotal);
    const rowLabel = rowLabelForDuplicates(group, strings);
    agreementFindings.push({
      id: `duplicate_${group.map((l) => l.excelRow).join('_')}`,
      check: 'duplicate',
      group: 'agreement',
      excelRow: group[0].excelRow,
      code: group.map((l) => l.code).filter(Boolean).join(', '),
      rowLabel,
      title: t(strings, 'checks.duplicate.title'),
      amount: Math.max(0, duplicateAmount),
      lines: group.map((l) => l.code || String(l.excelRow)),
      summary: t(strings, 'checks.duplicate.summary', {
        rowLabel,
        description: group[0].description,
        unitCost: formatPlainNumber(group[0].unitCost),
      }),
      action: t(strings, 'checks.duplicate.action'),
    });
  }

  // Check 6: Vague lines (description or unit, NOT category alone).
  for (const line of lines) {
    const descMatch = line.description.match(VAGUE_PATTERN);
    const unitMatch = line.unit.match(VAGUE_PATTERN);
    const match = descMatch || unitMatch;
    if (!match) {
      continue;
    }
    const rowLabel = rowLabelForLine(line, strings);
    agreementFindings.push({
      id: `vague_${line.excelRow}`,
      check: 'vague',
      group: 'agreement',
      excelRow: line.excelRow,
      code: line.code,
      rowLabel,
      title: t(strings, 'checks.vague.title'),
      amount: round2(Math.max(0, line.recalcTotal)),
      matchedTerm: match[0],
      summary: t(strings, 'checks.vague.summary', {
        rowLabel,
        matched: match[0],
      }),
      action: t(strings, 'checks.vague.action'),
    });
  }

  // Check 7: Costs to question (description or category).
  for (const line of lines) {
    const descMatch = line.description.match(COST_TO_QUESTION_PATTERN);
    const catMatch = line.category.match(COST_TO_QUESTION_PATTERN);
    const match = descMatch || catMatch;
    if (!match) {
      continue;
    }
    const rowLabel = rowLabelForLine(line, strings);
    agreementFindings.push({
      id: `cost_to_question_${line.excelRow}`,
      check: 'cost_to_question',
      group: 'agreement',
      excelRow: line.excelRow,
      code: line.code,
      rowLabel,
      title: t(strings, 'checks.cost_to_question.title'),
      amount: round2(Math.max(0, line.recalcTotal)),
      matchedTerm: match[0],
      summary: t(strings, 'checks.cost_to_question.summary', {
        rowLabel,
        matched: match[0],
      }),
      action: t(strings, 'checks.cost_to_question.action'),
    });
  }

  // Check 8: Possible double count (direct line that looks like overhead).
  for (const line of directLines) {
    const match = line.description.match(DOUBLE_COUNT_PATTERN);
    if (!match) {
      continue;
    }
    const rowLabel = rowLabelForLine(line, strings);
    agreementFindings.push({
      id: `double_count_${line.excelRow}`,
      check: 'possible_double_count',
      group: 'agreement',
      excelRow: line.excelRow,
      code: line.code,
      rowLabel,
      title: t(strings, 'checks.possible_double_count.title'),
      amount: round2(Math.max(0, line.recalcTotal)),
      matchedTerm: match[0],
      summary: t(strings, 'checks.possible_double_count.summary', {
        rowLabel,
        description: line.description,
      }),
      action: t(strings, 'checks.possible_double_count.action'),
    });
  }

  const findings = [...fixFindings, ...agreementFindings];

  return {
    summary: {
      currency,
      grantCeiling,
      overheadLimitPct,
      lineCount: lines.length,
      directLineCount: directLines.length,
      overheadLineCount: overheadLines.length,
      sumStatedLines,
      statedGrandTotal: grandTotalRow?.statedTotal ?? null,
      recalcDirect,
      chargedOverhead,
      allowedOverhead,
      recalcBudget,
    },
    fixFindings,
    agreementFindings,
    findings,
  };
}
