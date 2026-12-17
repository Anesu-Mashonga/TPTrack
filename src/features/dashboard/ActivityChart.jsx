import { useState } from 'react';
import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { dayjs } from '@/domain/dates';
import { useSettings } from '@/context/SettingsContext';
import './ActivityChart.scss';

const H = 140; // plot height in px
const BAR_MAX = 24;

/**
 * Employees on site per day (single series → no legend). Thin columns with rounded caps
 * anchored to the baseline, hairline grid, per-bar hover/focus tooltip, today's value
 * labelled directly, and a table view as the accessible alternative.
 */
export default function ActivityChart({ data, max: maxHeadcount }) {
  const { formatMoney, formatDate } = useSettings();
  const [view, setView] = useState('chart');
  const [hover, setHover] = useState(null);
  const top = Math.max(1, maxHeadcount || 0, ...data.map((d) => d.present));
  const ticks = top <= 4 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, Math.round(top / 2), top];
  const last = data.length - 1;

  return (
    <div className="activity-chart">
      <div className="activity-chart__toolbar">
        <span className="activity-chart__caption">Employees with approved work, last 14 days</span>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)} aria-label="Display as">
          <ToggleButton value="chart">Chart</ToggleButton>
          <ToggleButton value="table">Table</ToggleButton>
        </ToggleButtonGroup>
      </div>

      {view === 'chart' ? (
        <div className="activity-chart__plot" style={{ height: H + 28 }} onMouseLeave={() => setHover(null)}>
          <div className="activity-chart__grid" style={{ height: H }}>
            {ticks.map((t) => (
              <div key={t} className="activity-chart__gridline" style={{ bottom: `${(t / top) * 100}%` }}>
                <span className="num">{t}</span>
              </div>
            ))}
          </div>
          <div className="activity-chart__bars" style={{ height: H }}>
            {data.map((d, i) => {
              const h = (d.present / top) * H;
              const weekend = dayjs(d.date).day() === 0;
              return (
                <div
                  key={d.date}
                  className={`activity-chart__slot${hover === i ? ' is-hover' : ''}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  role="img"
                  aria-label={`${formatDate(d.date)}: ${d.present} employee${d.present === 1 ? '' : 's'}`}
                >
                  {i === last && d.present > 0 && (
                    <span className="activity-chart__label num" style={{ bottom: h + 4 }}>{d.present}</span>
                  )}
                  <span className="activity-chart__bar" style={{ height: d.present ? Math.max(h, 3) : 0, maxWidth: BAR_MAX }} />
                  <span className={`activity-chart__tick${weekend ? ' is-weekend' : ''}${i === last ? ' is-today' : ''}`}>
                    {i === last ? 'Today' : dayjs(d.date).format('dd')[0]}
                  </span>
                  {hover === i && (
                    <div className={`activity-chart__tooltip${i > data.length - 4 ? ' is-left' : ''}`} style={{ bottom: Math.min(h + 8, H - 20) }}>
                      <strong>{dayjs(d.date).format('ddd D MMM')}</strong>
                      <span>{d.present} on site</span>
                      <span>{formatMoney(d.earningsMinor)} earned</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="activity-chart__table">
          <table>
            <thead>
              <tr><th>Date</th><th className="num">Employees</th><th className="num">Earned</th></tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date}>
                  <td>{dayjs(d.date).format('ddd')} {formatDate(d.date)}</td>
                  <td className="num">{d.present}</td>
                  <td className="num">{formatMoney(d.earningsMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
