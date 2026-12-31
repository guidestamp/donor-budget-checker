export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const TARGET_FIELDS = [
  'code',
  'category',
  'description',
  'type',
  'unit',
  'quantity',
  'months',
  'percentCharged',
  'unitCost',
  'total',
];

const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/;
const ARABIC_DIACRITIC_OR_TATWEEL_RE =
  /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/;
const ARABIC_LETTER_RE = /[\u0621-\u064A]/;
const ALEF_VARIANT_RE = /[\u0622\u0623\u0625\u0671]/;
const ARABIC_DIGITS_RE = /[\u0660-\u0669]/g;
const ARABIC_SEP_RE = /[\u060C\u066B\u066C]/;
const BIDI_MARKS_RE = /[\u200E\u200F]/g;
const ARABIC_CURRENCY_RE =
  /(^|[^\u0621-\u064A])(?:دولار(?:\s+[أإآا]مريكي)?|دينار(?:\s+[أإآا]ردني)?|ريال(?:\s+(?:قطري|سعودي))?|د\s*\.\s*[أإآا]\.?|ر\s*\.\s*ق\.?)(?=$|[^\u0621-\u064A])/g;

function isArabicLetter(ch) {
  return ARABIC_LETTER_RE.test(ch) || ch === '\u0671';
}

function normalizeArabicLetter(ch) {
  if (ALEF_VARIANT_RE.test(ch)) {
    return '\u0627';
  }
  if (ch === '\u0649') {
    return '\u064A';
  }
  return ch;
}

export function normalizeArabicDigits(value) {
  return String(value ?? '')
    .replace(BIDI_MARKS_RE, '')
    .replace(ARABIC_DIGITS_RE, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u066A/g, '%')
    .replace(/\u066B/g, '.')
    .replace(/[\u066C\u060C]/g, ',');
}

export function normalizeArabicWithPositions(value) {
  const raw = String(value ?? '');
  if (!ARABIC_SCRIPT_RE.test(raw)) {
    return {
      text: raw,
      starts: Array.from({ length: raw.length }, (_, i) => i),
      ends: Array.from({ length: raw.length }, (_, i) => i + 1),
    };
  }

  const chars = [];
  const rawStarts = [];
  const rawEnds = [];

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\u200E' || ch === '\u200F' || ARABIC_DIACRITIC_OR_TATWEEL_RE.test(ch)) {
      continue;
    }
    chars.push(normalizeArabicLetter(ch));
    rawStarts.push(i);
    rawEnds.push(i + 1);
  }

  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] === '\u0629') {
      const next = i + 1 < chars.length ? chars[i + 1] : '';
      if (!next || !isArabicLetter(next)) {
        chars[i] = '\u0647';
      }
    }
  }

  let text = '';
  const starts = [];
  const ends = [];
  for (let i = 0; i < chars.length; i += 1) {
    const prev = i > 0 ? chars[i - 1] : '';
    const isWordStart = !prev || !isArabicLetter(prev);
    if (
      isWordStart &&
      chars[i] === '\u0627' &&
      i + 1 < chars.length &&
      chars[i + 1] === '\u0644' &&
      i + 3 < chars.length &&
      isArabicLetter(chars[i + 2]) &&
      isArabicLetter(chars[i + 3])
    ) {
      i += 1;
      continue;
    }
    text += chars[i];
    starts.push(rawStarts[i]);
    ends.push(rawEnds[i]);
  }

  return { text, starts, ends };
}

export function normalizeArabicText(value) {
  return normalizeArabicWithPositions(value).text;
}

function hasAnyArabicWord(normText, words) {
  if (!ARABIC_SCRIPT_RE.test(normText)) {
    return false;
  }
  return words.some((word) =>
    new RegExp(`(?:^|[^\\u0621-\\u064A])${word}(?=$|[^\\u0621-\\u064A])`).test(normText)
  );
}

