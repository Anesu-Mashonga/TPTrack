import {
  EMPLOYMENT_TYPES, EMPLOYEE_STATUSES, GENDERS, PROJECT_STATUSES, PAYMENT_METHODS,
  DATE_FORMATS, TIME_FORMATS,
} from './constants.js';
import { isValidISODate, isValidTime, todayISO, hoursBetween } from './dates.js';
import { toMinor, isValidCurrency } from './money.js';

// Central validation used by BOTH the forms (instant feedback) and the mock API
// (authoritative "server-side" enforcement). Each validator returns
// { ok, errors: { field: message }, value: normalised object }.

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const oneOf = (list, v) => list.some((o) => o.value === v);
const PHONE = /^\+?[0-9][0-9\s\-()]{6,19}$/;
const MAX_AMOUNT_MINOR = 100_000_000_00;

function result(errors, value) {
  return { ok: Object.keys(errors).length === 0, errors, value };
}

function requireText(errors, value, field, label, max = 120) {
  if (!value) errors[field] = `${label} is required`;
  else if (value.length > max) errors[field] = `${label} must be ${max} characters or fewer`;
}

function optionalText(errors, value, field, label, max = 120) {
  if (value && value.length > max) errors[field] = `${label} must be ${max} characters or fewer`;
}

function validAmount(errors, raw, currency, field = 'amount') {
  const minor = toMinor(raw, currency);
  if (raw === '' || raw == null) errors[field] = 'Amount is required';
  else if (Number.isNaN(minor)) errors[field] = 'Enter a valid amount (e.g. 25 or 25.50)';
  else if (minor <= 0) errors[field] = 'Amount must be greater than zero';
  else if (minor > MAX_AMOUNT_MINOR) errors[field] = 'Amount is unrealistically large';
  return minor;
}

export function validateEmployee(input) {
  const errors = {};
  const v = {
    firstName: str(input.firstName),
    lastName: str(input.lastName),
    nationalId: str(input.nationalId).toUpperCase(),
    dateOfBirth: str(input.dateOfBirth) || null,
    gender: str(input.gender) || null,
    phone: str(input.phone),
    altPhone: str(input.altPhone),
    address: str(input.address),
    emergencyName: str(input.emergencyName),
    emergencyPhone: str(input.emergencyPhone),
    dateJoined: str(input.dateJoined),
    employmentType: str(input.employmentType),
    occupation: str(input.occupation),
    status: str(input.status) || 'active',
    notes: str(input.notes),
  };
  requireText(errors, v.firstName, 'firstName', 'First name', 60);
  requireText(errors, v.lastName, 'lastName', 'Last name', 60);
  optionalText(errors, v.nationalId, 'nationalId', 'National ID', 30);
  if (v.dateOfBirth) {
    if (!isValidISODate(v.dateOfBirth)) errors.dateOfBirth = 'Enter a valid date';
    else if (v.dateOfBirth >= todayISO()) errors.dateOfBirth = 'Date of birth must be in the past';
  }
  if (v.gender && !oneOf(GENDERS, v.gender)) errors.gender = 'Choose a valid option';
  if (!v.phone) errors.phone = 'Phone number is required';
  else if (!PHONE.test(v.phone)) errors.phone = 'Enter a valid phone number';
  if (v.altPhone && !PHONE.test(v.altPhone)) errors.altPhone = 'Enter a valid phone number';
  requireText(errors, v.address, 'address', 'Address', 200);
  optionalText(errors, v.emergencyName, 'emergencyName', 'Emergency contact', 80);
  if (v.emergencyPhone && !PHONE.test(v.emergencyPhone)) errors.emergencyPhone = 'Enter a valid phone number';
  if (!v.dateJoined) errors.dateJoined = 'Date joined is required';
  else if (!isValidISODate(v.dateJoined)) errors.dateJoined = 'Enter a valid date';
  if (!oneOf(EMPLOYMENT_TYPES, v.employmentType)) errors.employmentType = 'Choose an employment type';
  requireText(errors, v.occupation, 'occupation', 'Occupation', 80);
  if (!oneOf(EMPLOYEE_STATUSES, v.status)) errors.status = 'Choose a status';
  optionalText(errors, v.notes, 'notes', 'Notes', 1000);
  return result(errors, v);
}

export function validateProject(input) {
  const errors = {};
  const v = {
    name: str(input.name),
    clientName: str(input.clientName),
    siteLocation: str(input.siteLocation),
    description: str(input.description),
    startDate: str(input.startDate) || null,
    expectedEndDate: str(input.expectedEndDate) || null,
    actualEndDate: str(input.actualEndDate) || null,
    status: str(input.status) || 'active',
    notes: str(input.notes),
  };
  requireText(errors, v.name, 'name', 'Project name', 120);
  optionalText(errors, v.clientName, 'clientName', 'Client name', 120);
  requireText(errors, v.siteLocation, 'siteLocation', 'Site location', 200);
  optionalText(errors, v.description, 'description', 'Description', 1000);
  for (const f of ['startDate', 'expectedEndDate', 'actualEndDate']) {
    if (v[f] && !isValidISODate(v[f])) errors[f] = 'Enter a valid date';
  }
  if (v.startDate && v.expectedEndDate && v.expectedEndDate < v.startDate) {
    errors.expectedEndDate = 'Must be on or after the start date';
  }
  if (v.startDate && v.actualEndDate && v.actualEndDate < v.startDate) {
    errors.actualEndDate = 'Must be on or after the start date';
  }
  if (!oneOf(PROJECT_STATUSES, v.status)) errors.status = 'Choose a status';
  optionalText(errors, v.notes, 'notes', 'Notes', 1000);
  return result(errors, v);
}

