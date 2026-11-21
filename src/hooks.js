import { useMemo } from 'react';
import { useStore } from './store';

// During a refresh every feed's lastFetched / etag / error changes, which replaces the whole `feeds` array many times.
// The list hooks only read a few fields, so they key off a cheap signature of just those fields and skip the
// (much more expensive) filter + sort over every article unless one of them really changed.
// Consumers of the returned array must only read the fields named in `sigOf`.
function useFeedsStable(sigOf) {
  const feeds = useStore((s) => s.feeds);
  const sig = feeds.map(sigOf).join('\u0002');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => feeds, [sig]);
}

const listSig = (f) => f.id + '\u0001' + (f.folderId || '') + '\u0001' + f.title;

// Filtered + sorted article list for Home, a feed, a folder, Saved or Search.
export function useArticleList({ feedId, folderId, saved, unreadOnly, query } = {}) {
  const articles = useStore((s) => s.articles);
  const feeds = useFeedsStable(listSig);
  const oldestFirst = useStore((s) => s.settings.oldestFirst);

  return useMemo(() => {
    let feedIds = null;
    if (feedId) feedIds = new Set([feedId]);
    else if (folderId) feedIds = new Set(feeds.filter((f) => f.folderId === folderId).map((f) => f.id));

    const q = query ? query.trim().toLowerCase() : '';
    const titles = new Map(feeds.map((f) => [f.id, f.title.toLowerCase()]));
    const list = [];

    for (const a of Object.values(articles)) {
      if (saved) {
        if (!a.saved) continue;
      } else {
        if (feedIds && !feedIds.has(a.feedId)) continue;
        if (!titles.has(a.feedId) && !q) continue; // orphaned (unfollowed) article
      }
      if (unreadOnly && a.read) continue;
      if (q) {
        const hay = a.title.toLowerCase() + ' ' + (a.summary || '').toLowerCase() + ' ' + (titles.get(a.feedId) || '');
        if (!hay.includes(q)) continue;
      }
      list.push(a);
    }

    if (saved) list.sort((a, b) => b.savedAt - a.savedAt);
    else list.sort((a, b) => (oldestFirst ? a.published - b.published : b.published - a.published));
    return list;
  }, [articles, feeds, feedId, folderId, saved, unreadOnly, query, oldestFirst]);
}

// The badge, Today, Feeds and a feed screen all ask for the same counts; compute them once per change and share.
let countsCache = { articles: null, feeds: null, value: null };

function computeCounts(articles, feeds) {
  if (countsCache.articles === articles && countsCache.feeds === feeds) return countsCache.value;
  const byFeed = {};
  let total = 0;
  const known = new Set(feeds.map((f) => f.id));
  for (const a of Object.values(articles)) {
    if (a.read || !known.has(a.feedId)) continue;
    byFeed[a.feedId] = (byFeed[a.feedId] || 0) + 1;
    total++;
  }
  const byFolder = {};
  for (const f of feeds) {
    if (f.folderId) byFolder[f.folderId] = (byFolder[f.folderId] || 0) + (byFeed[f.id] || 0);
  }
  const value = { total, byFeed, byFolder };
  countsCache = { articles, feeds, value };
  return value;
}

const countsSig = (f) => f.id + '\u0001' + (f.folderId || '');

export function useUnreadCounts() {
  const articles = useStore((s) => s.articles);
  const feeds = useFeedsStable(countsSig);
  return useMemo(() => computeCounts(articles, feeds), [articles, feeds]);
}

// Only what a card shows (title + icon), so cards don't re-render when a refresh touches unrelated feed fields.
const cardSig = (f) => f.id + '\u0001' + f.title + '\u0001' + (f.icon || '');

export function useFeedsById() {
  const feeds = useFeedsStable(cardSig);
  return useMemo(() => {
    const m = {};
    for (const f of feeds) m[f.id] = f;
    return m;
  }, [feeds]);
}