const FIELD_SYNONYMS = {
  code: [
    'code',
    'line code',
    'budget code',
    'item code',
    'ref',
    'reference',
    'line no',
    'line #',
    'no',
    'id',
    'account code',
    'gl code',
    'الرمز',
    'رقم البند',
  ],
  category: [
    'category',
    'budget category',
    'cost category',
    'section',
    'group',
    'heading',
    'budget line',
    'main category',
    'الفئة',
  ],
  description: [
    'description',
    'budget line description',
    'item',
    'item description',
    'line description',
    'activity',
    'line item',
    'details',
    'particulars',
    'narrative',
    'expense description',
    'budget item',
    'الوصف',
    'البيان',
  ],
  type: [
    'type',
    'cost type',
    'budget type',
    'direct or overhead',
    'direct/overhead',
    'direct indirect',
    'direct/indirect',
    'classification',
    'expense type',
    'category type',
    'النوع',
  ],
  unit: [
    'unit',
    'units',
    'uom',
    'unit of measure',
    'unit type',
    'measure',
    'basis',
    'الوحدة',
  ],
  quantity: [
    'quantity',
    'qty',
    '# of units',
    '# units',
    'no units',
    'unit quantity',
    'no of units',
    'number of units',
    'count',
    'amount of units',
    'volume',
    'number',
    'num',
    'qnty',
    'الكمية',
    'العدد',
    'عدد الوحدات',
  ],
  months: [
    'months',
    'month',
    'duration',
    'duration recurrence',
    'recurrence',
    'periods',
    'period',
    'no of months',
    'number of months',
    'frequency',
    'freq',
    'time',
    'mths',
    'mos',
    'الأشهر',
    'عدد الأشهر',
    'الشهور',
    'عدد الشهور',
    'المدة',
    'المدة (شهر)',
    'المدة بالأشهر',
  ],
  percentCharged: [
    '% charged',
    'percent charged',
    'pct charged',
    'percentage charged',
    'charged %',
    'charge %',
    'level of effort',
    'loe',
    'loe %',
    '% loe',
    '% of time',
    'percent of time',
    'time %',
    '% time',
    'allocation',
    '% allocation',
    'allocation %',
    'effort',
    '% effort',
    'fte %',
    'share %',
    '% share',
    'نسبة التحميل',
  ],
  unitCost: [
    'unit cost',
    'unit price',
    'unit rate',
    'cost per unit',
    'price per unit',
    'rate',
    'price',
    'cost/unit',
    'monthly cost',
    'unit amount',
    'unit value',
    'تكلفة الوحدة',
    'سعر الوحدة',
    'كلفة الوحدة',
    'التكلفة للوحدة',
    'السعر',
  ],
  total: [
    'total',
    'total cost',
    'line total',
    'total amount',
    'budget total',
    'amount',
    'cost',
    'total price',
    'subtotal',
    'sum',
    'value',
    'total usd',
    'total budget',
    'الإجمالي',
    'المجموع',
    'التكلفة الإجمالية',
    'المبلغ',
    'التكلفة الكلية',
    'الكلفة الإجمالية',
  ],
};

function normalizeHeader(value) {
  return normalizeArabicText(
    String(value ?? '')
      .replace(BIDI_MARKS_RE, '')
      .replace(/\u066A/g, '%')
  )
    .toLowerCase()
    .replace(/[_/\\\-().]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NORMALIZED_FIELD_SYNONYMS = Object.fromEntries(
  Object.entries(FIELD_SYNONYMS).map(([field, syns]) => [
    field,
    syns.map((syn) => normalizeHeader(syn)),
  ])
);

export function validateFile({ name = '', size = 0 } = {}) {
  const lower = String(name).trim().toLowerCase();
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
    return { ok: false, errorKey: 'upload.errors.unsupportedType' };
  }
  if (size > MAX_FILE_BYTES) {
    return { ok: false, errorKey: 'upload.errors.tooLarge' };
  }
  return { ok: true, errorKey: null };
}

function countUnquotedChar(line, ch) {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && c === ch) {
      count += 1;
    }
  }
  return count;
}

export function detectCsvDelimiter(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== '')
    .slice(0, 15);

  if (lines.length === 0) {
    return ',';
  }

  let totalCommas = 0;
  let totalSemicolons = 0;
  const firstSemicolons = countUnquotedChar(lines[0], ';');
  const firstCommas = countUnquotedChar(lines[0], ',');

  for (const line of lines) {
    totalCommas += countUnquotedChar(line, ',');
    totalSemicolons += countUnquotedChar(line, ';');
  }

  if (firstSemicolons >= 2 && totalSemicolons > totalCommas) {
    return ';';
  }

  if (firstSemicolons >= 2 && firstCommas <= 1) {
    return ';';
  }

  if (totalSemicolons > 0 && totalCommas === 0) {
    return ';';
  }

  return ',';
}

