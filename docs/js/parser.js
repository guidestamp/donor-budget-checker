export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const TARGET_FIELDS = [
  'code',
  'category',
  'description',
  'type',
  'unit',
  'quantity',
  'months',
  'unitCost',
  'total',
];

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
  ],
  description: [
    'description',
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
  ],
  unit: [
    'unit',
    'units',
    'uom',
    'unit of measure',
    'unit type',
    'measure',
    'basis',
  ],
  quantity: [
    'quantity',
    'qty',
    'no of units',
    'number of units',
    'count',
    'amount of units',
    'volume',
    'number',
    'num',
    'qnty',
  ],
  months: [
    'months',
    'month',
    'duration',
    'periods',
    'period',
    'no of months',
    'number of months',
    'frequency',
    'freq',
    'time',
    'mths',
    'mos',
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
  ],
};

function normalizeHeader(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[_/\\\-().]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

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

export function parseCsvText(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '');
  if (text.trim() === '') {
    return [];
  }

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
    } else if (ch === ',') {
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

export function parseNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'boolean') {
    return null;
  }

  let str = String(value).trim();
  if (str === '') {
    return null;
  }

  // Handle common empty/missing markers.
  if (/^[-–—]+$/.test(str) || /^(n\/?a|none|null|tbd|nil)$/i.test(str)) {
    return null;
  }

  // Accounting parentheses e.g. "(500)" -> -500.
  let negative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1).trim();
  }

  // Strip currency symbols and 3-letter currency codes (e.g. USD, EUR, QAR, GBP).
  str = str
    .replace(/\u00A0/g, ' ')
    .replace(/[$€£¥₹₱₦]/g, '')
    .replace(/\b[A-Za-z]{3}\b/g, '')
    .replace(/[\s,]+/g, '');

  // Ignore trailing percent sign only if someone puts it in a numeric cell? No, strip nothing else.
  if (str === '' || str === '-' || str === '+') {
    return null;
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

export function worksheetToMatrix(ws, XLSX) {
  if (!ws || !XLSX?.utils?.sheet_to_json) {
    return [];
  }

  const rawMatrix = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: true,
  });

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

function synonymScore(headerText, field) {
  const norm = normalizeHeader(headerText);
  if (!norm) {
    return 0;
  }

  // Disambiguate "unit cost" / "total cost" before plain "unit" / "cost".
  if (field === 'unit' && /\b(cost|price|rate|amount|value)\b/.test(norm)) {
    return 0;
  }
  if (field === 'total' && /\b(unit|per unit)\b/.test(norm)) {
    return 0;
  }
  if (field === 'category' && /\btype\b/.test(norm)) {
    return 0;
  }
  if (field === 'description' && /\b(code|ref|id)\b/.test(norm) && !/\bdesc/.test(norm)) {
    return 0;
  }

  const synonyms = FIELD_SYNONYMS[field] || [];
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

  return best;
}

export function guessColumnMapping(headerRow = []) {
  const mapping = {};
  for (const field of TARGET_FIELDS) {
    mapping[field] = null;
  }

  const candidates = [];
  for (let col = 0; col < headerRow.length; col += 1) {
    const rawHeader = headerRow[col];
    if (rawHeader === null || rawHeader === undefined || String(rawHeader).trim() === '') {
      continue;
    }
    for (const field of TARGET_FIELDS) {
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

  return mapping;
}

function scoreHeaderCandidate(row) {
  if (!Array.isArray(row)) {
    return -1;
  }
  const mapping = guessColumnMapping(row);
  let matchedCount = 0;
  let score = 0;
  for (const field of TARGET_FIELDS) {
    if (mapping[field] !== null) {
      matchedCount += 1;
      score += synonymScore(row[mapping[field]], field);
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
  const limit = Math.min(20, matrix.length);
  let bestIndex = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < limit; i += 1) {
    const score = scoreHeaderCandidate(matrix[i]);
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
    const matrix = parseCsvText(csvContent);
    return {
      sheets: [{ name: 'Budget', matrix }],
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
    const score = scoreHeaderCandidate(matrix[hdrIdx]);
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
