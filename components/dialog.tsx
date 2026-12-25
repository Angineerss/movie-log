"use client";

import { type ReactNode, useEffect, useRef } from "react";

type Props = { label: string; className: string; opening?: string | null; onClose: () => void; children: ReactNode };

export function Dialog({ label, className, opening, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      data-opening={opening ?? undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      {children}
    </dialog>
  );
}