export function parseCsvText(rawText, delimiter = null) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '');
  if (text.trim() === '') {
    return [];
  }

  const sep = delimiter || detectCsvDelimiter(text);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (text[i + 1] === '\n') {
        i += 1;
      }
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.length > 1 || row[0] !== '' || rows.length === 0) {
    rows.push(row);
  }

  return rows;
}

function stripNumericDecorators(raw) {
  let str = String(raw).replace(BIDI_MARKS_RE, '').trim();
  let negative = false;

  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1).trim();
  }

  str = str
    .replace(/\u00A0/g, ' ')
    .replace(/[$€£¥₹₱₦]/g, '')
    .replace(/\b[A-Za-z]{3}\b/g, '')
    .replace(ARABIC_CURRENCY_RE, '$1')
    .replace(/\s+/g, '');

  return { str, negative };
}

export function parseNumber(value, numberFormat = 'auto') {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'boolean') {
    return null;
  }

  const trimmed = String(value).replace(BIDI_MARKS_RE, '').trim();
  if (trimmed === '') {
    return null;
  }

  // Handle common empty/missing markers.
  if (/^[-–—]+$/.test(trimmed) || /^(n\/?a|none|null|tbd|nil)$/i.test(trimmed)) {
    return null;
  }

  const hasArabicSep = ARABIC_SEP_RE.test(trimmed);
  const normalizedDigits = normalizeArabicDigits(trimmed);
  const { str: rawStr, negative } = stripNumericDecorators(normalizedDigits);
  let str = rawStr;
  const effectiveFormat = hasArabicSep ? 'dot-decimal' : numberFormat;

  if (str === '' || str === '-' || str === '+') {
    return null;
  }

  if (str.includes('%')) {
    return null;
  }

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (effectiveFormat === 'comma-decimal') {
    if (hasDot && hasComma && str.lastIndexOf('.') > str.lastIndexOf(',')) {
      return null;
    }
    if ((str.match(/,/g) || []).length > 1) {
      return null;
    }
    if (hasDot && !/^[+-]?\d{1,3}(\.\d{3})*(,\d+)?$/.test(str)) {
      return null;
    }
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (effectiveFormat === 'dot-decimal') {
    if (hasDot && hasComma && str.lastIndexOf(',') > str.lastIndexOf('.')) {
      return null;
    }
    if ((str.match(/\./g) || []).length > 1) {
      return null;
    }
    if (hasComma && !/^[+-]?\d{1,3}(,\d{3})*(\.\d+)?$/.test(str)) {
      return null;
    }
    str = str.replace(/,/g, '');
  } else {
    // Auto mode
    if (hasDot && hasComma) {
      if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (hasComma) {
      if (/^[+-]?\d+,\d{1,2}$/.test(str)) {
        str = str.replace(',', '.');
      } else if (/^[+-]?\d{1,3}(,\d{3})+$/.test(str)) {
        str = str.replace(/,/g, '');
      } else {
        return null;
      }
    } else if (hasDot) {
      if (/^[+-]?\d{1,3}(\.\d{3}){2,}$/.test(str)) {
        str = str.replace(/\./g, '');
      }
    }
  }

  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(str)) {
    return null;
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return negative ? -Math.abs(parsed) : parsed;
}

export function parsePercentCharged(value, numberFormat = 'auto') {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    return value > 1 ? value / 100 : value;
  }
  const rawStr = String(value).replace(BIDI_MARKS_RE, '').trim();
  if (rawStr === '' || /^[-–—]+$/.test(rawStr) || /^(n\/?a|none|null|tbd|nil)$/i.test(rawStr)) {
    return null;
  }
  const hasArabicSep = ARABIC_SEP_RE.test(rawStr);
  const str = normalizeArabicDigits(rawStr);
  const effectiveFormat = hasArabicSep ? 'dot-decimal' : numberFormat;
  if (str.endsWith('%')) {
    const inner = str.slice(0, -1).trim();
    const num = parseNumber(inner, effectiveFormat);
    return num !== null ? num / 100 : null;
  }
  const num = parseNumber(str, effectiveFormat);
  if (num === null) {
    return null;
  }
  return num > 1 ? num / 100 : num;
}

