// Export / import of saved articles in the Feeder "feeder-saved-articles" JSON format, used for both directions.
// Two optional extras are added on export so a Rivulet backup loses nothing: `content` (the offline article text)
// and `savedAt` (epoch ms). Files without them (e.g. straight from Feeder) import fine.
// Older Rivulet exports ("rivulet-saved-articles") and bare article arrays are still accepted on import.
export const SAVED_FORMAT = 'feeder-saved-articles';
const LEGACY_FORMAT = 'rivulet-saved-articles';
const VERSION = 1;

const s = (v) => (typeof v === 'string' ? v : '');
const n = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const iso = (ms) => (ms > 0 ? new Date(ms).toISOString() : null);
// Feeder dates look like "2024-09-26T08:23:49.821+05:30[Asia/Kolkata]"; drop the bracketed zone name.
const parseTime = (v) => {
  const t = typeof v === 'string' ? Date.parse(v.replace(/\[[^\]]*\]$/, '')) : NaN;
  return Number.isFinite(t) && t > 0 ? t : 0;
};
const words = (t) => (t ? t.split(/\s+/).filter(Boolean).length : 0);

export function buildSavedJson({ articles, feeds, readContent }) {
  const byId = new Map(feeds.map((f) => [f.id, f]));
  const items = Object.values(articles)
    .filter((a) => a.saved)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
    .map((a) => {
      const feed = byId.get(a.feedId);
      const content = readContent(a.id) || '';
      const title = (feed && (feed.customTitle || feed.title)) || a.source || '';
      return {
        link: a.link || '',
        guid: a.link || a.id,
        title: a.title || '',
        snippet: a.summary || '',
        pubDate: iso(a.published),
        primarySortTime: iso(a.published),
        readTime: a.read ? iso(a.savedAt || a.published || Date.now()) : null,
        author: a.author || null,
        thumbnailImage: a.image ? { type: 'ImageFromHTML', url: a.image } : null,
        enclosureLink: null,
        enclosureType: null,
        wordCount: words(a.summary),
        wordCountFull: words(content),
        feed: {
          url: feed ? feed.url : '',
          title: (feed && feed.title) || a.source || '',
          customTitle: title,
          tag: '',
          fullTextByDefault: false,
        },
        // Rivulet extras
        savedAt: a.savedAt || 0,
        content,
      };
    });
  const json = JSON.stringify({ format: SAVED_FORMAT, version: VERSION, articles: items }, null, 4);
  return { json, count: items.length };
}

function fromFeeder(raw) {
  const f = raw.feed && typeof raw.feed === 'object' ? raw.feed : {};
  const img = raw.thumbnailImage;
  return {
    title: s(raw.title).trim() || s(raw.link),
    link: s(raw.link).trim(),
    source: s(f.customTitle) || s(f.title),
    feedUrl: s(f.url).trim(),
    siteUrl: '',
    author: s(raw.author),
    summary: s(raw.snippet),
    image: s(img) || (img && typeof img === 'object' ? s(img.url) : ''),
    published: parseTime(raw.pubDate) || parseTime(raw.primarySortTime),
    savedAt: n(raw.savedAt),
    read: true, // imported items shouldn't inflate unread counts
    content: s(raw.content),
  };
}

// Pre-Feeder Rivulet exports.
function fromLegacy(raw) {
  return {
    title: s(raw.title).trim() || s(raw.link),
    link: s(raw.link).trim(),
    source: s(raw.source) || s(raw.feedTitle),
    feedUrl: s(raw.feedUrl).trim(),
    siteUrl: s(raw.siteUrl),
    author: s(raw.author),
    summary: s(raw.summary),
    image: s(raw.image),
    published: n(raw.published),
    savedAt: n(raw.savedAt),
    read: typeof raw.read === 'boolean' ? raw.read : true,
    content: s(raw.content),
  };
}

// Returns { items, invalid }. Throws an Error with a readable message when the file isn't usable.
export function parseSavedJson(text) {
  let data;
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const isArr = Array.isArray(data);
  const list = isArr ? data : data && Array.isArray(data.articles) ? data.articles : null;
  const format = !isArr && data ? data.format : undefined;
  if (!list || (format && format !== SAVED_FORMAT && format !== LEGACY_FORMAT)) {
    throw new Error('This does not look like a saved-articles export (expected the "feeder-saved-articles" format).');
  }
  if (!isArr && data.version > VERSION) {
    throw new Error('This file was made by a newer version of Rivulet. Update the app and try again.');
  }
  const convert = format === LEGACY_FORMAT || isArr ? fromLegacy : fromFeeder;
  const items = [];
  let invalid = 0;
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || (!s(raw.title).trim() && !s(raw.link).trim())) {
      invalid++;
      continue;
    }
    items.push(convert(raw));
  }
  return { items, invalid };
}
