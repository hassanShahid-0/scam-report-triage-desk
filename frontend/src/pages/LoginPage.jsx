import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getErrorMessage, getFieldErrors } from '../api/client';
import AlertMessage from '../components/AlertMessage';
import FormField from '../components/FormField';
import { useAuth } from '../hooks/useAuth';
import { useNotify } from '../hooks/useNotify';
import { focusFirstError, validateEmail } from '../utils/validation';
import AuthLayout from './AuthLayout';

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const onChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: undefined });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    const emailError = validateEmail(form.email);
    if (emailError) next.email = emailError;
    if (!form.password) next.password = 'Enter your password';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return focusFirstError(next);

    setSubmitting(true);
    try {
      const user = await login(form.email.trim(), form.password);
      notify.success(`Welcome back, ${user.fullName.split(' ')[0]}.`);
      navigate(location.state?.from?.pathname ?? '/dashboard', { replace: true });
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="h3 mb-1">Log in</h2>
      <p className="text-muted-strong mb-4">Use the email and password you registered with.</p>
      {formError && <AlertMessage>{formError}</AlertMessage>}
      <form onSubmit={onSubmit} noValidate>
        <FormField name="email" type="email" label="Email" autoComplete="email" required value={form.email} onChange={onChange} error={errors.email} />
        <FormField name="password" type="password" label="Password" autoComplete="current-password" required value={form.password} onChange={onChange} error={errors.password} />
        <button type="submit" className="btn btn-primary w-100" disabled={submitting}>
          {submitting && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          Log in
        </button>
      </form>
      <p className="mt-4 mb-0">
        New here? <Link to="/register">Create a reporter account</Link>
      </p>
      <details className="mt-4 small">
        <summary className="text-muted-strong">Demo accounts (synthetic data)</summary>
        <p className="mt-2 mb-1">Password for all: <code>Demo@1234</code></p>
        <ul className="mb-0">
          <li>Case officer: <code>officer1@srtd.test</code></li>
          <li>Reporter: <code>reporter1@srtd.test</code></li>
        </ul>
      </details>
    </AuthLayout>
  );
}
