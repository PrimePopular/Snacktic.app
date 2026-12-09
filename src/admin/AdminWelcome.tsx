import { useState } from 'react';
import { useAuth } from '../features/authentication';
import { Button } from '../shared/components';

interface Props {
  role: 'owner' | 'admin' | 'editor';
  onOpenMenu: () => void;
}

const STEPS: Record<Props['role'], string[]> = {
  owner: [
    'Tap Menu to open the pages. They are grouped: Content, Store, People, Games, Promote and Control.',
    'Each page has a short line under its name that says what it is for.',
    'Analysis shows how points are earned and spent.',
    'Hold-to-confirm and warnings protect anything you cannot undo.',
  ],
  admin: [
    'Tap Menu to open the pages you can use. They are grouped to keep things tidy.',
    'Each page has a short line under its name that says what it is for.',
    'Events and Billboards: add a picture first, then the details. Extras are folded away.',
    'If you are unsure, leave a setting alone and ask the owner.',
  ],
  editor: [
    'You can add Billboards and Events. Tap Menu to switch between them.',
    'Add a picture first, then the name and times. Extras are folded away.',
    'Events disappear from the app after their end time, so check the end time.',
  ],
};

/** A short, one-time welcome for a new admin. It remembers on this device that it was seen, per account. */
export function AdminWelcome({ role, onOpenMenu }: Props) {
  const { profile } = useAuth();
  const key = `snacktic.adminwelcome.${profile?.id ?? 'x'}`;
  const [shown, setShown] = useState(() => {
    try {
      return localStorage.getItem(key) !== '1';
    } catch {
      return false;
    }
  });
  if (!shown) return null;

  function done(openMenu: boolean) {
    try {
      localStorage.setItem(key, '1');
    } catch {
      /* the guide may show again next time; harmless */
    }
    setShown(false);
    if (openMenu) onOpenMenu();
  }

  return (
    <aside className="admin-welcome swap-in" aria-label="Welcome">
      <h2>Welcome to the admin area</h2>
      <ol>
        {STEPS[role].map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
      <div className="admin-welcome__acts">
        <Button onClick={() => done(true)}>Open the menu</Button>
        <Button variant="ghost" onClick={() => done(false)}>Got it</Button>
      </div>
    </aside>
  );
}
