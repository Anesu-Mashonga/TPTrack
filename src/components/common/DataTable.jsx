import { useEffect, useMemo, useState } from 'react';
import {
  Checkbox, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow,
  TableSortLabel, ButtonBase, Button,
} from '@mui/material';
import { useIsPhone } from '@/hooks/useMediaQuery';
import EmptyState from './EmptyState';
import PersonAvatar from './PersonAvatar';
import './DataTable.scss';

/**
 * Reusable sortable, paginated table. On phones it renders compact cards instead of a
 * wide table, driven by each column's `mobile` role: 'title' | 'subtitle' | 'end' | 'meta' | 'hidden'.
 *
 * column: { id, label, render?(row), sortValue?(row), sortable?, align?, width?, hideBelow?: 'md'|'lg', mobile? }
 *
 * Phones: mobile role 'action' renders controls beside (not inside) the row button.
 * `avatar(row)` returns { name, id } for a leading person avatar; `group` =
 * { sortId, key(row), label(key) } adds sticky section headings while the list is sorted
 * by `sortId`. Phones get a "Show more" button instead of page controls.
 */
// Dates and money never break across lines.
const NOWRAP_IDS = new Set(['date', 'lastWorkedOn', 'oldest', 'lastDate', 'createdAt', 'at']);
const noWrap = (col) => col.noWrap ?? NOWRAP_IDS.has(col.id);

