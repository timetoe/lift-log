import { useEffect, useState, type FocusEvent } from 'react';
import { fmtNum } from '../lib/format';
import { Icon } from './Icon';

function parse(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
}

function selectAll(e: FocusEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  // iOS Safari ignores select() during focus; defer it.
  setTimeout(() => {
    try {
      el.setSelectionRange(0, el.value.length);
    } catch {
      /* ignore */
    }
  }, 0);
}

interface Props {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  decimal?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel: string;
  disabled?: boolean;
}

/** Text input with a numeric keypad. Keeps the raw text while typing ("60." stays "60."). */
export function NumberInput({ value, onChange, decimal, placeholder, className, ariaLabel, disabled }: Props) {
  const [text, setText] = useState(value == null ? '' : fmtNum(value));

  useEffect(() => {
    if (parse(text) !== value) setText(value == null ? '' : fmtNum(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      className={`num-input ${className ?? ''}`}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      pattern={decimal ? undefined : '[0-9]*'}
      autoComplete="off"
      enterKeyHint="done"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={text}
      disabled={disabled}
      onFocus={selectAll}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onChange={(e) => {
        let t = e.target.value.replace(',', '.');
        t = decimal ? t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : t.replace(/[^0-9]/g, '');
        setText(t);
        onChange(parse(t));
      }}
    />
  );
}

/** Weight input with − / + steppers beside it. */
export function WeightInput({
  value,
  onChange,
  step,
  ariaLabel,
  disabled,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  step: number;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const bump = (dir: 1 | -1) => {
    const next = Math.max(0, Math.round(((value ?? 0) + dir * step) * 1000) / 1000);
    onChange(next);
  };
  return (
    <div className="stepper">
      <button type="button" className="stepper-btn" onClick={() => bump(-1)} aria-label="Decrease weight" disabled={disabled}>
        <Icon name="minus" size={18} />
      </button>
      <NumberInput value={value} onChange={onChange} decimal ariaLabel={ariaLabel} placeholder="0" disabled={disabled} />
      <button type="button" className="stepper-btn" onClick={() => bump(1)} aria-label="Increase weight" disabled={disabled}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
