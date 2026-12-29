import { en, t } from './i18n/en.js';
import {
  detectNumberFormat,
  parseNumber,
  parsePercentCharged,
  parseRuleAmount,
  parseRulePercent,
} from './parser.js';

const TOLERANCE = 1;
const EPS = 1e-9;

const EXPLICIT_GRAND_TOTAL_PATTERNS = [
  /^grand\s*total\b/i,
  /^total\s+(project\s+)?(budget|cost|costs|grant|expenditure)\b/i,
  /^(overall\s+total|budget\s+total|project\s+total|grant\s+total)\s*:?$/i,
];

const BARE_TOTAL_PATTERN = /^total\s*:?$/i;

const SUBTOTAL_LABEL_PATTERNS = [
  /\bsub[\s-]*total\b/i,
  /^total\b/i,
  /\b(category|section|direct\s+costs?)\s+total\b/i,
];

const OVERHEAD_TYPE_PATTERN =
  /\b(overhead|indirect|icr|nicra|admin(?:istrative)?\s+fee|management\s+fee|support\s+costs?|psc|program(?:me)?\s+support)\b/i;

const DIRECT_TYPE_PATTERN = /\b(direct|program(?:me)?|activity|project)\b/i;

const JOB_TITLE_PATTERN =
  /\b(assistant|officer|manager|coordinator|specialist|clerk|director|staff|salary|salaries|consultant|driver|guard|cleaner|worker|technician|intern|advisor|adviser|lead|accountant|engineer|trainer|nurse|doctor)\b/i;

const OVERHEAD_LABEL_PATTERNS = [
  /\boverhead\b/i,
  /\bindirect\s+(costs?|expenses?|rate|overhead)\b/i,
  /\b(icr|nicra|psc)\b/i,
  /\badmin(?:istrative)?\s+(costs?|fees?|overhead|expenses?)\b/i,
  /\b(program(?:me)?\s+)?support\s+costs?\b/i,
  /\bprogram(?:me)?\s+support\b/i,
  /\bmanagement\s+fees?\b/i,
];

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
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}

function rowLabelForLine(line, strings) {
  if (line.code) {
    return t(strings, 'results.lineWordSingular', { code: line.code });
  }
  return t(strings, 'results.rowWord', { row: line.excelRow });
}

