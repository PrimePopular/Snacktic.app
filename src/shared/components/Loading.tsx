import { MascotRig } from './MascotRig';

interface LoadingProps {
  label?: string;
}

/** The mascot hurrying along ("coming!") while the page loads. Motion stops for people who prefer less. */
export function Loading({ label = 'Loading' }: LoadingProps) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <div className="loading__stage" aria-hidden="true">
        <span className="loading__speed"><i /><i /><i /></span>
        <div className="loading__run"><MascotRig expression="happy" size={88} /></div>
      </div>
      <span className="loading__label">{label}<span className="loading__dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></span>
    </div>
  );
}
