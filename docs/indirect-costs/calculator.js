export const STARTER_PACK_URL = 'https://moalsarafandi.gumroad.com/l/ngo-finance';
export const LANG_STORAGE_KEY = 'donor-budget-checker.lang';

export const STRINGS = {
  en: {
    dir: 'ltr',
    lang: 'en',
    app: {
      pageTitle: 'Indirect Cost Calculator — Donor Budget Checker',
      metaDescription:
        'Calculate NGO grant indirect costs across Base A (all direct costs), Base B (direct costs less exclusions), and Base C (share of total grant), in English and Arabic. Runs in your browser.',
      eyebrow: 'NGO grant finance tool',
      title: 'Indirect Cost Calculator',
      subtitle:
        'Check allowed overhead, total budget, overhead variance, and maximum direct costs under your grant ceiling across the three standard donor bases.',
      privacyBadge:
        'Runs entirely in your browser. Nothing is uploaded, stored on a server, or tracked.',
      starterPackButton: 'Get the free NGO finance Starter Pack',
      footerNote:
        'Made for NGO finance teams. No sign-in, no account, and no data leaves your device.',
    },
    nav: {
      budgetChecker: 'Donor Budget Checker',
      indirectCostCalculator: 'Indirect Cost Calculator',
    },
    bases: {
      A: {
        shortName: 'Base A — All direct costs',
        title: 'Base A: All direct costs',
        formula: 'Overhead = direct × rate · Max direct = ceiling / (1 + rate)',
      },
      B: {
        shortName: 'Base B — Direct costs less exclusions',
        title: 'Base B: Direct costs less exclusions',
        formula:
          'Overhead = (direct − excluded) × rate · Max direct = (ceiling + rate × excluded) / (1 + rate)',
      },
      C: {
        shortName: 'Base C — Share of the total grant',
        title: 'Base C: Share of the total grant',
        formula: 'Overhead = direct × rate / (1 − rate) · Max direct = ceiling × (1 − rate)',
      },
    },
    inputs: {
      heading: 'Enter your budget figures',
      subheading: 'Pick the calculation base from your grant agreement, then fill in your numbers.',
      baseLegend: 'Calculation base',
      directCostsLabel: 'Direct costs (required)',
      directCostsHint: 'Total direct project costs before indirect costs.',
      directCostsPlaceholder: 'e.g. 100,000',
      rateLabel: 'Indirect cost rate in % (required)',
      rateHint: 'Enter 0 up to less than 100 (for example, 7 or 10).',
      ratePlaceholder: 'e.g. 7',
      excludedCostsLabel: 'Excluded costs (Base B only)',
      excludedCostsHint:
        'Such as equipment or large sub-grants. Used only when Base B is selected.',
      excludedCostsPlaceholder: 'e.g. 20,000',
      grantCeilingLabel: 'Grant ceiling (optional)',
      grantCeilingHint: 'Total grant limit including direct and indirect costs.',
      grantCeilingPlaceholder: 'e.g. 107,000',
      chargedOverheadLabel: 'Overhead already charged (optional)',
      chargedOverheadHint: 'Compare what is currently in your budget against allowed overhead.',
      chargedOverheadPlaceholder: 'e.g. 8,000',
      calculateButton: 'Calculate',
      resetButton: 'Clear',
    },
    results: {
      heading: 'Results',
      basisNote: 'Calculated using {base} at {rate}%.',
      allowedOverheadLabel: 'Allowed overhead',
      allowedOverheadSubA: '{rate}% of {direct} direct costs',
      allowedOverheadSubB: '{rate}% of {eligibleBase} ({direct} less {excluded} excluded)',
      allowedOverheadSubC: '{rate}% share of {total} total budget',
      totalBudgetLabel: 'Total budget',
      totalBudgetSub: 'Direct costs plus allowed overhead',
      chargedDiffLabel: 'Difference from overhead charged',
      chargedDiffMissing: 'Enter overhead already charged to compare.',
      chargedDiffOver: '{diff} above allowed overhead ({charged} charged)',
      chargedDiffUnder: '{diff} below allowed overhead ({charged} charged)',
      chargedDiffMatch: 'Matches allowed overhead ({charged} charged)',
      maxDirectLabel: 'Highest direct costs under ceiling',
      maxDirectMissing: 'Enter a grant ceiling to calculate this limit.',
      maxDirectSub: 'Maximum direct costs that fit under {ceiling}',
      maxDirectCappedSub: 'Ceiling ({ceiling}) is not above excluded costs ({excluded})',
    },
    disclaimer: {
      title: 'Your grant agreement decides which base applies.',
      detail:
        'These formulas are standard math references only. Always confirm exclusions, rates, and rounding rules in your signed grant agreement.',
    },
    errors: {
      invalidBase: 'Choose Base A, Base B, or Base C.',
      missingDirect: 'Enter direct costs before calculating.',
      missingRate: 'Enter an indirect cost rate in percent before calculating.',
      invalidNumber: 'Enter a valid number for {field}.',
      negativeNumber: 'Negative numbers are not allowed. Enter 0 or more for {field}.',
      invalidRate: 'Enter a rate from 0 up to less than 100%.',
      exclusionsExceedDirect: 'Excluded costs cannot be greater than direct costs.',
      fieldNames: {
        directCosts: 'direct costs',
        excludedCosts: 'excluded costs',
        ratePct: 'indirect cost rate',
        grantCeiling: 'grant ceiling',
        chargedOverhead: 'overhead already charged',
      },
    },
  },
  ar: {
    dir: 'rtl',
    lang: 'ar',
    app: {
      pageTitle: 'حاسبة التكاليف غير المباشرة — مدقق موازنة المنحة',
      metaDescription:
        'احسب التكاليف غير المباشرة لمنحة المنظمة غير الحكومية وفق الأساس A (جميع التكاليف المباشرة)، أو الأساس B (بعد خصم المستثنيات)، أو الأساس C (نسبة من إجمالي المنحة)، باللغتين الإنجليزية والعربية، داخل متصفحك.',
      eyebrow: 'أداة مالية لمنح المنظمات غير الحكومية',
      title: 'حاسبة التكاليف غير المباشرة',
      subtitle:
        'احسب التكاليف غير المباشرة المسموح بها، وإجمالي الموازنة، والفرق عن المبلغ المحمّل حاليًا، وأعلى تكاليف مباشرة ضمن سقف المنحة وفق الأسس الثلاثة الشائعة.',
      privacyBadge:
        'يعمل بالكامل داخل متصفحك. لا يتم رفع أي بيانات أو تخزينها على خادم أو تتبّعها.',
      starterPackButton: 'احصل على حزمة المالية المجانية للمنظمات غير الحكومية',
      footerNote:
        'مصمّمة لفرق المالية في المنظمات غير الحكومية. دون تسجيل دخول أو إنشاء حساب، ودون أن تغادر أي بيانات جهازك.',
    },
    nav: {
      budgetChecker: 'مدقق موازنة المنحة',
      indirectCostCalculator: 'حاسبة التكاليف غير المباشرة',
    },
    bases: {
      A: {
        shortName: 'الأساس A — جميع التكاليف المباشرة',
        title: 'الأساس A: جميع التكاليف المباشرة',
        formula:
          'غير المباشرة = المباشرة × النسبة · الحد الأقصى للمباشرة = السقف ÷ (1 + النسبة)',
      },
      B: {
        shortName: 'الأساس B — التكاليف المباشرة بعد خصم المستثنيات',
        title: 'الأساس B: التكاليف المباشرة بعد خصم المستثنيات',
        formula:
          'غير المباشرة = (المباشرة − المستثناة) × النسبة · الحد الأقصى للمباشرة = (السقف + النسبة × المستثناة) ÷ (1 + النسبة)',
      },
      C: {
        shortName: 'الأساس C — نسبة من إجمالي المنحة',
        title: 'الأساس C: نسبة من إجمالي المنحة',
        formula:
          'غير المباشرة = المباشرة × النسبة ÷ (1 − النسبة) · الحد الأقصى للمباشرة = السقف × (1 − النسبة)',
      },
    },
    inputs: {
      heading: 'أدخل أرقام الموازنة',
      subheading: 'اختر أساس الاحتساب المحدد في اتفاقية المنحة، ثم أدخل الأرقام.',
      baseLegend: 'أساس الاحتساب',
      directCostsLabel: 'التكاليف المباشرة (مطلوب)',
      directCostsHint: 'إجمالي التكاليف المباشرة للمشروع قبل التكاليف غير المباشرة.',
      directCostsPlaceholder: 'مثال: 100,000',
      rateLabel: 'نسبة التكاليف غير المباشرة \u2066(%)\u2069 (مطلوب)',
      rateHint: 'أدخل قيمة من \u20660\u2069 إلى أقل من \u2066100\u2069 (مثل \u20667\u2069 أو \u206610\u2069).',
      ratePlaceholder: 'مثال: 7',
      excludedCostsLabel: 'التكاليف المستثناة (للأساس B فقط)',
      excludedCostsHint: 'مثل المعدات أو المنح الفرعية الكبيرة. تُستخدم فقط عند اختيار الأساس B.',
      excludedCostsPlaceholder: 'مثال: 20,000',
      grantCeilingLabel: 'سقف المنحة (اختياري)',
      grantCeilingHint: 'الحد الإجمالي للمنحة شاملًا التكاليف المباشرة وغير المباشرة.',
      grantCeilingPlaceholder: 'مثال: 107,000',
      chargedOverheadLabel: 'التكاليف غير المباشرة المحمّلة حاليًا (اختياري)',
      chargedOverheadHint: 'لمقارنة المبلغ المدرج في موازنتك بالمبلغ المسموح به.',
      chargedOverheadPlaceholder: 'مثال: 8,000',
      calculateButton: 'احسب',
      resetButton: 'مسح',
    },
    results: {
      heading: 'النتائج',
      basisNote: 'تم الاحتساب وفق {base} بنسبة \u2066{rate}%\u2069.',
      allowedOverheadLabel: 'التكاليف غير المباشرة المسموح بها',
      allowedOverheadSubA: '\u2066{rate}%\u2069 من تكاليف مباشرة قدرها \u2066{direct}\u2069',
      allowedOverheadSubB:
        '\u2066{rate}%\u2069 من \u2066{eligibleBase}\u2069 (\u2066{direct}\u2069 ناقص مستثنيات \u2066{excluded}\u2069)',
      allowedOverheadSubC: '\u2066{rate}%\u2069 من إجمالي موازنة قدره \u2066{total}\u2069',
      totalBudgetLabel: 'إجمالي الموازنة',
      totalBudgetSub: 'التكاليف المباشرة مضافًا إليها التكاليف غير المباشرة المسموح بها',
      chargedDiffLabel: 'الفرق عن التكاليف غير المباشرة المحمّلة',
      chargedDiffMissing: 'أدخل التكاليف غير المباشرة المحمّلة حاليًا للمقارنة.',
      chargedDiffOver:
        'أعلى من المسموح به بمقدار \u2066{diff}\u2069 (المحمّل: \u2066{charged}\u2069)',
      chargedDiffUnder:
        'أقل من المسموح به بمقدار \u2066{diff}\u2069 (المحمّل: \u2066{charged}\u2069)',
      chargedDiffMatch: 'يطابق المبلغ المسموح به (المحمّل: \u2066{charged}\u2069)',
      maxDirectLabel: 'أعلى تكاليف مباشرة ضمن السقف',
      maxDirectMissing: 'أدخل سقف المنحة لحساب هذا الحد.',
      maxDirectSub: 'أقصى تكاليف مباشرة تتسع ضمن سقف \u2066{ceiling}\u2069',
      maxDirectCappedSub:
        'السقف (\u2066{ceiling}\u2069) لا يتجاوز التكاليف المستثناة (\u2066{excluded}\u2069)',
    },
    disclaimer: {
      title: 'اتفاقية المنحة هي التي تحدد أي أساس ينطبق.',
      detail:
        'هذه المعادلات مراجع حسابية قياسية فقط. تحقّق دائمًا من المستثنيات والنسب وقواعد التقريب في اتفاقية المنحة الموقّعة.',
    },
    errors: {
      invalidBase: 'اختر الأساس A أو الأساس B أو الأساس C.',
      missingDirect: 'أدخل التكاليف المباشرة قبل الحساب.',
      missingRate: 'أدخل نسبة التكاليف غير المباشرة قبل الحساب.',
      invalidNumber: 'أدخل رقمًا صالحًا في حقل {field}.',
      negativeNumber: 'لا يُسمح بالأرقام السالبة. أدخل \u20660\u2069 أو أكثر في حقل {field}.',
      invalidRate: 'أدخل نسبة من \u20660\u2069 إلى أقل من \u2066100%\u2069.',
      exclusionsExceedDirect: 'لا يمكن أن تتجاوز التكاليف المستثناة التكاليف المباشرة.',
      fieldNames: {
        directCosts: 'التكاليف المباشرة',
        excludedCosts: 'التكاليف المستثناة',
        ratePct: 'نسبة التكاليف غير المباشرة',
        grantCeiling: 'سقف المنحة',
        chargedOverhead: 'التكاليف غير المباشرة المحمّلة',
      },
    },
  },
};

