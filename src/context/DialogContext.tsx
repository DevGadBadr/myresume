'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Modal from '@/components/ui/Modal';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface AlertOptions {
  title: string;
  message: string;
  confirmLabel?: string;
}

type ActiveDialog =
  | (ConfirmOptions & { kind: 'confirm' })
  | (AlertOptions & { kind: 'alert' });

interface DialogContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: AlertOptions) => Promise<void>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const resolveRef = useRef<((value: boolean) => void) | null>(null);

  const closeWith = useCallback((value: boolean) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setDialog(null);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolveRef.current?.(false);
      resolveRef.current = resolve;
      setDialog({ kind: 'confirm', ...options });
    });
  }, []);

  const alert = useCallback((options: AlertOptions) => {
    return new Promise<void>((resolve) => {
      resolveRef.current?.(false);
      resolveRef.current = () => resolve();
      setDialog({ kind: 'alert', ...options });
    });
  }, []);

  const value = useMemo(() => ({ confirm, alert }), [confirm, alert]);

  const confirmLabel =
    dialog?.kind === 'confirm'
      ? dialog.confirmLabel ?? 'Confirm'
      : dialog?.confirmLabel ?? 'OK';
  const cancelLabel = dialog?.kind === 'confirm' ? dialog.cancelLabel ?? 'Cancel' : 'Cancel';
  const isDanger = dialog?.kind === 'confirm' && Boolean(dialog.danger);

  return (
    <DialogContext.Provider value={value}>
      {children}
      <Modal
        open={dialog !== null}
        title={dialog?.title ?? ''}
        onClose={() => closeWith(false)}
        actions={
          dialog?.kind === 'alert' ? (
            <button
              type="button"
              onClick={() => closeWith(true)}
              className="rounded bg-[var(--resume-text)] px-3 py-1.5 text-xs text-[var(--resume-paper)] transition-colors hover:opacity-85"
            >
              {confirmLabel}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => closeWith(false)}
                className="rounded border border-[var(--resume-border)] px-3 py-1.5 text-xs text-[var(--resume-text)] transition-colors hover:bg-[var(--resume-hover)]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => closeWith(true)}
                className={
                  isDanger
                    ? 'rounded border border-[var(--resume-danger)] bg-[var(--resume-danger)] px-3 py-1.5 text-xs text-white transition-colors hover:opacity-90'
                    : 'rounded bg-[var(--resume-text)] px-3 py-1.5 text-xs text-[var(--resume-paper)] transition-colors hover:opacity-85'
                }
              >
                {confirmLabel}
              </button>
            </>
          )
        }
      >
        {dialog?.message}
      </Modal>
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return context;
}
