// Article bodies live in their own SQLite key-value rows (not in the main state blob),
// so the list state stays small while articles remain readable offline.
import Storage from 'expo-sqlite/kv-store';
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';

const key = (id) => 'c:' + id;

// Bodies are stored deflate-compressed (lossless) as base64 behind a marker prefix. Anything without the marker is
// plain HTML from older versions and is read as-is, so old and new rows can coexist. Short bodies stay plain.
const PREFIX = '\u0001z:';
const MIN_PACK = 600;

export function pack(html) {
  if (typeof html !== 'string') return html;
  const forced = html.startsWith(PREFIX); // plain text that looks like our marker must be wrapped to stay unambiguous
  if (html.length < MIN_PACK && !forced) return html;
  try {
    const out = PREFIX + btoa(strFromU8(deflateSync(strToU8(html), { level: 6 }), true));
    return forced || out.length < html.length ? out : html;
  } catch {
    return html;
  }
}

export function unpack(value) {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return value;
  try {
    return strFromU8(inflateSync(strToU8(atob(value.slice(PREFIX.length)), true)));
  } catch {
    return value;
  }
}

export const getContent = (id) => Storage.getItem(key(id)).then(unpack).catch(() => null);

// Synchronous read: article bodies are small single-row lookups, so the reader can paint immediately.
export function getContentSync(id) {
  try {
    return unpack(Storage.getItemSync(key(id)));
  } catch {
    return null;
  }
}

export const saveContent = (id, html) => Storage.setItem(key(id), pack(html)).catch(() => {});

// One SQLite transaction for a whole feed's worth of bodies instead of one write per article.
export const saveContents = (pairs) =>
  pairs && pairs.length ? Storage.multiSet(pairs.map(([id, html]) => [key(id), pack(html)])).catch(() => {}) : Promise.resolve();

export const removeContent = (ids) =>
  ids && ids.length ? Storage.multiRemove(ids.map(key)).catch(() => {}) : Promise.resolve();

export async function clearAllContent() {
  try {
    const keys = await Storage.getAllKeys();
    await Storage.multiRemove(keys.filter((k) => k.startsWith('c:')));
  } catch {
    /* ignore */
  }
}

// One-time background pass: compresses article bodies saved by older versions and drops bodies whose article no longer
// exists. Runs row by row (re-checking each row right before writing, so a concurrent update is never overwritten),
// yields between rows, and records completion so it never repeats.
const COMPACT_FLAG = 'content-compact-v1';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function compactContent(hasArticle) {
  try {
    if (await Storage.getItem(COMPACT_FLAG)) return;
    const keys = (await Storage.getAllKeys()).filter((k) => k.startsWith('c:'));
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = await Storage.getItem(k);
      if (!hasArticle(k.slice(2))) {
        if (typeof v === 'string') await Storage.removeItem(k);
      } else if (typeof v === 'string' && !v.startsWith(PREFIX)) {
        const packed = pack(v);
        // Only replace when the packed form decodes back to exactly the same text and the row hasn't changed since.
        if (packed !== v && unpack(packed) === v && (await Storage.getItem(k)) === v && hasArticle(k.slice(2))) {
          await Storage.setItem(k, packed);
        }
      }
      if (i % 8 === 7) await pause(30);
    }
    await Storage.setItem(COMPACT_FLAG, '1');
  } catch {
    /* try again next launch */
  }
}
