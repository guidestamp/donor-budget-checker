export const STARTER_PACK_URL = 'https://moalsarafandi.gumroad.com/l/ngo-finance';

export const en = {
  dir: 'ltr',
  lang: 'en',

  app: {
    name: 'Donor Budget Checker',
    metaDescription:
      'Find math errors, overhead issues, duplicates, and wording risks in an NGO grant budget right in your browser before sending it to a donor.',
    eyebrow: 'NGO grant budget pre-check',
    title: 'Donor Budget Checker',
    subtitle:
      'Spot math mistakes, overhead errors, duplicate lines, and wording risks before you send a grant budget to your donor.',
    privacyBadge:
      'Runs entirely in your browser. Your budget file is never uploaded, stored, or logged.',
    footerNote:
      'Made for NGO finance teams. No sign-in, no account, and no data leaves your device.',
  },

  steps: {
    uploadNumber: '1',
    uploadTitle: 'Load your budget',
    uploadSubtitle:
      'Upload an Excel (.xlsx) or CSV file up to 5 MB, download a blank template, or test with the sample budget.',
    mappingNumber: '2',
    mappingTitle: 'Match your columns',
    mappingSubtitle:
      'We guessed the closest column for each field. Check each dropdown and adjust if needed.',
    rulesNumber: '3',
    rulesTitle: 'Enter donor rules',
    rulesSubtitle:
      'Add the budget currency, grant ceiling, and highest overhead percentage allowed on direct costs.',
    resultsNumber: '4',
    resultsTitle: 'Review findings',
  },

  upload: {
    dropTitle: 'Choose an .xlsx or .csv file',
    dropHint: 'Maximum file size: 5 MB. Stays on your device.',
    browseButton: 'Choose file',
    sampleButton: 'Try a sample',
    templateButton: 'Download blank template',
    loadedFile: 'Loaded: {name}',
    loadedRows: '{count} rows found',
    loadedSampleNote: 'Sample budget loaded with USD, 110,000 ceiling, and 10% overhead limit.',
    replaceHint: 'Upload another file above anytime to check a different budget.',
    errors: {
      unsupportedType: 'Please upload an .xlsx or .csv file.',
      tooLarge: 'This file is over the 5 MB limit. Remove extra sheets or images and try again.',
      emptyFile: 'This file looks empty. Add budget rows and try again.',
      parseFailed: 'Could not read this file. Make sure it is a valid .xlsx or .csv spreadsheet.',
    },
  },

  mapping: {
    sheetLabel: 'Sheet',
    headerRowLabel: 'Header row',
    headerRowOption: 'Row {row}: {preview}',
    notMatched: 'Not in file',
    columnOption: 'Column {col}: {label}',
    untitledColumn: '(blank header)',
    fields: {
      code: 'Code',
      category: 'Category',
      description: 'Description',
      type: 'Type (direct or overhead)',
      unit: 'Unit',
      quantity: 'Quantity',
      months: 'Months',
      unitCost: 'Unit cost',
      total: 'Total',
    },
    hints: {
      type: 'Rows labeled overhead, indirect, or ICR are treated as overhead.',
      months: 'Leave unmapped if your costs are already total units × unit cost.',
    },
    validationNeedTotalOrMath:
      'Match at least the Total column, or both Quantity and Unit cost, to run the checks.',
  },

  rules: {
    currencyLabel: 'Currency',
    currencyPlaceholder: 'USD',
    ceilingLabel: 'Grant ceiling',
    ceilingPlaceholder: 'e.g. 110000',
    overheadLimitLabel: 'Max donor overhead % on direct costs',
    overheadLimitPlaceholder: 'e.g. 10',
    overheadLimitHint: 'Percentage applied to recalculated direct costs (for example, enter 10 for 10%).',
    runButton: 'Run budget check',
  },

  results: {
    disclaimer:
      'This is a math and wording check. Your grant agreement decides what is allowed.',
    summaryTitle: 'Budget snapshot',
    snapshot: {
      recalcDirect: 'Recalculated direct costs',
      chargedOverhead: 'Charged overhead',
      recalcBudget: 'Recalculated total',
      grantCeiling: 'Grant ceiling',
      notSet: 'Not set',
      allowedOverheadNote: 'Overhead limit on direct costs: {amount}',
    },
    countTotal: '{count} findings to review',
    countTotalOne: '1 finding to review',
    countTotalZero: '0 findings in the math and wording checks',
    noFindingsFix: 'No math, overhead, or ceiling differences of 1 or more were found.',
    noFindingsAgreement: 'No duplicate, vague, questionable, or double-count lines were found.',
    noFindingsBanner:
      'No issues of 1 currency unit or more were flagged in these 8 checks. Still verify every line against your signed grant agreement.',
    groups: {
      fixTitle: 'Fix',
      fixSubtitle: 'Math, grand total, overhead cap, and grant ceiling checks.',
      agreementTitle: 'Check with your agreement',
      agreementSubtitle: 'Duplicate lines, vague wording, costs to question, and possible double counts.',
    },
    cardLabels: {
      row: 'Row',
      amount: 'Amount',
      whatToDo: 'What to do',
    },
    downloadButton: 'Download findings (.xlsx)',
    starterPackButton: 'Get the free NGO finance Starter Pack',
    recheckHint: 'Update any column match or donor rule above and tap “Run budget check” to recalculate.',
    lineWordSingular: 'Line {code}',
    lineWordPlural: 'Lines {codes}',
    rowWord: 'Row {row}',
    rowWithLabel: 'Row {row} ({label})',
    grandTotalLabel: 'Grand total',
    overheadLinesLabel: 'Overhead lines',
    wholeBudgetLabel: 'Whole budget',
    andWord: 'and',
    toleranceNote: 'Differences under 1 {currency} are ignored.',
  },

  checks: {
    line_math: {
      title: 'Line math',
      summaryOver: '{rowLabel} is {diff} too high (should be {expected}, stated {stated}).',
      summaryUnder: '{rowLabel} is {diff} too low (should be {expected}, stated {stated}).',
      summaryMissing: '{rowLabel} is missing a stated total (should be {expected}).',
      action:
        'Check quantity × months × unit cost for {rowLabel} and update the total to {expected}.',
    },
    grand_total: {
      title: 'Grand total',
      summaryOver: 'The grand total is {diff} more than its lines ({sum}).',
      summaryUnder: 'The grand total is {diff} less than its lines ({sum}).',
      action:
        'Update the grand total row formula so it sums all budget lines to {sum}.',
    },
    overhead: {
      title: 'Overhead limit',
      summaryWholeBudget:
        'Overhead is {overage} over the limit of {allowed}, and looks like {pct}% of the whole budget.',
      summaryOver:
        'Overhead is {overage} over the limit of {allowed} ({pct}% of recalculated direct costs).',
      actionWholeBudget:
        'Recalculate overhead as {pct}% of direct costs ({direct}), not of the whole budget, so it does not exceed {allowed}.',
      actionOver:
        'Reduce the overhead charge or confirm with your donor why it exceeds {allowed}.',
    },
    ceiling: {
      title: 'Grant ceiling',
      summary:
        'The recalculated budget of {recalcBudget} is {overage} over the ceiling of {ceiling}.',
      action:
        'Trim at least {overage} from direct costs or overhead so the recalculated total fits within {ceiling}.',
    },
    duplicate: {
      title: 'Possible duplicate',
      summary:
        '{rowLabel} look like duplicates ({description} at {unitCost} each).',
      action:
        'Confirm whether these are two separate needs or remove the duplicate line and adjust your totals.',
    },
    vague: {
      title: 'Vague line',
      summary:
        '{rowLabel} is vague (“{matched}”).',
      action:
        'Replace vague wording with the exact items, quantities, and unit costs so a reviewer can verify what is being bought.',
    },
    cost_to_question: {
      title: 'Cost to question',
      summary:
        '{rowLabel} is a cost to question (“{matched}”).',
      action:
        'Check your grant agreement before including this item, or remove it if the donor does not allow it.',
    },
    possible_double_count: {
      title: 'Possible double count',
      summary:
        '{rowLabel} may already be covered by overhead (“{description}”).',
      action:
        'Confirm this direct cost is not already paid from your overhead percentage, or remove it to avoid double charging.',
    },
  },

  export: {
    templateFilename: 'donor-budget-template.xlsx',
    templateBudgetSheet: 'Budget',
    templateInstructionsSheet: 'Instructions',
    templateInstructions: [
      ['Column', 'What to enter'],
      ['code', 'Short line number such as 1.1 or 2.2 (optional).'],
      ['category', 'Budget heading such as Staff, Activities, Travel, Operations, or Overhead.'],
      ['description', 'Clear name of the item or service being budgeted.'],
      ['type', 'Enter direct or overhead.'],
      ['unit', 'Unit of measure such as person, set, event, vehicle, or month.'],
      ['quantity', 'Number of units (numbers only, decimals allowed such as 0.5).'],
      ['months', 'Number of months or periods (use 1 for one-time costs).'],
      ['unit cost', 'Cost per unit for one month or period.'],
      ['total', 'Line total (quantity × months × unit cost).'],
    ],
    findingsFilename: 'donor-budget-findings.xlsx',
    findingsSheet: 'Findings',
    summarySheet: 'Summary',
    findingsColumns: [
      'Group',
      'Check',
      'Row / Line',
      'Amount',
      'Currency',
      'Finding',
      'What to do',
    ],
    summaryColumns: ['Metric', 'Value'],
    summaryMetrics: {
      currency: 'Currency',
      lineCount: 'Budget lines checked',
      directLineCount: 'Direct cost lines',
      overheadLineCount: 'Overhead lines',
      sumStatedLines: 'Sum of stated lines',
      statedGrandTotal: 'Stated grand total',
      recalcDirect: 'Recalculated direct costs',
      chargedOverhead: 'Charged overhead',
      allowedOverhead: 'Allowed overhead at limit',
      recalcBudget: 'Recalculated budget total',
      grantCeiling: 'Grant ceiling',
      overheadLimitPct: 'Overhead limit (%)',
      fixCount: 'Fix findings',
      agreementCount: 'Check with your agreement findings',
      totalFindings: 'Total findings',
      disclaimer: 'Note',
    },
  },
};

export function t(strings, key, params = {}) {
  const parts = key.split('.');
  let current = strings;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return key;
    }
  }
  if (typeof current !== 'string') {
    return key;
  }
  return current.replace(/\{(\w+)\}/g, (_, token) =>
    token in params ? String(params[token]) : `{${token}}`
  );
}
