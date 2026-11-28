// Decides which new articles to announce and how (plain JS, no native modules, so it can be tested on its own).

const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
};

// items: [{ feedId, id, title }]. One article gets its own notification that opens it; several are summarised and
// open the feed (when they all come from one) or just the app.
export function composeNotification(items, feedName) {
  const n = items.length;
  const feedIds = [...new Set(items.map((i) => i.feedId))];
  if (n === 1) {
    const it = items[0];
    return {
      title: clip(feedName(it.feedId), 60) || 'New article',
      body: clip(it.title, 140),
      data: { articleId: it.id, feedId: it.feedId },
    };
  }
  const many = feedIds.length > 1;
  const lines = items.slice(0, 4).map((i) => (many ? `${clip(feedName(i.feedId), 30)}: ${clip(i.title, 100)}` : clip(i.title, 120)));
  if (n > 4) lines.push(`+ ${n - 4} more`);
  return {
    title: many ? `${n} new articles` : `${clip(feedName(feedIds[0]), 50)} · ${n} new articles`,
    body: lines.join('\n'),
    data: many ? {} : { feedId: feedIds[0] },
  };
}

// With mode 'each' every new article gets its own notification (up to MAX_SEPARATE; the rest are summarised in one).
export const MAX_SEPARATE = 8;

export function composeAll(items, feedName, mode) {
  if (mode !== 'each' || items.length <= 1) return [composeNotification(items, feedName)];
  const out = items.slice(0, MAX_SEPARATE).map((it) => composeNotification([it], feedName));
  const rest = items.slice(MAX_SEPARATE);
  if (rest.length) out.push(composeNotification(rest, feedName));
  return out;
}

// isActive(): the app is on screen (the user can see new articles, so no alert).
// wants(feedId): alerts are on for this feed. allowed(): the system permission is granted.
// present({ title, body, data }): shows one notification.
export function createNotifier({ isActive, wants, feedName, allowed, present, getMode = () => 'each', delay = 3000 }) {
  let buffer = [];
  const seen = new Set();
  let timer = null;

  async function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!buffer.length) return false;
    const items = buffer;
    buffer = [];
    try {
      if (!(await allowed())) return false;
      for (const n of composeAll(items, feedName, getMode())) await present(n);
      return true;
    } catch {
      return false;
    }
  }

  return {
    add(feedId, articles) {
      if (isActive() || !wants(feedId)) return;
      for (const a of articles) {
        if (!a || seen.has(a.id)) continue;
        seen.add(a.id);
        buffer.push({ feedId, id: a.id, title: a.title });
      }
      // Normally the background check flushes; this covers anything that lands outside it.
      if (buffer.length && !timer) timer = setTimeout(flush, delay);
    },
    flush,
    get pending() {
      return buffer.length;
    },
  };
}
