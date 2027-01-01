import { en, t } from './i18n/en.js';
import {
  detectNumberFormat,
  normalizeArabicText,
  normalizeArabicWithPositions,
  parseNumber,
  parsePercentCharged,
  parseRuleAmount,
  parseRulePercent,
} from './parser.js';

const TOLERANCE = 1;
const EPS = 1e-9;

const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/;
const ARABIC_NON_LETTER_BEFORE = '(?:^|[^\\u0621-\\u064A])';
const ARABIC_NON_LETTER_AFTER = '(?=$|[^\\u0621-\\u064A])';

const EXPLICIT_GRAND_TOTAL_PATTERNS = [
  /^grand\s*total\b/i,
  /^total\s+(project\s+)?(budget|cost|costs|grant|expenditure)\b/i,
  /^(overall\s+total|budget\s+total|project\s+total|grant\s+total)\s*:?$/i,
];

const GRAND_TOTAL_3A_AR_PATTERN = new RegExp(
  `^(?:اجمالي\\s+(?:عام|كلي)|مجموع\\s+(?:كلي|عام))${ARABIC_NON_LETTER_AFTER}`
);

const EXPLICIT_GRAND_TOTAL_AR_PATTERNS = [
  new RegExp(`^اجمالي\\s+(?:عام|كلي)${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`^مجموع\\s+(?:كلي|عام)${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`^اجمالي\\s+موازنه${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(
    `^ت?كلفه\\s+(?:اجماليه|كليه)(?:\\s+(?:للمشروع|للموازنه|للميزانيه|للمنحه))?\\s*(?:\\([^)]*\\))?\\s*:?$`
  ),
  new RegExp(
    `^(?:اجمالي|مجموع|ت?كلفه)\\s+(?:(?:تكاليف|نفقات|مصاريف|مصروفات)\\s+)?مباشره?\\s+(?:و\\s*(?:ال)?غير|او\\s+غير|[\\/&+]\\s*غير)\\s+مباشره?${ARABIC_NON_LETTER_AFTER}`
  ),
];

const BARE_TOTAL_PATTERN = /^total\s*:?$/i;
const BARE_TOTAL_AR_PATTERN = /^(?:اجمالي|مجموع)\s*:?$/;
const TOTAL_WORD_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:اجمالي|مجموع|ت?كلفه\\s+(?:اجماليه|كليه))${ARABIC_NON_LETTER_AFTER}`
);

const SUBTOTAL_LABEL_PATTERNS = [
  /\bsub[\s-]*total\b/i,
  /^total\b/i,
  /\b(category|section|direct\s+costs?)\s+total\b/i,
];

const SUBTOTAL_LABEL_AR_PATTERNS = [
  new RegExp(`${ARABIC_NON_LETTER_BEFORE}مجموع\\s+فرعي${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`${ARABIC_NON_LETTER_BEFORE}اجمالي\\s+تكاليف\\s+مباشره${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`^اجمالي${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`^مجموع${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`^ت?كلفه\\s+(?:اجماليه|كليه)${ARABIC_NON_LETTER_AFTER}`),
];

const SECTION_TOTAL_3B_EXCLUDE_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:مجموع\\s+فرعي|(?:اجمالي|مجموع)\\s+(?:قسم|فئه|مجموعه))${ARABIC_NON_LETTER_AFTER}`
);

const OVERHEAD_TYPE_PATTERN =
  /\b(overhead|indirect|icr|nicra|admin(?:istrative)?\s+fee|management\s+fee|support\s+costs?|psc|program(?:me)?\s+support)\b/i;

const OVERHEAD_TYPE_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:غير\\s+مباشره?|تكاليف\\s+غير\\s+مباشره|مصاريف\\s+اداريه|نفقات\\s+اداريه)${ARABIC_NON_LETTER_AFTER}`
);

const DIRECT_TYPE_PATTERN = /\b(direct|program(?:me)?|activity|project)\b/i;

const DIRECT_TYPE_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:مباشره?|برنامج|برامج|نشاط|انشطه|مشروع)${ARABIC_NON_LETTER_AFTER}`
);

const DIRECT_AND_INDIRECT_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}مباشره?\\s+(?:و\\s*(?:ال)?غير|او\\s+غير|[\\/&+]\\s*غير)\\s+مباشره?${ARABIC_NON_LETTER_AFTER}`
);

const DIRECT_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}مباشره?${ARABIC_NON_LETTER_AFTER}`
);
const INDIRECT_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:و(?:ال)?)?غير\\s+مباشره?${ARABIC_NON_LETTER_AFTER}`
);

const JOB_TITLE_PATTERN =
  /\b(assistant|officer|manager|coordinator|specialist|clerk|director|staff|salary|salaries|consultant|driver|guard|cleaner|worker|technician|intern|advisor|adviser|lead|accountant|engineer|trainer|nurse|doctor)\b/i;

