// Posts on X (Twitter) are built by scripts and sit behind a sign-in, so the page itself can't be read. X offers a public
// "oEmbed" address that returns just the post's text and author, with no sign-in. Rivulet only asks it when you open a
// link to a post, so it talks to X only when you are already going to X.
import { fetchText } from './rss';
import { escapeHtml, sanitizeHtml } from './html';

// 'https://x.com/user/status/123?s=20' -> { user, id } (null when the link is not a post).
export function tweetOf(link) {
  const m = /^https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/(\w+)\/status(?:es)?\/(\d+)/i.exec(String(link || '').trim());
  return m ? { user: m[1], id: m[2] } : null;
}

// X's answer -> clean article HTML: the post as a quote (text, author, date) and a link to open it.
export function cardFromOembed(data, openUrl) {
  if (!data || typeof data.html !== 'string') return '';
  const quote = sanitizeHtml(data.html.replace(/<script[\s\S]*?<\/script>/gi, ''), 'https://twitter.com/');
  if (!/<blockquote/i.test(quote)) return '';
  const who = data.author_name ? `<p><strong>${escapeHtml(String(data.author_name))}</strong> on X</p>` : '';
  return `${who}${quote}<p><a href="${escapeHtml(openUrl)}">Open this post on X</a></p>`;
}

export async function fetchTweetCard(link) {
  const t = tweetOf(link);
  if (!t) throw new Error('This is not a link to a post');
  const open = `https://twitter.com/${t.user}/status/${t.id}`;
  let text;
  try {
    ({ text } = await fetchText(`https://publish.twitter.com/oembed?url=${encodeURIComponent(open)}&omit_script=1&dnt=true`, { timeout: 12000 }));
  } catch (e) {
    if (/^HTTP (403|404|410)$/.test(String((e && e.message) || ''))) throw new Error('This post is not available (it may be deleted, protected or hidden by X)');
    throw e;
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('X sent an answer Rivulet could not read');
  }
  const card = cardFromOembed(data, open);
  if (!card) throw new Error('X did not send the text of this post');
  return card;
}
