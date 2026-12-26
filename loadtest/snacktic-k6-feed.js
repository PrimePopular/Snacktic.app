// Snacktic load test, part 2: a signed-in student using the Feed. Run against a COPY of the project (a second free Supabase project), never the live one.
//
//   k6 run -e SUPABASE_URL=https://YOUR-TEST-REF.supabase.co -e ANON_KEY=your-test-anon-key \
//          -e TEST_EMAIL=test@example.com -e TEST_PASSWORD=secret -e PEAK=100 loadtest/snacktic-k6-feed.js
//
// Make one normal student account in the TEST project first, and add a few posts. All virtual students share that one login, which is fine
// for measuring the database. It does NOT test pictures (those are served by Storage and count against the monthly transfer limit).
// It reads and records views only. It never gives points, posts, or reposts.
import http from 'k6/http';
import { check, sleep } from 'k6';

const URL = __ENV.SUPABASE_URL;
const KEY = __ENV.ANON_KEY;
const PEAK = Number(__ENV.PEAK || 100);

export const options = {
  stages: [
    { duration: '1m', target: Math.round(PEAK * 0.25) },
    { duration: '2m', target: Math.round(PEAK * 0.6) },
    { duration: '3m', target: PEAK },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
    // One line per kind of request, so the summary shows which one gets slow first.
    'http_req_duration{name:get_my_balance}': ['p(95)<1000'],
    'http_req_duration{name:feed_list}': ['p(95)<1000'],
    'http_req_duration{name:feed_record_views}': ['p(95)<1000'],
    'http_req_duration{name:feed_thread}': ['p(95)<1000'],
  },
};

export function setup() {
  const r = http.post(`${URL}/auth/v1/token?grant_type=password`, JSON.stringify({ email: __ENV.TEST_EMAIL, password: __ENV.TEST_PASSWORD }), { headers: { apikey: KEY, 'Content-Type': 'application/json' } });
  if (r.status !== 200) throw new Error('Could not sign in the test student: ' + r.status + ' ' + r.body);
  return { token: r.json('access_token') };
}

export default function (data) {
  const headers = { apikey: KEY, Authorization: `Bearer ${data.token}`, 'Content-Type': 'application/json' };
  const rpc = (fn, args) => http.post(`${URL}/rest/v1/rpc/${fn}`, JSON.stringify(args || {}), { headers, tags: { name: fn } });

  // Opening the app: points balance, then the Feed.
  check(rpc('get_my_balance'), { 'balance ok': (r) => r.status === 200 });
  const feed = rpc('feed_list', { p_limit: 20, p_before: null, p_official: false });
  check(feed, { 'feed ok': (r) => r.status === 200 });
  let ids = [];
  try { ids = feed.json().map((p) => p.id).filter(Boolean); } catch (e) { /* empty feed */ }
  sleep(3 + Math.random() * 4);

  // Reading: views are sent in small batches.
  if (ids.length) check(rpc('feed_record_views', { p_ids: ids.slice(0, 5) }), { 'views ok': (r) => r.status >= 200 && r.status < 300 });
  sleep(2 + Math.random() * 3);

  // Opening one post.
  if (ids.length) check(rpc('feed_thread', { p_post: ids[Math.floor(Math.random() * ids.length)] }), { 'thread ok': (r) => r.status === 200 });
  sleep(3 + Math.random() * 5);

  // Scrolling further.
  if (ids.length) rpc('feed_list', { p_limit: 20, p_before: feed.json()[ids.length - 1].created_at, p_official: false });
  sleep(3 + Math.random() * 5);
}
