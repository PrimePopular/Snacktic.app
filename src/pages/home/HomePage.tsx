import { AnonHomeCard } from '../../features/anonymous/AnonHome';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdCard, listLiveAds, NudgeCard, nudges, orderAds } from '../../features/ads';
import { SignupBanner } from '../../features/authentication';
import { DailyReward } from '../../features/daily';
import { GoingReminder } from '../../features/events';
import { HomeFeed } from '../../features/spread/HomeFeed';
import { CrossBonus } from '../../features/bonus';
import { CrossFeature } from '../../features/cross';
import type { Ad, Nudge } from '../../features/ads';
import { listLiveAnnouncements } from '../../features/announcements';
import { WeatherCard } from '../../features/weather';
import type { Announcement } from '../../features/announcements';
import { EventCard, listCategories, listUpcomingEvents } from '../../features/events';
import type { EventCategory, EventItem } from '../../features/events';
import { listLivePlaces, PlaceCard } from '../../features/places';
import type { Place } from '../../features/places';
import { getAffinities, getTopicAffinities, hasOwnInterests, keepPartiesBack, loadInterestSeed, rankForHome } from '../../features/recommendations';
import { isFullCard, listNews, NewsCard, NewsUpdate, pairUp, rankNews } from '../../features/news';
import { FeaturedRewards } from './FeaturedRewards';
import type { NewsItem } from '../../features/news';
import { Link } from '../../core/router';
import { isDatabaseConfigured } from '../../services/database';
import { OfflineNotice } from '../../pwa/OfflineNotice';
import { Button, EmptyState, PageHeader, SkeletonCards } from '../../shared/components';
import { MajorBar } from './MajorBar';
import './home.css';

const DISMISSED_KEY = 'snacktic.dismissedMajor';

function readDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function saveDismissed(ids: string[]) {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids));
  } catch {
    /* storage can be unavailable (private mode); the bar simply returns next visit */
  }
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | {
      kind: 'ready';
      major: Announcement[];
      events: EventItem[];
      places: Place[];
      ads: Ad[];
      news: NewsItem[];
      eventCategories: EventCategory[];
      placeCategories: EventCategory[];
    };

/** One card in the feed: an event or a place, ready to be ranked. */
interface FeedEntry {
  id: string;
  categoryId: number | null;
  startsAt?: string;
  event?: EventItem;
  place?: Place;
}

type FeedSlot =
  | { kind: 'entry'; entry: FeedEntry }
  | { kind: 'ad'; ad: Ad; key: string }
  | { kind: 'nudge'; nudge: Nudge; key: string }
  | { kind: 'news'; items: NewsItem[]; key: string }
  | { kind: 'newsfull'; item: NewsItem; key: string }
  | { kind: 'featured'; key: string };

/**
 * Mixes ads and nudge cards into the ranked feed. An ad goes in after the 3rd card and then after
 * every 5th card after that, so an ad is never first, never second and never next to another ad.
 * A nudge card goes in after the 6th card and every 5th after that, so it never touches an ad
 * either. Ads and nudges take turns through their lists.
 */
function weave(entries: FeedEntry[], allAds: Ad[]): FeedSlot[] {
  // The ad this phone has seen least recently comes first, so Home, Discover, Games and Rewards each start with a different one.
  const ads = orderAds(allAds, 'home');
  const slots: FeedSlot[] = [];
  let adIndex = 0;
  let nudgeIndex = 0;
  entries.forEach((entry, i) => {
    slots.push({ kind: 'entry', entry });
    const n = i + 1;
    if (ads.length > 0 && n >= 3 && (n - 3) % 5 === 0) {
      slots.push({ kind: 'ad', ad: ads[adIndex % ads.length], key: `ad-${n}` });
      adIndex += 1;
    } else if (n >= 6 && (n - 6) % 5 === 0) {
      slots.push({ kind: 'nudge', nudge: nudges[nudgeIndex % nudges.length], key: `nudge-${n}` });
      nudgeIndex += 1;
    }
  });
  // A short feed (2 or more cards) still shows an ad at the end, so a new ad is never hidden just because the feed is small.
  if (ads.length > 0 && entries.length >= 2 && entries.length < 3) slots.push({ kind: 'ad', ad: ads[0], key: 'ad-end' });
  return slots;
}