function interpolate(template, params = {}) {
  return String(template).replace(/\{(\w+)\}/g, (_, token) =>
    Object.hasOwn(params, token) ? String(params[token]) : `{${token}}`
  );
}

export function cleanFloat(n) {
  if (!Number.isFinite(n)) {
    return n;
  }
  if (Math.abs(n) < 1e-12) {
    return 0;
  }
  return Number(n.toPrecision(12));
}

export function formatNumber(value, { signed = false } = {}) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const cleaned = cleanFloat(value);
  const abs = Math.abs(cleaned);
  const rounded = Math.abs(abs - Math.round(abs)) < 1e-9 ? Math.round(abs) : Number(abs.toFixed(2));
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rounded);
  if (cleaned < 0) {
    return `-${formatted}`;
  }
  if (signed && cleaned > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

export function parseCalculatorNumber(raw, { allowPercent = false } = {}) {
  if (raw === null || raw === undefined) {
    return { empty: true, valid: true, value: null };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { empty: false, valid: false, value: null };
    }
    return { empty: false, valid: true, value: raw };
  }
  if (typeof raw === 'boolean') {
    return { empty: false, valid: false, value: null };
  }

  let str = String(raw)
    .replace(/[\u200E\u200F\u2066-\u2069]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066A/g, '%')
    .replace(/\u066B/g, '.')
    .replace(/[\u066C\u060C]/g, ',')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .trim();

  if (str === '') {
    return { empty: true, valid: true, value: null };
  }

  if (str.includes('%')) {
    if (!allowPercent || !str.endsWith('%') || str.indexOf('%') !== str.length - 1) {
      return { empty: false, valid: false, value: null };
    }
    str = str.slice(0, -1).trim();
    if (str === '') {
      return { empty: false, valid: false, value: null };
    }
  }

  str = str.replace(/[\s\u00A0]+/g, '');
  if (str === '') {
    return { empty: true, valid: true, value: null };
  }

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (hasDot && hasComma) {
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastComma > lastDot) {
      // European format: 100.000,50
      if (!/^-?\d{1,3}(\.\d{3})+,\d+$/.test(str)) {
        return { empty: false, valid: false, value: null };
      }
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US/UK format: 100,000.50
      if (!/^-?\d{1,3}(,\d{3})+\.\d+$/.test(str)) {
        return { empty: false, valid: false, value: null };
      }
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    if (/^-?\d{1,3}(,\d{3})+$/.test(str)) {
      str = str.replace(/,/g, '');
    } else if (/^-?\d+,\d{1,2}$/.test(str)) {
      str = str.replace(',', '.');
    } else {
      return { empty: false, valid: false, value: null };
    }
  }

  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(str)) {
    return { empty: false, valid: false, value: null };
  }

  const value = Number(str);
  if (!Number.isFinite(value)) {
    return { empty: false, valid: false, value: null };
  }

  return { empty: false, valid: true, value };
}

