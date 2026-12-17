// All money is stored as integer minor units (e.g. cents) with an explicit currency
// on every record, so arithmetic is exact and multi-currency can be added later.

const digitsCache = new Map();

export function currencyDigits(currency = 'USD') {
  if (digitsCache.has(currency)) return digitsCache.get(currency);
  let digits = 2;
  try {
    digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits;
  } catch {
    digits = 2;
  }
  digitsCache.set(currency, digits);
  return digits;
}

export function isValidCurrency(code) {
  if (!/^[A-Z]{3}$/.test(code ?? '')) return false;
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse user input ("1,250.5", 1250.5) into integer minor units without floating point error.
 * Returns NaN for anything that is not a plain non-negative decimal with valid precision.
 */
export function toMinor(value, currency = 'USD') {
  if (value === null || value === undefined) return NaN;
  const digits = currencyDigits(currency);
  const str = String(value).trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(str)) return NaN;
  const [whole, frac = ''] = str.split('.');
  if (frac.length > digits) return NaN;
  const minor = Number(whole) * 10 ** digits + Number(frac.padEnd(digits, '0') || 0);
  return Number.isSafeInteger(minor) ? minor : NaN;
}

/** Minor units -> editable string ("1250.50"). */
export function minorToInput(minor, currency = 'USD') {
  if (!Number.isFinite(minor)) return '';
  const digits = currencyDigits(currency);
  if (digits === 0) return String(minor);
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 10 ** digits);
  const frac = String(abs % 10 ** digits).padStart(digits, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatMoney(minor, currency = 'USD', { locale, compact = false } = {}) {
  if (!Number.isFinite(minor)) return '—';
  const digits = currencyDigits(currency);
  const amount = minor / 10 ** digits;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      minimumFractionDigits: compact ? 0 : digits,
      maximumFractionDigits: compact ? 1 : digits,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(digits)}`;
  }
}

export function sumMinor(items, pick = (x) => x) {
  return items.reduce((total, item) => total + (pick(item) || 0), 0);
}
