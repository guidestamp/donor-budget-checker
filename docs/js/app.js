import { formatAmount, runBudgetChecks } from './checker.js';
import {
  buildBlankTemplateWorkbook,
  buildFindingsWorkbook,
  downloadWorkbook,
} from './exporter.js';
import { ar } from './i18n/ar.js';
import { en, STARTER_PACK_URL, t } from './i18n/en.js';
import {
  columnIndexToLetter,
  detectHeaderRow,
  detectNumberFormat,
  guessColumnMapping,
  parseNumber,
  parseRuleAmount,
  parseRulePercent,
  parseSpreadsheetInput,
  TARGET_FIELDS,
  validateFile,
} from './parser.js';
import { SAMPLE_CONFIG, SAMPLE_CSV, SAMPLE_FILENAME } from './sampleData.js';

const LOCALES = { en, ar };
const LANG_STORAGE_KEY = 'donor-budget-checker.lang';

function readSavedLang() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved && Object.hasOwn(LOCALES, saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

function saveLang(lang) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors (e.g., restricted or private browsing contexts).
  }
}

let currentLang = readSavedLang();
let strings = LOCALES[currentLang];

const state = {
  filename: '',
  isSample: false,
  sheets: [],
  activeSheetIndex: 0,
  headerRowIndex: 0,
  mapping: {},
  numberFormat: 'dot-decimal',
  numberFormatAmbiguous: false,
  lastResult: null,
  uploadErrorKey: null,
  mappingErrorKey: null,
  rulesErrorKeys: [],
};

const el = {
  langButtons: Array.from(document.querySelectorAll('.lang-btn')),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('file-input'),
  sampleBtn: document.getElementById('sample-btn'),
  templateBtn: document.getElementById('template-btn'),
  uploadError: document.getElementById('upload-error'),
  fileStatus: document.getElementById('file-status'),
  fileStatusName: document.getElementById('file-status-name'),
  fileStatusMeta: document.getElementById('file-status-meta'),
  sampleNote: document.getElementById('sample-note'),

  stepMapping: document.getElementById('step-mapping'),
  sheetField: document.getElementById('sheet-field'),
  sheetSelect: document.getElementById('sheet-select'),
  headerRowSelect: document.getElementById('header-row-select'),
  mappingGrid: document.getElementById('mapping-grid'),
  numberFormatBox: document.getElementById('number-format-box'),
  numberFormatMessage: document.getElementById('number-format-message'),
  numberFormatSelect: document.getElementById('number-format-select'),
  mappingError: document.getElementById('mapping-error'),

  stepRules: document.getElementById('step-rules'),
  rulesForm: document.getElementById('rules-form'),
  currencyInput: document.getElementById('currency-input'),
  ceilingInput: document.getElementById('ceiling-input'),
  overheadInput: document.getElementById('overhead-input'),
  rulesError: document.getElementById('rules-error'),

  stepResults: document.getElementById('step-results'),
  resultsCountLabel: document.getElementById('results-count-label'),
  snapDirect: document.getElementById('snap-direct'),
  snapOverhead: document.getElementById('snap-overhead'),
  snapOverheadCap: document.getElementById('snap-overhead-cap'),
  snapTotal: document.getElementById('snap-total'),
  snapCeiling: document.getElementById('snap-ceiling'),
  toleranceNote: document.getElementById('tolerance-note'),
  resultsNotices: document.getElementById('results-notices'),
  zeroBanner: document.getElementById('zero-findings-banner'),
  fixCount: document.getElementById('fix-count'),
  fixList: document.getElementById('fix-list'),
  fixEmpty: document.getElementById('fix-empty'),
  agreementCount: document.getElementById('agreement-count'),
  agreementList: document.getElementById('agreement-list'),
  agreementEmpty: document.getElementById('agreement-empty'),
  downloadBtn: document.getElementById('download-findings-btn'),
  starterPackLink: document.getElementById('starter-pack-link'),
};