function rowBadgeForLine(line, strings) {
  if (line.code) {
    return t(strings, 'results.rowWithLine', { row: line.excelRow, code: line.code });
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

function isExplicitGrandTotalRow(textCells, code) {
  if (
    code &&
    !EXPLICIT_GRAND_TOTAL_PATTERNS.some((re) => re.test(code)) &&
    !BARE_TOTAL_PATTERN.test(code)
  ) {
    return false;
  }
  return textCells.some((txt) => EXPLICIT_GRAND_TOTAL_PATTERNS.some((re) => re.test(txt)));
}

function isBareTotalRow(textCells, code) {
  if (code && !BARE_TOTAL_PATTERN.test(code)) {
    return false;
  }
  return textCells.length > 0 && textCells.every((txt) => BARE_TOTAL_PATTERN.test(txt));
}

function isSubtotalLabelText(textCells) {
  for (const text of textCells) {
    if (SUBTOTAL_LABEL_PATTERNS.some((re) => re.test(text))) {
      return true;
    }
  }
  return false;
}

function looksLikeOverheadLabel(text) {
  if (!text) {
    return false;
  }
  if (JOB_TITLE_PATTERN.test(text)) {
    return false;
  }
  return OVERHEAD_LABEL_PATTERNS.some((re) => re.test(text));
}

function classifyLineType(typeText, description, category, code) {
  if (typeText) {
    if (OVERHEAD_TYPE_PATTERN.test(typeText)) {
      return 'overhead';
    }
    if (DIRECT_TYPE_PATTERN.test(typeText)) {
      return 'direct';
    }
  }
  if (description) {
    return looksLikeOverheadLabel(description) ? 'overhead' : 'direct';
  }
  if (category) {
    return looksLikeOverheadLabel(category) ? 'overhead' : 'direct';
  }
  if (code) {
    return looksLikeOverheadLabel(code) ? 'overhead' : 'direct';
  }
  return 'direct';
}

function codePrefixRoot(code) {
  if (!code) {
    return '';
  }
  const dotIdx = code.indexOf('.');
  return dotIdx > 0 ? code.slice(0, dotIdx).toLowerCase() : code.toLowerCase();
}

function collectContiguousDirectLines(entries, startIdx, step) {
  const group = [];
  for (let j = startIdx; j >= 0 && j < entries.length; j += step) {
    const item = entries[j];
    if (item.isHeading || item.isSubtotal || item.lineType === 'overhead' || item.statedTotal === null) {
      break;
    }
    if (group.length > 0) {
      const ref = group[0];
      if (ref.category && item.category && item.category.toLowerCase() !== ref.category.toLowerCase()) {
        break;
      }
      const refRoot = codePrefixRoot(ref.code);
      const itemRoot = codePrefixRoot(item.code);
      if (refRoot && itemRoot && ref.code.includes('.') && item.code.includes('.') && refRoot !== itemRoot) {
        break;
      }
    }
    group.push(item);
  }
  return group;
}

function matchesQuantifiedSectionSum(entries, idx) {
  const entry = entries[idx];
  const target = entry.statedTotal;
  if (target === null) {
    return false;
  }

  const above = collectContiguousDirectLines(entries, idx - 1, -1);
  if (above.length > 0 && above.every((l) => l.quantity !== null && l.unitCost !== null)) {
    const sumAbove = round2(above.reduce((s, l) => s + l.statedTotal, 0));
    if (Math.abs(target - sumAbove) < TOLERANCE - EPS) {
      return true;
    }
  }

  const below = collectContiguousDirectLines(entries, idx + 1, 1);
  if (below.length > 0 && below.every((l) => l.quantity !== null && l.unitCost !== null)) {
    const sumBelow = round2(below.reduce((s, l) => s + l.statedTotal, 0));
    if (Math.abs(target - sumBelow) < TOLERANCE - EPS) {
      return true;
    }
  }

  return false;
}

function findSectionLinesForLabelSubtotal(sub, entries, idx, budgetLines) {
  const labelText = [sub.description, sub.category, sub.code].filter(Boolean).join(' ');

  if (/\bdirect\b/i.test(labelText)) {
    return budgetLines.filter((l) => l.lineType === 'direct');
  }

  // Check if label references a category name present in the budget lines (e.g. "Total Staff").
  const categories = new Set();
  for (const line of budgetLines) {
    if (line.category) {
      categories.add(line.category);
    }
  }
  const lowerLabel = labelText.toLowerCase();
  const matchedCategories = [...categories].filter((cat) =>
    lowerLabel.includes(cat.toLowerCase())
  );
  if (matchedCategories.length === 1) {
    const targetCat = matchedCategories[0].toLowerCase();
    return budgetLines.filter((l) => l.category.toLowerCase() === targetCat);
  }

  // Fall back to contiguous budget lines directly above, else directly below.
  const above = [];
  for (let j = idx - 1; j >= 0; j -= 1) {
    const prev = entries[j];
    if (prev.isHeading || prev.isSubtotal) {
      break;
    }
    above.push(prev);
  }
  if (above.length > 0) {
    return above;
  }

  const below = [];
  for (let j = idx + 1; j < entries.length; j += 1) {
    const next = entries[j];
    if (next.isHeading || next.isSubtotal || next.lineType === 'overhead') {
      break;
    }
    below.push(next);
  }
  return below;
}

export function runBudgetChecks({
  matrix = [],
  headerRowIndex = 0,
  mapping = {},
  config = {},
  numberFormat = 'auto',
  csvDelimiter = null,
  strings = en,
} = {}) {
  const detected =
    numberFormat === 'auto'
      ? detectNumberFormat(matrix, headerRowIndex, mapping, { csvDelimiter })
      : { format: numberFormat, ambiguous: false, example: null };
  const resolvedNumberFormat = detected.format;

  const currency = cleanText(config.currency || '').toUpperCase();
  const ceilingParsed = parseRuleAmount(config.grantCeiling);
  const overheadParsed = parseRulePercent(config.overheadLimitPct);

  const configErrors = [];
  if (!ceilingParsed.valid) {
    configErrors.push({
      field: 'grantCeiling',
      message: t(strings, 'rules.errors.invalidCeiling'),
    });
  }
  if (!overheadParsed.valid) {
    configErrors.push({
      field: 'overheadLimitPct',
      message: t(strings, 'rules.errors.invalidOverheadLimit'),
    });
  }

  const grantCeiling = ceilingParsed.valid ? ceilingParsed.value : null;
  const overheadLimitPct = overheadParsed.valid ? overheadParsed.value : null;

  // Pass 1: Read all non-blank rows and tag explicit grand totals vs bare "Total" rows.
  const allEntries = [];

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
    const quantity = parseNumber(getCell(row, mapping.quantity), resolvedNumberFormat);
    const months = parseNumber(getCell(row, mapping.months), resolvedNumberFormat);
    const percentCharged = parsePercentCharged(
      getCell(row, mapping.percentCharged),
      resolvedNumberFormat
    );
    const unitCost = parseNumber(getCell(row, mapping.unitCost), resolvedNumberFormat);
    const statedTotal = parseNumber(getCell(row, mapping.total), resolvedNumberFormat);

    const textCells = row
      .map((cell) => cleanText(cell))
      .filter((txt) => txt !== '' && parseNumber(txt, resolvedNumberFormat) === null);

    const isExplicitGrandTotal = isExplicitGrandTotalRow(textCells, code);
    const isBareTotal = !isExplicitGrandTotal && isBareTotalRow(textCells, code);

    const hasMathInputs = quantity !== null || months !== null || unitCost !== null;
    const isHeading = !isExplicitGrandTotal && !isBareTotal && !hasMathInputs && statedTotal === null;
    const lineType = classifyLineType(typeText, description, category, code);

    allEntries.push({
      excelRow,
      code,
      category,
      description,
      typeText,
      lineType,
      unit,
      quantity,
      months,
      percentCharged,
      unitCost,
      statedTotal,
      textCells,
      hasMathInputs,
      isHeading,
      isExplicitGrandTotal,
      isBareTotal,
      isSubtotal: false,
      subtotalKind: null,
    });
  }

  // Fix 3: Last explicit grand total wins; if none, last bare "Total" row is the grand total.
  let grandTotalIdx = -1;
  for (let i = allEntries.length - 1; i >= 0; i -= 1) {
    if (allEntries[i].isExplicitGrandTotal) {
      grandTotalIdx = i;
      break;
    }
  }
  if (grandTotalIdx === -1) {
    for (let i = allEntries.length - 1; i >= 0; i -= 1) {
      if (allEntries[i].isBareTotal) {
        grandTotalIdx = i;
        break;
      }
    }
  }

  let grandTotalRow = null;
  const entries = [];
  for (let i = 0; i < allEntries.length; i += 1) {
    const item = allEntries[i];
    if (i === grandTotalIdx) {
      grandTotalRow = {
        excelRow: item.excelRow,
        label: item.description || item.category || item.code || t(strings, 'results.grandTotalLabel'),
        statedTotal: item.statedTotal,
      };
      continue;
    }
    if (item.isExplicitGrandTotal) {
      continue;
    }
    if (item.isBareTotal) {
      item.isSubtotal = true;
      item.subtotalKind = 'bare_total';
    }
    entries.push(item);
  }

  // Pass 2: Mark definite subtotals (parent code prefix and named Total/Subtotal labels).
  const allCodesLower = entries.map((e) => e.code.toLowerCase()).filter(Boolean);
  const overheadEntryCount = entries.filter((e) => !e.isHeading && e.lineType === 'overhead').length;

  for (const entry of entries) {
    if (entry.isHeading || entry.isSubtotal || entry.hasMathInputs || entry.statedTotal === null) {
      continue;
    }

    // Rule 2a: Parent code prefix (e.g. code "1" when "1.1" and "1.2" exist).
    if (entry.code) {
      const prefix = `${entry.code.toLowerCase()}.`;
      if (allCodesLower.some((c) => c.startsWith(prefix))) {
        entry.isSubtotal = true;
        entry.subtotalKind = 'code_prefix';
        continue;
      }
    }

    // Rule 2b: Label starts with "Total" or contains "Subtotal".
    const allowSubtotalLabel = entry.lineType !== 'overhead' || overheadEntryCount > 1;
    if (allowSubtotalLabel && isSubtotalLabelText(entry.textCells)) {
      entry.isSubtotal = true;
      entry.subtotalKind = 'label';
    }
  }

  // Fix 1: Exact 3-step order (a -> b -> c) for unlabeled total-only candidate rows.
  const ambiguousCandidates = entries.filter(
    (e) =>
      !e.isHeading &&
      !e.isSubtotal &&
      e.statedTotal !== null &&
      !e.hasMathInputs &&
      e.lineType !== 'overhead'
  );

  if (ambiguousCandidates.length > 0) {
    const ambiguousSet = new Set(ambiguousCandidates);
    const definiteLines = entries.filter(
      (e) => !e.isHeading && !e.isSubtotal && !ambiguousSet.has(e)
    );
    const sumDefinite = round2(definiteLines.reduce((s, e) => s + (e.statedTotal ?? 0), 0));
    const sumAmbiguous = round2(ambiguousCandidates.reduce((s, e) => s + (e.statedTotal ?? 0), 0));
    const grandTotalVal = grandTotalRow?.statedTotal ?? null;

    if (
      grandTotalVal !== null &&
      Math.abs(sumDefinite + sumAmbiguous - grandTotalVal) < TOLERANCE - EPS
    ) {
      // Step 1a: All ambiguous rows + definite lines add up to the grand total -> keep all as lines.
    } else if (
      grandTotalVal !== null &&
      definiteLines.length > 0 &&
      Math.abs(sumDefinite - grandTotalVal) < TOLERANCE - EPS
    ) {
      // Step 1b: Leaving all ambiguous rows out adds up to the grand total -> they are section rows.
      for (const entry of ambiguousCandidates) {
        entry.isSubtotal = true;
        entry.subtotalKind = 'section_under';
      }
    } else {
      // Step 1c: Neither adds up or no grand total -> only mark as section row when it matches
      // contiguous lines directly above/below that have BOTH quantity and unit cost.
      for (let idx = 0; idx < entries.length; idx += 1) {
        const entry = entries[idx];
        if (!ambiguousSet.has(entry)) {
          continue;
        }
        if (matchesQuantifiedSectionSum(entries, idx)) {
          entry.isSubtotal = true;
          entry.subtotalKind = 'sum_match';
        }
      }
    }
  }

  const lines = [];
  const subtotalEntries = [];

  entries.forEach((entry, idx) => {
    if (entry.isHeading) {
      return;
    }
    if (entry.isSubtotal) {
      subtotalEntries.push({ entry, idx });
      return;
    }

    // Fix 4 & Fix 7: Blank months defaults to 1; optional % charged multiplies line math.
    const canRecalc = entry.quantity !== null && entry.unitCost !== null;
    const effectiveMonths = entry.months !== null ? entry.months : 1;
    const effectivePercent = entry.percentCharged !== null ? entry.percentCharged : 1;
    const expectedTotal = canRecalc
      ? round2(entry.quantity * effectiveMonths * entry.unitCost * effectivePercent)
      : null;
    const recalcTotal = expectedTotal !== null ? expectedTotal : (entry.statedTotal ?? 0);

    lines.push({
      ...entry,
      canRecalc,
      expectedTotal,
      recalcTotal,
    });
  });

  const fixFindings = [];
  const agreementFindings = [];
  const notices = [];

  // Check 1: Line math (quantity × months × unit cost [× % charged] vs stated total).
  for (const line of lines) {
    if (!line.canRecalc) {
      continue;
    }
    const rowLabel = rowLabelForLine(line, strings);
    const rowBadge = rowBadgeForLine(line, strings);
    const actionKey =
      line.percentCharged !== null ? 'checks.line_math.actionWithPercent' : 'checks.line_math.action';

    if (line.statedTotal === null) {
      if (Math.abs(line.expectedTotal) >= TOLERANCE - EPS) {
        fixFindings.push({
          id: `line_math_${line.excelRow}`,
          check: 'line_math',
          group: 'fix',
          excelRow: line.excelRow,
          code: line.code,
          rowLabel,
          rowBadge,
          title: t(strings, 'checks.line_math.title'),
          amount: round2(Math.abs(line.expectedTotal)),
          expected: line.expectedTotal,
          stated: null,
          summary: t(strings, 'checks.line_math.summaryMissing', {
            rowLabel,
            expected: formatPlainNumber(line.expectedTotal),
          }),
          action: t(strings, actionKey, {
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
        rowBadge,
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
        action: t(strings, actionKey, {
          rowLabel,
          expected: formatPlainNumber(line.expectedTotal),
        }),
      });
    }
  }

  // Fix 1, 2 & 3: Validate section subtotal rows (code_prefix, bare_total, section_under, and label).
  const firstSectionUnderIdx = subtotalEntries.find(
    ({ entry }) => entry.subtotalKind === 'section_under'
  )?.idx ?? -1;
  const hasBudgetLinesBeforeFirstSection =
    firstSectionUnderIdx > 0 &&
    entries.slice(0, firstSectionUnderIdx).some((e) => !e.isHeading && !e.isSubtotal);

  for (const { entry: sub, idx } of subtotalEntries) {
    if (sub.subtotalKind === 'sum_match') {
      continue;
    }
    let sectionLines = [];
    if (sub.subtotalKind === 'code_prefix') {
      const prefix = `${sub.code.toLowerCase()}.`;
      sectionLines = lines.filter((l) => l.code.toLowerCase().startsWith(prefix));
    } else if (sub.subtotalKind === 'bare_total') {
      for (let j = idx - 1; j >= 0; j -= 1) {
        const prev = entries[j];
        if (prev.isSubtotal) {
          break;
        }
        if (!prev.isHeading) {
          sectionLines.push(prev);
        }
      }
    } else if (sub.subtotalKind === 'section_under') {
      if (hasBudgetLinesBeforeFirstSection) {
        const above = collectContiguousDirectLines(entries, idx - 1, -1);
        const sumAbove = round2(above.reduce((s, l) => s + (l.statedTotal ?? 0), 0));
        if (above.length > 0 && Math.abs(sub.statedTotal - sumAbove) < TOLERANCE - EPS) {
          sectionLines = above;
        }
      }
      if (sectionLines.length === 0) {
        for (let j = idx + 1; j < entries.length; j += 1) {
          const next = entries[j];
          if (next.isSubtotal || next.lineType === 'overhead') {
            break;
          }
          if (!next.isHeading) {
            sectionLines.push(next);
          }
        }
      }
    } else {
      sectionLines = findSectionLinesForLabelSubtotal(sub, entries, idx, lines);
    }
    if (sectionLines.length === 0) {
      continue;
    }
    const expectedSum = round2(sectionLines.reduce((s, l) => s + (l.statedTotal ?? 0), 0));
    const diff = round2(sub.statedTotal - expectedSum);
    if (Math.abs(diff) >= TOLERANCE - EPS) {
      const rowLabel =
        sub.subtotalKind === 'bare_total'
          ? t(strings, 'results.rowWithLabel', {
              row: sub.excelRow,
              label: sub.description || sub.code || t(strings, 'results.grandTotalLabel'),
            })
          : sub.description || sub.code || t(strings, 'results.rowWord', { row: sub.excelRow });
      const rowBadge = sub.code && sub.subtotalKind !== 'bare_total'
        ? t(strings, 'results.rowWithLine', { row: sub.excelRow, code: sub.code })
        : rowLabel;
      const summaryKey =
        diff > 0 ? 'checks.subtotal.summaryOver' : 'checks.subtotal.summaryUnder';
      fixFindings.push({
        id: `subtotal_${sub.excelRow}`,
        check: 'subtotal',
        group: 'fix',
        excelRow: sub.excelRow,
        code: sub.code,
        rowLabel,
        rowBadge,
        title: t(strings, 'checks.subtotal.title'),
        amount: round2(Math.abs(diff)),
        diff,
        expectedSum,
        stated: sub.statedTotal,
        summary: t(strings, summaryKey, {
          rowLabel,
          diff: formatPlainNumber(Math.abs(diff)),
          sum: formatPlainNumber(expectedSum),
        }),
        action: t(strings, 'checks.subtotal.action', {
          rowLabel,
          sum: formatPlainNumber(expectedSum),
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
      const rowLabel = t(strings, 'results.rowWithLabel', {
        row: grandTotalRow.excelRow,
        label: t(strings, 'results.grandTotalLabel'),
      });
      fixFindings.push({
        id: `grand_total_${grandTotalRow.excelRow}`,
        check: 'grand_total',
        group: 'fix',
        excelRow: grandTotalRow.excelRow,
        code: '',
        rowLabel,
        rowBadge: rowLabel,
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

  // Fix 3: Show a clear notice if an overhead limit is entered and no overhead line is found.
  if (overheadLimitPct !== null && overheadLimitPct >= 0 && overheadLines.length === 0) {
    notices.push({
      id: 'no_overhead_line',
      type: 'no_overhead_line',
      message: t(strings, 'results.notices.noOverheadLine', {
        pct: formatPlainNumber(overheadLimitPct),
      }),
    });
  }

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
      const rowBadge =
        overheadLines.length === 1
          ? rowBadgeForLine(overheadLines[0], strings)
          : t(strings, 'results.overheadLinesLabel');

      fixFindings.push({
        id: 'overhead_limit',
        check: 'overhead',
        group: 'fix',
        excelRow: overheadLines.length === 1 ? overheadLines[0].excelRow : null,
        code: overheadLines.length === 1 ? overheadLines[0].code : '',
        rowLabel,
        rowBadge,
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
      const wholeLabel = t(strings, 'results.wholeBudgetLabel');
      fixFindings.push({
        id: 'grant_ceiling',
        check: 'ceiling',
        group: 'fix',
        excelRow: null,
        code: '',
        rowLabel: wholeLabel,
        rowBadge: wholeLabel,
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
      rowBadge: rowLabel,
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
    const rowBadge = rowBadgeForLine(line, strings);
    agreementFindings.push({
      id: `vague_${line.excelRow}`,
      check: 'vague',
      group: 'agreement',
      excelRow: line.excelRow,
      code: line.code,
      rowLabel,
      rowBadge,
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
    const rowBadge = rowBadgeForLine(line, strings);
    agreementFindings.push({
      id: `cost_to_question_${line.excelRow}`,
      check: 'cost_to_question',
      group: 'agreement',
      excelRow: line.excelRow,
      code: line.code,
      rowLabel,
      rowBadge,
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
    const rowBadge = rowBadgeForLine(line, strings);
    agreementFindings.push({
      id: `double_count_${line.excelRow}`,
      check: 'possible_double_count',
      group: 'agreement',
      excelRow: line.excelRow,
      code: line.code,
      rowLabel,
      rowBadge,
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
    notices,
    configErrors,
    numberFormat: resolvedNumberFormat,
  };
}
