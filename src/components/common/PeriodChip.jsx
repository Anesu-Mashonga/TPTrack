import { useState } from 'react';
import { Button, Menu, MenuItem } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { PERIOD_PRESETS, makePeriod } from '@/domain/dates';

/** Compact period switcher (a pill with a menu) for places where a full form field is too heavy. */
export default function PeriodChip({ value, onChange, exclude = ['custom'], ariaLabel = 'Reporting period' }) {
  const [el, setEl] = useState(null);
  const list = PERIOD_PRESETS.filter((p) => !exclude.includes(p.value));
  const current = PERIOD_PRESETS.find((p) => p.value === value.preset)?.label ?? 'Period';
  return (
    <>
      <Button
        size="small"
        variant="outlined"
        endIcon={<ExpandMoreRoundedIcon />}
        onClick={(e) => setEl(e.currentTarget)}
        aria-label={`${ariaLabel}: ${current}`}
        aria-haspopup="menu"
        sx={{ borderRadius: 999, bgcolor: 'background.paper' }}
      >
        {current}
      </Button>
      <Menu anchorEl={el} open={Boolean(el)} onClose={() => setEl(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {list.map((p) => (
          <MenuItem
            key={p.value}
            selected={p.value === value.preset}
            onClick={() => { setEl(null); onChange(makePeriod(p.value)); }}
            sx={{ minWidth: 180, justifyContent: 'space-between', gap: 2 }}
          >
            {p.label}
            {p.value === value.preset && <CheckRoundedIcon fontSize="small" />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
