import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage, getFieldErrors } from '../api/client';
import AlertMessage from '../components/AlertMessage';
import FormField from '../components/FormField';
import { useAuth } from '../hooks/useAuth';
import { useNotify } from '../hooks/useNotify';
import { focusFirstError, validateEmail, validatePassword } from '../utils/validation';
import AuthLayout from './AuthLayout';

export default function RegisterPage() {
  const { register, isAuthenticated } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const onChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: undefined });
  };

  const validate = () => {
    const next = {};
    const name = form.fullName.trim();
    if (name.length < 2 || name.length > 100) next.fullName = 'Enter your full name (2 to 100 characters)';
    const emailError = validateEmail(form.email);
    if (emailError) next.email = emailError;
    const passwordError = validatePassword(form.password);
    if (passwordError) next.password = passwordError;
    if (form.confirmPassword !== form.password) next.confirmPassword = 'The passwords do not match';
    return next;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return focusFirstError(next);

    setSubmitting(true);
    try {
      await register({ fullName: form.fullName.trim(), email: form.email.trim(), password: form.password });
      notify.success('Account created. You can now report a scam.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const fields = getFieldErrors(err);
      if (err.response?.status === 409) fields.email = 'An account with this email already exists. Log in instead.';
      setErrors(fields);
      if (!Object.keys(fields).length) setFormError(getErrorMessage(err));
      focusFirstError(fields);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <h2 className="h3 mb-1">Create a reporter account</h2>
      <p className="text-muted-strong mb-4">You need an account to file reports and follow their progress.</p>
      {formError && <AlertMessage>{formError}</AlertMessage>}
      <form onSubmit={onSubmit} noValidate>
        <FormField name="fullName" label="Full name" autoComplete="name" required value={form.fullName} onChange={onChange} error={errors.fullName} />
        <FormField name="email" type="email" label="Email" autoComplete="email" required value={form.email} onChange={onChange} error={errors.email} />
        <FormField
          name="password"
          type="password"
          label="Password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={onChange}
          error={errors.password}
          hint="At least 8 characters, with a letter and a digit."
        />
        <FormField name="confirmPassword" type="password" label="Confirm password" autoComplete="new-password" required value={form.confirmPassword} onChange={onChange} error={errors.confirmPassword} />
        <button type="submit" className="btn btn-primary w-100" disabled={submitting}>
          {submitting && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          Create account
        </button>
      </form>
      <p className="mt-4 mb-0">
        Already registered? <Link to="/login">Log in</Link>
      </p>
    </AuthLayout>
  );
}