function hydrateText() {
  document.documentElement.lang = strings.lang;
  document.documentElement.dir = strings.dir;
  document.title = strings.app.name;

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', strings.app.metaDescription);
  }

  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.getAttribute('data-i18n');
    node.textContent = t(strings, key);
  }

  el.fileInput.setAttribute('aria-label', strings.upload.dropTitle);
  el.currencyInput.placeholder = strings.rules.currencyPlaceholder;
  el.ceilingInput.placeholder = strings.rules.ceilingPlaceholder;
  el.overheadInput.placeholder = strings.rules.overheadLimitPlaceholder;
  el.starterPackLink.href = STARTER_PACK_URL;

  for (const btn of el.langButtons) {
    const active = btn.dataset.lang === currentLang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  const prevNumberFormat = state.numberFormat;
  el.numberFormatSelect.replaceChildren();
  const promptOpt = document.createElement('option');
  promptOpt.value = '';
  promptOpt.textContent = strings.mapping.numberFormatPromptOption;
  const dotOpt = document.createElement('option');
  dotOpt.value = 'dot-decimal';
  dotOpt.textContent = strings.mapping.numberFormatDot;
  const commaOpt = document.createElement('option');
  commaOpt.value = 'comma-decimal';
  commaOpt.textContent = strings.mapping.numberFormatComma;
  el.numberFormatSelect.append(promptOpt, dotOpt, commaOpt);
  el.numberFormatSelect.value = prevNumberFormat || '';
}

function getActiveSheet() {
  return state.sheets[state.activeSheetIndex] || null;
}

function getActiveMatrix() {
  return getActiveSheet()?.matrix || [];
}

function getActiveCsvDelimiter() {
  return getActiveSheet()?.csvDelimiter ?? null;
}

function clearResults() {
  state.lastResult = null;
  el.stepResults.hidden = true;
}

function showUploadError(key) {
  state.uploadErrorKey = key;
  el.uploadError.textContent = t(strings, key);
  el.uploadError.hidden = false;
}

function clearUploadError() {
  state.uploadErrorKey = null;
  el.uploadError.textContent = '';
  el.uploadError.hidden = true;
}

function showMappingError(key) {
  state.mappingErrorKey = key;
  el.mappingError.textContent = t(strings, key);
  el.mappingError.hidden = false;
}

function clearMappingError() {
  state.mappingErrorKey = null;
  el.mappingError.textContent = '';
  el.mappingError.hidden = true;
}

function showRulesError(keys) {
  const list = Array.isArray(keys) ? keys : [keys];
  state.rulesErrorKeys = list;
  el.rulesError.textContent = list.map((key) => t(strings, key)).join(' ');
  el.rulesError.hidden = false;
}

function clearRulesError() {
  state.rulesErrorKeys = [];
  el.rulesError.textContent = '';
  el.rulesError.hidden = true;
}

function rowPreviewText(row) {
  if (!Array.isArray(row)) {
    return '';
  }
  const parts = row
    .map((cell) => String(cell ?? '').trim())
    .filter(Boolean)
    .slice(0, 4);
  const joined = parts.join(' · ');
  return joined.length > 48 ? `${joined.slice(0, 45)}...` : joined || strings.mapping.untitledColumn;
}

function renderSheetSelector() {
  if (state.sheets.length <= 1) {
    el.sheetField.hidden = true;
    return;
  }
  el.sheetSelect.replaceChildren();
  state.sheets.forEach((sheet, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = sheet.name;
    opt.selected = idx === state.activeSheetIndex;
    el.sheetSelect.appendChild(opt);
  });
  el.sheetField.hidden = false;
}

function renderHeaderRowSelector() {
  const matrix = getActiveMatrix();
  const limit = Math.min(30, matrix.length);
  el.headerRowSelect.replaceChildren();

  for (let i = 0; i < limit; i += 1) {
    const row = matrix[i];
    const hasContent = Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '');
    if (!hasContent && i !== state.headerRowIndex) {
      continue;
    }
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = t(strings, 'mapping.headerRowOption', {
      row: i + 1,
      preview: rowPreviewText(row),
    });
    opt.selected = i === state.headerRowIndex;
    el.headerRowSelect.appendChild(opt);
  }
}

