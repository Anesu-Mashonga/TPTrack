import { MenuItem, TextField } from '@mui/material';
import { PERIOD_PRESETS, makePeriod } from '@/domain/dates';
import './PeriodSelect.scss';

/**
 * Reporting period picker: preset list plus custom start/end dates.
 * value = { preset, from, to } (from/to are ISO dates or null for "all").
 */
export default function PeriodSelect({ value, onChange, presets = PERIOD_PRESETS, label = 'Period', exclude = [] }) {
  const list = presets.filter((p) => !exclude.includes(p.value));
  const invalid = value.preset === 'custom' && value.from && value.to && value.from > value.to;
  return (
    <div className="period-select">
      <TextField
        select
        label={label}
        value={value.preset}
        onChange={(e) => onChange(makePeriod(e.target.value, value.from, value.to))}
        className="period-select__preset"
      >
        {list.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
      </TextField>
      {value.preset === 'custom' && (
        <>
          <TextField
            type="date"
            label="From"
            value={value.from || ''}
            onChange={(e) => onChange({ ...value, from: e.target.value || null })}
            slotProps={{ inputLabel: { shrink: true } }}
            className="period-select__date"
          />
          <TextField
            type="date"
            label="To"
            value={value.to || ''}
            onChange={(e) => onChange({ ...value, to: e.target.value || null })}
            slotProps={{ inputLabel: { shrink: true } }}
            error={invalid}
            helperText={invalid ? 'Before start date' : undefined}
            className="period-select__date"
          />
        </>
      )}
    </div>
  );
}
