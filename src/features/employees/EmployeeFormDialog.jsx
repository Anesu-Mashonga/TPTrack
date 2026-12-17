import { useEffect } from 'react';
import { TextField } from '@mui/material';
import { employeesApi } from '@/api';
import FormDialog from '@/components/common/FormDialog';
import SelectField from '@/components/common/SelectField';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useMutation } from '@/hooks/useApi';
import { useNotify } from '@/context/NotifyContext';
import { validateEmployee } from '@/domain/validation';
import { EMPLOYMENT_TYPES, EMPLOYEE_STATUSES, GENDERS } from '@/domain/constants';
import { todayISO } from '@/domain/dates';

const FIELDS = {
  firstName: '', lastName: '', nationalId: '', dateOfBirth: '', gender: '', phone: '', altPhone: '', address: '',
  emergencyName: '', emergencyPhone: '', dateJoined: todayISO(), employmentType: 'casual', occupation: '', status: 'active', notes: '',
};

export default function EmployeeFormDialog({ open, onClose, employee, onSaved }) {
  const editing = Boolean(employee);
  const notify = useNotify();
  const { values, bind, setErrors, reset } = useForm(FIELDS);

  useEffect(() => {
    if (!open) return;
    if (employee) {
      const v = { ...FIELDS };
      for (const k of Object.keys(FIELDS)) v[k] = employee[k] ?? '';
      reset(v);
    } else {
      reset({ ...FIELDS, dateJoined: todayISO() });
    }
  }, [open, employee, reset]);

  const [save, saving] = useMutation(async () => {
    const check = validateEmployee(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    try {
      const saved = editing ? await employeesApi.updateEmployee(employee.id, values) : await employeesApi.createEmployee(values);
      notify.success(editing ? 'Employee updated' : `${saved.fullName} added as ${saved.id}`);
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
      title={editing ? `Edit ${employee.firstName} ${employee.lastName}` : 'Add employee'}
      subtitle={editing ? employee.id : 'An employee ID is generated automatically.'}
      onSubmit={save}
      submitLabel={editing ? 'Save changes' : 'Add employee'}
      pending={saving}
      maxWidth="md"
    >
      <div className="form-grid">
        <p className="form-section-title span-2">Personal</p>
        <TextField label="First name" required autoFocus {...bind('firstName')} />
        <TextField label="Last name" required {...bind('lastName')} />
        <TextField label="National ID (optional)" {...bind('nationalId')} />
        <TextField type="date" label="Date of birth (optional)" {...bind('dateOfBirth')} slotProps={{ inputLabel: { shrink: true } }} />
        <SelectField label="Gender (optional)" options={GENDERS} allLabel="Not specified" allValue="" {...bind('gender')} />

        <p className="form-section-title span-2">Contact</p>
        <TextField label="Phone number" required type="tel" {...bind('phone')} slotProps={{ htmlInput: { inputMode: 'tel', autoComplete: 'tel' } }} />
        <TextField label="Alternative phone (optional)" type="tel" {...bind('altPhone')} slotProps={{ htmlInput: { inputMode: 'tel' } }} />
        <TextField className="span-2" label="Residential address" required {...bind('address')} />
        <TextField label="Emergency contact (optional)" {...bind('emergencyName')} />
        <TextField label="Emergency phone (optional)" type="tel" {...bind('emergencyPhone')} slotProps={{ htmlInput: { inputMode: 'tel' } }} />

        <p className="form-section-title span-2">Employment</p>
        <TextField type="date" label="Date joined" required {...bind('dateJoined')} slotProps={{ inputLabel: { shrink: true } }} />
        <SelectField label="Employment type" required options={EMPLOYMENT_TYPES} {...bind('employmentType')} />
        <TextField label="Occupation / job title" required {...bind('occupation', { helper: 'e.g. Chainman, Survey assistant' })} />
        <SelectField label="Status" options={EMPLOYEE_STATUSES} {...bind('status', { helper: editing ? 'Inactive employees keep all history but cannot get new work' : undefined })} />
        <TextField className="span-2" label="Notes" multiline minRows={2} {...bind('notes')} />
      </div>
    </FormDialog>
  );
}
