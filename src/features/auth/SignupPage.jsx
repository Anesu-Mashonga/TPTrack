import { Link as RouterLink, Navigate, useNavigate } from 'react-router-dom';
import { Alert, Button, Link, TextField } from '@mui/material';
import { useAuth } from '@/context/AuthContext';
import { useNotify } from '@/context/NotifyContext';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useMutation } from '@/hooks/useApi';
import { validateSignup } from '@/domain/validation';
import AuthLayout from './AuthLayout';
import PasswordField from './PasswordField';

export default function SignupPage() {
  const { signup, status } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const { values, bind, setErrors } = useForm({ name: '', email: '', password: '', confirmPassword: '' });

  const [submit, pending] = useMutation(async () => {
    const check = validateSignup(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    try {
      const user = await signup(values);
      notify.success(user.role === 'admin' ? 'Account created. You are the administrator.' : 'Account created with read-only access.');
      navigate('/', { replace: true });
    } catch (err) {
      if (!applyServerErrors(err, setErrors)) notify.error(err);
    }
  });

  if (status === 'authenticated') return <Navigate to="/" replace />;

  return (
    <AuthLayout title="Create account" subtitle="For office staff who need to view records.">
      <Alert severity="info" sx={{ mb: 2 }}>
        New accounts start as <strong>read-only</strong>. The administrator can grant full access in Settings.
      </Alert>
      <form
        className="auth__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField label="Full name" autoComplete="name" autoFocus size="medium" {...bind('name')} />
        <TextField label="Email" type="email" autoComplete="email" size="medium" {...bind('email')} />
        <PasswordField label="Password" autoComplete="new-password" size="medium" {...bind('password', { helper: 'At least 8 characters, with a letter and a number' })} />
        <PasswordField label="Confirm password" autoComplete="new-password" size="medium" {...bind('confirmPassword')} />
        <Button type="submit" variant="contained" size="large" disabled={pending}>{pending ? 'Creating account…' : 'Create account'}</Button>
      </form>
      <p className="auth__switch">
        Already have an account? <Link component={RouterLink} to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
