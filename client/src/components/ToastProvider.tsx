import React, { createContext, useContext, useState, useCallback } from "react";

interface ToastContextValue {
  showToast: (msg: string, variant?: "info" | "success" | "error") => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toast, setToast] = useState<{ msg: string; variant: string; visible: boolean }>({
    msg: "",
    variant: "info",
    visible: false,
  });

  const showToast = useCallback((msg: string, variant: "info" | "success" | "error" = "info") => {
    setToast({ msg, variant, visible: true });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className={`saas-toast ${toast.visible ? "show" : ""}`}
        style={{
          backgroundColor:
            toast.variant === "error" ? "var(--margin)" : toast.variant === "success" ? "#1f6f4a" : "var(--ink)",
        }}
        role="status"
        aria-live="polite"
      >
        {toast.msg}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
