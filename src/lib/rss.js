// Fetching + parsing RSS 2.0, RSS 1.0 (RDF) and Atom feeds, plus feed auto-discovery.
import { XMLParser } from 'fast-xml-parser';
import { decodeEntities, firstImage, resolveUrl, stripHtml, toSummary } from './html';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Rivulet/1.0';
// Fallback for article pages: many sites (Cloudflare, Akamai, ...) turn away unfamiliar clients, so ask like a normal browser.
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  htmlEntities: true,
});

const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

const txt = (v) => {
  if (v == null) return '';
  if (Array.isArray(v)) return txt(v[0]);
  if (typeof v === 'object') return txt(v['#text']);
  return String(v).trim();
};

const clean = (s) => stripHtml(s).replace(/\s+/g, ' ').trim();

const parseDate = (s) => {
  if (!s) return 0;
  let t = Date.parse(s);
  if (isNaN(t)) t = Date.parse(String(s).replace(' ', 'T'));
  return isNaN(t) ? 0 : t;
};

const IMG_RE = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i;

function itemImage(it, content, base) {
  const cands = [];
  const thumb = arr(it['media:thumbnail'])[0];
  if (thumb && thumb['@_url']) cands.push(thumb['@_url']);
  for (const mc of arr(it['media:content'])) {
    const url = mc && mc['@_url'];
    if (url && (mc['@_medium'] === 'image' || /^image\//.test(mc['@_type'] || '') || IMG_RE.test(url))) cands.push(url);
  }
  const group = arr(it['media:group'])[0];
  if (group && group['media:thumbnail'] && arr(group['media:thumbnail'])[0]['@_url']) {
    cands.push(arr(group['media:thumbnail'])[0]['@_url']);
  }
  for (const e of arr(it.enclosure)) {
    if (e && e['@_url'] && (/^image\//.test(e['@_type'] || '') || IMG_RE.test(e['@_url']))) cands.push(e['@_url']);
  }
  const it_img = it['itunes:image'];
  if (it_img && it_img['@_href']) cands.push(it_img['@_href']);
  if (cands.length) return resolveUrl(decodeEntities(cands[0]), base);
  return firstImage(content, base);
}

function cleanAuthor(a) {
  if (!a) return '';
  const paren = /\(([^)]+)\)/.exec(a);
  if (paren) return paren[1].trim();
  if (a.includes('@')) return '';
  return clean(a);
}

function atomLink(links) {
  const ls = arr(links);
  const pick =
    ls.find((l) => l && (l['@_rel'] || 'alternate') === 'alternate' && (!l['@_type'] || /html/.test(l['@_type']))) ||
    ls.find((l) => l && !l['@_rel']) ||
    ls[0];
  if (!pick) return '';
  return typeof pick === 'string' ? pick : pick['@_href'] || '';
}

function relLink(links, rel) {
  const hit = arr(links).find((l) => l && typeof l === 'object' && l['@_rel'] === rel && l['@_href']);
  return hit ? hit['@_href'] : '';
}

export function parseFeed(text, feedUrl = '', { limit = Infinity } = {}) {
  let doc;
  try {
    doc = xml.parse(text);
  } catch {
    throw new Error('That address does not contain a valid feed');
  }

  const rdf = doc['rdf:RDF'] || doc.RDF;
  if (doc.rss || rdf) {
    const root = doc.rss ? doc.rss : rdf;
    const channel = arr(root.channel)[0] || {};
    const siteUrl = resolveUrl(txt(channel.link) || atomLink(channel['atom:link']), feedUrl);
    const items = arr(doc.rss ? channel.item : root.item).slice(0, limit).map((it) => {
      const link = resolveUrl(txt(it.link) || atomLink(it['atom:link']), siteUrl || feedUrl);
      const encoded = txt(it['content:encoded']);
      const desc = txt(it.description) || txt(it['media:description']);
      const content = encoded || desc;
      return {
        guid: txt(it.guid) || link,
        title: clean(txt(it.title)) || 'Untitled',
        link,
        summary: toSummary(desc || content),
        content,
        image: itemImage(it, content, link || feedUrl),
        author: cleanAuthor(txt(it['dc:creator']) || txt(it.author) || txt(it['itunes:author'])),
        published: parseDate(txt(it.pubDate) || txt(it['dc:date']) || txt(it.date)),
      };
    });
    const nextUrl = relLink(channel['atom:link'], 'next');
    return { title: clean(txt(channel.title)) || '', siteUrl, items, nextUrl: nextUrl ? resolveUrl(nextUrl, feedUrl) : '' };
  }

  if (doc.feed) {
    const feed = doc.feed;
    const siteUrl = resolveUrl(atomLink(feed.link), feedUrl);
    const items = arr(feed.entry).slice(0, limit).map((e) => {
      const link = resolveUrl(atomLink(e.link), siteUrl || feedUrl);
      const content = txt(e.content) || txt(e.summary) || txt(e['media:group'] && e['media:group']['media:description']);
      const summarySrc = txt(e.summary) || txt(e['media:group'] && e['media:group']['media:description']) || content;
      const author = arr(e.author)[0];
      return {
        guid: txt(e.id) || link,
        title: clean(txt(e.title)) || 'Untitled',
        link,
        summary: toSummary(summarySrc),
        content,
        image: itemImage(e, content, link || feedUrl),
        author: author ? clean(txt(author.name)) : '',
        published: parseDate(txt(e.published) || txt(e.updated)),
      };
    });
    const nextUrl = relLink(feed.link, 'next');
    return { title: clean(txt(feed.title)) || '', siteUrl, items, nextUrl: nextUrl ? resolveUrl(nextUrl, feedUrl) : '' };
  }

  throw new Error('That address does not contain a valid feed');
}

export async function fetchText(url, { timeout = 15000, etag, lastModified, ua = UA, lang } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': ua,
        ...(lang ? { 'Accept-Language': lang } : null),
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
        // Conditional GET: unchanged feeds come back as an empty 304 and skip download + parsing entirely.
        ...(etag ? { 'If-None-Match': etag } : null),
        ...(lastModified ? { 'If-Modified-Since': lastModified } : null),
      },
    });
    if (res.status === 304) return { text: '', url: res.url || url, notModified: true };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return {
      text,
      url: res.url || url,
      etag: res.headers.get('etag') || undefined,
      lastModified: res.headers.get('last-modified') || undefined,
    };
  } catch (e) {
    throw friendlyFetchError(e);
  } finally {
    clearTimeout(timer);
  }
}

