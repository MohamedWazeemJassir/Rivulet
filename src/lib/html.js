// HTML helpers: entity decoding, summaries, sanitising article HTML,
// a lightweight "reader mode" extractor and the WebView page template.

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…',
  mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', laquo: '«',
  raquo: '»', euro: '€', pound: '£', yen: '¥', deg: '°',
};

export function decodeEntities(s = '') {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    const v = ENTITIES[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

export function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripHtml(html = '') {
  const t = decodeEntities(
    String(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|figure)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );
  return t
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function toSummary(html = '', max = 280) {
  const t = stripHtml(html).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return t.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

// Resolve a possibly-relative URL against a base (no dependence on RN's URL polyfill).
export function resolveUrl(href, base = '') {
  if (!href) return '';
  href = String(href).trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  if (href.startsWith('//')) return 'https:' + href;
  const m = /^(https?:\/\/[^/?#]+)([^?#]*)/i.exec(base);
  if (!m) return href;
  const origin = m[1];
  if (href.startsWith('?') || href.startsWith('#')) return origin + m[2] + href;
  const path = href.startsWith('/') ? href : (m[2].replace(/[^/]*$/, '') || '/') + href;
  const qi = path.search(/[?#]/);
  const p = qi === -1 ? path : path.slice(0, qi);
  const rest = qi === -1 ? '' : path.slice(qi);
  const out = [];
  for (const seg of p.split('/')) {
    if (seg === '..') {
      if (out.length > 1) out.pop();
    } else if (seg !== '.') {
      out.push(seg);
    }
  }
  return origin + out.join('/') + rest;
}


// ---------- keep only real article images ----------
// Author avatars, "related article" cards, tracking pixels, icons and other chrome are dropped;
// only images that belong to the article body survive.
const AVATAR_HINT =
  /avatar|gravatar|headshot|userpic|user[-_]?(photo|img|image|pic)|author[-_]?(img|image|photo|pic|avatar|bio|thumb)|profile[-_]?(img|image|photo|pic|thumb)|byline|\/authors?\/|\/profiles?\/|\/people\/|\bemoji\b|smilies|sprite|badge/i;
const TRACKER_HINT = /pixel|tracker|tracking|feedburner|beacon|1x1|spacer|\/_\/stat|stats\.wp\.com|doubleclick|googletagmanager|facebook\.com\/tr/i;
const ICON_HINT = /(^|[/_-])(logo|icon|favicon)s?([/_.-]|$)/i;

const attrOf = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3] : '';
};

function tooSmall(tag, src) {
  const w = parseInt(attrOf(tag, 'width'), 10);
  const h = parseInt(attrOf(tag, 'height'), 10);
  if ((w && w < 120) || (h && h < 120)) return true;
  // Medium / CDN style size hints: resize:fill:64:64, w_64, ?w=64, ?width=64
  const fill = /resize:(?:fill|fit|w):(\d+)(?::(\d+))?/i.exec(src);
  if (fill && (+fill[1] < 160 || (fill[2] && +fill[2] < 160))) return true;
  const q = /[?&](?:w|width|h|height)=(\d+)/i.exec(src);
  if (q && +q[1] < 120) return true;
  return false;
}

// True when an <img> tag looks like a real piece of article content.
export function isContentImage(tag, src) {
  if (!src || src.startsWith('data:')) return false;
  const hint = [attrOf(tag, 'class'), attrOf(tag, 'id'), attrOf(tag, 'alt'), attrOf(tag, 'data-testid'), src].join(' ');
  if (AVATAR_HINT.test(hint)) return false;
  if (TRACKER_HINT.test(src)) return false;
  if (ICON_HINT.test(src.split(/[?#]/)[0])) return false;
  if (/\.(gif)(\?|$)/i.test(src) && !/giphy|\/giphy\//i.test(src)) return false;
  if (tooSmall(tag, src)) return false;
  return true;
}

// Class/id names of blocks that are never article body: related/suggested posts, author boxes, share bars...
const CHROME_BLOCK =
  /related|recommend|suggest|more[-_ ]?(posts|stories|articles|from|reading)|read[-_ ]?(next|more)|next[-_ ]?(post|article|read|up)|prev[-_ ]?(post|article)|you[-_ ]?(may|might)[-_ ]?(also|like)|author[-_ ]?(box|bio|card|info|meta|profile|list|details)|post[-_ ]?author|about[-_ ]?(the[-_ ])?author|byline|avatar|newsletter|subscribe|share|social|comments?(?:[-_ ]|$)|popular|trending|promo|sidebar|widget/i;
const BLOCK_TAGS = new Set(['div', 'section', 'aside', 'ul', 'ol', 'nav', 'footer', 'header', 'figure', 'p', 'span', 'a']);
const CHROME_HEADING =
  /^(related\b|recommended|more (from|stories|articles|posts|to explore|like this)|you (may|might) also (like|enjoy)|read (next|more|also)|also read|see also|keep reading|continue reading|further reading|suggested|up next|popular|trending|latest (posts|articles|stories)|recent (posts|articles|stories)|other (posts|articles|stories)|explore more|about the authors?)/i;

// Remove every element (with its children) whose class/id marks it as page chrome.
function removeChromeBlocks(html) {
  const tagRe = /<(\/?)([a-z][a-z0-9]*)\b([^>]*)>/gi;
  let out = '';
  let last = 0;
  let m;
  while ((m = tagRe.exec(html))) {
    const [full, closing, rawName] = m;
    const name = rawName.toLowerCase();
    if (closing || !BLOCK_TAGS.has(name) || /\/\s*>$/.test(full)) continue;
    const marks = `${attrOf(full, 'class')} ${attrOf(full, 'id')} ${attrOf(full, 'data-component')} ${attrOf(full, 'itemprop')}`;
    // Never delete the element that holds the article itself.
    if (!CHROME_BLOCK.test(marks) || /article[-_ ]?(body|content)|post[-_ ]?(body|content)|entry[-_ ]?content/i.test(marks)) continue;
    // Find the matching closing tag by counting nesting of the same tag name.
    const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
    re.lastIndex = tagRe.lastIndex;
    let depth = 1;
    let end = -1;
    let c;
    while ((c = re.exec(html))) {
      if (/\/\s*>$/.test(c[0])) continue;
      depth += c[1] ? -1 : 1;
      if (depth === 0) {
        end = re.lastIndex;
        break;
      }
    }
    if (end === -1) continue;
    out += html.slice(last, m.index);
    last = end;
    tagRe.lastIndex = end;
  }
  return out + html.slice(last);
}

// Cut a trailing "Related articles / Recommended / More from ..." section (and everything after it).
// Headings can be real <h1-6> tags or just a bold paragraph / div, so check both.
function cutTrailingSuggestions(html) {
  const re = /<(h[1-6]|p|div|span|strong|b)\b[^>]*>((?:(?!<\/\1>)[\s\S]){0,160}?)<\/\1>/gi;
  let m;
  while ((m = re.exec(html))) {
    const label = stripHtml(m[2]).replace(/[:：\s]+$/, '').trim();
    if (!label || label.length > 60 || !CHROME_HEADING.test(label)) continue;
    const rest = html.slice(m.index + m[0].length);
    // A heading followed by a list / grid of links (or images) is a suggestions block, not prose.
    const links = (rest.match(/<a\b/gi) || []).length;
    const paras = (rest.match(/<p\b/gi) || []).length;
    const isHeading = /^h[1-6]$/i.test(m[1]);
    if (m.index > html.length * 0.5 || (links >= 1 && links >= paras) || (isHeading && links >= 2)) {
      return html.slice(0, m.index);
    }
  }
  return html;
}

// Inline "Also read: <a>..</a>" / "Related: <a>..</a>" teaser paragraphs.
function removeInlineTeasers(html) {
  return html.replace(
    /<p\b[^>]*>\s*(?:<(?:strong|b|em|span)\b[^>]*>\s*)?(?:also read|read also|related(?: (?:article|post|story|reading)s?)?|see also|read more|recommended|more:)[:：]?[\s\S]{0,300}?<\/p>/gi,
    (m) => ((m.match(/<a\b/gi) || []).length && stripHtml(m).length < 220 ? '' : m)
  );
}

// Nested <article> tiles and layout tables that are just image + link cards (suggested posts).
function removeCardBlocks(html) {
  const isCard = (chunk) => {
    const text = stripHtml(chunk).length;
    return /<a\b/i.test(chunk) && /<img\b/i.test(chunk) && text < 400;
  };
  return html
    .replace(/<article\b[^>]*>[\s\S]*?<\/article>/gi, (m) => (isCard(m) ? '' : m))
    .replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (m) => {
      const linkText = (m.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || []).map((a) => stripHtml(a).length).reduce((x, y) => x + y, 0);
      return isCard(m) && linkText >= stripHtml(m).length * 0.8 ? '' : m;
    });
}

// "Card" blocks: a block made almost only of links + images (e.g. suggested-post tiles) that
// survived the class-name pass. Real prose paragraphs have a lot more plain text than link text.
function removeLinkCardLists(html) {
  return html.replace(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi, (m, tag, inner) => {
    const items = inner.match(/<li\b[\s\S]*?<\/li>/gi) || [];
    if (!items.length) return m;
    const cards = items.filter((li) => /<img\b/i.test(li) && /<a\b/i.test(li));
    return cards.length >= 2 && cards.length >= items.length / 2 ? '' : m;
  });
}

// Drop non-content <img> tags, then any empty link/figure wrappers they leave behind.
function filterImages(html) {
  return html
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const lazy = attrOf(tag, 'data-src') || attrOf(tag, 'data-lazy-src') || attrOf(tag, 'data-original');
      const src = lazy || attrOf(tag, 'src');
      return isContentImage(tag, src) ? tag : '';
    })
    .replace(/<a\b[^>]*>\s*<\/a>/gi, '')
    .replace(/<figure\b[^>]*>\s*(<figcaption\b[^>]*>\s*<\/figcaption>\s*)?<\/figure>/gi, '')
    .replace(/<picture\b[^>]*>\s*<\/picture>/gi, '');
}

export function firstImage(html = '', base = '') {
  const re = /<img\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const src = attrOf(tag, 'data-src') || attrOf(tag, 'data-lazy-src') || attrOf(tag, 'data-original') || attrOf(tag, 'src');
    if (!isContentImage(tag, src)) continue;
    return resolveUrl(decodeEntities(src), base);
  }
  return '';
}

const STRIP_ATTRS =
  /\s+(on[a-z]+|style|srcset|sizes|class|id|width|height|loading|decoding|target|rel|align|valign|hspace|vspace|border|cellpadding|cellspacing|bgcolor)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;

// Remove scripts/styles/trackers, absolutise URLs, swap embeds for safe links.
export function sanitizeHtml(html = '', base = '') {
  let h = filterImages(removeLinkCardLists(removeCardBlocks(removeInlineTeasers(cutTrailingSuggestions(removeChromeBlocks(String(html).replace(/<!--[\s\S]*?-->/g, '')))))))
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|object|form|button|template|svg)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|link|meta|embed|input|base)\b[^>]*>/gi, '')
    .replace(/<iframe\b([^>]*)>[\s\S]*?<\/iframe>|<iframe\b([^>]*)\/>/gi, (m, a1, a2) => {
      const a = a1 || a2 || '';
      const yt = /youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/i.exec(a);
      if (yt) {
        return `<p><a href="https://www.youtube.com/watch?v=${yt[1]}"><img src="https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg" alt="Watch on YouTube"><br>▶ Watch on YouTube</a></p>`;
      }
      const vm = /player\.vimeo\.com\/video\/(\d+)/i.exec(a);
      if (vm) return `<p><a href="https://vimeo.com/${vm[1]}">▶ Watch on Vimeo</a></p>`;
      return '';
    });

  h = h.replace(/<([a-z][a-z0-9]*)\b([^>]*)>/gi, (m, tag, attrs) => {
    const t = tag.toLowerCase();
    let a = attrs;
    if (t === 'img') {
      const lazy = /\sdata-(?:lazy-)?(?:src|original)\s*=\s*["']([^"']+)["']/i.exec(a);
      if (lazy) a = a.replace(/\ssrc\s*=\s*("[^"]*"|'[^']*')/i, '') + ` src="${lazy[1]}"`;
    }
    a = a.replace(STRIP_ATTRS, '');
    a = a.replace(/\s(src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (mm, name, d, s) => {
      let url = resolveUrl(decodeEntities(d !== undefined ? d : s), base);
      if (/^\s*javascript:/i.test(url)) url = '#';
      return ` ${name.toLowerCase()}="${url.replace(/"/g, '&quot;')}"`;
    });
    return `<${tag}${a}>`;
  });
  return h;
}

// Readability-style extractor for "full article" mode. Works on the raw HTML text (no DOM), in this order:
// 1) <article>/<main>, 2) the best-scoring text container (handles div, table and <br>-based layouts),
// 3) every substantial <p>, 4) the article text embedded as JSON-LD (for pages whose body is built by scripts).
export function extractMainContent(html = '', baseUrl = '') {
  const raw = String(html);
  let h = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|nav|footer|aside|form|svg|iframe|button|header)\b[\s\S]*?<\/\1>/gi, '');
  const len = (r) => stripHtml(r).length;

  const biggest = (tag) => {
    const found = h.match(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi'));
    if (!found) return '';
    return found.sort((a, b) => b.length - a.length)[0];
  };

  let region = biggest('article');
  if (!region || len(region) < 300) {
    const main = biggest('main');
    if (main && len(main) > len(region)) region = main;
  }
  if (len(region) < 300) {
    const best = bestRegion(h);
    if (best && len(best) > len(region)) region = best;
  }
  if (len(region) < 300) {
    // Fall back to every substantial paragraph on the page.
    const paras = h.match(/<p\b[\s\S]*?<\/p>/gi) || [];
    const joined = paras.filter((p) => stripHtml(p).length > 60).join('\n');
    if (len(joined) > len(region)) region = joined;
  }
  if (len(region) < 200) {
    const ld = jsonLdBody(raw);
    if (len(ld) > len(region)) region = ld;
  }
  if (!/<p[\s>]/i.test(region)) region = flattenLegacy(region);
  return sanitizeHtml(region, baseUrl);
}

const SCAN_TAGS = new Set(['td', 'div', 'font', 'body', 'center', 'section', 'blockquote', 'article', 'main', 'pre']);
const CLASS_RE = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const ID_RE = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const POSITIVE = /article|post|entry|story|content|body|text|main|blog|essay|prose|markdown/i;
const marksOf = (tag) => {
  const c = CLASS_RE.exec(tag);
  const i = ID_RE.exec(tag);
  return `${c ? c[1] || c[2] || c[3] || '' : ''} ${i ? i[1] || i[2] || i[3] || '' : ''}`;
};

// One pass over the tags, collecting for every container: how much text it holds, how much of that is link text,
// and how many paragraphs, line breaks and commas it has (a rough "is this prose?" signal).
function scanContainers(html) {
  const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi;
  const stack = [];
  const found = [];
  let last = 0;
  let aDepth = 0;
  let m;
  const add = (to) => {
    if (!stack.length) return;
    const seg = html.slice(last, to);
    const n = seg.replace(/\s+/g, ' ').trim().length;
    if (!n) return;
    const top = stack[stack.length - 1];
    top.text += n;
    if (aDepth) top.link += n;
    const c = seg.match(/[,，、]/g);
    if (c) top.commas += c.length;
  };
  const close = (end) => {
    const el = stack.pop();
    el.end = end;
    found.push(el);
    const up = stack[stack.length - 1];
    if (up) {
      up.text += el.text;
      up.link += el.link;
      up.p += el.p;
      up.br += el.br;
      up.commas += el.commas;
    }
  };
  while ((m = re.exec(html))) {
    add(m.index);
    last = re.lastIndex;
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    const selfClosing = /\/\s*>$/.test(m[0]);
    if (name === 'a') {
      aDepth = closing ? Math.max(0, aDepth - 1) : selfClosing ? aDepth : aDepth + 1;
      continue;
    }
    if (!closing && stack.length) {
      const top = stack[stack.length - 1];
      if (name === 'p') top.p++;
      else if (name === 'br') top.br++;
    }
    if (!SCAN_TAGS.has(name) || selfClosing) continue;
    if (!closing) {
      stack.push({ name, start: re.lastIndex, end: 0, text: 0, link: 0, p: 0, br: 0, commas: 0, marks: marksOf(m[0]) });
      continue;
    }
    let k = stack.length - 1;
    while (k >= 0 && stack[k].name !== name) k--;
    if (k < 0) continue;
    while (stack.length - 1 > k) close(m.index); // opened inside but never closed
    close(m.index);
  }
  add(html.length);
  while (stack.length) close(html.length);
  return found;
}

// The container that most looks like the article body: lots of text, little of it links, paragraph-like; then the
// innermost container that still holds most of that score (so wrappers and sidebars around it are left out).
function bestRegion(html) {
  const cands = scanContainers(html)
    .filter((f) => f.text >= 120 && !CHROME_BLOCK.test(f.marks))
    .map((f) => {
      const ld = f.link / f.text;
      const prose = f.text * (1 - ld) * (1 - ld) + f.p * 25 + Math.min(f.commas, 40) * 3 + (f.br >= 4 ? 40 : 0);
      return { ...f, score: prose * (POSITIVE.test(f.marks) ? 1.2 : 1) };
    });
  if (!cands.length) return '';
  const best = cands.reduce((a, b) => (b.score > a.score ? b : a));
  const inner = cands
    .filter((c) => c.start >= best.start && c.end <= best.end && c.score >= best.score * 0.7)
    .sort((a, b) => a.text - b.text || b.start - a.start)[0];
  const pick = inner || best;
  return html.slice(pick.start, pick.end);
}

// Article text some sites embed as JSON-LD ("articleBody"), used only when the visible page has no usable text.
function jsonLdBody(raw) {
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let best = '';
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || depth > 6) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    if (typeof v.articleBody === 'string' && v.articleBody.length > best.length) best = v.articleBody;
    Object.values(v).forEach((x) => walk(x, depth + 1));
  };
  let m;
  while ((m = re.exec(raw))) {
    try {
      walk(JSON.parse(m[1].trim()), 0);
    } catch {
      /* not valid JSON: skip this block */
    }
  }
  if (best.length < 200) return '';
  return stripHtml(best)
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => `<p>${escapeHtml(x)}</p>`)
    .join('\n');
}

// Old-style markup with no <p> tags: drop font/layout-table wrappers and turn double <br> into paragraph breaks.
function flattenLegacy(region) {
  const r = region.replace(/<\/?(?:table|tbody|thead|tfoot|tr|td|th|font|center|colgroup|col)\b[^>]*>/gi, '');
  const parts = r
    .split(/(?:\s*<br\s*\/?>\s*){2,}/i)
    .map((x) => x.trim())
    .filter((x) => stripHtml(x).length || /<img\b/i.test(x));
  return parts.length >= 3 ? parts.map((x) => `<p>${x}</p>`).join('\n') : r;
}

// Runs inside the article page (only this script is allowed by the page's CSP). It lists the readable text blocks for
// read-aloud, reports taps (as block + character offset) while the player is open, and highlights the block being read.
const READER_SCRIPT = `(function(){
var root=document.querySelector('.content');if(!root)return;
var W=window.__rv={on:false},cur=-1,els=[],texts=[],idx=new Map();
var SEL='p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,figcaption,dd,dt,div,td,th';
var all=root.querySelectorAll(SEL),n=0,i;
for(i=0;i<all.length;i++){var el=all[i];if(el.querySelector(SEL))continue;var t=el.textContent||'';if(!/\\S/.test(t))continue;idx.set(el,els.length);els.push(el);texts.push(t);n+=t.length;}
var total=(root.textContent||'').length||1;
function post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o));}catch(e){}}
post({t:'b',b:texts,c:n/total});
W.mode=function(v){W.on=!!v;if(!v&&cur>=0&&els[cur]){els[cur].classList.remove('rv-on');cur=-1;}};
W.hl=function(k){if(cur>=0&&els[cur])els[cur].classList.remove('rv-on');cur=k;var el=els[k];if(!el)return;el.classList.add('rv-on');var r=el.getBoundingClientRect(),h=window.innerHeight;if(r.top<90||r.bottom>h-90)window.scrollTo({top:window.scrollY+r.top-h*0.3,behavior:'smooth'});};
document.addEventListener('click',function(e){
if(!W.on)return;var t=e.target;if(t&&t.closest&&t.closest('a'))return;
var k=-1;for(var n2=t;n2&&n2!==root;n2=n2.parentNode){if(idx.has(n2)){k=idx.get(n2);break;}}
if(k<0)return;var off=0;
try{var cr=document.caretRangeFromPoint&&document.caretRangeFromPoint(e.clientX,e.clientY);
if(cr&&els[k].contains(cr.startContainer)){var rg=document.createRange();rg.setStart(els[k],0);rg.setEnd(cr.startContainer,cr.startOffset);off=rg.toString().length;}}catch(x){}
var tx=texts[k];if(off>tx.length)off=tx.length;while(off>0&&!/\\s/.test(tx.charAt(off-1)))off--;
post({t:'s',i:k,o:off});
},true);
})();`;

// Loose identity of an image URL, so the same picture is recognised across size variants, query strings,
// http/https and CDN resize paths (e.g. photo.jpg, photo-1024x768.jpg?w=300, https://cdn/x/w_800/photo.jpg).
function imageKeys(url = '', depth = 0) {
  let u = decodeEntities(String(url)).trim();
  // Image proxies wrap the real picture in a query parameter (e.g. site.com/_image?href=https%3A%2F%2F...&w=1999).
  if (depth < 3) {
    const wrapped = /[?&](?:href|url|src|u|image|img|source)=([^&#]+)/i.exec(u);
    if (wrapped) {
      let inner = '';
      try {
        inner = decodeURIComponent(wrapped[1]);
      } catch (e) {
        inner = wrapped[1];
      }
      if (/^(?:https?:)?\/\//i.test(inner)) return imageKeys(inner, depth + 1);
    }
  }
  u = u.toLowerCase().replace(/^https?:\/\//, '').replace(/^\/\//, '').split(/[?#]/)[0];
  u = u.replace(/-\d{2,4}x\d{2,4}(?=\.[a-z0-9]+$)/, '').replace(/@\dx(?=\.[a-z0-9]+$)/, '');
  const base = u.split('/').pop() || '';
  const stem = base.replace(/\.[a-z0-9]+$/, '');
  return { full: u, base: stem.length >= 10 ? stem : '' }; // very short/generic names are only matched by full URL
}

const imgSrc = (tag) => attrOf(tag, 'data-src') || attrOf(tag, 'data-lazy-src') || attrOf(tag, 'data-original') || attrOf(tag, 'src');

function sameImage(a, b) {
  const x = imageKeys(a);
  const y = imageKeys(b);
  return x.full === y.full || (!!x.base && x.base === y.base);
}

// True when the article body already contains this image (so the hero would show it twice).
function contentHasImage(content = '', image = '') {
  const re = /<img\b[^>]*>/gi;
  let m;
  while ((m = re.exec(String(content)))) {
    const src = imgSrc(m[0]);
    if (src && sameImage(src, image)) return true;
  }
  return false;
}

// True when the body already opens with a picture (only a short byline/standfirst before it): that picture is the
// article's lead image, so adding another cover on top would stack two images even if their URLs look unrelated.
function contentLeadsWithImage(content = '') {
  const c = String(content);
  const m = /<img\b[^>]*>/i.exec(c);
  if (!m || !imgSrc(m[0])) return false;
  return stripHtml(c.slice(0, m.index)).length < 150;
}

// Drop an image that is a repeat of the one directly before it (same picture, nothing but a few words between),
// which happens with <picture>/lazy-load/noscript duplicates and "hero + first figure" layouts.
function dropRepeatedImages(content = '') {
  const c = String(content);
  const re = /<img\b[^>]*>/gi;
  let out = '';
  let last = 0;
  let prevSrc = '';
  let prevEnd = 0;
  let m;
  while ((m = re.exec(c))) {
    const src = imgSrc(m[0]);
    const between = stripHtml(c.slice(prevEnd, m.index));
    if (src && prevSrc && between.length < 60 && sameImage(src, prevSrc)) {
      out += c.slice(last, m.index);
      last = m.index + m[0].length;
    } else if (src) {
      prevSrc = src;
    }
    prevEnd = m.index + m[0].length;
  }
  return out + c.slice(last);
}

export function buildArticleHtml({ title, author, source, date, image, content: rawContent, link, colors, fontSize, isDark }) {
  const content = dropRepeatedImages(rawContent);
  const nonce = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const meta = [source, author, date].filter(Boolean).map(escapeHtml).join(' · ');
  const hero = image && !contentHasImage(content, image) && !contentLeadsWithImage(content) ? `<img class="hero" src="${escapeHtml(image)}" alt="">` : '';
  const foot = link ? `<p class="foot"><a href="${escapeHtml(link)}">Open original article ↗</a></p>` : '';
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'; object-src 'none'; base-uri 'none'">
<style>
:root{color-scheme:${isDark ? 'dark' : 'light'}}
html,body{margin:0;padding:0;background:${colors.card}}
body{padding:20px 18px 130px;color:${colors.text};font-family:-apple-system,Roboto,'Segoe UI',Helvetica,Arial,sans-serif;font-size:${fontSize}px;line-height:1.7;overflow-wrap:anywhere;-webkit-text-size-adjust:100%}
h1.title{font-size:1.6em;line-height:1.22;margin:0 0 .4em;font-weight:700;letter-spacing:-.02em}
.meta{color:${colors.sub};font-size:.78em;margin-bottom:1.3em}
img,video{max-width:100%;height:auto;border-radius:16px}
.content{overflow:hidden}
.content *{max-width:100%;box-sizing:border-box;float:none!important}
.content img{display:block;margin:.8em auto}
.content a>img{margin-left:0;margin-right:0}
.content ul,.content ol{padding-left:1.4em;margin:0 0 1em}
.content li{margin:0 0 .4em}
.content li>img{margin:.4em 0}
.content div{margin:0}
.content iframe{display:none}
img.hero{display:block;width:100%;margin:0 0 1.2em}
a{color:${colors.accent};text-decoration:none}
h2,h3,h4{line-height:1.3;margin:1.4em 0 .4em}
p{margin:0 0 1em}
blockquote{margin:1em 0;padding:.1em 1em;border-left:3px solid ${colors.accent};border-radius:2px;color:${colors.sub}}
pre,code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.85em;background:${colors.chip};border-radius:8px}
pre{padding:12px;overflow-x:auto}
code{padding:.1em .3em}
pre code{padding:0;background:none}
table{display:block;max-width:100%;overflow-x:auto;border-collapse:collapse}
td,th{border:1px solid ${colors.border};padding:6px 8px}
figure{margin:1em 0}
figcaption{font-size:.8em;color:${colors.sub}}
hr{border:0;border-top:1px solid ${colors.border};margin:1.5em 0}
.foot{margin-top:2.2em;font-size:.85em}
.rv-on{background:${colors.accent}26;border-radius:6px;box-shadow:0 0 0 4px ${colors.accent}26}
</style></head><body>
<h1 class="title">${escapeHtml(title)}</h1>
<div class="meta">${meta}</div>
${hero}
<div class="content">${content}</div>
${foot}
<script nonce="${nonce}">${READER_SCRIPT}</script>
</body></html>`;
}
