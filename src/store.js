// Global app state (feeds, folders, articles, settings), persisted to SQLite key-value storage.
import { AppState, Image } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import Storage from 'expo-sqlite/kv-store';
import { REDDIT_ENDED, fetchText, isRedditUrl, looksLikeFeed, parseFeed, resolveFeed } from './lib/rss';
import { buildOpml, parseOpml } from './lib/opml';
import { clearAllContent, getContentSync, removeContent, saveContents } from './lib/contentStore';
import { buildSavedJson, parseSavedJson } from './lib/savedJson';
import { DEFAULT_FEEDS, DEFAULT_FOLDER } from './lib/catalog';

export const DEFAULT_SETTINGS = {
  theme: 'system', // system | light | dark
  accent: 'green',
  matchIcon: true, // Android: change the launcher icon colour to match the accent
  layout: 'cards', // cards | magazine | titles
  fontSize: 18,
  ttsRate: 1, // read-aloud speed
  ttsLang: 'auto', // read-aloud language: 'auto' (detect from the article) or a code such as 'es'
  ttsVoices: {}, // voice chosen per language: { es: 'voice id' }
  markReadOnOpen: true,
  hideRead: false, // start Home on "Unread"
  oldestFirst: false,
  openIn: 'reader', // reader | browser
  refreshOnLaunch: true,
  maxPerFeed: 60,
  notify: false, // alert about new articles (background check)
  notifyMode: 'each', // 'each' = one notification per new article, 'grouped' = one summary for everything new
  updateCheck: true, // once a day, look on GitHub for a newer release
  lastUpdateCheck: 0, // when that last succeeded (ms)
  skippedVersion: '', // a release the user chose to skip
  notifyAsked: false, // the first-launch notification prompt has been shown (or skipped for existing users)
};

// Where to look for the next page of older posts. Atom/RSS "next" links first, then Blogger and WordPress conventions.
// style 0 = ?paged=N (WordPress), 1 = ?page=N (Ghost, GitHub and many others).
export function olderPageUrl(feed, page, style = 0) {
  if (feed.nextUrl) return feed.nextUrl;
  const url = feed.url;
  if (/\/feeds\/posts\/(default|summary)/i.test(url)) {
    const size = 25;
    const base = url.replace(/([?&])(start-index|max-results)=\d+&?/gi, '$1').replace(/[?&]$/, '');
    return `${base}${base.includes('?') ? '&' : '?'}start-index=${(page - 1) * size + 1}&max-results=${size}`;
  }
  const base = url.replace(/([?&])(paged|page)=\d+&?/i, '$1').replace(/[?&]$/, '');
  return `${base}${base.includes('?') ? '&' : '?'}${style === 1 ? 'page' : 'paged'}=${page}`;
}

// Bump this to offer the starter blogs again to installs that have no feeds.
const SEED_VERSION = 2;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return (h >>> 0).toString(36);
}

const articleId = (feedId, key) => feedId + '_' + hash(key);

const normUrl = (u) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
const sameUrl = (a, b) => normUrl(a) === normUrl(b);

export const faviconFor = (url) => {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url || '');
  return m ? `https://www.google.com/s2/favicons?sz=64&domain=${m[1]}` : '';
};

// Persistence tuned for speed:
//  - reads are synchronous, so the store is hydrated before the first render (no spinner screen);
//  - writes are coalesced: state changes (mark read, ingest, ...) only remember the latest snapshot, and the
//    JSON.stringify + SQLite write happens at most once per interval and when the app goes to the background.
const STORE_KEY = 'rivulet-v1';
const LEGACY_STORE_KEY = 'pulse-reader-v1'; // pre-rebrand key; read once, then removed after the first successful save
const PERSIST_DELAY_MS = 1500;
let pending = null;
let timer = null;

