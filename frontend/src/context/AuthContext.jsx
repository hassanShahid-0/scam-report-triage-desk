import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './contexts';
import { registerApiHandlers, TOKEN_KEY } from '../api/client';
import { authApi } from '../api/endpoints';
import { useNotify } from '../hooks/useNotify';


/**
 * Holds the logged-in user and JWT. The token lives in localStorage so a page
 * refresh keeps the session; on load the app calls GET /auth/me to restore the user.
 */
export function AuthProvider({ children }) {
  const notify = useNotify();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(() => !!localStorage.getItem(TOKEN_KEY));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const startSession = useCallback((result) => {
    localStorage.setItem(TOKEN_KEY, result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
    return result.user;
  }, []);

  // Axios 401 handler: token expired or revoked -> back to login.
  useEffect(() => {
    registerApiHandlers({
      onUnauthorized: () => {
        if (localStorage.getItem(TOKEN_KEY)) notify.warning('Your session has ended. Log in again to continue.');
        clearSession();
      },
      onError: (message) => notify.error(message),
    });
  }, [clearSession, notify]);

  // Restore the session on first load.
  useEffect(() => {
    if (!token || user) {
      setInitializing(false);
      return;
    }
    let cancelled = false;
    authApi
      .me()
      .then((me) => !cancelled && setUser(me))
      .catch(() => !cancelled && clearSession())
      .finally(() => !cancelled && setInitializing(false));
    return () => {
      cancelled = true;
    };
  }, [token, user, clearSession]);

  const login = useCallback(async (email, password) => startSession(await authApi.login({ email, password })), [startSession]);

  const register = useCallback(async (data) => startSession(await authApi.register(data)), [startSession]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout(); // bumps tokenVersion on the server: every old token is now invalid
    } catch {
      /* already logged out or offline - clear locally anyway */
    }
    clearSession();
    notify.success('You have been logged out.');
  }, [clearSession, notify]);

  const value = useMemo(
    () => ({
      user,
      token,
      initializing,
      isAuthenticated: !!user,
      isOfficer: user?.role === 'OFFICER',
      login,
      register,
      logout,
      setUser,
      startSession,
    }),
    [user, token, initializing, login, register, logout, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