const JOB_TITLE_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:موظف(?:ه|ين|ون|ات)?|مساعد(?:ه|ين|ون|ات)?|ضابط(?:ه|ين|ون|ات)?|مس[ؤئ]ول(?:ه|ين|ون|ات)?|مدير(?:ه|ين|ون|ات)?|مدراء|منسق(?:ه|ين|ون|ات)?|اخصائي(?:ه|ين|ون|ات)?|اختصاصي(?:ه|ين|ون|ات)?|كاتب(?:ه|ين|ون)?|سكرتير(?:ه)?|مشرف(?:ه|ين|ون|ات)?|رئيس(?:ه)?|كادر|كوادر|طاقم|راتب|رواتب|مرتب(?:ات)?|اجر|اجور|مستشار(?:ه|ين|ون|ات)?|استشاري(?:ه|ين|ون|ات)?|خبير(?:ه)?|خبراء|محاسب(?:ه|ين|ون|ات)?|مدقق(?:ه|ين|ون)?|سائق(?:ه|ين|ون)?|حارس(?:ه)?|حراس|عامل(?:ه|ين|ون|ات)?|عمال|فني(?:ه|ين|ون|ات)?|متدرب(?:ه|ين|ون|ات)?|مهندس(?:ه|ين|ون|ات)?|مدرب(?:ه|ين|ون|ات)?|ممرض(?:ه|ين|ون|ات)?|طبيب(?:ه)?|اطباء|مترجم(?:ه|ين|ون|ات)?|باحث(?:ه|ين|ون|ات)?)${ARABIC_NON_LETTER_AFTER}`
);

const PCT_NUMBER = '[\\d\\u0660-\\u0669]+(?:[.,\\u066B][\\d\\u0660-\\u0669]+)?';
const PCT_TOKEN = `(?:${PCT_NUMBER}\\s*[%\\u066A]|[%\\u066A]\\s*${PCT_NUMBER})`;
const OPTIONAL_PERCENT_SUFFIX = `(?:(?:\\s+|\\s*[-–—:]\\s*)${PCT_TOKEN}|\\s*(?:[-–—:]\\s*)?(?:\\(\\s*${PCT_TOKEN}\\s*\\)|\\[\\s*${PCT_TOKEN}\\s*\\]))?`;

const OVERHEAD_LABEL_PATTERNS = [
  /\boverheads?\b/i,
  /\bindirect\s+(costs?|expenses?|rates?|overhead|percent(?:age)?)\b/i,
  /\b(icr|nicra|psc)\b/i,
  /\badmin(?:istrative)?\s+(costs?|fees?|overhead|expenses?|rates?|percent(?:age)?)\b/i,
  new RegExp(`^(?:program(?:me)?\\s+)?support\\s+costs?${OPTIONAL_PERCENT_SUFFIX}$`, 'i'),
  /\bprogram(?:me)?\s+support\b/i,
  /\bindirect\s+support\s+costs?\b/i,
  /\bmanagement\s+fees?\b/i,
];

const OVERHEAD_LABEL_AR_PATTERNS = [
  new RegExp(
    `${ARABIC_NON_LETTER_BEFORE}(?:تكاليف|مصاريف|نفقات|مصروفات)\\s+غير\\s+مباشره${ARABIC_NON_LETTER_AFTER}`
  ),
  new RegExp(
    `${ARABIC_NON_LETTER_BEFORE}(?:تكاليف|مصاريف|نفقات|مصروفات|رسوم|اعباء)\\s+اداريه${ARABIC_NON_LETTER_AFTER}`
  ),
  new RegExp(`${ARABIC_NON_LETTER_BEFORE}رسوم\\s+اداره${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(`^تكاليف\\s+دعم(?:\\s+(?:برامج|اداري))?${OPTIONAL_PERCENT_SUFFIX}$`),
  new RegExp(`${ARABIC_NON_LETTER_BEFORE}تكاليف\\s+دعم\\s+(?:برامج|برنامج)${ARABIC_NON_LETTER_AFTER}`),
  new RegExp(
    `${ARABIC_NON_LETTER_BEFORE}(?:نفقات|مصاريف|مصروفات)\\s+(?:عامه|عموميه)\\s+و\\s*(?:ال)?اداريه${ARABIC_NON_LETTER_AFTER}`
  ),
];

const RATE_WORD_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(?:نسبه|مئويه|معدل)${ARABIC_NON_LETTER_AFTER}`
);

const VAGUE_PATTERN =
  /\b(miscellaneous|misc|other|sundry|lump[\s-]*sum|lumpsum|various)\b/i;

const VAGUE_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(متنوعه|اخري|نثريات|نثريه|متفرقات|متفرقه|مبلغ\\s+مقطوع)${ARABIC_NON_LETTER_AFTER}`
);

const COST_TO_QUESTION_PATTERN =
  /\b(alcohol(?:ic)?|entertainment|gifts?|fines?|penalt(?:y|ies)|interest|bad\s+debts?|lobby(?:ing)?|fund[\s-]*raising|contingenc(?:y|ies))\b/i;