const CHALLENGE_RE = /<title>\s*(just a moment|attention required|access denied|are you a (robot|human)|verify you are human|security check)|cf-browser-verification|cf-chl-|px-captcha|g-recaptcha/i;
export const looksBlocked = (html) => CHALLENGE_RE.test(String(html || '').slice(0, 6000));

// Loads a web page to read (not a feed). Tries the way Rivulet always asked first (it works for most sites and avoids
// the mobile-only page layouts some sites send to phone browsers), then as a desktop browser. `accept(result)` lets
// the caller reject a page it could not use (for example, no article text found), which moves on to the next try.
// Fails with a message that says what happened.
export async function fetchPage(url, accept) {
  let first;
  for (const ua of [UA, BROWSER_UA]) {
    try {
      const res = await fetchText(url, { ua, lang: ua === UA ? undefined : 'en-US,en;q=0.9' });
      if (looksBlocked(res.text)) {
        first = first || new Error('The site asked for a human check, so the text could not be loaded');
        continue;
      }
      if (/^%PDF-/.test(res.text.slice(0, 8))) throw Object.assign(new Error('This link is a PDF, not a web page'), { final: true });
      if (accept && !accept(res)) {
        first = first || new Error('Could not find the article text on this page');
        continue;
      }
      return res;
    } catch (e) {
      if (e && e.final) throw e;
      first = first || e;
      // Only a refusal or a server hiccup is worth another try with a different identity.
      if (!/^HTTP (401|403|429|5\d\d)$/.test(String((e && e.message) || ''))) break;
    }
  }
  const msg = String((first && first.message) || first || '');
  if (/^HTTP (401|403)$/.test(msg)) throw new Error('The site blocks apps from reading its pages');
  if (/^HTTP 429$/.test(msg)) throw new Error('The site is limiting requests right now');
  if (/^HTTP 404$|^HTTP 410$/.test(msg)) throw new Error('The page no longer exists');
  throw first || new Error('Could not load the page');
}