function updateNumberFormatPrompt({ preserveSelection = false } = {}) {
  const info = detectNumberFormat(getActiveMatrix(), state.headerRowIndex, state.mapping, {
    csvDelimiter: getActiveCsvDelimiter(),
  });

  state.numberFormatAmbiguous = info.ambiguous;

  if (info.ambiguous && info.example) {
    const dotVal = parseNumber(info.example, 'dot-decimal');
    const commaVal = parseNumber(info.example, 'comma-decimal');
    el.numberFormatMessage.textContent = t(strings, 'mapping.numberFormatUnclear', {
      example: info.example,
      dotVal: dotVal !== null ? formatAmount(dotVal) : info.example,
      commaVal: commaVal !== null ? formatAmount(commaVal) : info.example,
    });
    if (!preserveSelection) {
      state.numberFormat = '';
      el.numberFormatSelect.value = '';
    } else {
      el.numberFormatSelect.value = state.numberFormat || '';
    }
    el.numberFormatBox.hidden = false;
  } else {
    state.numberFormat = info.format;
    el.numberFormatSelect.value = info.format;
    el.numberFormatBox.hidden = true;
  }
}

function renderMappingControls() {
  const matrix = getActiveMatrix();
  const headerRow = matrix[state.headerRowIndex] || [];
  const maxCols = Math.max(
    headerRow.length,
    matrix.reduce((max, r) => (Array.isArray(r) ? Math.max(max, r.length) : max), 0)
  );

  el.mappingGrid.replaceChildren();

  for (const field of TARGET_FIELDS) {
    const wrapper = document.createElement('div');
    wrapper.className = 'field';

    const label = document.createElement('label');
    const selectId = `map-${field}`;
    label.setAttribute('for', selectId);
    label.textContent = strings.mapping.fields[field];

    const select = document.createElement('select');
    select.id = selectId;
    select.dataset.field = field;

    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = strings.mapping.notMatched;
    select.appendChild(noneOpt);

    for (let col = 0; col < maxCols; col += 1) {
      const rawLabel = String(headerRow[col] ?? '').trim();
      const opt = document.createElement('option');
      opt.value = String(col);
      opt.textContent = t(strings, 'mapping.columnOption', {
        col: columnIndexToLetter(col),
        label: rawLabel || strings.mapping.untitledColumn,
      });
      if (state.mapping[field] === col) {
        opt.selected = true;
      }
      select.appendChild(opt);
    }

    select.addEventListener('change', () => {
      state.mapping[field] = select.value === '' ? null : Number(select.value);
      clearMappingError();
      clearResults();
      updateNumberFormatPrompt();
    });

    wrapper.appendChild(label);
    wrapper.appendChild(select);

    if (strings.mapping.hints?.[field]) {
      const hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.textContent = strings.mapping.hints[field];
      wrapper.appendChild(hint);
    }

    el.mappingGrid.appendChild(wrapper);
  }
}

function updateFileStatus() {
  const matrix = getActiveMatrix();
  const nonEmptyRows = matrix.filter(
    (r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== '')
  ).length;

  el.fileStatusName.textContent = t(strings, 'upload.loadedFile', { name: state.filename });
  el.fileStatusMeta.textContent = t(strings, 'upload.loadedRows', { count: nonEmptyRows });
  el.sampleNote.hidden = !state.isSample;
  el.fileStatus.hidden = false;
}

function renderFindingCard(finding, currency) {
  const li = document.createElement('li');
  li.className = `finding-card ${finding.group === 'fix' ? 'is-fix' : 'is-agreement'}`;

  const top = document.createElement('div');
  top.className = 'finding-card-top';

  const meta = document.createElement('div');
  meta.className = 'finding-meta';

  const rowTag = document.createElement('span');
  rowTag.className = 'finding-row-tag';
  rowTag.textContent = finding.rowBadge || finding.rowLabel;

  const checkLabel = document.createElement('span');
  checkLabel.className = 'finding-check-label';
  checkLabel.textContent = finding.title;

  meta.appendChild(rowTag);
  meta.appendChild(checkLabel);

  const amount = document.createElement('span');
  amount.className = 'finding-amount';
  amount.textContent = formatAmount(finding.amount, currency);

  top.appendChild(meta);
  top.appendChild(amount);

  const summary = document.createElement('p');
  summary.className = 'finding-summary';
  summary.textContent = finding.summary;

  const action = document.createElement('p');
  action.className = 'finding-action';

  const actionLabel = document.createElement('span');
  actionLabel.className = 'finding-action-label';
  actionLabel.textContent = `${strings.results.cardLabels.whatToDo}: `;

  const actionText = document.createTextNode(finding.action);
  action.appendChild(actionLabel);
  action.appendChild(actionText);

  li.appendChild(top);
  li.appendChild(summary);
  li.appendChild(action);
  return li;
}

