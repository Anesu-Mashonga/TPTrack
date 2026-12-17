import { useMemo } from 'react';
import { employeesApi, projectsApi, workApi } from '@/api';
import { useApi } from './useApi';
import { useSettings } from '@/context/SettingsContext';

/** Picker options shared by forms and filters. */
export function useEmployeeOptions({ includeInactive = false, enabled = true } = {}) {
  const { formatMoney } = useSettings();
  const q = useApi(() => employeesApi.listEmployeeOptions({ includeInactive }), [includeInactive], { enabled });
  const options = useMemo(() => (q.data ?? []).map((e) => ({
    ...e,
    label: e.fullName,
    secondary: `${e.id} · ${e.occupation}${e.status === 'inactive' ? ' · inactive' : ''}`,
    trailing: e.outstandingMinor > 0 ? `${formatMoney(e.outstandingMinor)} owed` : undefined,
  })), [q.data, formatMoney]);
  return { ...q, options };
}

export function useProjectOptions({ enabled = true } = {}) {
  const q = useApi(() => projectsApi.listProjectOptions(), [], { enabled });
  const options = useMemo(() => (q.data ?? []).map((p) => ({
    ...p,
    label: p.name,
    secondary: `${p.id}${p.clientName ? ` · ${p.clientName}` : ''}`,
    trailing: p.status === 'completed' ? 'completed' : undefined,
  })), [q.data]);
  return { ...q, options };
}

export function useWorkSuggestions({ enabled = true } = {}) {
  const q = useApi(() => workApi.getWorkSuggestions(), [], { enabled });
  return q.data ?? { locations: [], descriptions: [], clients: [] };
}