function flushPersist() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!pending) return Promise.resolve();
  const { name, value } = pending;
  pending = null;
  try {
    return Storage.setItem(name, JSON.stringify(value))
      .then(() => name === STORE_KEY && Storage.removeItem(LEGACY_STORE_KEY))
      .catch(() => {});
  } catch {
    return Promise.resolve();
  }
}
// Write any pending changes now (used when a background check is about to end).
export const flushStore = flushPersist;

// Called with (feedId, newArticles) when a refresh finds articles that are new since the last check.
let arrivalListener = null;
export const setArrivalListener = (fn) => {
  arrivalListener = fn;
};
const NOTIFY_MAX_AGE = 7 * 864e5; // older "new" items are republished/backfilled posts, not news
const NOTIFY_BULK = 20; // this many at once means a first sync or backfill, not fresh posts

AppState.addEventListener('change', (st) => st !== 'active' && flushPersist());

const persistStorage = {
  getItem: (name) => {
    try {
      const raw = Storage.getItemSync(name) || (name === STORE_KEY ? Storage.getItemSync(LEGACY_STORE_KEY) : null);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    pending = { name, value };
    if (!timer) timer = setTimeout(flushPersist, PERSIST_DELAY_MS);
  },
  removeItem: (name) => {
    pending = null;
    Storage.removeItem(name).catch(() => {});
  },
};

// Warm the image cache for the newest articles so the first screen of cards doesn't pop in image by image.
const prefetched = new Set();
function prefetchImages(articles, limit = 12) {
  const fresh = Object.values(articles)
    .filter((a) => a.image && !a.read && !prefetched.has(a.image))
    .sort((a, b) => b.published - a.published)
    .slice(0, limit);
  for (const a of fresh) {
    prefetched.add(a.image);
    Image.prefetch(a.image).catch(() => {});
  }
}

const nextTick = () => new Promise((r) => setTimeout(r, 0));

export const useStore = create(
  persist(
    (set, get) => ({
      feeds: [],
      folders: [],
      articles: {},
      settings: DEFAULT_SETTINGS,
      lastRefresh: 0,
      refreshing: false,
      refreshDone: 0, // feeds finished in the current refresh (drives the launch progress bar; not persisted)
      refreshTotal: 0,
      seeded: 0, // SEED_VERSION the starter blogs were last offered at (never re-added to a non-empty library)

      // ---------- starter blogs ----------
      // Adds DEFAULT_FEEDS into an "Engineering Blogs" folder on first launch only.
      // Existing users (who already follow something) are marked as seeded without any change.
      seedDefaults: () => {
        const state = get();
        if (state.seeded >= SEED_VERSION) return;
        if (state.feeds.length > 0) {
          set({ seeded: SEED_VERSION });
          return;
        }
        const existing = state.folders.find((f) => f.name.toLowerCase() === DEFAULT_FOLDER.toLowerCase());
        const folder = existing || get().addFolder(DEFAULT_FOLDER);
        const now = Date.now();
        const feeds = DEFAULT_FEEDS.map((d) => ({
          id: uid(),
          url: d.url,
          title: d.title,
          siteUrl: d.siteUrl,
          icon: faviconFor(d.siteUrl || d.url),
          folderId: folder.id,
          addedAt: now,
          lastFetched: 0,
          error: null,
        }));
        set({ feeds, seeded: SEED_VERSION });
        get().refreshMany(feeds.map((f) => f.id));
      },

      // Manual fallback (Home empty state): add the starter blogs even if they were offered before.
      addStarterBlogs: () => {
        set({ seeded: 0 });
        get().seedDefaults();
      },

      // ---------- settings ----------
      setSetting: (key, value) => set((s) => ({ settings: { ...s.settings, [key]: value } })),

      // ---------- feeds ----------
      addFeed: async (input, opts = {}) => {
        const res = opts.resolved || (await resolveFeed(input));
        if (get().feeds.some((f) => sameUrl(f.url, res.feedUrl))) {
          throw new Error('You already follow this feed');
        }
        const feed = {
          id: uid(),
          url: res.feedUrl,
          title: opts.title || res.title || res.feedUrl,
          siteUrl: res.siteUrl || '',
          icon: faviconFor(res.siteUrl || res.feedUrl),
          folderId: opts.folderId || null,
          addedAt: Date.now(),
          lastFetched: 0,
          error: null,
        };
        set((s) => ({ feeds: [...s.feeds, feed] }));
        feed.nextUrl = res.nextUrl || null;
        set((s) => ({ feeds: s.feeds.map((f) => (f.id === feed.id ? { ...f, nextUrl: feed.nextUrl } : f)) }));
        get().ingest(feed.id, res.items);
        return feed;
      },

      removeFeed: (id) => {
        const gone = [];
        set((s) => {
          const articles = {};
          for (const a of Object.values(s.articles)) {
            if (a.feedId === id && !a.saved) gone.push(a.id);
            else articles[a.id] = a;
          }
          return { feeds: s.feeds.filter((f) => f.id !== id), articles };
        });
        removeContent(gone);
      },

      renameFeed: (id, title) =>
        set((s) => ({ feeds: s.feeds.map((f) => (f.id === id ? { ...f, title: title.trim() || f.title } : f)) })),

      // Per-feed alerts: on unless explicitly muted.
      setFeedNotify: (id, on) =>
        set((s) => ({ feeds: s.feeds.map((f) => (f.id === id ? { ...f, notify: on ? undefined : false } : f)) })),

      moveFeed: (id, folderId) =>
        set((s) => ({ feeds: s.feeds.map((f) => (f.id === id ? { ...f, folderId: folderId || null } : f)) })),

      // ---------- folders ----------
      addFolder: (name) => {
        const folder = { id: uid(), name: name.trim() };
        set((s) => ({ folders: [...s.folders, folder] }));
        return folder;
      },

      renameFolder: (id, name) =>
        set((s) => ({ folders: s.folders.map((f) => (f.id === id ? { ...f, name: name.trim() || f.name } : f)) })),

      removeFolder: (id) =>
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          feeds: s.feeds.map((f) => (f.folderId === id ? { ...f, folderId: null } : f)),
        })),

      // ---------- articles ----------
      ingest: (feedId, items, opts = {}) => {
        const older = !!opts.older;
        const toStore = [];
        const dropped = [];
        const arrived = [];
        set((state) => {
          const feed = state.feeds.find((f) => f.id === feedId);
          if (!feed) return {};
          const max = older ? Infinity : Math.max(state.settings.maxPerFeed, feed.keep || 0);
          const now = Date.now();
          const touch = (extra) => ({ feeds: state.feeds.map((f) => (f.id === feedId ? { ...f, lastFetched: now, error: null, ...extra } : f)) });

          const sorted = items.every((i) => i.published)
            ? [...items].sort((a, b) => b.published - a.published)
            : items;

          // Pass 1: find genuinely new items without touching the (large) articles map.
          const fresh = [];
          let savedLinks = null; // built lazily, only when something new shows up
          for (const it of sorted.slice(0, max)) {
            const key = it.guid || it.link || it.title;
            if (!key) continue;
            const id = articleId(feedId, key);
            if (state.articles[id]) continue;
            if (it.link) {
              // A saved copy under a different id (e.g. from a JSON import) already covers this post.
              if (!savedLinks) {
                savedLinks = new Set(
                  Object.values(state.articles).filter((a) => a.saved && a.feedId === feedId && a.link).map((a) => normUrl(a.link))
                );
              }
              if (savedLinks.has(normUrl(it.link))) continue;
            }
            fresh.push([id, it]);
          }
          // Nothing new (the common case on refresh): only the feed's lastFetched changes, so lists don't re-render.
          if (!fresh.length) return touch();

          const articles = { ...state.articles };
          for (const [id, it] of fresh) {
            articles[id] = {
              id,
              feedId,
              source: feed.title,
              title: it.title || 'Untitled',
              link: it.link || '',
              summary: it.summary || '',
              image: it.image || '',
              author: it.author || '',
              published: it.published && it.published <= now + 3600e3 ? it.published : now,
              read: older, // backfilled history shouldn't flood the unread count
              saved: false,
              savedAt: 0,
            };
            if (it.content) toStore.push([id, it.content]);
            // A feed's first load (lastFetched is 0) is not "new": only report posts that appear after that.
            if (!older && feed.lastFetched > 0 && now - articles[id].published < NOTIFY_MAX_AGE) arrived.push(articles[id]);
          }

          if (!older) {
            const mine = Object.values(articles)
              .filter((a) => a.feedId === feedId && !a.saved)
              .sort((a, b) => b.published - a.published);
            for (const a of mine.slice(max)) {
              delete articles[a.id];
              dropped.push(a.id);
            }
          }

          return { articles, ...touch() };
        });

        const droppedSet = new Set(dropped);
        saveContents(toStore.filter(([id]) => !droppedSet.has(id)));
        removeContent(dropped);
        if (arrived.length && arrived.length <= NOTIFY_BULK && arrivalListener) {
          try {
            arrivalListener(feedId, arrived.filter((a) => !droppedSet.has(a.id)));
          } catch {
            /* notifications must never break a refresh */
          }
        }
      },

      refreshFeed: async (feedId) => {
        const feed = get().feeds.find((f) => f.id === feedId);
        if (!feed) return;
        if (isRedditUrl(feed.url)) {
          // Reddit ended RSS support (Nov 13, 2026): don't hit the network, just explain.
          set((s) => ({ feeds: s.feeds.map((f) => (f.id === feedId ? { ...f, error: REDDIT_ENDED, lastFetched: Date.now() } : f)) }));
          return;
        }
        try {
          const res = await fetchText(feed.url, { etag: feed.etag, lastModified: feed.lastModified });
          if (res.notModified) {
            set((s) => ({ feeds: s.feeds.map((f) => (f.id === feedId ? { ...f, lastFetched: Date.now(), error: null } : f)) }));
            return;
          }
          await nextTick(); // let the UI breathe between the download and the (CPU-heavy) XML parse
          const limit = Math.max(get().settings.maxPerFeed, feed.keep || 0);
          const parsed = parseFeed(res.text, res.url, { limit });
          if (parsed.title && (feed.title === feed.url || !feed.title)) get().renameFeed(feedId, parsed.title);
          get().ingest(feedId, parsed.items);
          const patch = {};
          if (res.etag || res.lastModified || feed.etag || feed.lastModified) {
            patch.etag = res.etag;
            patch.lastModified = res.lastModified;
          }
          if (!(feed.page > 1)) patch.nextUrl = parsed.nextUrl || null;
          if (Object.keys(patch).length) {
            set((s) => ({ feeds: s.feeds.map((f) => (f.id === feedId ? { ...f, ...patch } : f)) }));
          }
        } catch (e) {
          set((s) => ({
            feeds: s.feeds.map((f) =>
              f.id === feedId ? { ...f, error: (e && e.message) || 'Could not load this feed', lastFetched: Date.now() } : f
            ),
          }));
        }
      },

      // Fetch the next page of older posts for a feed. Returns { added, done, error? }.
      // A feed is only marked as finished when the site clearly has nothing more (an error status past the last page,
      // or a page with nothing new). A dropped connection or a busy server is reported so the user can simply try again.
      loadOlder: async (feedId) => {
        const feed = get().feeds.find((f) => f.id === feedId);
        if (!feed) return { added: 0, done: true };
        const page = (feed.page || 1) + 1;
        const usedNext = !!feed.nextUrl;
        const blogger = /\/feeds\/posts\/(default|summary)/i.test(feed.url);
        const count = () => Object.values(get().articles).filter((a) => a.feedId === feedId && !a.saved).length;
        // Sites page their feeds in different ways. Try the usual ones, and remember the one that works.
        const styles = usedNext || blogger ? [0] : Number.isInteger(feed.pageStyle) ? [feed.pageStyle] : [0, 1];
        let transient = '';
        for (const style of styles) {
          try {
            const { text, url } = await fetchText(olderPageUrl(feed, page, style));
            if (!looksLikeFeed(text)) continue;
            const parsed = parseFeed(text, url);
            const before = count();
            get().ingest(feedId, parsed.items, { older: true });
            const after = count();
            const added = after - before;
            if (!added) continue; // the site ignored this paging style (it sent the first page again) or has no more
            const done = usedNext && !parsed.nextUrl;
            set((s) => ({
              feeds: s.feeds.map((f) =>
                f.id === feedId
                  ? { ...f, page, keep: after, pageStyle: style, nextUrl: usedNext ? parsed.nextUrl || null : f.nextUrl, noMore: done }
                  : f
              ),
            }));
            return { added, done };
          } catch (e) {
            const msg = String((e && e.message) || e);
            // HTTP 4xx (other than "slow down") past the last page means the end; anything else may pass.
            if (/^HTTP (4\d\d)$/.test(msg) && !/^HTTP (408|429)$/.test(msg)) continue;
            transient = msg;
          }
        }
        if (transient) return { added: 0, done: false, error: transient };
        set((s) => ({ feeds: s.feeds.map((f) => (f.id === feedId ? { ...f, noMore: true } : f)) }));
        return { added: 0, done: true };
      },

      // opts.background: a check made while the app isn't on screen (no progress state, no image warm-up).
      refreshMany: async (ids, opts = {}) => {
        if (!ids.length) return;
        const quiet = !!opts.background;
        if (!quiet) set({ refreshing: true, refreshDone: 0, refreshTotal: ids.length });
        let i = 0;
        const worker = async () => {
          while (i < ids.length) {
            const id = ids[i++];
            await get().refreshFeed(id);
            if (!quiet) set((s) => ({ refreshDone: s.refreshDone + 1 }));
          }
        };
        await Promise.all(Array.from({ length: Math.min(6, ids.length) }, worker));
        set(quiet ? { lastRefresh: Date.now() } : { refreshing: false, lastRefresh: Date.now() });
        if (!quiet) prefetchImages(get().articles);
      },

      refreshAll: async () => {
        if (get().refreshing) return;
        await get().refreshMany(get().feeds.map((f) => f.id));
      },

      setRead: (ids, read = true) => {
        const list = Array.isArray(ids) ? ids : [ids];
        set((s) => {
          const articles = { ...s.articles };
          let changed = false;
          for (const id of list) {
            const a = articles[id];
            if (a && a.read !== read) {
              articles[id] = { ...a, read };
              changed = true;
            }
          }
          return changed ? { articles } : {};
        });
      },

      toggleSaved: (id) =>
        set((s) => {
          const a = s.articles[id];
          if (!a) return {};
          const saved = !a.saved;
          return { articles: { ...s.articles, [id]: { ...a, saved, savedAt: saved ? Date.now() : 0 } } };
        }),

      markFeedRead: (feedId) => {
        const ids = Object.values(get().articles).filter((a) => a.feedId === feedId).map((a) => a.id);
        get().setRead(ids, true);
      },

      markFolderRead: (folderId) => {
        const feedIds = new Set(get().feeds.filter((f) => f.folderId === folderId).map((f) => f.id));
        const ids = Object.values(get().articles).filter((a) => feedIds.has(a.feedId)).map((a) => a.id);
        get().setRead(ids, true);
      },

      markEverythingRead: () => get().setRead(Object.keys(get().articles), true),

      clearReadArticles: () => {
        const gone = [];
        set((s) => {
          const articles = {};
          for (const a of Object.values(s.articles)) {
            if (a.read && !a.saved) gone.push(a.id);
            else articles[a.id] = a;
          }
          return { articles };
        });
        removeContent(gone);
        return gone.length;
      },

      resetAll: async () => {
        set({ feeds: [], folders: [], articles: {}, lastRefresh: 0 });
        await clearAllContent();
      },

      // ---------- OPML ----------
      importOpml: (text) => {
        const entries = parseOpml(text);
        let added = 0;
        let skipped = 0;
        const newIds = [];
        set((state) => {
          const feeds = [...state.feeds];
          const folders = [...state.folders];
          for (const e of entries) {
            if (feeds.some((f) => sameUrl(f.url, e.url))) {
              skipped++;
              continue;
            }
            let folderId = null;
            if (e.folder) {
              let fo = folders.find((x) => x.name.toLowerCase() === e.folder.toLowerCase());
              if (!fo) {
                fo = { id: uid(), name: e.folder };
                folders.push(fo);
              }
              folderId = fo.id;
            }
            const feed = {
              id: uid(),
              url: e.url,
              title: e.title,
              siteUrl: e.siteUrl,
              icon: faviconFor(e.siteUrl || e.url),
              folderId,
              addedAt: Date.now(),
              lastFetched: 0,
              error: null,
            };
            feeds.push(feed);
            newIds.push(feed.id);
            added++;
          }
          return { feeds, folders };
        });
        get().refreshMany(newIds);
        return { added, skipped, total: entries.length };
      },

      exportOpml: () => buildOpml(get().feeds, get().folders),

      // ---------- saved articles (JSON) ----------
      exportSaved: () => buildSavedJson({ articles: get().articles, feeds: get().feeds, readContent: getContentSync }),

      importSaved: (text) => {
        const { items, invalid } = parseSavedJson(text);
        const toStore = [];
        const out = { added: 0, marked: 0, already: 0, invalid, total: items.length };
        set((state) => {
          const articles = { ...state.articles };
          const byLink = new Map();
          for (const a of Object.values(articles)) if (a.link) byLink.set(normUrl(a.link), a);
          const now = Date.now();
          let t = 0;
          for (const it of items) {
            const feed = it.feedUrl ? state.feeds.find((f) => sameUrl(f.url, it.feedUrl)) : null;
            // Not following that feed (any more): keep the article as an orphan, which Saved already supports.
            const feedId = feed ? feed.id : 'imp_' + hash(normUrl(it.feedUrl) || (it.source || 'unknown').toLowerCase());
            const id = articleId(feedId, it.link || it.title);
            const existing = (it.link && byLink.get(normUrl(it.link))) || articles[id];
            if (existing) {
              if (existing.saved) {
                out.already++;
              } else {
                articles[existing.id] = { ...existing, saved: true, savedAt: it.savedAt || now - t++ };
                out.marked++;
              }
              if (it.content && !getContentSync(existing.id)) toStore.push([existing.id, it.content]);
              continue;
            }
            const article = {
              id,
              feedId,
              source: it.source || (feed ? feed.title : '') || 'Imported',
              title: it.title,
              link: it.link,
              summary: it.summary,
              image: it.image,
              author: it.author,
              published: it.published || now,
              read: it.read,
              saved: true,
              savedAt: it.savedAt || now - t++,
            };
            articles[id] = article;
            if (it.link) byLink.set(normUrl(it.link), article);
            if (it.content) toStore.push([id, it.content]);
            out.added++;
          }
          return out.added || out.marked ? { articles } : {};
        });
        saveContents(toStore);
        return out;
      },
    }),
    {
      name: STORE_KEY,
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({
        feeds: s.feeds,
        folders: s.folders,
        articles: s.articles,
        settings: s.settings,
        lastRefresh: s.lastRefresh,
        seeded: s.seeded,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...(persisted || {}),
        // Older builds stored a boolean; treat it as "never offered at the current version".
        seeded: persisted && typeof persisted.seeded === 'number' ? persisted.seeded : 0,
        settings: { ...DEFAULT_SETTINGS, ...((persisted && persisted.settings) || {}) },
      }),
    }
  )
);