export function parseRulePercent(value) {
  if (value === null || value === undefined) {
    return { empty: true, valid: true, value: null };
  }
  const rawStr = String(value).replace(BIDI_MARKS_RE, '').trim();
  if (rawStr === '') {
    return { empty: true, valid: true, value: null };
  }
  const hasArabicSep = ARABIC_SEP_RE.test(rawStr);
  let str = normalizeArabicDigits(rawStr);
  if (str.endsWith('%')) {
    str = str.slice(0, -1).trim();
  }
  if (str === '') {
    return { empty: false, valid: false, value: null };
  }
  const num = parseNumber(str, hasArabicSep ? 'dot-decimal' : 'auto');
  if (num === null || !Number.isFinite(num) || num < 0 || num > 100) {
    return { empty: false, valid: false, value: null };
  }
  return { empty: false, valid: true, value: num };
}

export function parseRuleAmount(value) {
  if (value === null || value === undefined) {
    return { empty: true, valid: true, value: null };
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) {
      return { empty: false, valid: false, value: null };
    }
    return { empty: false, valid: true, value };
  }

  if (typeof value === 'boolean') {
    return { empty: false, valid: false, value: null };
  }

  const rawTrimmed = String(value).replace(BIDI_MARKS_RE, '').trim();
  if (rawTrimmed === '') {
    return { empty: true, valid: true, value: null };
  }
  const hasArabicSep = ARABIC_SEP_RE.test(rawTrimmed);
  const trimmed = normalizeArabicDigits(rawTrimmed);
  if (trimmed === '' || trimmed.includes('%') || trimmed.includes('(') || trimmed.includes(')') || trimmed.includes('-')) {
    return { empty: false, valid: false, value: null };
  }

  let str = trimmed
    .replace(/\u00A0/g, ' ')
    .replace(/[$€£¥₹₱₦]/g, '')
    .replace(/\b[A-Za-z]{3}\b/g, '')
    .replace(ARABIC_CURRENCY_RE, '$1')
    .replace(/\s+/g, '');

  if (str.startsWith('+')) {
    str = str.slice(1);
  }

  if (str === '' || !/^[0-9.,]+$/.test(str)) {
    return { empty: false, valid: false, value: null };
  }

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');
  let normalized = str;

  if (hasArabicSep) {
    if (hasDot && hasComma && str.lastIndexOf(',') > str.lastIndexOf('.')) {
      return { empty: false, valid: false, value: null };
    }
    if ((str.match(/\./g) || []).length > 1) {
      return { empty: false, valid: false, value: null };
    }
    if (hasComma && !/^\d{1,3}(,\d{3})*(\.\d+)?$/.test(str)) {
      return { empty: false, valid: false, value: null };
    }
    normalized = str.replace(/,/g, '');
  } else if (hasDot && hasComma) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      if (!/^\d{1,3}(\.\d{3})+,\d+$/.test(str)) {
        return { empty: false, valid: false, value: null };
      }
      normalized = str.replace(/\./g, '').replace(',', '.');
    } else {
      if (!/^\d{1,3}(,\d{3})+\.\d+$/.test(str)) {
        return { empty: false, valid: false, value: null };
      }
      normalized = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    if (/^[1-9]\d{0,2}(,\d{3})+$/.test(str)) {
      normalized = str.replace(/,/g, '');
    } else if (/^\d+,\d{1,2}$/.test(str)) {
      normalized = str.replace(',', '.');
    } else {
      return { empty: false, valid: false, value: null };
    }
  } else if (hasDot) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(str)) {
      normalized = str.replace(/\./g, '');
    } else if (/^\d+\.\d+$/.test(str)) {
      normalized = str;
    } else {
      return { empty: false, valid: false, value: null };
    }
  } else if (!/^\d+$/.test(str)) {
    return { empty: false, valid: false, value: null };
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) {
    return { empty: false, valid: false, value: null };
  }
  return { empty: false, valid: true, value: num };
}

