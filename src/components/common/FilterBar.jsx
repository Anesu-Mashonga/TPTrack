import { useState } from 'react';
import { Badge, Button, IconButton, InputAdornment, TextField, Tooltip } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import { useIsMobile } from '@/hooks/useMediaQuery';
import BottomSheet from './BottomSheet';
import './FilterBar.scss';

/**
 * Search box + filters. On desktop the filters sit inline; on phones they move into a
 * bottom sheet behind a "Filters" button whose badge shows how many are active.
 */
export default function FilterBar({ search, onSearch, searchPlaceholder = 'Search', activeCount = 0, onClear, children, trailing }) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  return (
    <div className="filter-bar">
      <div className="filter-bar__row">
        {onSearch && (
          <TextField
            className="filter-bar__search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={searchPlaceholder}
            slotProps={{
              htmlInput: { 'aria-label': searchPlaceholder, type: 'search' },
              input: {
                startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment>,
                endAdornment: search ? (
                  <InputAdornment position="end">
                    <IconButton size="small" aria-label="Clear search" onClick={() => onSearch('')}><CloseRoundedIcon fontSize="small" /></IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
        )}
        {mobile && children && (
          <Tooltip title="Filters">
            <IconButton aria-label={`Filters${activeCount ? ` (${activeCount} active)` : ''}`} onClick={() => setOpen(true)} className={`filter-bar__toggle${activeCount ? ' is-active' : ''}`} aria-haspopup="dialog">
              <Badge badgeContent={activeCount} color="secondary"><TuneRoundedIcon /></Badge>
            </IconButton>
          </Tooltip>
        )}
        {!mobile && <div className="filter-bar__filters">{children}</div>}
        {!mobile && activeCount > 0 && onClear && <Button onClick={onClear} size="small" startIcon={<CloseRoundedIcon />}>Clear</Button>}
        {trailing && <div className="filter-bar__trailing">{trailing}</div>}
      </div>
      {mobile && children && (
        <BottomSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Filters"
          footer={(
            <>
              {onClear && <Button variant="outlined" size="large" disabled={!activeCount} onClick={onClear}>Clear all</Button>}
              <Button variant="contained" size="large" onClick={() => setOpen(false)}>Show results</Button>
            </>
          )}
        >
          <div className="filter-bar__sheet">{children}</div>
        </BottomSheet>
      )}
    </div>
  );
}
