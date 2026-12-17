import { useState } from 'react';
import { Badge, Button, Collapse, IconButton, InputAdornment, TextField, Tooltip } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import { useIsMobile } from '@/hooks/useMediaQuery';
import './FilterBar.scss';

/**
 * Search box + filters. On small screens filters collapse behind a "Filters" toggle
 * with a badge showing how many are active.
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
            <IconButton aria-label="Show filters" onClick={() => setOpen((o) => !o)} className="filter-bar__toggle" aria-expanded={open}>
              <Badge badgeContent={activeCount} color="primary"><TuneRoundedIcon /></Badge>
            </IconButton>
          </Tooltip>
        )}
        {!mobile && <div className="filter-bar__filters">{children}</div>}
        {!mobile && activeCount > 0 && onClear && <Button onClick={onClear} color="inherit" size="small">Clear filters</Button>}
        {trailing && <div className="filter-bar__trailing">{trailing}</div>}
      </div>
      {mobile && children && (
        <Collapse in={open}>
          <div className="filter-bar__mobile-filters">
            {children}
            {activeCount > 0 && onClear && <Button onClick={onClear} color="inherit" size="small">Clear filters</Button>}
          </div>
        </Collapse>
      )}
    </div>
  );
}
