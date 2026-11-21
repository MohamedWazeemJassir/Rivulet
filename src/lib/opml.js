// OPML import / export (the standard format for moving subscriptions between readers).
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseAttributeValue: false,
  trimValues: true,
});

const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

export function parseOpml(text) {
  let doc;
  try {
    doc = parser.parse(text);
  } catch {
    throw new Error('That is not a valid OPML file');
  }
  const body = doc && doc.opml && doc.opml.body;
  if (!body) throw new Error('That is not a valid OPML file');

  const out = [];
  const walk = (nodes, folder) => {
    for (const n of arr(nodes)) {
      if (!n || typeof n !== 'object') continue;
      const url = n['@_xmlUrl'] || n['@_xmlurl'];
      const label = n['@_title'] || n['@_text'] || '';
      if (url) out.push({ title: label || url, url, siteUrl: n['@_htmlUrl'] || '', folder: folder || '' });
      if (n.outline) walk(n.outline, url ? folder : label || folder);
    }
  };
  walk(body.outline, '');
  return out;
}

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const line = (f, indent) =>
  `${indent}<outline type="rss" text="${esc(f.title)}" title="${esc(f.title)}" xmlUrl="${esc(f.url)}" htmlUrl="${esc(f.siteUrl || '')}"/>`;

export function buildOpml(feeds, folders) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head><title>Rivulet subscriptions</title></head>',
    '  <body>',
  ];
  for (const fo of folders) {
    const inside = feeds.filter((f) => f.folderId === fo.id);
    if (!inside.length) continue;
    lines.push(`    <outline text="${esc(fo.name)}" title="${esc(fo.name)}">`);
    inside.forEach((f) => lines.push(line(f, '      ')));
    lines.push('    </outline>');
  }
  feeds
    .filter((f) => !f.folderId || !folders.some((fo) => fo.id === f.folderId))
    .forEach((f) => lines.push(line(f, '    ')));
  lines.push('  </body>', '</opml>');
  return lines.join('\n');
}