// Turns low-level network errors (e.g. "java.net.UnknownHostException: Unable to resolve host ...") into
// a short sentence a person can act on. HTTP status errors are passed through as they are.
function friendlyFetchError(e) {
  const msg = String((e && e.message) || e || '');
  if (e && e.name === 'AbortError') return new Error('The site took too long to respond.');
  if (/^HTTP \d+$/.test(msg)) return e;
  if (/UnknownHost|Unable to resolve host|ENOTFOUND|EAI_AGAIN|Could not resolve/i.test(msg)) {
    return new Error('Couldn’t find that address. Check the spelling and your internet connection.');
  }
  if (/SSL|certificate|CertPath|Trust anchor|handshake/i.test(msg)) {
    return new Error('A secure connection to that site couldn’t be made.');
  }
  if (/timed? ?out|SocketTimeout/i.test(msg)) return new Error('The site took too long to respond.');
  if (/Network request failed|ConnectException|SocketException|ECONNREFUSED|ECONNRESET|Failed to connect|Connection (refused|reset)|Software caused connection abort|UnknownService|Unexpected end of stream/i.test(msg)) {
    return new Error('Couldn’t connect to that site. Check your internet connection and the address.');
  }
  return e instanceof Error ? e : new Error(msg || 'Something went wrong while loading that address.');
}

export const looksLikeFeed = (text) => /<(rss|feed|rdf:RDF)[\s>]/i.test(String(text).slice(0, 4000));

// Reddit ended support for RSS feeds on 13 Nov 2026 (no replacement), so subreddits and Reddit users
// can no longer be followed. Detect them to give a clear message instead of a confusing fetch failure.
export const REDDIT_ENDED = 'Reddit ended RSS support on Nov 13, 2026, so subreddits can’t be followed.';
export const isRedditUrl = (u) => /^(?:https?:\/\/|feed:\/\/)?(?:[\w-]+\.)?(?:reddit\.com|redd\.it)(?:[/:?#]|$)/i.test(String(u || '').trim());
export const isRedditInput = (v) => isRedditUrl(v) || /^\/?(?:r|u|user)\/[\w-]+\/?$/i.test(String(v || '').trim());

export function normalizeUrl(input) {
  let u = String(input || '').trim();
  if (!u) return '';
  if (/^feed:\/\//i.test(u)) u = 'https://' + u.slice(7);
  else if (/^feed:/i.test(u)) u = u.slice(5);
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  const yt = /youtube\.com\/channel\/(UC[\w-]{20,})/i.exec(u);
  if (yt) u = `https://www.youtube.com/feeds/videos.xml?channel_id=${yt[1]}`;
  return u;
}

export function discoverFeedLinks(html, base) {
  const out = [];
  const re = /<link\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    if (!/rel\s*=\s*["']?alternate/i.test(tag)) continue;
    if (!/type\s*=\s*["']?(application\/(rss|atom)\+xml|(text|application)\/xml)/i.test(tag)) continue;
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (href) out.push(resolveUrl(decodeEntities(href[1]), base));
  }
  return out;
}

const GUESSES = ['/feed', '/feed/', '/rss', '/rss.xml', '/feed.xml', '/atom.xml', '/index.xml', '/feeds/posts/default'];

export async function resolveFeed(input) {
  if (isRedditInput(input)) throw new Error(REDDIT_ENDED);
  const hadScheme = /^(https?|feed):/i.test(String(input || '').trim());
  const start = normalizeUrl(input);
  if (!start) throw new Error('Enter a website or feed address');

  let first;
  try {
    first = await fetchText(start);
  } catch (e) {
    if (!hadScheme) {
      try {
        first = await fetchText(start.replace(/^https:/, 'http:'));
      } catch {
        /* fall through to error below */
      }
    }
    if (!first) throw /^HTTP \d+$/.test(e.message) ? new Error(`Couldn’t open that address (${e.message})`) : e;
  }

  if (looksLikeFeed(first.text)) return { feedUrl: first.url, ...parseFeed(first.text, first.url) };

  // Probe candidates in parallel (advertised <link> feeds first, then common paths); the first valid one in order wins.
  const advertised = discoverFeedLinks(first.text, first.url);
  const origin = /^(https?:\/\/[^/?#]+)/i.exec(first.url);
  const guesses = origin ? GUESSES.map((g) => origin[1] + g) : [];
  const seen = new Set();
  const uniq = (list) => list.filter((c) => !seen.has(c) && seen.add(c));

  const probe = async (list) => {
    const results = await Promise.all(
      list.map((c) =>
        fetchText(c, { timeout: 8000 })
          .then((r) => (looksLikeFeed(r.text) ? r : null))
          .catch(() => null)
      )
    );
    const hit = results.find(Boolean);
    return hit ? { feedUrl: hit.url, ...parseFeed(hit.text, hit.url) } : null;
  };

  const found = (await probe(uniq(advertised))) || (await probe(uniq(guesses)));
  if (found) return found;
  throw new Error('No feed found at that address');
}
