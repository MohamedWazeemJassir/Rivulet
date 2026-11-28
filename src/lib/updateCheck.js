// Once a day, ask GitHub whether a newer release of Rivulet exists. No account or server of ours is involved: it is
// one public request to the GitHub API, and the app sends nothing about you.
import { REPO_URL, VERSION } from './appInfo';

const API_URL = 'https://api.github.com/repos/MohamedWazeemJassir/Rivulet/releases/latest';
export const DAY_MS = 24 * 60 * 60 * 1000;

// '1.2.0' / 'v1.2' -> [1, 2, 0]; null when it isn't a plain version number.
export function parseVersion(v) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(String(v || '').trim());
  return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
}

export function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

// True when a day has passed since the last successful check.
export const isDue = (last, now = Date.now()) => !last || now - last >= DAY_MS || last > now;

// Resolves { version, url } when a newer release exists, null when you are up to date, and throws when the check fails.
export async function fetchLatest(current = VERSION, fetchFn = fetch) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 10000) : null;
  try {
    const res = await fetchFn(API_URL, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl ? ctl.signal : undefined });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const data = await res.json();
    const tag = data && data.tag_name;
    if (!data || data.draft || data.prerelease || !isNewer(tag, current)) return null;
    const url = typeof data.html_url === 'string' && data.html_url.startsWith(REPO_URL) ? data.html_url : `${REPO_URL}/releases/latest`;
    return { version: String(tag).replace(/^v/, ''), url };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