function makeError(lang, errorCode, errorField = null) {
  const dict = STRINGS[lang] || STRINGS.en;
  const fieldName = errorField ? dict.errors.fieldNames[errorField] || errorField : '';
  let message = dict.errors.invalidBase;

  if (errorCode === 'missing_required') {
    message = errorField === 'ratePct' ? dict.errors.missingRate : dict.errors.missingDirect;
  } else if (errorCode === 'invalid_number') {
    message = interpolate(dict.errors.invalidNumber, { field: fieldName });
  } else if (errorCode === 'negative_number') {
    message = interpolate(dict.errors.negativeNumber, { field: fieldName });
  } else if (errorCode === 'invalid_rate') {
    message = dict.errors.invalidRate;
  } else if (errorCode === 'exclusions_exceed_direct') {
    message = dict.errors.exclusionsExceedDirect;
  }

  return {
    ok: false,
    errorCode,
    errorField,
    message,
    result: null,
  };
}

export function calculateIndirectCosts(
  {
    base = 'A',
    directCosts,
    excludedCosts = null,
    ratePct,
    grantCeiling = null,
    chargedOverhead = null,
  } = {},
  lang = 'en'
) {
  const activeLang = Object.hasOwn(STRINGS, lang) ? lang : 'en';
  const normalizedBase = String(base ?? '').trim().toUpperCase();
  if (!['A', 'B', 'C'].includes(normalizedBase)) {
    return makeError(activeLang, 'invalid_base', null);
  }

  const parsedDirect = parseCalculatorNumber(directCosts);
  const parsedRate = parseCalculatorNumber(ratePct, { allowPercent: true });
  const parsedExcluded =
    normalizedBase === 'B'
      ? parseCalculatorNumber(excludedCosts)
      : { empty: true, valid: true, value: 0 };
  const parsedCeiling = parseCalculatorNumber(grantCeiling);
  const parsedCharged = parseCalculatorNumber(chargedOverhead);

  if (!parsedDirect.valid) {
    return makeError(activeLang, 'invalid_number', 'directCosts');
  }
  if (!parsedRate.valid) {
    return makeError(activeLang, 'invalid_number', 'ratePct');
  }
  if (!parsedExcluded.valid) {
    return makeError(activeLang, 'invalid_number', 'excludedCosts');
  }
  if (!parsedCeiling.valid) {
    return makeError(activeLang, 'invalid_number', 'grantCeiling');
  }
  if (!parsedCharged.valid) {
    return makeError(activeLang, 'invalid_number', 'chargedOverhead');
  }

  if (parsedDirect.empty) {
    return makeError(activeLang, 'missing_required', 'directCosts');
  }
  if (parsedRate.empty) {
    return makeError(activeLang, 'missing_required', 'ratePct');
  }

  const direct = parsedDirect.value;
  const rate = parsedRate.value;
  const excludedUsed = normalizedBase === 'B' ? (parsedExcluded.empty ? 0 : parsedExcluded.value) : 0;
  const ceiling = parsedCeiling.empty ? null : parsedCeiling.value;
  const charged = parsedCharged.empty ? null : parsedCharged.value;

  if (rate < 0 || rate >= 100) {
    return makeError(activeLang, 'invalid_rate', 'ratePct');
  }
  if (direct < 0) {
    return makeError(activeLang, 'negative_number', 'directCosts');
  }
  if (normalizedBase === 'B' && excludedUsed < 0) {
    return makeError(activeLang, 'negative_number', 'excludedCosts');
  }
  if (ceiling !== null && ceiling < 0) {
    return makeError(activeLang, 'negative_number', 'grantCeiling');
  }
  if (charged !== null && charged < 0) {
    return makeError(activeLang, 'negative_number', 'chargedOverhead');
  }
  if (normalizedBase === 'B' && excludedUsed > direct) {
    return makeError(activeLang, 'exclusions_exceed_direct', 'excludedCosts');
  }

  const r = rate / 100;
  let allowedOverhead;
  if (normalizedBase === 'A') {
    allowedOverhead = cleanFloat(direct * r);
  } else if (normalizedBase === 'B') {
    allowedOverhead = cleanFloat((direct - excludedUsed) * r);
  } else {
    allowedOverhead = cleanFloat((direct * r) / (1 - r));
  }

  const totalBudget = cleanFloat(direct + allowedOverhead);
  const overheadDifference = charged === null ? null : cleanFloat(charged - allowedOverhead);

  let maxDirectUnderCeiling = null;
  let ceilingCappedByExclusions = false;
  if (ceiling !== null) {
    if (normalizedBase === 'A') {
      maxDirectUnderCeiling = cleanFloat(ceiling / (1 + r));
    } else if (normalizedBase === 'B') {
      if (ceiling <= excludedUsed) {
        maxDirectUnderCeiling = cleanFloat(ceiling);
        ceilingCappedByExclusions = true;
      } else {
        maxDirectUnderCeiling = cleanFloat((ceiling + r * excludedUsed) / (1 + r));
      }
    } else {
      maxDirectUnderCeiling = cleanFloat(ceiling * (1 - r));
    }
  }

  return {
    ok: true,
    errorCode: null,
    errorField: null,
    message: '',
    result: {
      base: normalizedBase,
      directCosts: cleanFloat(direct),
      excludedCosts: cleanFloat(excludedUsed),
      ratePct: cleanFloat(rate),
      grantCeiling: ceiling === null ? null : cleanFloat(ceiling),
      chargedOverhead: charged === null ? null : cleanFloat(charged),
      allowedOverhead,
      totalBudget,
      overheadDifference,
      maxDirectUnderCeiling,
      ceilingCappedByExclusions,
    },
  };
}

