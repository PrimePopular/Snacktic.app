/**
 * Weather for a place, from Open-Meteo (free, no account, no key). Each student gets the weather for their own place:
 * their phone's location if they allow it, or a place they search for. If they have chosen neither, the campus the owner
 * set in the admin is used. Their chosen place stays on their phone.
 */
import { supabase } from '../../services/database';

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface Weather {
  place: string;
  now: number;
  high: number;
  low: number;
  rainChance: number;
  /** The day as a whole, for example "Mostly sunny". */
  summary: string;
  emoji: string;
  /** What to do about it, for example "Take an umbrella." */
  advice: string[];
}

const PLACE_KEY = 'snacktic.place';
const CACHE_MS = 15 * 60_000;

export function describeWeather(code: number): { summary: string; emoji: string } {
  if (code === 0) return { summary: 'Clear skies', emoji: '☀️' };
  if (code <= 2) return { summary: 'Mostly sunny', emoji: '🌤️' };
  if (code === 3) return { summary: 'Cloudy', emoji: '☁️' };
  if (code === 45 || code === 48) return { summary: 'Foggy', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { summary: 'Light drizzle', emoji: '🌦️' };
  if (code >= 61 && code <= 67) return { summary: 'Rain', emoji: '🌧️' };
  if (code >= 80 && code <= 82) return { summary: 'Rain showers', emoji: '🌦️' };
  if (code >= 95) return { summary: 'Thunderstorms', emoji: '⛈️' };
  return { summary: 'Mixed weather', emoji: '🌥️' };
}

/** The place this student chose (or allowed), kept on their phone. */
export function getSavedPlace(): Place | null {
  try {
    const raw = localStorage.getItem(PLACE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Place;
    return Number.isFinite(p.lat) && Number.isFinite(p.lon) && typeof p.name === 'string' ? p : null;
  } catch {
    return null;
  }
}

export function savePlace(place: Place | null): void {
  try {
    if (place) localStorage.setItem(PLACE_KEY, JSON.stringify(place));
    else localStorage.removeItem(PLACE_KEY);
  } catch {
    /* storage unavailable: the weather simply is not remembered */
  }
}

/** The campus the owner set in the admin, used until a student picks their own place. Never throws. */
export async function getCampusPlace(): Promise<Place | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from('app_settings').select('key, value').in('key', ['campus_name', 'campus_latitude', 'campus_longitude']);
    if (error) throw new Error(error.message);
    const get = (key: string) => (data as { key: string; value: string }[]).find((s) => s.key === key)?.value ?? '';
    const lat = Number(get('campus_latitude'));
    const lon = Number(get('campus_longitude'));
    if (!get('campus_latitude') || !get('campus_longitude') || Number.isNaN(lat) || Number.isNaN(lon)) return null;
    return { name: get('campus_name') || 'Campus', lat, lon };
  } catch (error) {
    console.error('[weather] campus', error);
    return null;
  }
}

