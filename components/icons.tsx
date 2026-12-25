import type { ReactNode } from "react";

function Icon({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

/** 필름 릴 */
export function ReelIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <circle cx="11.5" cy="11.5" r="9" />
      <path d="M11.5 20.5H22" />
      <g fill="currentColor" stroke="none">
        <circle cx="11.5" cy="11.5" r="1.2" />
        <circle cx="11.5" cy="6.5" r="1.8" />
        <circle cx="16.26" cy="9.95" r="1.8" />
        <circle cx="14.44" cy="15.55" r="1.8" />
        <circle cx="8.56" cy="15.55" r="1.8" />
        <circle cx="6.74" cy="9.95" r="1.8" />
      </g>
    </Icon>
  );
}

export function PlusIcon() {
  return <Icon><path d="M4 12h16M12 4v16" /></Icon>;
}

/** 나침반 */
export function CompassIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.8 8.2-1.9 5.7-5.7 1.9 1.9-5.7z" />
    </Icon>
  );
}

export function CloseIcon() {
  return <Icon><path d="M18 6 6 18M6 6l12 12" /></Icon>;
}

export function UndoIcon() {
  return <Icon><path d="M8.5 4.5 4 9l4.5 4.5M4 9h10.5a5.5 5.5 0 0 1 0 11H9" /></Icon>;
}

export function TrashIcon() {
  return <Icon><path d="M4 6h16M9 6V3.5h6V6M18.5 6l-1 14.5h-11L5.5 6M10 10.5v6M14 10.5v6" /></Icon>;
}
