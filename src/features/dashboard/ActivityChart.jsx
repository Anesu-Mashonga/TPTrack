import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { dayjs } from '@/domain/dates';
import { useSettings } from '@/context/SettingsContext';
import './ActivityChart.scss';

/**
 * Crew on site per day, last 14 days, drawn on the ink hero surface.
 * Single series, so no legend: thin rounded columns anchored to the baseline in the
 * validated chart lime, today's column in the bright hi-vis lime with its value labelled.
 * Hover, focus or tap shows a tooltip; a visually hidden table carries the same numbers
 * for screen readers.
 */
export default function ActivityChart({ data, max: maxHeadcount, height = 72 }) {
  const { formatMoney, formatDate } = useSettings();
  const reduce = useReducedMotion();
  const [active, setActive] = useState(null);
  const top = Math.max(1, maxHeadcount || 0, ...data.map((d) => d.present));
  const last = data.length - 1;
  const shown = active ?? null;

  return (
    <div className="activity-chart" onMouseLeave={() => setActive(null)}>
      <div className="activity-chart__plot" style={{ height }}>
        {data.map((d, i) => {
          const h = d.present ? Math.max((d.present / top) * height, 4) : 2;
          return (
            <button
              type="button"
              key={d.date}
              className={`activity-chart__slot${i === last ? ' is-today' : ''}${shown === i ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(shown === i ? null : i)}
              aria-label={`${dayjs(d.date).format('dddd')} ${formatDate(d.date)}: ${d.present} on site, ${formatMoney(d.earningsMinor)} earned`}
            >
              {i === last && <span className="activity-chart__value num" style={{ bottom: h + 4 }}>{d.present}</span>}
              <motion.span
                className={`activity-chart__bar${d.present ? '' : ' is-zero'}`}
                initial={reduce ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: reduce ? 0 : 0.15 + i * 0.025, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                style={{ height: h }}
              />
              {shown === i && (
                <span className={`activity-chart__tip${i > last - 4 ? ' is-end' : i < 3 ? ' is-start' : ''}`} style={{ bottom: Math.min(h + 10, height) }} role="status">
                  <strong>{dayjs(d.date).format('ddd D MMM')}</strong>
                  <span>{d.present} on site</span>
                  <span>{formatMoney(d.earningsMinor)}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="activity-chart__axis" aria-hidden>
        {data.map((d, i) => (
          <span key={d.date} className={i === last ? 'is-today' : undefined}>{i === last ? 'Today' : dayjs(d.date).format('dd')[0]}</span>
        ))}
      </div>
      <table className="visually-hidden">
        <caption>Employees with approved work, last 14 days</caption>
        <thead><tr><th>Date</th><th>Employees</th><th>Earned</th></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}><td>{formatDate(d.date)}</td><td>{d.present}</td><td>{formatMoney(d.earningsMinor)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