const COST_TO_QUESTION_AR_PATTERN = new RegExp(
  `${ARABIC_NON_LETTER_BEFORE}(ترفيه|هدايا|غرامات|فوائد|ديون\\s+معدومه|جمع\\s+تبرعات|احتياطي\\s+طوارئ)${ARABIC_NON_LETTER_AFTER}`
);

const DOUBLE_COUNT_PATTERN =
  /\b(head\s+office|hq\s+(rent|utilities|admin(?:istration|istrative)?|overhead|support|staff|costs?)|headquarters\s+(rent|utilities|admin(?:istration|istrative)?|overhead|support|staff|costs?)|general\s+admin(?:istration|istrative)?|general\s+overhead|indirect\s+(costs?|overhead|expenses?)|core\s+(admin(?:istration)?|overhead|management)|office\s+overhead|management\s+fee)\b/i;

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function cleanText(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .replace(/[\u200E\u200F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCode(value) {
  const cleaned = cleanText(value);
  if (!/[\u0660-\u0669]/.test(cleaned)) {
    return cleaned;
  }
  return cleaned
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/(\d)\u066B(?=\d)/g, '$1.');
}

function normalizeComparable(text) {
  return normalizeArabicText(cleanText(text).toLowerCase());
}

function matchArabicTerm(text, pattern) {
  if (!text || !ARABIC_SCRIPT_RE.test(text)) {
    return null;
  }
  const { text: normText, starts, ends } = normalizeArabicWithPositions(text);
  const match = normText.match(pattern);
  if (!match) {
    return null;
  }
  const captured = match[1] ?? match[0];
  const offset =
    match[1] !== undefined ? match.index + match[0].indexOf(match[1]) : match.index;
  if (offset >= 0 && offset + captured.length <= starts.length && captured.length > 0) {
    return text.slice(starts[offset], ends[offset + captured.length - 1]);
  }
  return captured;
}

function isArabicDirectOnlyLabel(text) {
  if (!text || !ARABIC_SCRIPT_RE.test(text)) {
    return false;
  }
  const norm = normalizeArabicText(text);
  return DIRECT_AR_PATTERN.test(norm) && !INDIRECT_AR_PATTERN.test(norm);
}

function isGrandTotal3aText(text) {
  if (!text) {
    return false;
  }
  if (/^grand\s*total\b/i.test(text)) {
    return true;
  }
  return ARABIC_SCRIPT_RE.test(text) && GRAND_TOTAL_3A_AR_PATTERN.test(normalizeArabicText(text));
}

export function stripLeadingNumbering(text) {
  let s = cleanText(text);
  if (!s) {
    return '';
  }
  if (
    /^(?:\([\d\u0660-\u0669]+(?:[.\u066B][\d\u0660-\u0669]+)*\)|[\d\u0660-\u0669]+(?:[.\u066B][\d\u0660-\u0669]+)*[.):]|\([A-Za-z]\)|[A-Za-z][.)])$/.test(
      s
    )
  ) {
    return '';
  }
  s = s.replace(
    /^(?:\([\d\u0660-\u0669]+(?:[.\u066B][\d\u0660-\u0669]+)*\)|[\d\u0660-\u0669]+(?:[.\u066B][\d\u0660-\u0669]+)+[.):]?|[\d\u0660-\u0669]+[.):]|(?:\([A-Za-z]\)|[A-Za-z][.)])|(?:\([ivxlcdm]{1,6}\)|[ivxlcdm]{1,6}[.)]))\s+/i,
    ''
  );
  s = s.replace(/^[-–—:]\s+/, '');
  return s.trim();
}

function getCell(row, colIndex) {
  if (!Array.isArray(row) || colIndex === null || colIndex === undefined || colIndex < 0) {
    return '';
  }
  return colIndex < row.length ? row[colIndex] : '';
}