export function validateWorkRecord(input, { currency = 'USD' } = {}) {
  const errors = {};
  const v = {
    employeeId: str(input.employeeId),
    date: str(input.date),
    projectId: str(input.projectId) || null,
    clientName: str(input.clientName),
    location: str(input.location),
    description: str(input.description),
    currency: str(input.currency) || currency,
    startTime: str(input.startTime) || null,
    endTime: str(input.endTime) || null,
    notes: str(input.notes),
    status: str(input.status) || 'approved',
  };
  if (!v.employeeId) errors.employeeId = 'Choose an employee';
  if (!v.date) errors.date = 'Work date is required';
  else if (!isValidISODate(v.date)) errors.date = 'Enter a valid date';
  else if (v.date > todayISO()) errors.date = 'Work cannot be recorded for a future date';
  optionalText(errors, v.clientName, 'clientName', 'Client name', 120);
  requireText(errors, v.location, 'location', 'Location / site', 200);
  requireText(errors, v.description, 'description', 'Work description', 500);
  if (!isValidCurrency(v.currency)) errors.currency = 'Invalid currency';
  v.amountMinor = validAmount(errors, input.amount, v.currency);
  if (v.startTime && !isValidTime(v.startTime)) errors.startTime = 'Use HH:MM';
  if (v.endTime && !isValidTime(v.endTime)) errors.endTime = 'Use HH:MM';
  if (v.startTime && v.endTime && !errors.startTime && !errors.endTime && hoursBetween(v.startTime, v.endTime) === null) {
    errors.endTime = 'End time must be after start time';
  }
  v.hoursWorked = hoursBetween(v.startTime, v.endTime);
  if (!['draft', 'approved'].includes(v.status)) errors.status = 'New records must be Draft or Approved';
  optionalText(errors, v.notes, 'notes', 'Notes', 1000);
  return result(errors, v);
}

export function validatePayment(input, { currency = 'USD' } = {}) {
  const errors = {};
  const v = {
    employeeId: str(input.employeeId),
    date: str(input.date),
    currency: str(input.currency) || currency,
    method: str(input.method),
    transactionRef: str(input.transactionRef),
    notes: str(input.notes),
  };
  if (!v.employeeId) errors.employeeId = 'Choose an employee';
  if (!v.date) errors.date = 'Payment date is required';
  else if (!isValidISODate(v.date)) errors.date = 'Enter a valid date';
  else if (v.date > todayISO()) errors.date = 'Payment date cannot be in the future';
  if (!isValidCurrency(v.currency)) errors.currency = 'Invalid currency';
  v.amountMinor = validAmount(errors, input.amount, v.currency);
  if (!oneOf(PAYMENT_METHODS, v.method)) errors.method = 'Choose a payment method';
  optionalText(errors, v.transactionRef, 'transactionRef', 'Transaction reference', 60);
  optionalText(errors, v.notes, 'notes', 'Notes', 500);
  return result(errors, v);
}

export function validateSettings(input) {
  const errors = {};
  const v = {
    businessName: str(input.businessName),
    contactPhone: str(input.contactPhone),
    contactEmail: str(input.contactEmail),
    address: str(input.address),
    currency: str(input.currency).toUpperCase(),
    dateFormat: str(input.dateFormat),
    timeFormat: str(input.timeFormat),
    defaultReportPeriod: str(input.defaultReportPeriod),
    weekStartsOn: 'monday',
  };
  requireText(errors, v.businessName, 'businessName', 'Business name', 120);
  if (v.contactPhone && !PHONE.test(v.contactPhone)) errors.contactPhone = 'Enter a valid phone number';
  if (v.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.contactEmail)) errors.contactEmail = 'Enter a valid email';
  optionalText(errors, v.address, 'address', 'Address', 200);
  if (!isValidCurrency(v.currency)) errors.currency = 'Enter a valid ISO currency code (e.g. USD)';
  if (!oneOf(DATE_FORMATS, v.dateFormat)) errors.dateFormat = 'Choose a date format';
  if (!oneOf(TIME_FORMATS, v.timeFormat)) errors.timeFormat = 'Choose a time format';
  if (!v.defaultReportPeriod) errors.defaultReportPeriod = 'Choose a default period';
  return result(errors, v);
}

export function validatePassword(password, field = 'password') {
  const errors = {};
  const p = password ?? '';
  if (p.length < 8) errors[field] = 'Use at least 8 characters';
  else if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) errors[field] = 'Include at least one letter and one number';
  return result(errors, p);
}

export function validateSignup(input) {
  const errors = {};
  const v = {
    name: str(input.name),
    email: str(input.email).toLowerCase(),
    password: input.password ?? '',
  };
  requireText(errors, v.name, 'name', 'Name', 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.email = 'Enter a valid email address';
  Object.assign(errors, validatePassword(v.password).errors);
  if (input.confirmPassword !== undefined && input.confirmPassword !== v.password) {
    errors.confirmPassword = 'Passwords do not match';
  }
  return result(errors, v);
}
