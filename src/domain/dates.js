import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek.js';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';

dayjs.extend(isoWeek);
dayjs.extend(customParseFormat);

export { dayjs };

// Business dates (work date, payment date) are stored as local calendar dates "YYYY-MM-DD".
// Timestamps (createdAt etc.) are ISO-8601 strings.
export const ISO_DATE = 'YYYY-MM-DD';

export const todayISO = () => dayjs().format(ISO_DATE);
export const nowISO = () => new Date().toISOString();

export function isValidISODate(value) {
  return typeof value === 'string' && dayjs(value, ISO_DATE, true).isValid();
}

export function isValidTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function addDays(iso, n) {
  return dayjs(iso).add(n, 'day').format(ISO_DATE);
}

/** Hours between two "HH:mm" times on the same day, rounded to 2dp. Null if not computable. */
export function hoursBetween(start, end) {
  if (!isValidTime(start) || !isValidTime(end)) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const minutes = eh * 60 + em - (sh * 60 + sm);
  if (minutes <= 0) return null;
  return Math.round((minutes / 60) * 100) / 100;
}

export const PERIOD_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This week' },
  { value: 'last_week', label: 'Last week' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'last_30', label: 'Last 30 days' },
  { value: 'last_90', label: 'Last 90 days' },
  { value: 'this_year', label: 'This year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
];

/** Resolve a preset into an inclusive { from, to } range of ISO dates. "all" has null bounds. */
export function presetRange(preset, ref = dayjs()) {
  const d = dayjs(ref);
  const f = (x) => x.format(ISO_DATE);
  switch (preset) {
    case 'today':
      return { from: f(d), to: f(d) };
    case 'yesterday':
      return { from: f(d.subtract(1, 'day')), to: f(d.subtract(1, 'day')) };
    case 'this_week':
      return { from: f(d.startOf('isoWeek')), to: f(d.endOf('isoWeek')) };
    case 'last_week': {
      const w = d.subtract(1, 'week');
      return { from: f(w.startOf('isoWeek')), to: f(w.endOf('isoWeek')) };
    }
    case 'this_month':
      return { from: f(d.startOf('month')), to: f(d.endOf('month')) };
    case 'last_month': {
      const m = d.subtract(1, 'month');
      return { from: f(m.startOf('month')), to: f(m.endOf('month')) };
    }
    case 'last_30':
      return { from: f(d.subtract(29, 'day')), to: f(d) };
    case 'last_90':
      return { from: f(d.subtract(89, 'day')), to: f(d) };
    case 'this_year':
      return { from: f(d.startOf('year')), to: f(d.endOf('year')) };
    case 'all':
    default:
      return { from: null, to: null };
  }
}

/** Build a period object { preset, from, to } — custom keeps the given bounds. */
export function makePeriod(preset, from, to) {
  if (preset === 'custom') return { preset, from: from || null, to: to || null };
  return { preset, ...presetRange(preset) };
}

export function inRange(date, range) {
  if (!date) return false;
  const day = date.slice(0, 10);
  if (range?.from && day < range.from) return false;
  if (range?.to && day > range.to) return false;
  return true;
}

export function eachDay(from, to) {
  const out = [];
  let cur = dayjs(from);
  const end = dayjs(to);
  while (!cur.isAfter(end, 'day')) {
    out.push(cur.format(ISO_DATE));
    cur = cur.add(1, 'day');
  }
  return out;
}

/** Group key for daily / weekly (ISO week, Monday start) / monthly summaries. */
export function bucketKey(date, granularity) {
  const d = dayjs(date);
  if (granularity === 'week') return d.startOf('isoWeek').format(ISO_DATE);
  if (granularity === 'month') return d.format('YYYY-MM');
  return d.format(ISO_DATE);
}

export function bucketLabel(key, granularity, dateFormat = 'DD MMM YYYY') {
  if (granularity === 'month') return dayjs(`${key}-01`).format('MMMM YYYY');
  if (granularity === 'week') {
    const start = dayjs(key);
    return `Week of ${start.format(dateFormat)}`;
  }
  return dayjs(key).format(`ddd, ${dateFormat}`);
}
