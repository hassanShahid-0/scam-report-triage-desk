import { useCallback, useMemo, useRef, useState } from 'react';
import { NotificationContext } from './contexts';


const ICONS = { success: 'check-circle-fill text-success', error: 'exclamation-octagon-fill text-danger', warning: 'exclamation-triangle-fill text-warning', info: 'info-circle-fill text-info' };

/**
 * Global success / error messages. Rendered in an aria-live region so screen
 * readers announce them; errors use role="alert" (assertive).
 */
export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (type, message, timeout = type === 'error' ? 7000 : 4500) => {
      if (!message) return;
      const id = nextId.current++;
      setToasts((list) => {
        // Don't stack the same message twice (e.g. two parallel requests failing).
        if (list.some((t) => t.message === message)) return list;
        return [...list.slice(-3), { id, type, message }];
      });
      window.setTimeout(() => dismiss(id), timeout);
    },
    [dismiss],
  );

  const notify = useMemo(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      warning: (m) => push('warning', m),
      info: (m) => push('info', m),
    }),
    [push],
  );

  return (
    <NotificationContext.Provider value={notify}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={`srtd-toast is-${t.type}`} role={t.type === 'error' ? 'alert' : 'status'}>
            <i className={`bi bi-${ICONS[t.type]}`} aria-hidden="true" />
            <div className="small">{t.message}</div>
            <button type="button" className="btn-close btn-sm" aria-label="Dismiss message" onClick={() => dismiss(t.id)} />
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
}