/** Looks places up by name (free, no key). */
export async function searchPlaces(query: string): Promise<Place[]> {
  const text = query.trim();
  if (text.length < 2) return [];
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(text)}`);
  if (!response.ok) throw new Error('Search is not available right now.');
  const json = (await response.json()) as { results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }[] };
  return (json.results ?? []).map((r) => ({ name: [r.name, r.admin1].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}

/** Asks the phone where it is (the student is asked for permission) and names the area. */
export async function locateMe(): Promise<Place> {
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot find your location.'));
    navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error('We could not get your location. Allow location access, or search for your place.')), {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 10 * 60_000,
    });
  });
  const lat = Math.round(position.coords.latitude * 100) / 100;
  const lon = Math.round(position.coords.longitude * 100) / 100;
  let name = 'Your area';
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
    if (r.ok) {
      const j = (await r.json()) as { city?: string; locality?: string; principalSubdivision?: string };
      name = j.city || j.locality || j.principalSubdivision || name;
    }
  } catch {
    /* the name is only a label */
  }
  return { name, lat, lon };
}

interface DayData {
  code: number;
  high: number;
  low: number;
  rainChance: number;
  rainMm: number;
  sunshine: number | null;
  daylight: number | null;
  uv: number;
  daytimeCloud: number | null;
}

/**
 * Describes the whole day (not just this moment) and says what to do about it. A day is "sunny" when the sun really shines
 * for most of the daylight hours and the daytime sky is mostly clear; the model's single weather code is only used for rain,
 * storms and fog.
 */
export function buildOutlook(day: DayData): { summary: string; emoji: string; advice: string[] } {
  const brightness = (() => {
    const sun = day.sunshine !== null && day.daylight ? Math.min(1, day.sunshine / day.daylight) : null;
    const clear = day.daytimeCloud !== null ? 1 - day.daytimeCloud / 100 : null;
    if (sun !== null && clear !== null) return (sun + clear) / 2;
    return sun ?? clear ?? 0.5;
  })();

  let summary: string;
  let emoji: string;
  if (day.code >= 95) {
    summary = 'Thunderstorms';
    emoji = '⛈️';
  } else if (day.rainChance >= 60 || day.rainMm >= 3 || (day.code >= 61 && day.code <= 82)) {
    summary = 'Rainy';
    emoji = '🌧️';
  } else if (day.code === 45 || day.code === 48) {
    summary = 'Foggy';
    emoji = '🌫️';
  } else if (brightness >= 0.7) {
    summary = 'Sunny';
    emoji = '☀️';
  } else if (brightness >= 0.45) {
    summary = 'Partly sunny';
    emoji = '🌤️';
  } else {
    summary = 'Cloudy';
    emoji = '☁️';
  }

  const advice: string[] = [];
  if (day.rainChance >= 60)
    advice.push(
      pick('rain-high', [
        'Take an umbrella.',
        'Rain is likely today, so do not leave without an umbrella.',
        'Expect rain. An umbrella will save your outfit.',
        'It looks wet out there. Pack an umbrella or a raincoat.',
      ]),
    );
  else if (day.rainChance >= 30)
    advice.push(
      pick('rain-some', [
        `Slight chance of rain (${day.rainChance}%), so keep an umbrella handy.`,
        `A ${day.rainChance}% chance of rain. A small umbrella in your bag is a smart move.`,
        `Rain is possible (${day.rainChance}%), so do not be caught out.`,
        `Might drizzle later (${day.rainChance}%). Keep something for the rain close by.`,
      ]),
    );
  if (day.high >= 32)
    advice.push(
      pick('hot', [
        'It will be hot. Wear something light and drink plenty of water.',
        'Very hot today. Light clothes, shade when you can, and keep a bottle of water with you.',
        'Heat alert. Stay hydrated and avoid walking in the midday sun if you can.',
        'Scorching out there. Breathable clothes and plenty of water will help.',
        'A real hot one. Carry water and take breaks in the shade.',
      ]),
    );
  else if (day.high >= 28)
    advice.push(
      pick('warm', [
        'Warm day. Light clothes will do.',
        'Nice and warm. Something light and breathable is perfect.',
        'A warm one, so dress light and sip some water.',
        'Pleasantly warm today. Light clothes, easy day.',
      ]),
    );
  else if (day.high < 22)
    advice.push(
      pick('cool', [
        'Cool day. A light jacket is a good idea.',
        'It is on the cool side. Bring a jacket or a hoodie.',
        'A bit chilly. Layer up before you head out.',
        'Cooler than usual. A light jacket will keep you comfortable.',
      ]),
    );
  if (day.uv >= 8 && brightness >= 0.45)
    advice.push(
      pick('sun', [
        'Strong sun: sunglasses or a cap will help.',
        'The sun is strong today. Sunglasses or a cap are a good idea.',
        'High UV. Shade, a cap or sunglasses will protect you.',
      ]),
    );
  if (advice.length === 0)
    advice.push(
      pick('calm', [
        'A comfortable day ahead.',
        'Easy weather today. Enjoy it.',
        'Nothing to worry about. A pleasant day ahead.',
        'Good weather for getting things done.',
      ]),
    );
  return { summary, emoji, advice };
}

/** Changes every time the app is opened, so the weather tips do not always read the same. */
const sessionSeed = Math.floor(Math.random() * 1000);

/** Picks one wording of a tip. It changes with each app visit and every ten minutes, so it never feels stuck. */
function pick(topic: string, options: string[]): string {
  let hash = sessionSeed + Math.floor(Date.now() / 600000);
  for (let i = 0; i < topic.length; i++) hash = (hash * 31 + topic.charCodeAt(i)) % 100003;
  return options[hash % options.length];
}

interface NowData {
  code: number;
  temp: number;
  feels: number;
  cloud: number | null;
  isDay: boolean;
  rainingNow: boolean;
}

/** How it is RIGHT NOW, in a few words, so the card changes through the day (cool and clear in the morning, hot at noon, clear night). */
export function describeNow(now: NowData, outlook: { summary: string; emoji: string }): { summary: string; emoji: string } {
  if (now.code >= 95) return { summary: 'Thunderstorms', emoji: '⛈️' };
  if (now.rainingNow || (now.code >= 51 && now.code <= 82)) return { summary: 'Rainy', emoji: '🌧️' };
  if (now.code === 45 || now.code === 48) return { summary: 'Foggy', emoji: '🌫️' };
  const feel = now.feels;
  const warmth = feel >= 32 ? 'Hot' : feel >= 28 ? 'Warm' : feel >= 23 ? 'Mild' : 'Cool';
  const sky = now.cloud === null ? null : now.cloud < 25 ? (now.isDay ? 'sunny' : 'clear night') : now.cloud < 60 ? 'partly cloudy' : 'cloudy';
  if (sky === null) return outlook;
  const emoji = sky === 'sunny' ? '☀️' : sky === 'clear night' ? '🌙' : sky === 'partly cloudy' ? (now.isDay ? '🌤️' : '☁️') : '☁️';
  return { summary: sky === 'clear night' ? `${warmth} and clear` : `${warmth} and ${sky}`, emoji };
}

/** Today's weather for a place. Never throws: the weather is a nicety, so any problem simply means no card. */
export async function fetchWeather(place: Place): Promise<Weather | null> {
  const key = `snacktic.weather3.${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const { at, data } = JSON.parse(raw) as { at: number; data: Weather };
      if (Date.now() - at < CACHE_MS) return { ...data, place: place.name };
    }
  } catch {
    /* ignore a bad cache */
  }
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
      '&current=temperature_2m,apparent_temperature,cloud_cover,weather_code,is_day,precipitation' +
      '&hourly=cloud_cover' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunshine_duration,daylight_duration,uv_index_max' +
      '&timezone=auto&forecast_days=1';
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
    const json = await response.json();
    const cloud: number[] = (json.hourly?.cloud_cover ?? []).slice(7, 18).filter((n: unknown) => typeof n === 'number');
    const day: DayData = {
      code: Number(json.daily.weather_code[0]),
      high: Math.round(json.daily.temperature_2m_max[0]),
      low: Math.round(json.daily.temperature_2m_min[0]),
      rainChance: Math.round(json.daily.precipitation_probability_max?.[0] ?? 0),
      rainMm: Number(json.daily.precipitation_sum?.[0] ?? 0),
      sunshine: typeof json.daily.sunshine_duration?.[0] === 'number' ? json.daily.sunshine_duration[0] : null,
      daylight: typeof json.daily.daylight_duration?.[0] === 'number' ? json.daily.daylight_duration[0] : null,
      uv: Number(json.daily.uv_index_max?.[0] ?? 0),
      daytimeCloud: cloud.length > 0 ? cloud.reduce((a, b) => a + b, 0) / cloud.length : null,
    };
    const outlook = buildOutlook(day);
    const now: NowData = {
      code: Number(json.current.weather_code ?? 0),
      temp: Number(json.current.temperature_2m),
      feels: Number(json.current.apparent_temperature ?? json.current.temperature_2m),
      cloud: typeof json.current.cloud_cover === 'number' ? json.current.cloud_cover : null,
      isDay: json.current.is_day !== 0,
      rainingNow: Number(json.current.precipitation ?? 0) > 0,
    };
    const nowWords = describeNow(now, outlook);
    if (now.temp <= 21 || now.feels <= 21) outlook.advice.unshift('It is cool right now. A light jacket is a good idea.');
    const weather: Weather = {
      place: place.name,
      now: Math.round(json.current.temperature_2m),
      high: day.high,
      low: day.low,
      rainChance: day.rainChance,
      summary: nowWords.summary,
      emoji: nowWords.emoji,
      advice: outlook.advice,
    };
    try {
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data: weather }));
    } catch {
      /* fine */
    }
    return weather;
  } catch (error) {
    console.error('[weather]', error);
    return null;
  }
}
