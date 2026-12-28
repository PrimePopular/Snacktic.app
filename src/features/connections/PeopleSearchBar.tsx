import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PeoplePanel } from './PeoplePanel';
import './connections.css';

/** A search bar at the top of Profile. Tapping it opens a full-screen search for people by nickname. */
export function PeopleSearchBar() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  return (
    <>
      <button type="button" className="cn-bar" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.300-4.300" /></svg>
        <span>Search people</span>
      </button>
      {open && createPortal(
        <div className="cn-over cn-find" role="dialog" aria-modal="true" aria-label="Search people">
          <div className="cn-find__head">
            <strong>Search people</strong>
            <button type="button" className="cn-find__x" onClick={() => setOpen(false)} aria-label="Close">×</button>
          </div>
          <div className="cn-find__body"><PeoplePanel mode="search" autoFocus /></div>
        </div>,
        document.body,
      )}
    </>
  );
}
