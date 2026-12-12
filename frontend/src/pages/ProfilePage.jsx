import { useState } from 'react';
import { getFieldErrors } from '../api/client';
import { authApi } from '../api/endpoints';
import FormField from '../components/FormField';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { useNotify } from '../hooks/useNotify';
import { formatDate } from '../utils/format';
import { focusFirstError, validatePassword } from '../utils/validation';

export default function ProfilePage() {
  const { user, setUser, startSession, isOfficer } = useAuth();
  const notify = useNotify();
  const [name, setName] = useState(user.fullName);
  const [nameError, setNameError] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [savingPw, setSavingPw] = useState(false);

  const saveName = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) return setNameError('Enter 2 to 100 characters');
    setSavingName(true);
    try {
      setUser(await authApi.updateProfile({ fullName: trimmed }));
      setNameError(null);
      notify.success('Name updated.');
    } catch (err) {
      setNameError(getFieldErrors(err).fullName ?? null);
    } finally {
      setSavingName(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    const next = {};
    if (!pw.currentPassword) next.currentPassword = 'Enter your current password';
    const problem = validatePassword(pw.newPassword);
    if (problem) next.newPassword = problem;
    if (pw.confirm !== pw.newPassword) next.confirm = 'The new passwords do not match';
    setPwErrors(next);
    if (Object.keys(next).length) return focusFirstError(next);
    setSavingPw(true);
    try {
      const result = await authApi.changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      startSession(result); // old tokens are revoked by the server; keep this tab signed in
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      notify.success('Password changed. Other devices have been signed out.');
    } catch (err) {
      const fields = getFieldErrors(err);
      setPwErrors(fields);
      focusFirstError(fields);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <>
      <PageHeader title="Your profile" subtitle="Account details and sign-in settings." />
      <div className="row g-4">
        <div className="col-12 col-lg-5">
          <section className="panel" aria-labelledby="account-title">
            <div className="panel-head"><h2 id="account-title">Account</h2></div>
            <div className="panel-body">
              <dl className="facts mb-4">
                <dt>Email</dt><dd>{user.email}</dd>
                <dt>Role</dt><dd>{isOfficer ? 'Case officer' : 'Reporter'}</dd>
                <dt>Member since</dt><dd>{formatDate(user.createdAt)}</dd>
              </dl>
              <form onSubmit={saveName} noValidate>
                <FormField name="fullName" label="Full name" required value={name} onChange={(e) => { setName(e.target.value); setNameError(null); }} error={nameError} />
                <button type="submit" className="btn btn-primary" disabled={savingName || name.trim() === user.fullName}>
                  {savingName && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                  Save name
                </button>
              </form>
            </div>
          </section>
        </div>
        <div className="col-12 col-lg-7">
          <section className="panel" aria-labelledby="pw-title">
            <div className="panel-head"><h2 id="pw-title">Change password</h2></div>
            <form className="panel-body" onSubmit={changePassword} noValidate>
              <FormField name="currentPassword" type="password" label="Current password" autoComplete="current-password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={pwErrors.currentPassword} />
              <FormField name="newPassword" type="password" label="New password" autoComplete="new-password" required value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={pwErrors.newPassword} hint="At least 8 characters, with a letter and a digit." />
              <FormField name="confirm" type="password" label="Confirm new password" autoComplete="new-password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={pwErrors.confirm} />
              <p className="small text-muted-strong">Changing your password signs you out everywhere else.</p>
              <button type="submit" className="btn btn-primary" disabled={savingPw}>
                {savingPw && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                Change password
              </button>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
