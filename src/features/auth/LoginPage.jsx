import { useState } from 'react';
import { Link as RouterLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Checkbox, FormControlLabel, Link, TextField } from '@mui/material';
import { DEMO_ACCOUNTS } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useMutation } from '@/hooks/useApi';
import AuthLayout from './AuthLayout';
import PasswordField from './PasswordField';

export default function LoginPage() {
  const { login, status, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState('');
  const { values, bind, setValues, setErrors } = useForm({ email: '', password: '', remember: true });

  const [submit, pending] = useMutation(async () => {
    setFormError('');
    try {
      await login(values);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      if (!applyServerErrors(err, setErrors)) setFormError(err.message);
    }
  });

  if (status === 'authenticated') return <Navigate to="/" replace />;

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back. Sign in to manage your crew.">
      {sessionExpired && <Alert severity="info" sx={{ mb: 2 }}>Your session ended. Please sign in again.</Alert>}
      <form
        className="auth__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {formError && <Alert severity="error">{formError}</Alert>}
        <TextField label="Email" type="email" autoComplete="username" autoFocus size="medium" {...bind('email')} />
        <PasswordField label="Password" autoComplete="current-password" size="medium" {...bind('password')} />
        <div className="auth__row">
          <FormControlLabel
            control={<Checkbox checked={values.remember} onChange={(e) => setValues((v) => ({ ...v, remember: e.target.checked }))} />}
            label="Keep me signed in for 30 days"
          />
        </div>
        <Button type="submit" variant="contained" size="large" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</Button>
      </form>

      <div className="auth__demo">
        <strong>Demo accounts</strong> (front-end preview with sample data)
        <div className="auth__demo-actions">
          {DEMO_ACCOUNTS.map((a) => (
            <Button key={a.email} size="small" variant="outlined" onClick={() => setValues((v) => ({ ...v, email: a.email, password: a.password }))}>
              Use {a.role === 'admin' ? 'administrator' : 'read-only'} demo
            </Button>
          ))}
        </div>
      </div>

      <p className="auth__switch">
        No account? <Link component={RouterLink} to="/signup">Create one</Link>
      </p>
    </AuthLayout>
  );
}
