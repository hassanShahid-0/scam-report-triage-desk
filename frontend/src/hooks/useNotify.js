import { useContext } from 'react';
import { NotificationContext } from '../context/contexts';

export function useNotify() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotify must be used inside <NotificationProvider>');
  return ctx;
}
