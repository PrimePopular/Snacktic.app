import type { ReactNode } from 'react';
import { Mascot } from './Mascot';
import type { MascotPose } from './Mascot';

interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** Which mascot picture to show. */
  pose?: MascotPose;
}

/** Use whenever a list has nothing to show yet. Always say what the person can do next. */
export function EmptyState({ title, children, action, pose = 'hm' }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <Mascot pose={pose} size={112} />
      <h2>{title}</h2>
      {children && <p className="text-secondary">{children}</p>}
      {action}
    </div>
  );
}