function renderResults(result) {
  const { summary, fixFindings, agreementFindings, findings, notices = [] } = result;
  const currency = summary.currency;

  if (findings.length === 0) {
    el.resultsCountLabel.textContent = strings.results.countTotalZero;
  } else if (findings.length === 1) {
    el.resultsCountLabel.textContent = strings.results.countTotalOne;
  } else {
    el.resultsCountLabel.textContent = t(strings, 'results.countTotal', {
      count: findings.length,
    });
  }

  el.snapDirect.textContent = formatAmount(summary.recalcDirect, currency);
  el.snapOverhead.textContent = formatAmount(summary.chargedOverhead, currency);
  el.snapTotal.textContent = formatAmount(summary.recalcBudget, currency);
  el.snapCeiling.textContent =
    summary.grantCeiling !== null
      ? formatAmount(summary.grantCeiling, currency)
      : strings.results.snapshot.notSet;

  if (summary.allowedOverhead !== null) {
    el.snapOverheadCap.textContent = t(strings, 'results.snapshot.allowedOverheadNote', {
      amount: formatAmount(summary.allowedOverhead, currency),
    });
    el.snapOverheadCap.hidden = false;
  } else {
    el.snapOverheadCap.hidden = true;
  }

  el.toleranceNote.textContent = t(strings, 'results.toleranceNote', {
    currency: currency || (strings.lang === 'ar' ? 'وحدة' : 'unit'),
  });

  if (notices.length > 0) {
    el.resultsNotices.replaceChildren(
      ...notices.map((notice) => {
        const p = document.createElement('p');
        p.className = 'notice-banner';
        p.textContent = notice.message;
        return p;
      })
    );
    el.resultsNotices.hidden = false;
  } else {
    el.resultsNotices.replaceChildren();
    el.resultsNotices.hidden = true;
  }

  el.zeroBanner.hidden = findings.length !== 0;

  el.fixCount.textContent = String(fixFindings.length);
  el.fixList.replaceChildren(
    ...fixFindings.map((item) => renderFindingCard(item, currency))
  );
  el.fixEmpty.hidden = fixFindings.length > 0;

  el.agreementCount.textContent = String(agreementFindings.length);
  el.agreementList.replaceChildren(
    ...agreementFindings.map((item) => renderFindingCard(item, currency))
  );
  el.agreementEmpty.hidden = agreementFindings.length > 0;

  el.stepResults.hidden = false;
}

