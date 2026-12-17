import { MenuItem, TextField } from '@mui/material';

/** TextField-based select. `options` = [{ value, label }]; `allLabel` adds an "all" option. */
export default function SelectField({ options, allLabel, allValue = 'all', ...props }) {
  return (
    <TextField select {...props}>
      {allLabel && <MenuItem value={allValue}>{allLabel}</MenuItem>}
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value} disabled={o.disabled}>{o.label}</MenuItem>
      ))}
    </TextField>
  );
}
