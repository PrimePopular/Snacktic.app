import { MascotRig } from './MascotRig';

interface LoadingProps {
  label?: string;
}

/** The mascot chewing while the page loads. Motion stops for people who prefer less. */
export function Loading({ label = 'Loading' }: LoadingProps) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <div className="loading__stage" aria-hidden="true">
        <MascotRig expression="idle" talking size={92} />
      </div>
      <span className="loading__label">{label}<span className="loading__dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></span>
    </div>
  );
}