function executeChecks({ scrollToResults = true } = {}) {
  const hasTotal = state.mapping.total !== null && state.mapping.total !== undefined;
  const hasMath =
    state.mapping.quantity !== null &&
    state.mapping.quantity !== undefined &&
    state.mapping.unitCost !== null &&
    state.mapping.unitCost !== undefined;

  if (!hasTotal && !hasMath) {
    clearResults();
    showMappingError('mapping.validationNeedTotalOrMath');
    el.stepMapping.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  if (!el.numberFormatBox.hidden && !state.numberFormat) {
    clearResults();
    showMappingError('mapping.validationNeedNumberFormat');
    el.stepMapping.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  clearMappingError();

  const fmt = state.numberFormat || 'auto';
  const ceilingCheck = parseRuleAmount(el.ceilingInput.value);
  const overheadCheck = parseRulePercent(el.overheadInput.value);

  const ruleErrorKeys = [];
  if (!ceilingCheck.valid) {
    ruleErrorKeys.push('rules.errors.invalidCeiling');
  }
  if (!overheadCheck.valid) {
    ruleErrorKeys.push('rules.errors.invalidOverheadLimit');
  }

  if (ruleErrorKeys.length > 0) {
    clearResults();
    showRulesError(ruleErrorKeys);
    el.stepRules.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  clearRulesError();

  const config = {
    currency: el.currencyInput.value.trim().toUpperCase(),
    grantCeiling: el.ceilingInput.value.trim(),
    overheadLimitPct: el.overheadInput.value.trim(),
  };

  const result = runBudgetChecks({
    matrix: getActiveMatrix(),
    headerRowIndex: state.headerRowIndex,
    mapping: state.mapping,
    config,
    numberFormat: fmt,
    csvDelimiter: getActiveCsvDelimiter(),
    strings,
  });

  if (result.configErrors && result.configErrors.length > 0) {
    clearResults();
    showRulesError(
      result.configErrors.map((err) =>
        err.field === 'grantCeiling'
          ? 'rules.errors.invalidCeiling'
          : 'rules.errors.invalidOverheadLimit'
      )
    );
    el.stepRules.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  if (result.mappingError) {
    clearResults();
    showMappingError('mapping.validationNoLinesRead');
    el.mappingError.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  state.lastResult = result;
  renderResults(result);

  if (scrollToResults) {
    el.stepResults.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function activateLoadedSheets({ filename, sheets, defaultSheetIndex, isSample }) {
  const nonEmptySheets = sheets.filter(
    (s) => Array.isArray(s.matrix) && s.matrix.some((r) => r.some((c) => String(c ?? '').trim() !== ''))
  );
  if (nonEmptySheets.length === 0) {
    showUploadError('upload.errors.emptyFile');
    return;
  }

  state.filename = filename;
  state.isSample = isSample;
  state.sheets = sheets;
  state.activeSheetIndex = sheets[defaultSheetIndex] ? defaultSheetIndex : 0;

  const matrix = getActiveMatrix();
  state.headerRowIndex = detectHeaderRow(matrix);
  state.mapping = guessColumnMapping(matrix[state.headerRowIndex] || [], {
    matrix,
    headerRowIndex: state.headerRowIndex,
  });

  clearUploadError();
  clearMappingError();
  clearRulesError();
  clearResults();
  updateFileStatus();
  renderSheetSelector();
  renderHeaderRowSelector();
  renderMappingControls();
  updateNumberFormatPrompt();

  el.stepMapping.hidden = false;
  el.stepRules.hidden = false;
}

async function handleFile(file) {
  if (!file) {
    return;
  }
  clearUploadError();

  const check = validateFile({ name: file.name, size: file.size });
  if (!check.ok) {
    showUploadError(check.errorKey);
    return;
  }

  try {
    const isCsv = file.name.toLowerCase().endsWith('.csv');
    let parsed;
    if (isCsv) {
      const text = await file.text();
      parsed = parseSpreadsheetInput({ name: file.name, text }, window.XLSX);
    } else {
      const arrayBuffer = await file.arrayBuffer();
      parsed = parseSpreadsheetInput({ name: file.name, arrayBuffer }, window.XLSX);
    }

    activateLoadedSheets({
      filename: file.name,
      sheets: parsed.sheets,
      defaultSheetIndex: parsed.defaultSheetIndex,
      isSample: false,
    });
    el.stepMapping.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch {
    showUploadError('upload.errors.parseFailed');
  }
}

function loadSampleBudget() {
  clearUploadError();
  const parsed = parseSpreadsheetInput(
    { name: SAMPLE_FILENAME, text: SAMPLE_CSV },
    window.XLSX
  );

  el.currencyInput.value = SAMPLE_CONFIG.currency;
  el.ceilingInput.value = String(SAMPLE_CONFIG.grantCeiling);
  el.overheadInput.value = String(SAMPLE_CONFIG.overheadLimitPct);

  activateLoadedSheets({
    filename: SAMPLE_FILENAME,
    sheets: parsed.sheets,
    defaultSheetIndex: parsed.defaultSheetIndex,
    isSample: true,
  });

  executeChecks({ scrollToResults: true });
}

function refreshDynamicUiForLanguage() {
  if (state.uploadErrorKey) {
    el.uploadError.textContent = t(strings, state.uploadErrorKey);
  }
  if (state.mappingErrorKey) {
    el.mappingError.textContent = t(strings, state.mappingErrorKey);
  }
  if (state.rulesErrorKeys.length > 0) {
    el.rulesError.textContent = state.rulesErrorKeys.map((key) => t(strings, key)).join(' ');
  }

  if (state.sheets.length > 0) {
    updateFileStatus();
    renderHeaderRowSelector();
    renderMappingControls();
    updateNumberFormatPrompt({ preserveSelection: true });
  }

  if (state.lastResult) {
    executeChecks({ scrollToResults: false });
  }
}

function setLanguage(lang) {
  const nextLang = Object.hasOwn(LOCALES, lang) ? lang : 'en';
  if (nextLang === currentLang) {
    return;
  }
  currentLang = nextLang;
  strings = LOCALES[currentLang];
  saveLang(currentLang);
  hydrateText();
  refreshDynamicUiForLanguage();
}

function bindEvents() {
  for (const btn of el.langButtons) {
    btn.addEventListener('click', () => {
      setLanguage(btn.dataset.lang);
    });
  }

  el.dropzone.addEventListener('click', (event) => {
    if (event.target !== el.fileInput) {
      el.fileInput.click();
    }
  });

  el.dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      el.fileInput.click();
    }
  });

  el.fileInput.addEventListener('change', () => {
    const [file] = el.fileInput.files || [];
    if (file) {
      handleFile(file);
    }
    el.fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach((evtName) => {
    el.dropzone.addEventListener(evtName, (event) => {
      event.preventDefault();
      el.dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evtName) => {
    el.dropzone.addEventListener(evtName, (event) => {
      event.preventDefault();
      el.dropzone.classList.remove('is-dragover');
    });
  });

  el.dropzone.addEventListener('drop', (event) => {
    const [file] = event.dataTransfer?.files || [];
    if (file) {
      handleFile(file);
    }
  });

  el.sampleBtn.addEventListener('click', loadSampleBudget);

  el.templateBtn.addEventListener('click', () => {
    if (!window.XLSX) {
      showUploadError('upload.errors.parseFailed');
      return;
    }
    const wb = buildBlankTemplateWorkbook(window.XLSX, strings);
    downloadWorkbook(window.XLSX, wb, strings.export.templateFilename);
  });

  el.sheetSelect.addEventListener('change', () => {
    state.activeSheetIndex = Number(el.sheetSelect.value) || 0;
    const matrix = getActiveMatrix();
    state.headerRowIndex = detectHeaderRow(matrix);
    state.mapping = guessColumnMapping(matrix[state.headerRowIndex] || [], {
      matrix,
      headerRowIndex: state.headerRowIndex,
    });
    updateFileStatus();
    renderHeaderRowSelector();
    renderMappingControls();
    updateNumberFormatPrompt();
    clearMappingError();
    clearResults();
  });

  el.headerRowSelect.addEventListener('change', () => {
    state.headerRowIndex = Number(el.headerRowSelect.value) || 0;
    const matrix = getActiveMatrix();
    state.mapping = guessColumnMapping(matrix[state.headerRowIndex] || [], {
      matrix,
      headerRowIndex: state.headerRowIndex,
    });
    renderMappingControls();
    updateNumberFormatPrompt();
    clearMappingError();
    clearResults();
  });

  el.numberFormatSelect.addEventListener('change', () => {
    state.numberFormat = el.numberFormatSelect.value;
    clearMappingError();
    clearResults();
  });

  el.rulesForm.addEventListener('submit', (event) => {
    event.preventDefault();
    executeChecks({ scrollToResults: true });
  });

  el.downloadBtn.addEventListener('click', () => {
    if (!state.lastResult || !window.XLSX) {
      return;
    }
    const wb = buildFindingsWorkbook(window.XLSX, state.lastResult, strings);
    downloadWorkbook(window.XLSX, wb, strings.export.findingsFilename);
  });
}

hydrateText();
bindEvents();
