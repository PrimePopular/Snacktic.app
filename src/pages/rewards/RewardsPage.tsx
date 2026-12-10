import { useAuth } from '../../features/authentication';
import { Button, EmptyState, Loading, PageHeader } from '../../shared/components';
import { PublicRewards } from './PublicRewards';
import { RewardsDashboard } from './RewardsDashboard';
import './rewards.css';

export default function RewardsPage({ focusId }: { focusId?: string }) {
  const auth = useAuth();

  if (auth.status === 'loading') return <Loading label="Loading your rewards" />;

  if (auth.status === 'unconfigured') {
    return (
      <>
        <PageHeader tone="orange" title="Rewards" />
        <EmptyState title="The database isn't connected yet">
          Add your Supabase keys to .env.local and restart the app. Steps are in docs/SUPABASE_SETUP.md.
        </EmptyState>
      </>
    );
  }

  if (auth.status === 'error') {
    return (
      <>
        <PageHeader tone="orange" title="Rewards" />
        <EmptyState title="We couldn't load your account" action={<Button onClick={auth.retry}>Try again</Button>}>
          Check your connection and try again.
        </EmptyState>
      </>
    );
  }

  if (auth.status === 'signed-out') return <PublicRewards focusId={focusId} />;

  return <RewardsDashboard focusId={focusId} />;
}
