import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { recentTap } from '../lastTap';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** id of the heading inside, so screen readers announce the dialog's title. */
  labelledBy: string;
  /** Extra class, for example "modal--sheet" for a nearly full-height sheet. */
  className?: string;
  /** The pop-up grows out of the spot that was just tapped (used for details). */
  grow?: boolean;
  children: ReactNode;
}

/**
 * A pop-up in front of the page. Uses the browser's built-in dialog, which traps focus, closes with
 * the Escape key and keeps the page behind it still. Tapping the dark area outside also closes it.
 */
export function Modal({ open, onClose, labelledBy, className = '', grow = false, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const tap = grow ? recentTap() : null;
      dialog.showModal();
      if (tap) {
        // Start from the tapped spot and grow to full size.
        const r = dialog.getBoundingClientRect();
        dialog.style.setProperty('--grow-x', `${Math.round(tap.x - r.left)}px`);
        dialog.style.setProperty('--grow-y', `${Math.round(tap.y - r.top)}px`);
        dialog.classList.add('modal--grow');
      } else dialog.classList.remove('modal--grow');
    }
    if (!open && dialog.open) dialog.close();
  }, [open, grow]);

  return (
    <dialog
      ref={ref}
      className={`modal ${className}`.trim()}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      {open && <div className="modal__panel">{children}</div>}
    </dialog>
  );
}
