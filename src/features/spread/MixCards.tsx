import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from '../../core/router';
import { EventCard, listCategories, listUpcomingEvents } from '../events';
import { listLivePlaces, PlaceCard } from '../places';
import { AdCard, useLiveAds } from '../ads';
import { readHomeMix, readPicked } from '../recommendations';

const pick = <T,>(list: T[], n: number): T[] => [...list].sort(() => Math.random() - 0.5).slice(0, n);

/** Random picks, with the kinds the person said they like first. */
function pickLiked<T extends { categoryId: number | null }>(list: T[], n: number): T[] {
  const liked = new Set(readPicked());
  const mine = pick(list.filter((x) => x.categoryId !== null && liked.has(x.categoryId)), n);
  return [...mine, ...pick(list.filter((x) => !mine.includes(x)), n - mine.length)];
}

/**
 * Cards from other parts of Snacktic (an event, a place to visit, a game) to mix in between posts.
 * Home mixes them in often; the Feed only now and then. Picked at random once per visit.
 */
export function useMixCards(enabled = true): ReactNode[] {
  const [cards, setCards] = useState<ReactNode[]>([]);
  const ads = useLiveAds();
  useEffect(() => {
    if (!enabled) return undefined;
    let on = true;
    void (async () => {
      try {
        const [events, places, evCats, plCats] = await Promise.all([listUpcomingEvents(), listLivePlaces(), listCategories('event'), listCategories('place')]);
        const want = readHomeMix();
        const out: ReactNode[] = [
          ...(want.events ? pickLiked(events, 4).map((e) => <div key={`e${e.id}`} className="sp-mix sp-mix--event"><EventCard event={e} category={evCats.find((c) => c.id === e.categoryId)} /></div>) : []),
          ...(want.places ? pickLiked(places, 3).map((p) => <div key={`p${p.id}`} className="sp-mix"><PlaceCard place={p} category={plCats.find((c) => c.id === p.categoryId)} /></div>) : []),
          ...ads.slice(0, 3).map((a) => <div key={`a${a.id}`} className="sp-mix sp-mix--ad"><AdCard ad={a} /></div>),
          ...(want.games ? [<Link key="games" to="/games" className="sp-mix sp-mix--game"><strong>Take a break</strong><span>Play a quick game and pick up Crumb Points.</span></Link>] : []),
        ];
        out.sort(() => Math.random() - 0.5);
        // the first card after the first few posts is an ad when there is one, so ads are actually seen
        const at = out.findIndex((c) => (c as { key?: string }).key?.startsWith('a'));
        if (at > 0) out.unshift(...out.splice(at, 1));
        if (on) setCards(out);
      } catch { /* the posts still show without them */ }
    })();
    return () => { on = false; };
  }, [enabled, ads]);
  return cards;
}
