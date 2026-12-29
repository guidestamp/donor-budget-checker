import { en } from './i18n/en.js';
import { TEMPLATE_EXAMPLE_ROWS, TEMPLATE_HEADERS } from './sampleData.js';

export function buildBlankTemplateWorkbook(XLSX, strings = en) {
  const wb = XLSX.utils.book_new();

  const budgetRows = [TEMPLATE_HEADERS, ...TEMPLATE_EXAMPLE_ROWS];
  const budgetWs = XLSX.utils.aoa_to_sheet(budgetRows);
  budgetWs['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 32 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, budgetWs, strings.export.templateBudgetSheet);

  const infoWs = XLSX.utils.aoa_to_sheet(strings.export.templateInstructions);
  infoWs['!cols'] = [{ wch: 22 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, infoWs, strings.export.templateInstructionsSheet);

  return wb;
}

export function buildFindingsWorkbook(XLSX, result, strings = en) {
  const wb = XLSX.utils.book_new();
  const { summary, findings, notices = [] } = result;

  const findingsRows = [strings.export.findingsColumns];
  for (const item of findings) {
    const groupLabel =
      item.group === 'fix'
        ? strings.results.groups.fixTitle
        : strings.results.groups.agreementTitle;
    findingsRows.push([
      groupLabel,
      item.title,
      item.rowBadge || item.rowLabel,
      item.amount,
      summary.currency || '',
      item.summary,
      item.action,
    ]);
  }

  findingsRows.push([]);
  findingsRows.push([strings.results.disclaimer]);

  const findingsWs = XLSX.utils.aoa_to_sheet(findingsRows);
  findingsWs['!cols'] = [
    { wch: 24 },
    { wch: 22 },
    { wch: 24 },
    { wch: 14 },
    { wch: 10 },
    { wch: 56 },
    { wch: 58 },
  ];
  XLSX.utils.book_append_sheet(wb, findingsWs, strings.export.findingsSheet);

  const m = strings.export.summaryMetrics;
  const summaryRows = [
    strings.export.summaryColumns,
    [m.currency, summary.currency || '—'],
    [m.lineCount, summary.lineCount],
    [m.directLineCount, summary.directLineCount],
    [m.overheadLineCount, summary.overheadLineCount],
    [m.sumStatedLines, summary.sumStatedLines],
    [m.statedGrandTotal, summary.statedGrandTotal ?? '—'],
    [m.recalcDirect, summary.recalcDirect],
    [m.chargedOverhead, summary.chargedOverhead],
    [m.allowedOverhead, summary.allowedOverhead ?? '—'],
    [m.recalcBudget, summary.recalcBudget],
    [m.grantCeiling, summary.grantCeiling ?? '—'],
    [m.overheadLimitPct, summary.overheadLimitPct ?? '—'],
    [m.fixCount, result.fixFindings.length],
    [m.agreementCount, result.agreementFindings.length],
    [m.totalFindings, result.findings.length],
  ];

  for (const notice of notices) {
    summaryRows.push([m.notices, notice.message]);
  }

  summaryRows.push([m.disclaimer, strings.results.disclaimer]);

  const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
  summaryWs['!cols'] = [{ wch: 34 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, strings.export.summarySheet);

  return wb;
}

export function downloadWorkbook(XLSX, wb, filename) {
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
