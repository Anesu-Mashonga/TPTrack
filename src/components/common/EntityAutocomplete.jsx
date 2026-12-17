import { Autocomplete, TextField } from '@mui/material';
import './EntityAutocomplete.scss';

/**
 * Searchable picker for employees / projects. `options` items need { id, label } plus
 * optional `secondary` text and `trailing` node.
 */
export default function EntityAutocomplete({
  options = [], value, onChange, label, error, helperText, loading, disabled, autoFocus, required, placeholder, clearable = true, inputRef, size,
}) {
  const selected = options.find((o) => o.id === value) ?? null;
  return (
    <Autocomplete
      options={options}
      value={selected}
      onChange={(_, opt) => onChange(opt?.id ?? '')}
      getOptionLabel={(o) => o.label ?? ''}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      groupBy={options.some((o) => o.group) ? (o) => o.group : undefined}
      loading={loading}
      disabled={disabled}
      disableClearable={!clearable}
      autoHighlight
      size={size}
      renderOption={(props, o) => {
        const { key, ...rest } = props;
        return (
          <li key={key} {...rest} className={`${rest.className} entity-option`}>
            <span className="entity-option__text">
              <span className="entity-option__label">{o.label}</span>
              {o.secondary && <span className="entity-option__secondary">{o.secondary}</span>}
            </span>
            {o.trailing && <span className="entity-option__trailing">{o.trailing}</span>}
          </li>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          required={required}
          error={error}
          helperText={helperText}
          autoFocus={autoFocus}
          placeholder={placeholder}
          inputRef={inputRef}
        />
      )}
    />
  );
}