export function detectNumberFormat(
  matrix = [],
  headerRowIndex = 0,
  mapping = {},
  { csvDelimiter = null } = {}
) {
  const numericFields = ['quantity', 'months', 'percentCharged', 'unitCost', 'total'];
  let dotEvidence = 0;
  let commaEvidence = 0;
  let ambiguousDotThree = 0;
  let ambiguousCommaThree = 0;
  let firstConflict = null;
  let firstAmbiguousDot = null;
  let firstAmbiguousComma = null;

  for (let i = headerRowIndex + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!Array.isArray(row)) {
      continue;
    }

    for (const field of numericFields) {
      const col = mapping[field];
      if (col === null || col === undefined || col < 0 || col >= row.length) {
        continue;
      }
      const raw = row[col];
      if (typeof raw !== 'string') {
        continue;
      }
      const rawTrimmed = raw.replace(BIDI_MARKS_RE, '').trim();
      if (rawTrimmed === '' || /^[-–—]+$/.test(rawTrimmed) || /^(n\/?a|none|null|tbd|nil)$/i.test(rawTrimmed)) {
        continue;
      }
      const hasArabicSep = ARABIC_SEP_RE.test(rawTrimmed);
      let trimmed = normalizeArabicDigits(rawTrimmed);
      if (field === 'percentCharged' && trimmed.endsWith('%')) {
        trimmed = trimmed.slice(0, -1).trim();
      }
      const { str } = stripNumericDecorators(trimmed);
      if (!/^[+-]?[\d.,]+$/.test(str)) {
        continue;
      }

      if (hasArabicSep) {
        const hasDotSep = str.includes('.');
        const hasCommaSep = str.includes(',');
        const validDotDecimal =
          !(hasDotSep && hasCommaSep && str.lastIndexOf(',') > str.lastIndexOf('.')) &&
          (str.match(/\./g) || []).length <= 1 &&
          (!hasCommaSep || /^[+-]?\d{1,3}(,\d{3})*(\.\d+)?$/.test(str));
        if (validDotDecimal) {
          dotEvidence += 1;
        }
        continue;
      }

      const hasDot = str.includes('.');
      const hasComma = str.includes(',');

      if (hasDot && hasComma) {
        if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
          commaEvidence += 1;
          if (!firstConflict) firstConflict = trimmed;
        } else {
          dotEvidence += 1;
          if (!firstConflict) firstConflict = trimmed;
        }
      } else if (hasComma) {
        const commaParts = str.split(',');
        if (commaParts.length > 2) {
          dotEvidence += 1;
        } else {
          const decPart = commaParts[1];
          const intPart = commaParts[0].replace(/^[+-]/, '');
          if (decPart.length !== 3 || intPart === '0' || intPart.length > 3) {
            commaEvidence += 1;
          } else {
            ambiguousCommaThree += 1;
            if (!firstAmbiguousComma) firstAmbiguousComma = trimmed;
          }
        }
      } else if (hasDot) {
        const dotParts = str.split('.');
        if (dotParts.length > 2) {
          commaEvidence += 1;
        } else {
          const decPart = dotParts[1];
          const intPart = dotParts[0].replace(/^[+-]/, '');
          if (decPart.length !== 3 || intPart === '0' || intPart.length > 3) {
            dotEvidence += 1;
          } else {
            ambiguousDotThree += 1;
            if (!firstAmbiguousDot) firstAmbiguousDot = trimmed;
          }
        }
      }
    }
  }

  if (dotEvidence > 0 && commaEvidence === 0) {
    return { format: 'dot-decimal', ambiguous: false, example: null };
  }
  if (commaEvidence > 0 && dotEvidence === 0) {
    return { format: 'comma-decimal', ambiguous: false, example: null };
  }
  if (dotEvidence > 0 && commaEvidence > 0) {
    return { format: 'dot-decimal', ambiguous: true, example: firstConflict };
  }

  if (ambiguousDotThree > 0) {
    return {
      format: csvDelimiter === ';' ? 'comma-decimal' : 'dot-decimal',
      ambiguous: true,
      example: firstAmbiguousDot,
    };
  }
  if (ambiguousCommaThree > 0 && csvDelimiter === ';') {
    return {
      format: 'comma-decimal',
      ambiguous: true,
      example: firstAmbiguousComma,
    };
  }

  return {
    format: csvDelimiter === ';' ? 'comma-decimal' : 'dot-decimal',
    ambiguous: false,
    example: null,
  };
}

