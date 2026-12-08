import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';

interface HoldButtonProps {
  children: ReactNode;
  onConfirm: () => void;
  /** How long to hold, in milliseconds. */
  holdMs?: number;
  disabled?: boolean;
  busy?: boolean;
}

/**
 * For a bigger spend: press and hold, and the button fills up. Let go early and nothing happens.
 * Keyboard and screen-reader users just press Enter or Space (a hold cannot be done that way).
 */
export function HoldButton({ children, onConfirm, holdMs = 700, disabled, busy }: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const cancel = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };

  const begin = () => {
    if (disabled || busy) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      try {
        navigator.vibrate?.(25);
      } catch {
        /* not supported */
      }
      onConfirm();
    }, holdMs);
  };

  // A click that did not come from a finger or mouse (detail 0) is a keyboard or screen-reader press.
  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0 && !disabled && !busy) onConfirm();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ') event.preventDefault(); // the click comes on key up
  };

  return (
    <button
      type="button"
      className={`btn btn--primary hold-btn${holding ? ' hold-btn--on' : ''}${busy ? ' btn--busy' : ''}`}
      style={{ '--hold': `${holdMs}ms` } as CSSProperties}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onPointerDown={begin}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <span className="hold-btn__fill" aria-hidden="true" />
      <span className="hold-btn__label">{children}</span>
    </button>
  );
}
