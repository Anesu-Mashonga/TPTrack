import { InputAdornment, TextField } from '@mui/material';

/** Amount input: decimal keyboard on mobile, currency code adornment, no spinners. */
export default function MoneyField({ currency, ...props }) {
  return (
    <TextField
      {...props}
      slotProps={{
        ...props.slotProps,
        htmlInput: { inputMode: 'decimal', autoComplete: 'off', ...(props.slotProps?.htmlInput || {}) },
        input: {
          startAdornment: <InputAdornment position="start">{currency}</InputAdornment>,
          ...(props.slotProps?.input || {}),
        },
      }}
    />
  );
}
