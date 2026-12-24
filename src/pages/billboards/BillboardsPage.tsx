import { useEffect, useState } from 'react';
import { BillboardCard, listBillboards } from '../../features/billboards';
import type { BillboardPost } from '../../features/billboards';
import { CrossBonus } from '../../features/bonus';
import { CrossFeature } from '../../features/cross';
import { OfficialHeader, SpreadFeed } from '../../features/spread';
import { PageHeader } from '../../shared/components';

/**
 * One section. Students' posts are the timeline; the posts you and the team publish (the old Billboards) appear inside it, one after every few
 * student posts, so there is a single place to look.
 */
export default function BillboardsPage() {
  const [official, setOfficial] = useState<BillboardPost[]>([]);
  const [profile, setProfile] = useState(false);
  useEffect(() => {
    void listBillboards(0).then(setOfficial).catch(() => setOfficial([]));
  }, []);
  return (
    <>
      {profile ? (
        <>
          <OfficialHeader onBack={() => setProfile(false)} />
          <SpreadFeed official onOpenSnacktic={() => setProfile(true)} />
        </>
      ) : (
        <>
          <PageHeader tone="pistachio" title="Spread" description="What students are saying right now." />
          <SpreadFeed extras={official.map((post) => <BillboardCard key={post.id} post={post} />)} onOpenSnacktic={() => setProfile(true)} />
        </>
      )}
      <CrossFeature section="billboards" />
      <CrossBonus section="home" />
    </>
  );
}
