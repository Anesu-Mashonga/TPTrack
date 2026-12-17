export const EMPLOYMENT_TYPES = [
  { value: 'casual', label: 'Casual' },
  { value: 'contract', label: 'Contract' },
  { value: 'permanent', label: 'Permanent' },
];

export const EMPLOYEE_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export const GENDERS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
  { value: 'undisclosed', label: 'Prefer not to say' },
];

export const WORK_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'approved', label: 'Approved' },
  { value: 'voided', label: 'Voided' },
];

export const PROJECT_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'other', label: 'Other' },
];

export const PAYMENT_STATUSES = [
  { value: 'completed', label: 'Completed' },
  { value: 'voided', label: 'Voided' },
];

export const DATE_FORMATS = [
  { value: 'DD MMM YYYY', label: '17 Dec 2026' },
  { value: 'DD/MM/YYYY', label: '17/12/2026' },
  { value: 'MM/DD/YYYY', label: '12/17/2026' },
  { value: 'YYYY-MM-DD', label: '2026-12-17' },
];

export const TIME_FORMATS = [
  { value: '24h', label: '24-hour (14:30)' },
  { value: '12h', label: '12-hour (2:30 PM)' },
];

export const COMMON_CURRENCIES = ['USD', 'ZWG', 'ZAR', 'BWP', 'ZMW', 'MZN', 'KES', 'NGN', 'GBP', 'EUR'];

/** Look up a label from one of the option lists above. */
export function labelOf(list, value) {
  return list.find((o) => o.value === value)?.label ?? value ?? '';
}