/**
 * Slides news into the feed as small "News update" blocks (two stories each): after the 3rd card, then after every 5 more, never right
 * after an ad. Every second block is followed by a full card for a movie trailer or a story many students liked. The list can come
 * round a second time and one more block closes the feed, so there is always more to scroll. It still ends.
 */
function withNews(slots: FeedSlot[], stories: NewsItem[]): FeedSlot[] {
  if (stories.length === 0) return slots;
  const fulls = stories.filter(isFullCard);
  const pairs = pairUp(stories.filter((s) => !isFullCard(s)).length > 0 ? stories.filter((s) => !isFullCard(s)) : stories);
  const total = pairs.length * 2;
  const block = (n: number): FeedSlot => ({ kind: 'news', items: pairs[n % pairs.length], key: `news-${n}` });
  const out: FeedSlot[] = [];
  let next = 0;
  let fullNext = 0;
  let sinceNews = 0;
  slots.forEach((slot, i) => {
    out.push(slot);
    sinceNews += 1;
    const due = next === 0 ? i + 1 >= 3 : sinceNews >= 5;
    if (due && next < total && slot.kind !== 'ad') {
      out.push(block(next));
      next += 1;
      sinceNews = 0;
      if (next % 2 === 0 && fulls.length > 0) {
        const f = fulls[fullNext % fulls.length];
        out.push({ kind: 'newsfull', item: f, key: `newsfull-${fullNext}-${f.id}` });
        fullNext += 1;
      }
    }
  });
  if (next === 0 || sinceNews >= 3) out.push(block(next < total ? next : 0));
  return out;
}

/** The featured rewards row goes in after the 5th event card, so events always come first. A short feed gets it at the end. */
function withFeatured(slots: FeedSlot[]): FeedSlot[] {
  let seen = 0;
  let at = slots.length;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].kind === 'entry') seen += 1;
    if (seen === 5) { at = i + 1; break; }
  }
  return [...slots.slice(0, at), { kind: 'featured', key: 'featured' } as FeedSlot, ...slots.slice(at)];
}

/**
 * Home: a feed to scroll through. Only a major announcement is pinned on top, as a slim bar;
 * everything else lives in Discover. Events are the first cards in the feed. Discoveries, games
 * and rewards cards join it as those sections are built. All content comes from the admin panel.
 */
