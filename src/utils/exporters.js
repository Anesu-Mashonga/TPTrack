import { formatCell, csvValue } from './reportFormat';
import { currencyDigits } from '@/domain/money';

// jsPDF's built-in fonts lack narrow/no-break spaces used by some number formats.
const clean = (s) => String(s).replace(/[\u00A0\u202F\u2009]/g, ' ');

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fileStem(report) {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${report.id}_${stamp}`;
}

const esc = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * CSV with a header block (business, report, period, generated) followed by the table.
 * Money columns are plain decimals so spreadsheets can total them.
 */
export function exportCSV(report, meta, fmt) {
  const digits = currencyDigits(report.currency);
  const lines = [
    [meta.business.name],
    [report.title],
    ['Reporting period', meta.periodLabel],
    ['Generated', meta.generatedLabel],
    ['Currency', report.currency],
    ...(meta.filterLabels.length ? [['Filters', meta.filterLabels.join('; ')]] : []),
    [],
    report.columns.map((c) => (c.type === 'money' ? `${c.label} (${report.currency})` : c.label)),
    ...report.rows.map((r) => report.columns.map((c) => (c.type === 'date' || c.type === 'status' ? formatCell(c.type, r[c.id], fmt) : csvValue(c.type, r[c.id], { currencyDigits: digits })))),
    [],
    ['Summary'],
    ...report.summary.map((s) => [s.label, s.type === 'money' ? csvValue('money', s.value, { currencyDigits: digits }) : s.value]),
    ...(report.notes?.length ? [[], ...report.notes.map((n) => [n])] : []),
  ];
  const csv = lines.map((l) => l.map(esc).join(',')).join('\r\n');
  download(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), `${fileStem(report)}.csv`);
}

/** PDF with a business header, summary, table and page numbers. jsPDF loads on demand. */
export async function exportPDF(report, meta, fmt) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const landscape = report.columns.length > 6;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const M = 40;
  const ink = [22, 32, 42];
  const muted = [79, 93, 104];
  const brand = [14, 90, 99];

  doc.setFillColor(...brand);
  doc.rect(0, 0, pageW, 4, 'F');
  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(meta.business.name, M, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  const contact = [meta.business.address, meta.business.phone, meta.business.email].filter(Boolean).join('  ·  ');
  if (contact) doc.text(contact, M, 50);

  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(report.title, M, 76);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  doc.text(`Reporting period: ${meta.periodLabel}`, M, 91);
  doc.text(`Generated: ${meta.generatedLabel}  ·  Currency: ${report.currency}`, M, 103);
  let y = 115;
  if (meta.filterLabels.length) {
    const wrapped = doc.splitTextToSize(`Filters: ${meta.filterLabels.join('; ')}`, pageW - M * 2);
    doc.text(wrapped, M, y);
    y += wrapped.length * 11;
  }

  // Summary as a compact two-column table.
  autoTable(doc, {
    startY: y + 4,
    margin: { left: M, right: M },
    theme: 'plain',
    tableWidth: Math.min(360, pageW - M * 2),
    styles: { fontSize: 9, cellPadding: 3, textColor: ink },
    columnStyles: { 0: { textColor: muted }, 1: { halign: 'right', fontStyle: 'bold' } },
    body: report.summary.map((s) => [s.label, clean(s.type === 'money' ? fmt.formatMoney(s.value, report.currency) : String(s.value))]),
  });

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 14,
    margin: { left: M, right: M, bottom: 40 },
    head: [report.columns.map((c) => c.label)],
    body: report.rows.map((r) => report.columns.map((c) => clean(formatCell(c.type, r[c.id], fmt)))),
    styles: { fontSize: 8, cellPadding: 4, textColor: ink, lineColor: [221, 226, 224], lineWidth: 0.5 },
    headStyles: { fillColor: [238, 241, 239], textColor: muted, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 251, 250] },
    columnStyles: Object.fromEntries(report.columns.map((c, i) => [i, { halign: ['money', 'number', 'percent'].includes(c.type) ? 'right' : 'left' }])),
    didDrawPage: () => {
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(...muted);
      doc.text(`${meta.business.name} · ${report.title}`, M, pageH - 20);
      doc.text(`Page ${doc.getCurrentPageInfo().pageNumber}`, pageW - M, pageH - 20, { align: 'right' });
    },
  });

  if (report.notes?.length) {
    let ny = doc.lastAutoTable.finalY + 18;
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    for (const note of report.notes) {
      const wrapped = doc.splitTextToSize(note, pageW - M * 2);
      if (ny + wrapped.length * 10 > doc.internal.pageSize.getHeight() - 40) {
        doc.addPage();
        ny = 50;
      }
      doc.text(wrapped, M, ny);
      ny += wrapped.length * 10 + 4;
    }
  }

  doc.save(`${fileStem(report)}.pdf`);
}
