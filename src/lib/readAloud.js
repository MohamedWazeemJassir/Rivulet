// Read-aloud controller (plain JS, no React): plays the article block by block, supports pause/resume, skipping,
// speed changes, and starting from a tapped word. The screen wires it to expo-speech and the article page.
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
export const nextRate = (r) => {
  const i = RATES.indexOf(r);
  return i < 0 ? 1 : RATES[(i + 1) % RATES.length];
};
export const rateLabel = (r) => `${r}×`;

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Collapses whitespace like norm(), and remembers where each kept character came from: idx[n] is the position in the
// original string of character n of the result.
export function normMap(s) {
  let text = '';
  const idx = [];
  let gap = false;
  for (let r = 0; r < s.length; r++) {
    const ch = s[r];
    if (/\s/.test(ch)) {
      if (text) gap = true;
      continue;
    }
    if (gap) {
      text += ' ';
      idx.push(r);
      gap = false;
    }
    text += ch;
    idx.push(r);
  }
  return { text, idx };
}

// Cuts text into short phrases (about a sentence or a clause) so the player always knows roughly where the voice is.
// Returns [{ text, start }] with start = offset of the phrase in `text`.
export function splitPhrases(text, maxChars = 3500, maxWords = 14) {
  const out = [];
  let start = -1;
  let words = 0;
  let last = 0;
  const re = /\S+/g;
  let m;
  const close = () => {
    if (start >= 0) out.push({ text: text.slice(start, last), start });
    start = -1;
    words = 0;
  };
  while ((m = re.exec(text))) {
    if (start < 0) start = m.index;
    words++;
    last = m.index + m[0].length;
    const w = m[0];
    const sentenceEnd = /[.!?…]["'”’)\]]*$/.test(w) && words >= 3;
    const clauseEnd = /[,;:—–]$/.test(w) && words >= 7;
    if (sentenceEnd || clauseEnd || words >= maxWords || last - start >= maxChars * 0.8) close();
  }
  close();
  return out;
}

const sigOf = (arr) => arr.length + ':' + arr.reduce((a, b) => a + b.length, 0);

// speech: { speak(text, opts), stop(), maxSpeechInputLength }
// inject(js): runs a snippet in the article page. getFallback(): text lines used when the page can't report its blocks.
export function createReader({ speech, getRate, getTitle, getFallback, getSpeechOpts, inject, onChange, waitMs = 1200 }) {
  const st = { open: false, playing: false, current: -1, mapped: false, now: '', langMissing: '' };
  let blocks = [];
  let ready = false;
  let locked = false; // blocks came from the fallback; ignore a late report from the page
  let gen = 0; // bumped on every stop/restart so callbacks from stale utterances are ignored
  let pos = { i: -1, off: 0 };
  let pending = null;
  let timer = null;
  let play = null; // what is being spoken now: { g, k, o, m, ph, c, t0, done }
  let cpsBase = 0; // measured speaking speed in characters per second at 1× (learned while reading)
  let rateNow = 0; // speed chosen in the player; used until the stored setting catches up
  const limit = Math.min(speech.maxSpeechInputLength || 3900, 3500);
  let opts = null; // { language, voice } for this article, worked out once from its text

  // Language and voice for the current article. `missing` means this phone has no voice for the language.
  function speechOpts() {
    if (opts) return opts;
    let r = {};
    try {
      if (getSpeechOpts) {
        const sample = [getTitle(), ...blocks].join('\n').slice(0, 1500);
        r = getSpeechOpts(sample) || {};
      }
    } catch {
      r = {};
    }
    const { missing, ...rest } = r;
    opts = rest;
    if ((missing || '') !== st.langMissing) set({ langMissing: missing || '' });
    return opts;
  }

  const set = (p) => {
    Object.assign(st, p);
    onChange({ ...st });
  };
  const nowText = (i) => (i < 0 ? norm(getTitle()) : norm(blocks[i]));
  const hl = (i) => inject(`window.__rv&&window.__rv.hl(${i})`);
  const mode = (v) => inject(`window.__rv&&window.__rv.mode(${v ? 'true' : 'false'})`);
  const clearWait = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
  };

  function halt() {
    gen++;
    speech.stop();
  }

  function finish() {
    halt();
    pos = { i: -1, off: 0 };
    hl(-1);
    mode(false);
    set({ open: false, playing: false, current: -1, now: '' });
  }

  const LAG_MS = 250; // the voice starts a little after the engine reports it
  const AHEAD = 2; // phrases handed to the engine in advance, so there is no gap between them

  // Where in the paragraph the voice is right now, as { i, off } (off = position in the paragraph's text), or null.
  function whereNow() {
    const p = play;
    if (!p || p.g !== gen || !p.ph.length) return null;
    const c = Math.min(Math.max(p.c, p.done), p.ph.length - 1);
    const ph = p.ph[c];
    const rate = rateNow || getRate();
    const cps = (cpsBase || 14) * rate;
    const elapsed = Math.max(0, Date.now() - p.t0 - LAG_MS) / 1000;
    let n = Math.min(Math.floor(elapsed * cps), ph.text.length - 1);
    if (ph.text[n] === ' ') n++; // between two words: take the next one
    n = Math.min(n, ph.text.length - 1);
    const w = ph.text.lastIndexOf(' ', n - 1) + 1; // start of the word being spoken
    const normOff = ph.start + w;
    return { i: p.k, off: p.o + (p.m.idx[normOff] || 0) };
  }

  function playFrom(i, off = 0) {
    const g = ++gen;
    speech.stop();
    const rawOf = (k) => (k < 0 ? getTitle() : blocks[k] || '');
    let k = Math.max(-1, i);
    let o = off;
    let m = normMap(String(rawOf(k)).slice(o));
    while (!m.text && k < blocks.length - 1) {
      k++;
      o = 0;
      m = normMap(String(rawOf(k)));
    }
    if (!m.text) return finish();
    pos = { i: k, off: o };
    hl(k);
    set({ playing: true, current: k, now: nowText(k) });
    const ph = splitPhrases(m.text, limit);
    const cur = { g, k, o, m, ph, c: 0, t0: Date.now(), done: 0 };
    play = cur;
    let queued = 0;
    const enqueue = () => {
      while (queued < ph.length && queued - cur.done < AHEAD) {
        const idx = queued++;
        const rate = rateNow || getRate();
        speech.speak(ph[idx].text, {
          ...speechOpts(),
          rate,
          onStart: () => {
            if (g !== gen) return;
            cur.c = idx;
            cur.t0 = Date.now();
            cur.started = idx;
          },
          onDone: () => {
            if (g !== gen) return;
            const now = Date.now();
            if (cur.started === idx) {
              const secs = (now - cur.t0) / 1000;
              if (secs > 0.3) {
                const sample = ph[idx].text.length / secs / rate;
                cpsBase = cpsBase ? cpsBase * 0.6 + sample * 0.4 : sample;
              }
            }
            cur.done++;
            cur.c = Math.max(cur.c, cur.done);
            cur.t0 = now;
            if (cur.done >= ph.length) return playFrom(k + 1, 0);
            enqueue();
          },
          onError: () => {
            if (g === gen) set({ playing: false });
          },
        });
      }
    };
    enqueue();
  }

  function begin() {
    mode(true);
    playFrom(-1, 0);
  }

  return {
    get state() {
      return { ...st };
    },

    // Called when an article is opened or changed.
    reset() {
      clearWait();
      halt();
      blocks = [];
      ready = false;
      locked = false;
      pos = { i: -1, off: 0 };
      opts = null;
      set({ open: false, playing: false, current: -1, mapped: false, now: '', langMissing: '' });
    },

    // The page reported its readable blocks (on every load of the page).
    onBlocks(msg) {
      if (locked) return;
      const arr = Array.isArray(msg && msg.b) ? msg.b.filter((x) => typeof x === 'string') : [];
      if (arr.length === 0) return; // a blank page (e.g. before the text has loaded): nothing to learn from it
      const ok = msg.c >= 0.85;
      const next = ok ? arr : getFallback();
      const sameText = blocks.length > 0 && sigOf(next) === sigOf(blocks);
      if (!sameText) opts = null; // new text: work out its language again
      blocks = next;
      ready = true;
      set({ mapped: ok });
      if (st.open && ready && pending === null) {
        if (sameText) {
          mode(true); // page was rebuilt (e.g. text size changed): restore the highlight
          if (st.current >= 0) hl(st.current);
        } else if (st.playing || st.current >= 0) {
          finish(); // different text than what was being read
        }
      }
      if (pending) {
        const run = pending;
        clearWait();
        run();
      }
    },

    open() {
      set({ open: true });
      if (ready) return begin();
      pending = begin;
      timer = setTimeout(() => {
        if (!pending) return;
        const run = pending;
        clearWait();
        blocks = getFallback();
        ready = true;
        locked = true;
        set({ mapped: false });
        run();
      }, waitMs);
    },

    close() {
      clearWait();
      halt();
      pos = { i: -1, off: 0 };
      hl(-1);
      mode(false);
      set({ open: false, playing: false, current: -1, now: '' });
    },

    toggle() {
      if (!st.open) return;
      if (st.playing) {
        const where = whereNow(); // pause at the word being spoken, and continue from it
        if (where) pos = where;
        halt();
        set({ playing: false });
      } else {
        playFrom(pos.i, pos.off);
      }
    },

    skip(delta) {
      if (!st.open || !blocks.length) return;
      const from = pos.i < 0 ? (delta > 0 ? -1 : 0) : pos.i;
      const target = Math.max(0, Math.min(blocks.length - 1, from + delta));
      if (st.playing) return playFrom(target, 0);
      pos = { i: target, off: 0 };
      hl(target);
      set({ current: target, now: nowText(target) });
    },

    // Start (or restart) reading from a tapped position.
    startAt(i, off) {
      if (!st.open || !Number.isInteger(i) || i < 0 || i >= blocks.length) return;
      const o = Number.isInteger(off) && off > 0 ? Math.min(off, blocks[i].length) : 0;
      playFrom(i, o);
    },

    // The language setting or the phone's voices changed: pick again (takes effect from the next paragraph).
    refreshLanguage() {
      opts = null;
    },

    // New speed: applies right away by restarting the current paragraph.
    changeRate(rate) {
      const where = st.open && st.playing ? whereNow() : null;
      if (rate > 0) rateNow = rate;
      if (where) pos = where;
      if (st.open && st.playing) playFrom(pos.i, pos.off);
    },

    // Message from the article page.
    onMessage(raw) {
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'b') this.onBlocks(m);
      else if (m.t === 's') this.startAt(m.i, m.o);
    },

    destroy() {
      clearWait();
      halt();
    },
  };
}
