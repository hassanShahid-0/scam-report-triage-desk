import { useContext } from 'react';
import { AuthContext } from '../context/contexts';

/** Access the current user, role helpers and login/logout functions. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
