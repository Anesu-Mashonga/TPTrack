// Shared cell formatting for report tables and exports, so screen, CSV and PDF agree.

export function formatCell(type, value, { formatMoney, formatDate, currency }) {
  if (value === null || value === undefined || value === '') return '-';
  switch (type) {
    case 'money':
      return formatMoney(value, currency);
    case 'date':
      return formatDate(value);
    case 'percent':
      return `${Math.round(value * 100)}%`;
    case 'number':
      return typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(value);
    case 'status':
      return String(value).charAt(0).toUpperCase() + String(value).slice(1);
    default:
      return String(value);
  }
}

/** Plain number for CSV money columns (spreadsheets can sum them). */
export function csvValue(type, value, { currencyDigits }) {
  if (value === null || value === undefined) return '';
  if (type === 'money') return (value / 10 ** currencyDigits).toFixed(currencyDigits);
  if (type === 'percent') return (value * 100).toFixed(1);
  return value;
}
