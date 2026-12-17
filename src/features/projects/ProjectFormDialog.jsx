import { useEffect } from 'react';
import { TextField } from '@mui/material';
import { projectsApi } from '@/api';
import FormDialog from '@/components/common/FormDialog';
import SelectField from '@/components/common/SelectField';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useMutation } from '@/hooks/useApi';
import { useNotify } from '@/context/NotifyContext';
import { validateProject } from '@/domain/validation';
import { PROJECT_STATUSES } from '@/domain/constants';
import { todayISO } from '@/domain/dates';

const FIELDS = {
  name: '', clientName: '', siteLocation: '', description: '', startDate: '', expectedEndDate: '', actualEndDate: '', status: 'active', notes: '',
};

export default function ProjectFormDialog({ open, onClose, project, onSaved }) {
  const editing = Boolean(project);
  const notify = useNotify();
  const { values, bind, setErrors, reset, setField } = useForm(FIELDS);

  useEffect(() => {
    if (!open) return;
    if (project) {
      const v = { ...FIELDS };
      for (const k of Object.keys(FIELDS)) v[k] = project[k] ?? '';
      reset(v);
    } else {
      reset({ ...FIELDS, startDate: todayISO() });
    }
  }, [open, project, reset]);

  const [save, saving] = useMutation(async () => {
    const check = validateProject(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    try {
      const saved = editing ? await projectsApi.updateProject(project.id, values) : await projectsApi.createProject(values);
      notify.success(editing ? 'Project updated' : `Project ${saved.id} created`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setErrors)) notify.error(err);
    }
  });

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${project.name}` : 'New project'}
      subtitle={editing ? project.id : 'A project reference is generated automatically.'}
      onSubmit={save}
      submitLabel={editing ? 'Save changes' : 'Create project'}
      pending={saving}
    >
      <div className="form-grid">
        <TextField className="span-2" label="Project name" required autoFocus {...bind('name', { helper: 'e.g. Ruwa subdivision — 120 stands' })} />
        <TextField label="Client (optional)" {...bind('clientName')} />
        <TextField label="Site location / address" required {...bind('siteLocation')} />
        <TextField className="span-2" label="Description (optional)" multiline minRows={2} {...bind('description')} />
        <TextField type="date" label="Start date" {...bind('startDate')} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField type="date" label="Expected completion" {...bind('expectedEndDate')} slotProps={{ inputLabel: { shrink: true } }} />
        <SelectField
          label="Status"
          options={PROJECT_STATUSES}
          {...bind('status')}
          onChange={(e) => {
            setField('status', e.target.value);
            if (e.target.value === 'completed' && !values.actualEndDate) setField('actualEndDate', todayISO());
          }}
        />
        <TextField type="date" label="Actual completion" {...bind('actualEndDate')} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField className="span-2" label="Notes" multiline minRows={2} {...bind('notes')} />
      </div>
    </FormDialog>
  );
}
