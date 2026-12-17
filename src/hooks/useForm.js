import { useCallback, useRef, useState } from 'react';

/**
 * Minimal controlled-form helper.
 * bind('field') spreads value/onChange/error/helperText onto a MUI TextField.
 */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const initialRef = useRef(initial);

  const setField = useCallback((name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  }, []);

  const bind = (name, { helper } = {}) => ({
    name,
    value: values[name] ?? '',
    onChange: (e) => setField(name, e?.target ? e.target.value : e),
    error: Boolean(errors[name]),
    helperText: errors[name] || helper || undefined,
  });

  const reset = useCallback((next = initialRef.current) => {
    initialRef.current = next;
    setValues(next);
    setErrors({});
  }, []);

  const isDirty = JSON.stringify(values) !== JSON.stringify(initialRef.current);

  return { values, setValues, setField, errors, setErrors, bind, reset, isDirty };
}

/** Apply an ApiError's field errors to a form; returns true if any were applied. */
export function applyServerErrors(err, setErrors) {
  if (err?.fieldErrors && Object.keys(err.fieldErrors).length) {
    setErrors(err.fieldErrors);
    return true;
  }
  return false;
}