export function worksheetToMatrix(ws, XLSX) {
  if (!ws || !XLSX?.utils?.sheet_to_json) {
    return [];
  }

  let options = {
    header: 1,
    defval: '',
    raw: true,
    blankrows: true,
  };

  if (ws['!ref'] && XLSX.utils.decode_range) {
    const decoded = XLSX.utils.decode_range(ws['!ref']);
    options = {
      ...options,
      range: {
        s: { r: 0, c: 0 },
        e: { r: decoded.e.r, c: decoded.e.c },
      },
    };
  }

  const rawMatrix = XLSX.utils.sheet_to_json(ws, options);

  if (!Array.isArray(rawMatrix) || rawMatrix.length === 0) {
    return [];
  }

  const maxCols = rawMatrix.reduce(
    (max, r) => (Array.isArray(r) ? Math.max(max, r.length) : max),
    0
  );

  const matrix = rawMatrix.map((row) => {
    const arr = Array.isArray(row) ? row.slice() : [];
    while (arr.length < maxCols) {
      arr.push('');
    }
    return arr;
  });

  const merges = Array.isArray(ws['!merges']) ? ws['!merges'] : [];
  for (const merge of merges) {
    if (!merge || !merge.s || !merge.e) {
      continue;
    }
    const { r: sr, c: sc } = merge.s;
    const { r: er, c: ec } = merge.e;
    if (
      typeof sr !== 'number' ||
      typeof sc !== 'number' ||
      typeof er !== 'number' ||
      typeof ec !== 'number' ||
      sr < 0 ||
      sc < 0 ||
      sr >= matrix.length ||
      sc >= (matrix[sr]?.length ?? 0)
    ) {
      continue;
    }

    // Only fill down vertical merges when the top-left cell holds a non-numeric text label
    // (such as a merged Category or Type column). Never propagate numbers vertically or
    // duplicate horizontal merges across adjacent columns.
    if (sc === ec && er > sr) {
      const topValue = matrix[sr][sc];
      const textValue = typeof topValue === 'string' ? topValue.trim() : '';
      const isNonNumericLabel =
        textValue !== '' && parseNumber(textValue) === null;

      if (isNonNumericLabel) {
        const lastRow = Math.min(er, matrix.length - 1);
        for (let r = sr + 1; r <= lastRow; r += 1) {
          if (sc < matrix[r].length) {
            const existing = matrix[r][sc];
            if (existing === '' || existing === null || existing === undefined) {
              matrix[r][sc] = topValue;
            }
          }
        }
      }
    }
  }

  return matrix;
}

const NUMERIC_TARGET_FIELDS = new Set([
  'quantity',
  'months',
  'percentCharged',
  'unitCost',
  'total',
]);

function analyzeColumnCells(matrix, headerRowIndex, colCount) {
  const stats = Array.from({ length: colCount }, () => ({
    textCount: 0,
    numberCount: 0,
    mostlyText: false,
  }));

  if (!Array.isArray(matrix) || headerRowIndex + 1 >= matrix.length) {
    return stats;
  }

  const endRow = Math.min(matrix.length, headerRowIndex + 101);
  for (let r = headerRowIndex + 1; r < endRow; r += 1) {
    const row = matrix[r];
    if (!Array.isArray(row)) {
      continue;
    }
    for (let col = 0; col < colCount; col += 1) {
      const raw = col < row.length ? row[col] : '';
      if (raw === null || raw === undefined || typeof raw === 'boolean') {
        continue;
      }
      if (typeof raw === 'number') {
        if (Number.isFinite(raw)) {
          stats[col].numberCount += 1;
        }
        continue;
      }
      const trimmed = String(raw).replace(BIDI_MARKS_RE, '').trim();
      if (
        trimmed === '' ||
        /^[-–—]+$/.test(trimmed) ||
        /^(n\/?a|none|null|tbd|nil)$/i.test(trimmed)
      ) {
        continue;
      }

      const normalizedDigits = normalizeArabicDigits(trimmed);
      const isPctLiteral = /^[+-]?\s*\d[\d.,\s]*%\s*$/.test(normalizedDigits);
      const isNumberCell = isPctLiteral
        ? parsePercentCharged(trimmed, 'auto') !== null ||
          parsePercentCharged(trimmed, 'comma-decimal') !== null
        : !/[a-z]/.test(trimmed) &&
          (parseNumber(trimmed, 'auto') !== null ||
            parseNumber(trimmed, 'dot-decimal') !== null ||
            parseNumber(trimmed, 'comma-decimal') !== null);

      if (isNumberCell) {
        stats[col].numberCount += 1;
      } else {
        stats[col].textCount += 1;
      }
    }
  }

  for (const s of stats) {
    s.mostlyText = s.textCount > s.numberCount;
  }
  return stats;
}

