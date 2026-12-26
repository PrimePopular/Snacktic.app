import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from '../../core/router';
import { EventCard, listCategories, listUpcomingEvents } from '../events';
import { listLivePlaces, PlaceCard } from '../places';

const pick = <T,>(list: T[], n: number): T[] => [...list].sort(() => Math.random() - 0.5).slice(0, n);

/**
 * Cards from other parts of Snacktic (an event, a place to visit, a game) to mix in between posts.
 * Home mixes them in often; the Feed only now and then. Picked at random once per visit.
 */
export function useMixCards(enabled = true): ReactNode[] {
  const [cards, setCards] = useState<ReactNode[]>([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let on = true;
    void (async () => {
      try {
        const [events, places, evCats, plCats] = await Promise.all([listUpcomingEvents(), listLivePlaces(), listCategories('event'), listCategories('place')]);
        const out: ReactNode[] = [
          ...pick(events, 4).map((e) => <div key={`e${e.id}`} className="sp-mix sp-mix--event"><EventCard event={e} category={evCats.find((c) => c.id === e.categoryId)} /></div>),
          ...pick(places, 3).map((p) => <div key={`p${p.id}`} className="sp-mix"><PlaceCard place={p} category={plCats.find((c) => c.id === p.categoryId)} /></div>),
          <Link key="games" to="/games" className="sp-mix sp-mix--game"><strong>Take a break</strong><span>Play a quick game and pick up Crumb Points.</span></Link>,
        ];
        if (on) setCards(out.sort(() => Math.random() - 0.5));
      } catch { /* the posts still show without them */ }
    })();
    return () => { on = false; };
  }, [enabled]);
  return cards;
}
