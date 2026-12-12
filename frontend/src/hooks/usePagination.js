import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Keeps page, page size and list filters in the URL query string, so filters
 * survive a refresh and the browser back button works.
 */
export function usePagination(defaults = {}) {
  const [params, setParams] = useSearchParams();
  const base = useMemo(() => ({ page: 1, limit: 10, ...defaults }), [defaults]);

  const state = useMemo(() => {
    const out = { ...base };
    for (const [key, value] of params.entries()) out[key] = value;
    out.page = Math.max(1, Number(out.page) || 1);
    out.limit = Math.min(50, Math.max(1, Number(out.limit) || base.limit));
    return out;
  }, [params, base]);

  const update = useCallback(
    (changes, { resetPage = true } = {}) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === '' || value === undefined || value === null || value === false) next.delete(key);
            else next.set(key, String(value));
          }
          if (resetPage && !('page' in changes)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setPage = useCallback((page) => update({ page }, { resetPage: false }), [update]);
  const reset = useCallback(() => setParams(new URLSearchParams(), { replace: true }), [setParams]);

  /** Query object for the API: drops empty values. */
  const query = useMemo(() => Object.fromEntries(Object.entries(state).filter(([, v]) => v !== '' && v !== undefined)), [state]);

  return { ...state, state, query, update, setPage, reset };
}