function getByPath(obj, key) {
  const parts = key.split('.');
  let current = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return key;
    }
  }
  return typeof current === 'string' ? current : key;
}

function readSavedLang() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved && Object.hasOwn(STRINGS, saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

function saveLang(lang) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors (e.g. restricted browsing contexts).
  }
}

export function initCalculatorPage() {
  let currentLang = readSavedLang();
  let hasSubmitted = false;
  let lastOutcome = null;

  const el = {
    langButtons: Array.from(document.querySelectorAll('.lang-btn')),
    form: document.getElementById('calculator-form'),
    baseRadios: Array.from(document.querySelectorAll('input[name="base"]')),
    directCosts: document.getElementById('direct-costs'),
    ratePct: document.getElementById('rate-pct'),
    excludedField: document.getElementById('excluded-costs-field'),
    excludedCosts: document.getElementById('excluded-costs'),
    grantCeiling: document.getElementById('grant-ceiling'),
    chargedOverhead: document.getElementById('charged-overhead'),
    errorBanner: document.getElementById('calc-error'),
    resetBtn: document.getElementById('reset-btn'),
    resultsSection: document.getElementById('results-section'),
    resultsBasisNote: document.getElementById('results-basis-note'),
    resAllowedOverhead: document.getElementById('res-allowed-overhead'),
    resAllowedSub: document.getElementById('res-allowed-sub'),
    resTotalBudget: document.getElementById('res-total-budget'),
    resTotalSub: document.getElementById('res-total-sub'),
    resChargedDiff: document.getElementById('res-charged-diff'),
    resChargedSub: document.getElementById('res-charged-sub'),
    resMaxDirect: document.getElementById('res-max-direct'),
    resMaxDirectSub: document.getElementById('res-max-direct-sub'),
    starterPackLink: document.getElementById('starter-pack-link'),
  };

  const fieldElements = {
    directCosts: el.directCosts,
    ratePct: el.ratePct,
    excludedCosts: el.excludedCosts,
    grantCeiling: el.grantCeiling,
    chargedOverhead: el.chargedOverhead,
  };

  function getSelectedBase() {
    const checked = el.baseRadios.find((radio) => radio.checked);
    return checked ? checked.value : 'A';
  }

  function syncExcludedState() {
    const isBaseB = getSelectedBase() === 'B';
    el.excludedCosts.disabled = !isBaseB;
    el.excludedField.classList.toggle('is-disabled', !isBaseB);
    if (!isBaseB) {
      el.excludedCosts.removeAttribute('aria-invalid');
    }
  }

  function clearInvalidStates() {
    for (const input of Object.values(fieldElements)) {
      input.removeAttribute('aria-invalid');
    }
  }

  function readPayload() {
    return {
      base: getSelectedBase(),
      directCosts: el.directCosts.value,
      excludedCosts: el.excludedCosts.value,
      ratePct: el.ratePct.value,
      grantCeiling: el.grantCeiling.value,
      chargedOverhead: el.chargedOverhead.value,
    };
  }

  function renderError(outcome, { focusField = false } = {}) {
    clearInvalidStates();
    el.resultsSection.hidden = true;
    el.errorBanner.textContent = outcome.message;
    el.errorBanner.hidden = false;

    if (outcome.errorField && fieldElements[outcome.errorField]) {
      const target = fieldElements[outcome.errorField];
      if (!target.disabled) {
        target.setAttribute('aria-invalid', 'true');
        if (focusField) {
          target.focus();
        }
      }
    }
  }

  function clearError() {
    clearInvalidStates();
    el.errorBanner.textContent = '';
    el.errorBanner.hidden = true;
  }

  function renderResults(res) {
    const dict = STRINGS[currentLang];
    clearError();

    el.resultsBasisNote.textContent = interpolate(dict.results.basisNote, {
      base: dict.bases[res.base].shortName,
      rate: formatNumber(res.ratePct),
    });

    el.resAllowedOverhead.textContent = formatNumber(res.allowedOverhead);
    if (res.base === 'A') {
      el.resAllowedSub.textContent = interpolate(dict.results.allowedOverheadSubA, {
        rate: formatNumber(res.ratePct),
        direct: formatNumber(res.directCosts),
      });
    } else if (res.base === 'B') {
      el.resAllowedSub.textContent = interpolate(dict.results.allowedOverheadSubB, {
        rate: formatNumber(res.ratePct),
        eligibleBase: formatNumber(res.directCosts - res.excludedCosts),
        direct: formatNumber(res.directCosts),
        excluded: formatNumber(res.excludedCosts),
      });
    } else {
      el.resAllowedSub.textContent = interpolate(dict.results.allowedOverheadSubC, {
        rate: formatNumber(res.ratePct),
        total: formatNumber(res.totalBudget),
      });
    }

    el.resTotalBudget.textContent = formatNumber(res.totalBudget);
    el.resTotalSub.textContent = dict.results.totalBudgetSub;

    el.resChargedSub.className = 'snapshot-sub';
    if (res.overheadDifference === null) {
      el.resChargedDiff.textContent = '—';
      el.resChargedSub.textContent = dict.results.chargedDiffMissing;
    } else {
      el.resChargedDiff.textContent = formatNumber(res.overheadDifference, { signed: true });
      const chargedFormatted = formatNumber(res.chargedOverhead);
      if (res.overheadDifference > 0) {
        el.resChargedSub.textContent = interpolate(dict.results.chargedDiffOver, {
          diff: formatNumber(Math.abs(res.overheadDifference)),
          charged: chargedFormatted,
        });
        el.resChargedSub.classList.add('calc-sub-over');
      } else if (res.overheadDifference < 0) {
        el.resChargedSub.textContent = interpolate(dict.results.chargedDiffUnder, {
          diff: formatNumber(Math.abs(res.overheadDifference)),
          charged: chargedFormatted,
        });
        el.resChargedSub.classList.add('calc-sub-ok');
      } else {
        el.resChargedSub.textContent = interpolate(dict.results.chargedDiffMatch, {
          charged: chargedFormatted,
        });
        el.resChargedSub.classList.add('calc-sub-ok');
      }
    }

    if (res.maxDirectUnderCeiling === null) {
      el.resMaxDirect.textContent = '—';
      el.resMaxDirectSub.textContent = dict.results.maxDirectMissing;
    } else {
      el.resMaxDirect.textContent = formatNumber(res.maxDirectUnderCeiling);
      if (res.ceilingCappedByExclusions) {
        el.resMaxDirectSub.textContent = interpolate(dict.results.maxDirectCappedSub, {
          ceiling: formatNumber(res.grantCeiling),
          excluded: formatNumber(res.excludedCosts),
        });
      } else {
        el.resMaxDirectSub.textContent = interpolate(dict.results.maxDirectSub, {
          ceiling: formatNumber(res.grantCeiling),
        });
      }
    }

    el.resultsSection.hidden = false;
  }

  function hydrateText() {
    const dict = STRINGS[currentLang];
    document.documentElement.lang = dict.lang;
    document.documentElement.dir = dict.dir;
    document.title = dict.app.pageTitle;

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', dict.app.metaDescription);
    }

    for (const node of document.querySelectorAll('[data-i18n]')) {
      const key = node.getAttribute('data-i18n');
      node.textContent = getByPath(dict, key);
    }

    el.directCosts.placeholder = dict.inputs.directCostsPlaceholder;
    el.ratePct.placeholder = dict.inputs.ratePlaceholder;
    el.excludedCosts.placeholder = dict.inputs.excludedCostsPlaceholder;
    el.grantCeiling.placeholder = dict.inputs.grantCeilingPlaceholder;
    el.chargedOverhead.placeholder = dict.inputs.chargedOverheadPlaceholder;
    el.starterPackLink.href = STARTER_PACK_URL;

    for (const btn of el.langButtons) {
      const active = btn.dataset.lang === currentLang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    if (lastOutcome) {
      if (lastOutcome.ok) {
        renderResults(lastOutcome.result);
      } else {
        const refreshed = calculateIndirectCosts(readPayload(), currentLang);
        lastOutcome = refreshed;
        if (!refreshed.ok) {
          renderError(refreshed);
        }
      }
    }
  }

  function runCalculation({ focusError = false, suppressMissing = false } = {}) {
    const outcome = calculateIndirectCosts(readPayload(), currentLang);
    if (!outcome.ok) {
      if (suppressMissing && outcome.errorCode === 'missing_required') {
        lastOutcome = null;
        clearError();
        el.resultsSection.hidden = true;
        return;
      }
      lastOutcome = outcome;
      renderError(outcome, { focusField: focusError });
      return;
    }
    lastOutcome = outcome;
    renderResults(outcome.result);
  }

  for (const btn of el.langButtons) {
    btn.addEventListener('click', () => {
      const nextLang = btn.dataset.lang;
      if (!Object.hasOwn(STRINGS, nextLang) || nextLang === currentLang) {
        return;
      }
      currentLang = nextLang;
      saveLang(nextLang);
      hydrateText();
    });
  }

  for (const radio of el.baseRadios) {
    radio.addEventListener('change', () => {
      syncExcludedState();
      if (hasSubmitted || lastOutcome !== null) {
        runCalculation({ suppressMissing: !hasSubmitted });
      }
    });
  }

  for (const input of Object.values(fieldElements)) {
    input.addEventListener('input', () => {
      if (hasSubmitted || lastOutcome !== null) {
        runCalculation({ suppressMissing: true });
      }
    });
    input.addEventListener('blur', () => {
      if (input.value.trim() !== '') {
        runCalculation({ suppressMissing: true });
      }
    });
  }

  el.form.addEventListener('submit', (event) => {
    event.preventDefault();
    hasSubmitted = true;
    runCalculation({ focusError: true, suppressMissing: false });
  });

  el.resetBtn.addEventListener('click', () => {
    el.form.reset();
    hasSubmitted = false;
    lastOutcome = null;
    syncExcludedState();
    clearError();
    el.resultsSection.hidden = true;
  });

  syncExcludedState();
  hydrateText();
}

if (typeof document !== 'undefined') {
  initCalculatorPage();
}