export default function DataTable({
  columns,
  rows,
  getRowId = (r) => r.id,
  onRowClick,
  defaultSort,
  pageSize = 25,
  loading,
  emptyTitle = 'Nothing here yet',
  emptyMessage,
  emptyAction,
  selectable,
  selected = [],
  onSelectedChange,
  isRowSelectable = () => true,
  rowClassName,
  footer,
  dense,
  ariaLabel,
  avatar,
  group,
}) {
  const phone = useIsPhone();
  const [sort, setSort] = useState(defaultSort ?? null);
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(pageSize);
  const [phoneCount, setPhoneCount] = useState(30);

  const sorted = useMemo(() => {
    if (!rows || !sort) return rows ?? [];
    const col = columns.find((c) => c.id === sort.id);
    if (!col) return rows;
    const get = col.sortValue ?? ((r) => r[col.id]);
    const dir = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
    });
  }, [rows, sort, columns]);

  // Reset to first page when the data set changes size (new filters).
  useEffect(() => {
    setPage(0);
    setPhoneCount(30);
  }, [rows?.length]);

  const pageRows = sorted.slice(page * perPage, page * perPage + perPage);
  const selectableIds = pageRows.filter(isRowSelectable).map(getRowId);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id));
  const someSelected = selectableIds.some((id) => selected.includes(id));

  const toggleAll = () => {
    if (allSelected) onSelectedChange(selected.filter((id) => !selectableIds.includes(id)));
    else onSelectedChange([...new Set([...selected, ...selectableIds])]);
  };
  const toggleOne = (id) => onSelectedChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const handleSort = (id) => {
    setSort((s) => (s?.id === id ? { id, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { id, direction: 'asc' }));
  };

  // Columns flagged phoneOnly exist only in the phone list (e.g. a compact status line).
  const deskColumns = columns.filter((c) => !c.phoneOnly);
  const cell = (col, row) => (col.render ? col.render(row) : row[col.id] ?? '-');

  if (loading && !rows?.length) {
    return (
      <div className="data-table data-table--loading" aria-busy="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} height={44} sx={{ mx: 2 }} />
        ))}
      </div>
    );
  }

  if (!sorted.length) {
    return (
      <div className="data-table">
        <EmptyState title={emptyTitle} message={emptyMessage} action={emptyAction} />
      </div>
    );
  }

  const pagination = sorted.length > Math.min(perPage, 10) && (
    <TablePagination
      component="div"
      count={sorted.length}
      page={page}
      onPageChange={(_, p) => setPage(p)}
      rowsPerPage={perPage}
      onRowsPerPageChange={(e) => {
        setPerPage(parseInt(e.target.value, 10));
        setPage(0);
      }}
      rowsPerPageOptions={[10, 25, 50, 100]}
      labelRowsPerPage={phone ? 'Rows' : 'Rows per page'}
    />
  );

  if (phone) {
    const role = (r) => columns.filter((c) => c.mobile === r);
    const title = role('title')[0] ?? columns[0];
    const subtitle = role('subtitle');
    const end = role('end');
    const meta = role('meta');
    const action = role('action'); // interactive controls, rendered outside the row button
    const visible = sorted.slice(0, phoneCount);
    const grouped = group && sort?.id === group.sortId;
    const sections = [];
    visible.forEach((row) => {
      const key = grouped ? group.key(row) : '_';
      const last = sections[sections.length - 1];
      if (last && last.key === key) last.rows.push(row);
      else sections.push({ key, rows: [row] });
    });

    const renderRow = (row) => {
      const id = getRowId(row);
      const person = avatar?.(row);
      const body = (
        <>
          {person && <PersonAvatar name={person.name} id={person.id} size={40} />}
          <div className="data-card__main">
            <div className="data-card__title">{cell(title, row)}</div>
            {subtitle.map((c) => <div key={c.id} className="data-card__subtitle">{cell(c, row)}</div>)}
            {meta.length > 0 && (
              <div className="data-card__meta">
                {meta.map((c) => <span key={c.id}>{c.mobileLabel && `${c.mobileLabel}: `}{cell(c, row)}</span>)}
              </div>
            )}
          </div>
          {end.length > 0 && (
            <div className="data-card__end">
              {end.map((c) => <div key={c.id}>{cell(c, row)}</div>)}
            </div>
          )}
        </>
      );
      return (
        <li key={id} className={`data-card ${selected.includes(id) ? 'is-selected ' : ''}${rowClassName?.(row) ?? ''}`}>
          {selectable && (
            <Checkbox
              checked={selected.includes(id)}
              disabled={!isRowSelectable(row)}
              onChange={() => toggleOne(id)}
              slotProps={{ input: { 'aria-label': `Select ${id}` } }}
            />
          )}
          {onRowClick ? (
            <ButtonBase className="data-card__button" onClick={() => onRowClick(row)}>{body}</ButtonBase>
          ) : <div className="data-card__button">{body}</div>}
          {action.length > 0 && <div className="data-card__action">{action.map((c) => <span key={c.id}>{cell(c, row)}</span>)}</div>}
        </li>
      );
    };

    return (
      <div className={`data-list${loading ? ' data-table--refreshing' : ''}`} aria-label={ariaLabel}>
        {sections.map((sec) => (
          <section key={sec.key} className="data-list__section">
            {grouped && <h3 className="data-list__heading">{group.label(sec.key, sec.rows)}</h3>}
            <ul className="data-cards">{sec.rows.map(renderRow)}</ul>
          </section>
        ))}
        {sorted.length > phoneCount && (
          <Button fullWidth className="data-list__more" onClick={() => setPhoneCount((n) => n + 30)}>
            Show more ({sorted.length - phoneCount} left)
          </Button>
        )}
        {footer}
      </div>
    );
  }

  return (
    <div className={`data-table${loading ? ' data-table--refreshing' : ''}`}>
      <TableContainer>
        <Table size={dense ? 'small' : 'medium'} aria-label={ariaLabel} className="data-table__table">
          <TableHead>
            <TableRow>
              {selectable && (
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    indeterminate={someSelected && !allSelected}
                    checked={allSelected}
                    disabled={!selectableIds.length}
                    onChange={toggleAll}
                    slotProps={{ input: { 'aria-label': 'Select all on this page' } }}
                  />
                </TableCell>
              )}
              {deskColumns.map((col) => (
                <TableCell
                  key={col.id}
                  align={col.align}
                  style={{ width: col.width, whiteSpace: noWrap(col) ? 'nowrap' : undefined }}
                  className={col.hideBelow ? `hide-below-${col.hideBelow}` : undefined}
                  sortDirection={sort?.id === col.id ? sort.direction : false}
                >
                  {col.sortable === false ? col.label : (
                    <TableSortLabel
                      active={sort?.id === col.id}
                      direction={sort?.id === col.id ? sort.direction : 'asc'}
                      onClick={() => handleSort(col.id)}
                    >
                      {col.label}
                    </TableSortLabel>
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {pageRows.map((row) => {
              const id = getRowId(row);
              const isSel = selected.includes(id);
              return (
                <TableRow
                  key={id}
                  hover={Boolean(onRowClick)}
                  selected={isSel}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(row); } : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={`${onRowClick ? 'data-table__row--clickable' : ''} ${rowClassName?.(row) ?? ''}`}
                >
                  {selectable && (
                    <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        size="small"
                        checked={isSel}
                        disabled={!isRowSelectable(row)}
                        onChange={() => toggleOne(id)}
                        slotProps={{ input: { 'aria-label': `Select ${id}` } }}
                      />
                    </TableCell>
                  )}
                  {deskColumns.map((col) => (
                    <TableCell key={col.id} align={col.align} className={col.hideBelow ? `hide-below-${col.hideBelow}` : undefined} style={noWrap(col) ? { whiteSpace: 'nowrap' } : undefined}>
                      {cell(col, row)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {pagination}
      {footer}
    </div>
  );
}
