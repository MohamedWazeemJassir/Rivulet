// Read-aloud controller (plain JS, no React): plays the article block by block, supports pause/resume, skipping,
// speed changes, and starting from a tapped word. The screen wires it to expo-speech and the article page.
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
export const nextRate = (r) => {
  const i = RATES.indexOf(r);
  return i < 0 ? 1 : RATES[(i + 1) % RATES.length];
};
export const rateLabel = (r) => `${r}×`;

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export function chunkText(text, limit) {
  const out = [];
  let cur = '';
  for (const para of text.split(/\n+/)) {
    let p = para.trim();
    if (!p) continue;
    while (p.length > limit) {
      let cut = p.lastIndexOf(' ', limit);
      if (cut < limit / 2) cut = limit;
      if (cur) {
        out.push(cur);
        cur = '';
      }
      out.push(p.slice(0, cut));
      p = p.slice(cut).trim();
    }
    if ((cur + '\n' + p).length > limit) {
      if (cur) out.push(cur);
      cur = p;
    } else {
      cur = cur ? cur + '\n' + p : p;
    }
  }
  if (cur) out.push(cur);
  return out;
}

const sigOf = (arr) => arr.length + ':' + arr.reduce((a, b) => a + b.length, 0);

// speech: { speak(text, opts), stop(), maxSpeechInputLength }
// inject(js): runs a snippet in the article page. getFallback(): text lines used when the page can't report its blocks.
export function createReader({ speech, getRate, getTitle, getFallback, inject, onChange, waitMs = 1200 }) {
  const st = { open: false, playing: false, current: -1, mapped: false, now: '' };
  let blocks = [];
  let ready = false;
  let locked = false; // blocks came from the fallback; ignore a late report from the page
  let gen = 0; // bumped on every stop/restart so callbacks from stale utterances are ignored
  let pos = { i: -1, off: 0 };
  let pending = null;
  let timer = null;
  let rateNow = 0; // speed chosen in the player; used until the stored setting catches up
  const limit = Math.min(speech.maxSpeechInputLength || 3900, 3500);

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

  function playFrom(i, off = 0) {
    const g = ++gen;
    speech.stop();
    const textFor = (k, o) => (k < 0 ? norm(getTitle()) : norm((blocks[k] || '').slice(o)));
    let k = Math.max(-1, i);
    let o = off;
    let text = textFor(k, o);
    while (!text && k < blocks.length - 1) {
      k++;
      o = 0;
      text = textFor(k, 0);
    }
    if (!text) return finish();
    pos = { i: k, off: o };
    hl(k);
    set({ playing: true, current: k, now: nowText(k) });
    const chunks = chunkText(text, limit);
    let c = 0;
    const next = () => {
      if (g !== gen) return;
      if (c >= chunks.length) return playFrom(k + 1, 0);
      speech.speak(chunks[c++], {
        rate: rateNow || getRate(),
        onDone: next,
        onError: () => {
          if (g === gen) set({ playing: false });
        },
      });
    };
    next();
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
      set({ open: false, playing: false, current: -1, mapped: false, now: '' });
    },

    // The page reported its readable blocks (on every load of the page).
    onBlocks(msg) {
      if (locked) return;
      const arr = Array.isArray(msg && msg.b) ? msg.b.filter((x) => typeof x === 'string') : [];
      if (arr.length === 0) return; // a blank page (e.g. before the text has loaded): nothing to learn from it
      const ok = msg.c >= 0.85;
      const next = ok ? arr : getFallback();
      const sameText = blocks.length > 0 && sigOf(next) === sigOf(blocks);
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

    // New speed: applies right away by restarting the current paragraph.
    changeRate(rate) {
      if (rate > 0) rateNow = rate;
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
