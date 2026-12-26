import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button, Modal, TextField } from '../../shared/components';
import { updatePushLocation } from '../push';
import { fetchWeather, getCampusPlace, getSavedPlace, locateMe, savePlace, searchPlaces } from './weather';
import type { Place, Weather } from './weather';
import { WeatherIcon } from './WeatherIcon';
import './weather.css';

/**
 * The weather card on Home. It shows the weather for the student's own place: their phone's location if they allow it,
 * a place they search for, or the campus the owner set until they choose.
 */
export function WeatherCard() {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [asked, setAsked] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  const lastPlace = useRef<Place | null>(null);
  const show = useCallback(async (place: Place) => {
    lastPlace.current = place;
    setWeather(await fetchWeather(place));
    setAsked(true);
  }, []);

  // An app left open all day should not keep saying the morning's weather: look again when the student comes back to it.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && lastPlace.current) void show(lastPlace.current);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [show]);

  useEffect(() => {
    let active = true;
    void (async () => {
      // General weather first: the place the student chose, otherwise the campus. Their phone is asked only when they tap "Use my location".
      const saved = getSavedPlace();
      if (saved) return active && show(saved);
      const campus = await getCampusPlace();
      if (!active) return;
      if (campus) await show(campus);
      else setAsked(true);
    })();
    return () => {
      active = false;
    };
  }, [show]);

  async function useMyLocation() {
    setBusy(true);
    setMessage(null);
    try {
      const place = await locateMe();
      savePlace(place);
      void updatePushLocation(place);
      await show(place);
      setOpen(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  async function search() {
    setBusy(true);
    setMessage(null);
    try {
      const found = await searchPlaces(query);
      setResults(found);
      if (found.length === 0) setMessage('No places found. Try another spelling.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  async function choose(place: Place) {
    savePlace(place);
    await show(place);
    setOpen(false);
    setResults([]);
    setQuery('');
  }

  if (!asked) return null;

  return (
    <>
      {weather ? (
        <section className="weather-card" aria-label={`Weather at ${weather.place}`}>
          <span className="weather-card__emoji" aria-hidden="true"><WeatherIcon emoji={weather.emoji} /></span>
          <div className="weather-card__text">
            <strong>
              {weather.summary} in {weather.place}
            </strong>
            <p>
              {weather.low}° to {weather.high}° (now {weather.now}°). {weather.advice.join(' ')}
            </p>
          </div>
          <button type="button" className="link-button weather-card__pin" onClick={() => void useMyLocation()} aria-label="Update my location">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" /></svg>
          </button>
        </section>
      ) : (
        <section className="weather-card">
          <span className="weather-card__emoji" aria-hidden="true"><WeatherIcon emoji="🌤️" /></span>
          <div className="weather-card__text">
            <strong>Today's weather</strong>
            <p>See the weather where you are.</p>
          </div>
          <Button className="weather-card__use" onClick={() => void useMyLocation().then(() => undefined)}>Use my location</Button>
          <button type="button" className="link-button weather-card__search" onClick={() => setOpen(true)}>
            Search
          </button>
        </section>
      )}

      <Modal open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
        <div className="weather-picker">
          <h2 id={titleId}>Where are you?</h2>
          <Button disabled={busy} onClick={() => void useMyLocation()}>
            Use my location
          </Button>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void search();
            }}
          >
            <TextField label="Or search for a place" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
            <Button type="submit" variant="secondary" disabled={busy || query.trim().length < 2}>
              Search
            </Button>
          </form>
          {message && <p className="text-small" role="status">{message}</p>}
          {results.length > 0 && (
            <ul className="weather-picker__list">
              {results.map((r) => (
                <li key={`${r.lat},${r.lon}`}>
                  <button type="button" className="link-button" onClick={() => void choose(r)}>
                    {r.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
      </Modal>
    </>
  );
}