function synonymScore(headerText, field) {
  const norm = normalizeHeader(headerText);
  if (!norm) {
    return 0;
  }

  const looksLikePercentField =
    /%|percent|pct|loe|effort|allocation|charged/.test(norm) ||
    hasAnyArabicWord(norm, ['نسبه', 'تحميل']);

  // Disambiguate overlapping terms cleanly.
  if (
    field === 'unit' &&
    (/\b(costs?|prices?|rates?|amounts?|values?)\b/.test(norm) ||
      /(?:^|\s)#|\b(qty|quantity|qnty|number|num|no|count)\b/.test(norm) ||
      hasAnyArabicWord(norm, ['تكلفه', 'كلفه', 'سعر', 'قيمه', 'مبلغ', 'كميه', 'عدد']))
  ) {
    return 0;
  }
  if (
    field === 'total' &&
    (/\b(unit|per unit)\b/.test(norm) || hasAnyArabicWord(norm, ['وحده', 'للوحده']))
  ) {
    return 0;
  }
  if (
    field === 'category' &&
    (/\btype\b/.test(norm) ||
      /\b(description|desc|item|details|narrative|particulars)\b/.test(norm) ||
      hasAnyArabicWord(norm, ['نوع', 'وصف', 'بيان']))
  ) {
    return 0;
  }
  if (
    field === 'description' &&
    (/\b(code|ref|id)\b/.test(norm) || hasAnyArabicWord(norm, ['رمز', 'رقم'])) &&
    !/\bdesc/.test(norm) &&
    !hasAnyArabicWord(norm, ['وصف', 'بيان'])
  ) {
    return 0;
  }
  if (
    field === 'quantity' &&
    hasAnyArabicWord(norm, ['اشهر', 'شهور', 'شهر', 'مده', 'بالاشهر', 'بالشهور'])
  ) {
    return 0;
  }
  if (field === 'months' && looksLikePercentField) {
    return 0;
  }
  if (field === 'quantity' && looksLikePercentField) {
    return 0;
  }
  if (field === 'unitCost' && looksLikePercentField) {
    return 0;
  }

  const synonyms = NORMALIZED_FIELD_SYNONYMS[field] || [];
  let best = 0;

  for (const syn of synonyms) {
    if (norm === syn) {
      return 100;
    }
    if (syn.length >= 4 && norm.includes(syn)) {
      best = Math.max(best, 72 - Math.min(20, Math.abs(norm.length - syn.length)));
    } else if (norm.length >= 4 && syn.includes(norm)) {
      best = Math.max(best, 55);
    }
  }

  if (
    field === 'unitCost' &&
    best === 0 &&
    hasAnyArabicWord(norm, ['سعر']) &&
    !hasAnyArabicWord(norm, ['اجمالي', 'اجماليه', 'كلي', 'كليه', 'مجموع'])
  ) {
    best = Math.max(best, 72 - Math.min(20, Math.abs(norm.length - 3)));
  }

  return best;
}

