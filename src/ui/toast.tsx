import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export interface ToastAction {
  label: string;
  run: () => void;
}
interface Toast {
  id: number;
  message: string;
  actions: ToastAction[];
}

const Ctx = createContext<(message: string, actions?: ToastAction[]) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const nextId = useRef(0);

  const show = useCallback((message: string, actions: ToastAction[] = []) => {
    window.clearTimeout(timer.current);
    setToast({ id: ++nextId.current, message, actions });
  }, []);

  useEffect(() => {
    if (!toast) return;
    // Longer when there is an action (Undo) to reach.
    timer.current = window.setTimeout(() => setToast(null), toast.actions.length ? 6500 : 3500);
    return () => window.clearTimeout(timer.current);
  }, [toast]);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite">
        {toast && (
          <div className="toast" role="status" key={toast.id}>
            <span>{toast.message}</span>
            {toast.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  setToast(null);
                  a.run();
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
