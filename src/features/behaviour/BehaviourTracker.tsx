import { useEffect } from 'react';
import { useAuth } from '../authentication';
import { startBehaviour } from './collector';

/** Starts the daily usage summary for whoever is signed in. Shows nothing. */
export function BehaviourTracker() {
  const { profile } = useAuth();
  const id = profile?.id ?? null;
  useEffect(() => {
    startBehaviour(id);
    return () => startBehaviour(null);
  }, [id]);
  return null;
}