export function guessColumnMapping(headerRow = [], { matrix = null, headerRowIndex = 0 } = {}) {
  const mapping = {};
  for (const field of TARGET_FIELDS) {
    mapping[field] = null;
  }

  const colCount = Math.max(
    headerRow.length,
    Array.isArray(matrix)
      ? matrix.reduce((max, r) => (Array.isArray(r) ? Math.max(max, r.length) : max), 0)
      : 0
  );
  const colStats =
    Array.isArray(matrix) && matrix.length > headerRowIndex + 1
      ? analyzeColumnCells(matrix, headerRowIndex, colCount)
      : null;

  const candidates = [];
  for (let col = 0; col < headerRow.length; col += 1) {
    const rawHeader = headerRow[col];
    if (rawHeader === null || rawHeader === undefined || String(rawHeader).trim() === '') {
      continue;
    }
    for (const field of TARGET_FIELDS) {
      if (colStats && colStats[col]?.mostlyText && NUMERIC_TARGET_FIELDS.has(field)) {
        continue;
      }
      const score = synonymScore(rawHeader, field);
      if (score >= 55) {
        candidates.push({ field, col, score });
      }
    }
  }

  // Prefer higher scores, breaking ties by preferring exact target field order.
  candidates.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return TARGET_FIELDS.indexOf(a.field) - TARGET_FIELDS.indexOf(b.field);
  });

  const usedFields = new Set();
  const usedCols = new Set();

  for (const candidate of candidates) {
    if (usedFields.has(candidate.field) || usedCols.has(candidate.col)) {
      continue;
    }
    mapping[candidate.field] = candidate.col;
    usedFields.add(candidate.field);
    usedCols.add(candidate.col);
  }

  if (mapping.description === null && colStats) {
    for (let col = 0; col < colCount; col += 1) {
      if (!usedCols.has(col) && colStats[col].mostlyText) {
        mapping.description = col;
        usedCols.add(col);
        break;
      }
    }
  }

  return mapping;
}

function scoreHeaderCandidate(row, matrix = null, rowIndex = 0) {
  if (!Array.isArray(row)) {
    return -1;
  }
  const mapping = guessColumnMapping(row, { matrix, headerRowIndex: rowIndex });
  let matchedCount = 0;
  let score = 0;
  for (const field of TARGET_FIELDS) {
    if (mapping[field] !== null) {
      const synScore = synonymScore(row[mapping[field]], field);
      if (synScore > 0) {
        matchedCount += 1;
        score += synScore;
      }
    }
  }

  // Penalize rows that look like numeric data rather than headers.
  let numericCells = 0;
  let nonEmptyCells = 0;
  for (const cell of row) {
    if (cell !== null && cell !== undefined && String(cell).trim() !== '') {
      nonEmptyCells += 1;
      if (parseNumber(cell) !== null) {
        numericCells += 1;
      }
    }
  }
  if (nonEmptyCells === 0) {
    return -1;
  }

  const penalty = numericCells * 30;
  return matchedCount * 100 + score - penalty;
}

export function detectHeaderRow(matrix = []) {
  const limit = Math.min(30, matrix.length);
  let bestIndex = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < limit; i += 1) {
    const score = scoreHeaderCandidate(matrix[i], matrix, i);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

export function parseSpreadsheetInput({ name = '', arrayBuffer = null, text = null } = {}, XLSX) {
  const lower = String(name).trim().toLowerCase();

  if (lower.endsWith('.csv') || (text !== null && !arrayBuffer)) {
    const csvContent =
      text !== null
        ? text
        : arrayBuffer
          ? new TextDecoder('utf-8').decode(arrayBuffer)
          : '';
    const csvDelimiter = detectCsvDelimiter(csvContent);
    const matrix = parseCsvText(csvContent, csvDelimiter);
    return {
      sheets: [{ name: 'Budget', matrix, csvDelimiter }],
      defaultSheetIndex: 0,
    };
  }

  if (!XLSX?.read) {
    throw new Error('Spreadsheet library is not available.');
  }

  const data = arrayBuffer instanceof ArrayBuffer ? new Uint8Array(arrayBuffer) : arrayBuffer;
  const workbook = XLSX.read(data, { type: 'array', cellFormula: false, raw: true });
  const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];

  const sheets = sheetNames.map((sheetName) => ({
    name: sheetName,
    matrix: worksheetToMatrix(workbook.Sheets[sheetName], XLSX),
    csvDelimiter: null,
  }));

  if (sheets.length === 0) {
    return { sheets: [], defaultSheetIndex: 0 };
  }

  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < sheets.length; i += 1) {
    const matrix = sheets[i].matrix;
    if (!matrix || matrix.length === 0) {
      continue;
    }
    const hdrIdx = detectHeaderRow(matrix);
    const score = scoreHeaderCandidate(matrix[hdrIdx], matrix, hdrIdx);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return { sheets, defaultSheetIndex: bestIdx };
}

export function columnIndexToLetter(index) {
  let num = index + 1;
  let letters = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters || 'A';
}