export default function HomePage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const [announcements, events, places, ads, news, eventCategories, placeCategories] = await Promise.all([
        listLiveAnnouncements(),
        listUpcomingEvents(),
        listLivePlaces(),
        // Ads are optional: if they cannot load, the rest of the feed still works.
        listLiveAds().catch((error: unknown) => {
          console.error('[home] ads', error);
          return [] as Ad[];
        }),
        // News is optional too: until the fetcher is set up the list is simply empty.
        listNews(40).catch(() => [] as NewsItem[]),
        listCategories('event'),
        listCategories('place'),
        // Starting point from the server profile (never blocks the feed).
        loadInterestSeed(),
      ]);
      setState({
        kind: 'ready',
        major: announcements.filter((a) => a.level === 'major'),
        events,
        places,
        ads,
        news,
        eventCategories,
        placeCategories,
      });
    } catch (error) {
      console.error('[home] feed', error);
      setState({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    if (isDatabaseConfigured) void load();
  }, [load]);

  function dismiss(id: string) {
    const next = [...dismissed, id];
    setDismissed(next);
    saveDismissed(next);
  }

  // Order the feed once per load. New students see events in the order they happen; the feed
  // adapts as they open and contact events. Discover always shows everything.
  const ordered = useMemo(() => {
    if (state.kind !== 'ready') return [];
    const entries: FeedEntry[] = [
      ...state.events.map((event): FeedEntry => ({ id: event.id, categoryId: event.categoryId, startsAt: event.startsAt, event })),
      ...state.places.map((place): FeedEntry => ({ id: place.id, categoryId: place.categoryId, place })),
    ];
    let ranked = rankForHome(entries, getAffinities(), Date.now());
    // Guests and brand new accounts never open on a party.
    if (!hasOwnInterests()) {
      const parties = new Set<number>(state.eventCategories.filter((c) => /part(y|ies)/i.test(c.name)).map((c) => c.id));
      ranked = keepPartiesBack(ranked, parties);
    }
    // Events come first. When there are few cards, the events that start soonest come round once more, so the feed does not run dry.
    // This happens once, never endlessly.
    if (ranked.length < 10) {
      const again = ranked
        .filter((e) => e.event)
        .slice(0, 6)
        .map((e): FeedEntry => ({ ...e, id: `${e.id}~again` }));
      ranked.push(...again);
    }
    return withFeatured(withNews(weave(ranked, state.ads), rankNews(state.news, getTopicAffinities(), Date.now()).slice(0, 24).map((r) => r.item)));
  }, [state]);

  if (!isDatabaseConfigured) {
    return (
      <>
        <PageHeader title="Home" />
        <EmptyState title="The database isn't connected yet">
          Add your Supabase keys to .env.local and restart the app. Steps are in docs/SUPABASE_SETUP.md.
        </EmptyState>
      </>
    );
  }

  // Order: slim bars, the weather, the first two cards, the sign-up card (visitors only), then the rest of the feed.
  const FIRST = 2;
  const renderSlot = (slot: FeedSlot) => {
    if (state.kind !== 'ready') return null;
    if (slot.kind === 'ad') return <li key={slot.key}><AdCard ad={slot.ad} /></li>;
    if (slot.kind === 'nudge') return <li key={slot.key}><NudgeCard nudge={slot.nudge} /></li>;
    if (slot.kind === 'news') return <li key={slot.key}><NewsUpdate items={slot.items} /></li>;
    if (slot.kind === 'newsfull') return <li key={slot.key}><NewsCard item={slot.item} /></li>;
    if (slot.kind === 'featured') return <li key={slot.key}><FeaturedRewards /></li>;
    const entry = slot.entry;
    return (
      <li key={entry.id}>
        {entry.event && <EventCard event={entry.event} category={state.eventCategories.find((c) => c.id === entry.categoryId)} />}
        {entry.place && <PlaceCard place={entry.place} category={state.placeCategories.find((c) => c.id === entry.categoryId)} />}
      </li>
    );
  };

  const majors = state.kind === 'ready' ? state.major.filter((a) => !dismissed.includes(a.id)) : [];

  return (
    <>
      <h1 className="visually-hidden">Home</h1>
      <DailyReward variant="bar" />
      {majors.map((item) => (
        <MajorBar key={item.id} item={item} onDismiss={dismiss} />
      ))}

      <OfflineNotice />

      <WeatherCard />

      <AnonHomeCard />

      {state.kind === 'loading' && <SkeletonCards label="Loading your feed" />}

      {state.kind === 'ready' && ordered.length > 0 && <ul className="home-feed home-feed--first">{ordered.slice(0, FIRST).map(renderSlot)}</ul>}

      <SignupBanner />
      <GoingReminder />

      {state.kind === 'error' && (
        <EmptyState title="We couldn't load your feed" action={<Button onClick={() => void load()}>Try again</Button>}>
          Check your connection and try again.
        </EmptyState>
      )}

      {state.kind === 'ready' && ordered.length === 0 && (
        <EmptyState title="Nothing on right now">
          Events and places to try will show up here as soon as they're added.
        </EmptyState>
      )}

      {state.kind === 'ready' && ordered.length > FIRST && (
        <>
          <h2 className="home-section">More for you</h2>
          <ul className="home-feed">{ordered.slice(FIRST).map(renderSlot)}</ul>
        </>
      )}
      {state.kind === 'ready' && ordered.length > 0 && (
        <>
          <CrossFeature section="home" count={2} />
          <CrossBonus section="home" />
          <p className="home-more">
            <Link to="/discover">See everything in Discover</Link>
          </p>
        </>
      )}
      <HomeFeed />
    </>
  );
}
