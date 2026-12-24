import { Fragment, useCallback, useEffect, useState } from 'react';
import { BillboardCard, listBillboards, PAGE_SIZE } from '../../features/billboards';
import type { BillboardPost } from '../../features/billboards';
import { CrossBonus } from '../../features/bonus';
import { CrossFeature } from '../../features/cross';
import { listNews, NewsUpdate, pairUp, rankNews } from '../../features/news';
import type { NewsItem } from '../../features/news';
import { getTopicAffinities } from '../../features/recommendations';
import { SpreadFeed } from '../../features/spread';
import { Button, EmptyState, Loading, PageHeader } from '../../shared/components';

/**
 * Billboards: a free discovery feed. Not events, not ads. Posts have different layouts, featured ones come first, and the
 * feed loads a page at a time so it stays quick on a phone.
 */
function BillboardsView() {
  const [posts, setPosts] = useState<BillboardPost[] | null>(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [news, setNews] = useState<NewsItem[][]>([]);

  useEffect(() => {
    void listNews(30).then((list) => setNews(pairUp(rankNews(list, getTopicAffinities(), Date.now()).map((r) => r.item))));
  }, []);

  const loadFirst = useCallback(async () => {
    setPosts(null);
    const first = await listBillboards(0);
    setPosts(first);
    setPage(0);
    setMore(first.length === PAGE_SIZE);
  }, []);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst]);

  async function loadNext() {
    setLoadingMore(true);
    const next = await listBillboards(page + 1);
    setPosts((current) => [...(current ?? []), ...next.filter((n) => !(current ?? []).some((c) => c.id === n.id))]);
    setPage(page + 1);
    setMore(next.length === PAGE_SIZE);
    setLoadingMore(false);
  }

  return (
    <>
      <PageHeader tone="pistachio" title="Billboards" description="Music, creators, stories, recommendations and other things worth a look." />
      {!posts ? (
        <Loading label="Loading Billboards" />
      ) : posts.length === 0 ? (
        <EmptyState title="Nothing on the Billboards yet" action={<Button onClick={() => void loadFirst()}>Refresh</Button>}>
          New posts show up here. Check back soon.
        </EmptyState>
      ) : (
        <>
          <ul className="billboard-feed">
            {posts.map((post, i) => (
              <Fragment key={post.id}>
                <li>
                  <BillboardCard post={post} />
                </li>
                {/* a small News update after every 4 posts */}
                {news.length > 0 && (i + 1) % 4 === 0 && (
                  <li>
                    <NewsUpdate items={news[(Math.floor((i + 1) / 4) - 1) % news.length]} />
                  </li>
                )}
              </Fragment>
            ))}
          </ul>
          {more && (
            <p>
              <Button variant="secondary" disabled={loadingMore} onClick={() => void loadNext()}>
                {loadingMore ? 'Loading…' : 'Show more'}
              </Button>
            </p>
          )}
        </>
      )}
      <CrossFeature section="billboards" />
      <CrossBonus section="home" />
    </>
  );
}

/** Two tabs: the Billboards you already know, and Spread, where students post. The choice is remembered for the session. */
export default function BillboardsPage() {
  const [tab, setTab] = useState<'billboards' | 'spread'>(() => {
    try { return sessionStorage.getItem('snacktic.bbtab') === 'spread' ? 'spread' : 'billboards'; } catch { return 'billboards'; }
  });
  function choose(t: 'billboards' | 'spread') {
    setTab(t);
    try { sessionStorage.setItem('snacktic.bbtab', t); } catch { /* ignore */ }
  }
  return (
    <>
      <div className="sp-switch" role="group" aria-label="Billboards or Spread">
        <button type="button" aria-pressed={tab === 'billboards'} onClick={() => choose('billboards')}>Billboards</button>
        <button type="button" aria-pressed={tab === 'spread'} onClick={() => choose('spread')}>Spread</button>
      </div>
      {tab === 'billboards' ? <BillboardsView /> : (
        <>
          <PageHeader tone="pistachio" title="Spread" description="What students are saying right now." />
          <SpreadFeed />
        </>
      )}
    </>
  );
}