function normalizeDescription(text) {
  return normalizeComparable(text);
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

function isExplicitGrandTotalText(text) {
  if (!text) {
    return false;
  }
  if (EXPLICIT_GRAND_TOTAL_PATTERNS.some((re) => re.test(text))) {
    return true;
  }
  if (!ARABIC_SCRIPT_RE.test(text)) {
    return false;
  }
  const norm = normalizeArabicText(text);
  return EXPLICIT_GRAND_TOTAL_AR_PATTERNS.some((re) => re.test(norm));
}

function isBareTotalText(text) {
  if (!text) {
    return false;
  }
  if (BARE_TOTAL_PATTERN.test(text)) {
    return true;
  }
  if (!ARABIC_SCRIPT_RE.test(text)) {
    return false;
  }
  return BARE_TOTAL_AR_PATTERN.test(normalizeArabicText(text));
}

function isExplicitGrandTotalRow(textCells, code) {
  if (code && !isExplicitGrandTotalText(code) && !isBareTotalText(code)) {
    return false;
  }
  return textCells.some((txt) => isExplicitGrandTotalText(txt));
}

function isBareTotalRow(textCells, code) {
  if (code && !isBareTotalText(code)) {
    return false;
  }
  return textCells.length > 0 && textCells.every((txt) => isBareTotalText(txt));
}

function isSubtotalLabelText(textCells) {
  for (const text of textCells) {
    if (SUBTOTAL_LABEL_PATTERNS.some((re) => re.test(text))) {
      return true;
    }
    if (ARABIC_SCRIPT_RE.test(text)) {
      const norm = normalizeArabicText(text);
      if (SUBTOTAL_LABEL_AR_PATTERNS.some((re) => re.test(norm))) {
        return true;
      }
    }
  }
  return false;
}

function looksLikeOverheadLabel(text) {
  if (!text) {
    return false;
  }
  if (/\bdirect\s+(?:and|&|\+|\/)\s+indirect\b/i.test(text)) {
    return false;
  }
  if (JOB_TITLE_PATTERN.test(text)) {
    return false;
  }
  if (OVERHEAD_LABEL_PATTERNS.some((re) => re.test(text))) {
    return true;
  }
  if (ARABIC_SCRIPT_RE.test(text)) {
    const norm = normalizeArabicText(text);
    if (DIRECT_AND_INDIRECT_AR_PATTERN.test(norm)) {
      return false;
    }
    if (JOB_TITLE_AR_PATTERN.test(norm)) {
      return false;
    }
    return OVERHEAD_LABEL_AR_PATTERNS.some((re) => re.test(norm));
  }
  return false;
}

function classifyLineType(typeText, description, category, code) {
  if (typeText) {
    if (OVERHEAD_TYPE_PATTERN.test(typeText)) {
      return 'overhead';
    }
    if (DIRECT_TYPE_PATTERN.test(typeText)) {
      return 'direct';
    }
    if (ARABIC_SCRIPT_RE.test(typeText)) {
      const normType = normalizeArabicText(typeText);
      if (
        !DIRECT_AND_INDIRECT_AR_PATTERN.test(normType) &&
        (OVERHEAD_TYPE_AR_PATTERN.test(normType) ||
          OVERHEAD_LABEL_AR_PATTERNS.some((re) => re.test(normType)))
      ) {
        return 'overhead';
      }
      if (DIRECT_TYPE_AR_PATTERN.test(normType)) {
        return 'direct';
      }
    }
  }
  const cleanDesc = stripLeadingNumbering(description);
  const cleanCat = stripLeadingNumbering(category);
  const cleanCode = stripLeadingNumbering(code);
  if (cleanDesc) {
    return looksLikeOverheadLabel(cleanDesc) ? 'overhead' : 'direct';
  }
  if (cleanCat) {
    return looksLikeOverheadLabel(cleanCat) ? 'overhead' : 'direct';
  }
  if (cleanCode) {
    return looksLikeOverheadLabel(cleanCode) ? 'overhead' : 'direct';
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
      if (
        ref.category &&
        item.category &&
        normalizeComparable(item.category) !== normalizeComparable(ref.category)
      ) {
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
  const labelText = [
    sub.strippedDescription || sub.description,
    sub.strippedCategory || sub.category,
    sub.strippedCode || sub.code,
  ]
    .filter(Boolean)
    .join(' ');

  if (/\bdirect\b/i.test(labelText) || isArabicDirectOnlyLabel(labelText)) {
    return budgetLines.filter((l) => l.lineType === 'direct');
  }

  // Check if label references a category name present in the budget lines (e.g. "Total Staff").
  const categories = new Set();
  for (const line of budgetLines) {
    if (line.category) {
      categories.add(line.category);
    }
  }
  const lowerLabel = normalizeComparable(labelText);
  const matchedCategories = [...categories].filter((cat) =>
    lowerLabel.includes(normalizeComparable(cat))
  );
  if (matchedCategories.length === 1) {
    const targetCat = normalizeComparable(matchedCategories[0]);
    return budgetLines.filter((l) => normalizeComparable(l.category) === targetCat);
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
  if (below.length === 0 && idx > 0 && entries[idx - 1].isSubtotal) {
    return budgetLines.filter((l) => l.lineType === 'direct');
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

  // Pass 1: Read all non-blank rows, strip leading numbering, skip rate rows, and tag total rows.
  const allEntries = [];

  for (let i = headerRowIndex + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!rowHasAnyContent(row)) {
      continue;
    }

    const excelRow = i + 1;
    const code = normalizeCode(getCell(row, mapping.code));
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

    const strippedDescription = stripLeadingNumbering(description);
    const strippedCategory = stripLeadingNumbering(category);
    const strippedCode = stripLeadingNumbering(code);
    const strippedTextCells = textCells
      .map((txt) => stripLeadingNumbering(txt))
      .filter(Boolean);
    const primaryLabel =
      strippedDescription || strippedCategory || strippedCode || strippedTextCells.join(' ');
    const combinedStrippedText = [
      strippedDescription,
      strippedCategory,
      strippedCode,
      ...strippedTextCells,
    ]
      .filter(Boolean)
      .join(' ');

    const hasMathInputs = quantity !== null || months !== null || unitCost !== null;
    const isHeading = !hasMathInputs && statedTotal === null;
    const lineType = classifyLineType(typeText, description, category, code);

    // Fix 5: Overhead rate row (e.g. "PSC Cost Percent 7") states a rate, not a budget line.
    const hasRateWord =
      /\b(percent|percentage|rate)\b/i.test(combinedStrippedText) ||
      (ARABIC_SCRIPT_RE.test(combinedStrippedText) &&
        RATE_WORD_AR_PATTERN.test(normalizeArabicText(combinedStrippedText)));
    if (
      lineType === 'overhead' &&
      quantity === null &&
      unitCost === null &&
      statedTotal !== null &&
      statedTotal >= 0 &&
      statedTotal <= 100 &&
      hasRateWord
    ) {
      continue;
    }

    const isExplicitGrandTotal = isExplicitGrandTotalRow(strippedTextCells, strippedCode);
    const isBareTotal = !isExplicitGrandTotal && isBareTotalRow(strippedTextCells, strippedCode);

    allEntries.push({
      excelRow,
      code,
      category,
      description,
      strippedCode,
      strippedCategory,
      strippedDescription,
      primaryLabel,
      typeText,
      lineType,
      unit,
      quantity,
      months,
      percentCharged,
      unitCost,
      statedTotal,
      textCells,
      strippedTextCells,
      hasMathInputs,
      isHeading: isHeading && !isExplicitGrandTotal && !isBareTotal,
      isExplicitGrandTotal,
      isBareTotal,
      markedSectionSubtotalBy3b: false,
      isSubtotal: false,
      subtotalKind: null,
    });
  }

  const isGrandTotalLabelRow = (entry) =>
    entry.statedTotal !== null &&
    !entry.hasMathInputs &&
    (entry.strippedTextCells.some((txt) => isGrandTotal3aText(txt)) ||
      isGrandTotal3aText(entry.primaryLabel) ||
      entry.isExplicitGrandTotal ||
      entry.isBareTotal);

  // Fix 3: Find grand total in order (3a -> 3b -> 3c).
  let grandTotalIdx = -1;

  // 3a: Last row whose stripped label starts with "Grand total" (or Arabic equivalent).
  for (let i = allEntries.length - 1; i >= 0; i -= 1) {
    const entry = allEntries[i];
    if (
      entry.strippedTextCells.some((txt) => isGrandTotal3aText(txt)) ||
      isGrandTotal3aText(entry.primaryLabel)
    ) {
      grandTotalIdx = i;
      break;
    }
  }

  // Rule 1: A grand total row before every budget line with no other grand total following.
  if (grandTotalIdx === -1) {
    const firstNonHeadingIdx = allEntries.findIndex(
      (e) => !e.isHeading && (e.statedTotal !== null || e.hasMathInputs)
    );
    if (
      firstNonHeadingIdx !== -1 &&
      isGrandTotalLabelRow(allEntries[firstNonHeadingIdx]) &&
      !allEntries.slice(firstNonHeadingIdx + 1).some((e) => isGrandTotalLabelRow(e))
    ) {
      grandTotalIdx = firstNonHeadingIdx;
    }
  }

  // 3b: Last total-like row (no qty/unitCost, not subtotal/section total, not direct-only).
  if (grandTotalIdx === -1) {
    const isTotalCandidate3b = (entry) => {
      if (entry.statedTotal === null) {
        return false;
      }
      if (entry.quantity !== null || entry.unitCost !== null) {
        return false;
      }
      const label = entry.primaryLabel;
      const isArabicLabel = ARABIC_SCRIPT_RE.test(label);
      const normLabel = isArabicLabel ? normalizeArabicText(label) : '';
      const hasTotalWord =
        /\btotal\b/i.test(label) || (isArabicLabel && TOTAL_WORD_AR_PATTERN.test(normLabel));
      if (!hasTotalWord) {
        return false;
      }
      if (
        /\bsub[\s-]*total\b/i.test(label) ||
        /\b(section|category|group)\s+total\b/i.test(label) ||
        /^total\s+(?:for\s+)?(section|category|group)\b/i.test(label) ||
        (isArabicLabel && SECTION_TOTAL_3B_EXCLUDE_AR_PATTERN.test(normLabel))
      ) {
        return false;
      }
      if (
        (/\bdirect\b/i.test(label) && !/\bindirect\b/i.test(label)) ||
        isArabicDirectOnlyLabel(label)
      ) {
        return false;
      }
      if (entry.lineType === 'overhead') {
        return false;
      }
      return true;
    };

    const candidateIndices = [];
    for (let i = 0; i < allEntries.length; i += 1) {
      if (isTotalCandidate3b(allEntries[i])) {
        candidateIndices.push(i);
      }
    }

    if (candidateIndices.length > 0) {
      const candidateSet = new Set(candidateIndices);
      const allEntryCodesLower = allEntries
        .filter((_, idx) => !candidateSet.has(idx))
        .map((e) => e.code.toLowerCase())
        .filter(Boolean);

      const isDefiniteSubtotalInAll = (idx) => {
        const e = allEntries[idx];
        if (e.isHeading || e.hasMathInputs || e.statedTotal === null || candidateSet.has(idx)) {
          return false;
        }
        if (e.code) {
          const prefix = `${e.code.toLowerCase()}.`;
          if (allEntryCodesLower.some((c) => c.startsWith(prefix))) {
            return true;
          }
        }
        if (e.lineType !== 'overhead' && isSubtotalLabelText(e.strippedTextCells)) {
          return true;
        }
        if (e.lineType !== 'overhead' && matchesQuantifiedSectionSum(allEntries, idx)) {
          return true;
        }
        return false;
      };

      const wholeBudgetForCandidate = (candIdx) => {
        let sum = 0;
        for (let i = 0; i < allEntries.length; i += 1) {
          if (i === candIdx || candidateSet.has(i) || isDefiniteSubtotalInAll(i)) {
            continue;
          }
          const e = allEntries[i];
          if (e.isHeading || e.statedTotal === null) {
            continue;
          }
          if (i < candIdx) {
            sum += e.statedTotal;
          } else if (e.hasMathInputs || e.lineType === 'overhead') {
            sum += e.statedTotal;
          }
        }
        return round2(sum);
      };

      const sumLinesDirectlyAbove = (candIdx) => {
        const group = [];
        for (let j = candIdx - 1; j >= 0; j -= 1) {
          const prev = allEntries[j];
          if (
            prev.isHeading ||
            prev.statedTotal === null ||
            candidateSet.has(j) ||
            isDefiniteSubtotalInAll(j)
          ) {
            break;
          }
          if (group.length > 0) {
            const ref = group[0];
            if (
              ref.category &&
              prev.category &&
              normalizeComparable(ref.category) !== normalizeComparable(prev.category)
            ) {
              break;
            }
            const refRoot = codePrefixRoot(ref.code);
            const prevRoot = codePrefixRoot(prev.code);
            if (
              refRoot &&
              prevRoot &&
              ref.code.includes('.') &&
              prev.code.includes('.') &&
              refRoot !== prevRoot
            ) {
              break;
            }
          }
          group.push(prev);
        }
        return {
          count: group.length,
          sum: round2(group.reduce((s, item) => s + item.statedTotal, 0)),
        };
      };

      const isSectionTotalBeforeGrand3b = (idx) => {
        const e = allEntries[idx];
        if (
          e.isHeading ||
          e.hasMathInputs ||
          e.statedTotal === null ||
          e.lineType === 'overhead' ||
          e.isExplicitGrandTotal
        ) {
          return false;
        }
        if (e.code) {
          const prefix = `${e.code.toLowerCase()}.`;
          if (
            allEntries.some(
              (other, j) => j !== idx && other.code.toLowerCase().startsWith(prefix)
            )
          ) {
            return true;
          }
        }
        if (isSubtotalLabelText(e.strippedTextCells)) {
          return true;
        }
        if (!candidateSet.has(idx) && matchesQuantifiedSectionSum(allEntries, idx)) {
          return true;
        }
        return false;
      };

      let firstSectionIdxInAll = -1;
      let firstLineIdxInAll = -1;
      for (let i = 0; i < allEntries.length; i += 1) {
        const e = allEntries[i];
        if (e.isHeading || e.isExplicitGrandTotal) {
          continue;
        }
        if (isSectionTotalBeforeGrand3b(i)) {
          if (firstSectionIdxInAll === -1) {
            firstSectionIdxInAll = i;
          }
        } else if (e.statedTotal !== null || e.hasMathInputs) {
          if (firstLineIdxInAll === -1) {
            firstLineIdxInAll = i;
          }
        }
      }
      const sectionTotalsAboveInAll =
        firstSectionIdxInAll !== -1 &&
        (firstLineIdxInAll === -1 || firstSectionIdxInAll < firstLineIdxInAll);

      const collectFollowingSectionLinesInAll = (startIdx) => {
        const group = [];
        for (let j = startIdx + 1; j < allEntries.length; j += 1) {
          const next = allEntries[j];
          if (next.isHeading) {
            continue;
          }
          if (
            next.lineType === 'overhead' ||
            next.isExplicitGrandTotal ||
            next.isBareTotal ||
            candidateSet.has(j) ||
            isDefiniteSubtotalInAll(j)
          ) {
            break;
          }
          if (next.statedTotal !== null) {
            group.push(next);
          }
        }
        return group;
      };

      let chosenIdx = candidateIndices[candidateIndices.length - 1];
      const lastWhole = wholeBudgetForCandidate(chosenIdx);
      if (
        Math.abs(allEntries[chosenIdx].statedTotal - lastWhole) >= TOLERANCE - EPS &&
        candidateIndices.length > 1
      ) {
        for (let m = candidateIndices.length - 2; m >= 0; m -= 1) {
          const earlierIdx = candidateIndices[m];
          const earlierEntry = allEntries[earlierIdx];
          if (
            sectionTotalsAboveInAll &&
            !earlierEntry.isExplicitGrandTotal &&
            !earlierEntry.isBareTotal &&
            collectFollowingSectionLinesInAll(earlierIdx).length > 0
          ) {
            continue;
          }
          const earlierWhole = wholeBudgetForCandidate(earlierIdx);
          const hasLinesBefore = allEntries
            .slice(0, earlierIdx)
            .some(
              (e, idx) =>
                !e.isHeading &&
                e.statedTotal !== null &&
                !candidateSet.has(idx) &&
                !isDefiniteSubtotalInAll(idx)
            );
          if (
            hasLinesBefore &&
            Math.abs(allEntries[earlierIdx].statedTotal - earlierWhole) < TOLERANCE - EPS
          ) {
            chosenIdx = earlierIdx;
            break;
          }
        }
      }

      const chosenEntry = allEntries[chosenIdx];
      const chosenWhole = wholeBudgetForCandidate(chosenIdx);
      const above = sumLinesDirectlyAbove(chosenIdx);
      if (
        sectionTotalsAboveInAll &&
        !chosenEntry.isExplicitGrandTotal &&
        !chosenEntry.isBareTotal &&
        collectFollowingSectionLinesInAll(chosenIdx).length > 0
      ) {
        chosenEntry.markedSectionSubtotalBy3b = true;
      } else if (
        above.count > 0 &&
        Math.abs(chosenEntry.statedTotal - above.sum) + EPS <
          Math.abs(chosenEntry.statedTotal - chosenWhole)
      ) {
        chosenEntry.markedSectionSubtotalBy3b = true;
      } else {
        grandTotalIdx = chosenIdx;
      }
    }
  }

  // 3c: Fallback to explicit grand total patterns, then last bare "Total".
  if (grandTotalIdx === -1) {
    for (let i = allEntries.length - 1; i >= 0; i -= 1) {
      if (allEntries[i].isExplicitGrandTotal && !allEntries[i].markedSectionSubtotalBy3b) {
        grandTotalIdx = i;
        break;
      }
    }
  }
  if (grandTotalIdx === -1) {
    for (let i = allEntries.length - 1; i >= 0; i -= 1) {
      if (allEntries[i].isBareTotal && !allEntries[i].markedSectionSubtotalBy3b) {
        grandTotalIdx = i;
        break;
      }
    }
  }

  const grandTotalOnTop =
    grandTotalIdx !== -1 &&
    isGrandTotalLabelRow(allEntries[grandTotalIdx]) &&
    !allEntries
      .slice(0, grandTotalIdx)
      .some((e) => !e.isHeading && (e.statedTotal !== null || e.hasMathInputs)) &&
    !allEntries.slice(grandTotalIdx + 1).some((e) => isGrandTotalLabelRow(e));

  let grandTotalRow = null;
  const skippedRowsBelowGrandTotal = [];
  const entries = [];
  for (let i = 0; i < allEntries.length; i += 1) {
    const item = allEntries[i];
    if (i === grandTotalIdx) {
      grandTotalRow = {
        excelRow: item.excelRow,
        label:
          item.description ||
          item.category ||
          item.code ||
          t(strings, 'results.grandTotalLabel'),
        statedTotal: item.statedTotal,
      };
      continue;
    }
    // Fix 4: Rows below the grand total with no math inputs and not overhead are not budget lines.
    if (
      grandTotalIdx !== -1 &&
      !grandTotalOnTop &&
      i > grandTotalIdx &&
      !item.hasMathInputs &&
      item.lineType !== 'overhead'
    ) {
      skippedRowsBelowGrandTotal.push(item.excelRow);
      continue;
    }
    if (isGrandTotal3aText(item.primaryLabel)) {
      continue;
    }
    if (item.isBareTotal) {
      item.isSubtotal = true;
      item.subtotalKind = 'bare_total';
    } else if (item.markedSectionSubtotalBy3b) {
      item.isSubtotal = true;
      item.subtotalKind = 'label';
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

    // Rule 2b: Label starts with "Total" or contains "Subtotal" (after stripping numbering).
    const allowSubtotalLabel = entry.lineType !== 'overhead' || overheadEntryCount > 1;
    if (allowSubtotalLabel && isSubtotalLabelText(entry.strippedTextCells)) {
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

  // Aggregate direct & overhead totals early so Fix 7 can return before emitting findings/notices.
  const directLines = lines.filter((line) => line.lineType === 'direct');
  const overheadLines = lines.filter((line) => line.lineType === 'overhead');
  const recalcDirect = round2(directLines.reduce((sum, l) => sum + l.recalcTotal, 0));
  const statedDirect = round2(directLines.reduce((sum, l) => sum + (l.statedTotal ?? 0), 0));
  const chargedOverhead = round2(overheadLines.reduce((sum, l) => sum + l.recalcTotal, 0));
  const recalcBudget = round2(recalcDirect + chargedOverhead);

  if (lines.length === 0 || Math.abs(recalcBudget) < EPS) {
    return {
      summary: {
        currency,
        grantCeiling,
        overheadLimitPct,
        lineCount: lines.length,
        directLineCount: directLines.length,
        overheadLineCount: overheadLines.length,
        sumStatedLines: 0,
        statedGrandTotal: null,
        recalcDirect: 0,
        chargedOverhead: 0,
        allowedOverhead: null,
        recalcBudget: 0,
      },
      fixFindings: [],
      agreementFindings: [],
      findings: [],
      notices: [],
      configErrors,
      mappingError: t(strings, 'mapping.validationNoLinesRead'),
      hasResults: false,
      numberFormat: resolvedNumberFormat,
    };
  }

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
  const firstSubtotalIdx = subtotalEntries.length > 0 ? subtotalEntries[0].idx : -1;
  const firstBudgetLineIdx = entries.findIndex((e) => !e.isHeading && !e.isSubtotal);
  const sectionTotalsAboveLines =
    firstSubtotalIdx !== -1 &&
    (firstBudgetLineIdx === -1 || firstSubtotalIdx < firstBudgetLineIdx);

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
    // Totals above their lines: only rows found by their label, never by code or a bare "Total".
    if (
      sectionTotalsAboveLines &&
      (sub.subtotalKind === 'label' || sub.subtotalKind === 'section_under')
    ) {
      const statedSum = (group) => round2(group.reduce((s, l) => s + (l.statedTotal ?? 0), 0));
      const matches = (group) =>
        group.length > 0 && Math.abs(sub.statedTotal - statedSum(group)) < TOLERANCE - EPS;
      const following = [];
      for (let j = idx + 1; j < entries.length; j += 1) {
        const next = entries[j];
        if (
          next.isSubtotal ||
          next.lineType === 'overhead' ||
          (!grandTotalOnTop && grandTotalRow && next.excelRow > grandTotalRow.excelRow)
        ) {
          break;
        }
        if (!next.isHeading) {
          following.push(next);
        }
      }
      if (
        matches(sectionLines) ||
        matches(lines.filter((l) => l.lineType !== 'overhead')) ||
        (following.length === 0 && Math.abs(sub.statedTotal) < TOLERANCE)
      ) {
        continue;
      }
      if (following.length > 0) {
        sectionLines = following;
      }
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

  const allowedOverhead =
    overheadLimitPct !== null && overheadLimitPct >= 0
      ? round2(recalcDirect * (overheadLimitPct / 100))
      : null;

  // Fix 6: Notice when no grand total row was found.
  if (!grandTotalRow) {
    notices.push({
      id: 'no_grand_total',
      type: 'no_grand_total',
      message: t(strings, 'results.notices.noGrandTotal'),
    });
  }

  // Fix 4: Notice listing rows below the grand total that were excluded.
  if (skippedRowsBelowGrandTotal.length > 0) {
    notices.push({
      id: 'rows_below_grand_total',
      type: 'rows_below_grand_total',
      rows: skippedRowsBelowGrandTotal,
      message:
        skippedRowsBelowGrandTotal.length === 1
          ? t(strings, 'results.notices.rowBelowGrandTotal', {
              row: skippedRowsBelowGrandTotal[0],
            })
          : t(strings, 'results.notices.rowsBelowGrandTotal', {
              rows: skippedRowsBelowGrandTotal.join(', '),
            }),
    });
  }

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
    const descMatch =
      line.description.match(VAGUE_PATTERN)?.[0] ||
      matchArabicTerm(line.description, VAGUE_AR_PATTERN);
    const unitMatch =
      line.unit.match(VAGUE_PATTERN)?.[0] ||
      matchArabicTerm(line.unit, VAGUE_AR_PATTERN);
    const matchedTerm = descMatch || unitMatch;
    if (!matchedTerm) {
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
      matchedTerm,
      summary: t(strings, 'checks.vague.summary', {
        rowLabel,
        matched: matchedTerm,
      }),
      action: t(strings, 'checks.vague.action'),
    });
  }

  // Check 7: Costs to question (description or category).
  for (const line of lines) {
    const descMatch =
      line.description.match(COST_TO_QUESTION_PATTERN)?.[0] ||
      matchArabicTerm(line.description, COST_TO_QUESTION_AR_PATTERN);
    const catMatch =
      line.category.match(COST_TO_QUESTION_PATTERN)?.[0] ||
      matchArabicTerm(line.category, COST_TO_QUESTION_AR_PATTERN);
    const matchedTerm = descMatch || catMatch;
    if (!matchedTerm) {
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
      matchedTerm,
      summary: t(strings, 'checks.cost_to_question.summary', {
        rowLabel,
        matched: matchedTerm,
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
    mappingError: null,
    hasResults: true,
    numberFormat: resolvedNumberFormat,
  };
}
