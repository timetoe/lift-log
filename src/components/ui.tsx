import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from './Icon';

/** Sticky page header. `back` shows a back button (navigates -1 or to a path). */
export function TopBar({
  title,
  back,
  right,
  large,
}: {
  title: ReactNode;
  back?: true | string;
  right?: ReactNode;
  large?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <header className={`topbar ${large ? 'topbar-large' : ''}`}>
      <div className="topbar-row">
        <div className="topbar-side">
          {back && (
            <button
              className="btn-plain back-btn"
              onClick={() => (back === true ? navigate(-1) : navigate(back))}
              aria-label="Back"
            >
              <Icon name="back" />
            </button>
          )}
        </div>
        {large ? <span /> : <h1 className="topbar-title">{title}</h1>}
        <div className="topbar-side topbar-right">{right}</div>
      </div>
      {large && <h1 className="large-title">{title}</h1>}
    </header>
  );
}

export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        {title && <div className="sheet-title">{title}</div>}
        {children}
      </div>
    </div>
  );
}

export interface SheetAction {
  label: string;
  onClick: () => void;
  danger?: boolean;
  hidden?: boolean;
}

/** iOS-style action sheet. */
export function ActionSheet({ open, onClose, title, actions }: { open: boolean; onClose: () => void; title?: string; actions: SheetAction[] }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="action-list">
        {actions
          .filter((a) => !a.hidden)
          .map((a) => (
            <button
              key={a.label}
              className={`action-item ${a.danger ? 'danger' : ''}`}
              onClick={() => {
                onClose();
                a.onClick();
              }}
            >
              {a.label}
            </button>
          ))}
      </div>
      <button className="action-item action-cancel" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
          type="button"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T | null;
  options: readonly T[];
  onChange: (v: T | null) => void;
}) {
  return (
    <div className="chips" role="toolbar" aria-label="Filter by muscle group">
      <button className={`chip ${value === null ? 'active' : ''}`} onClick={() => onChange(null)}>
        All
      </button>
      {options.map((o) => (
        <button key={o} className={`chip ${value === o ? 'active' : ''}`} onClick={() => onChange(value === o ? null : o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}
