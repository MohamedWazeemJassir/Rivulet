import { useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import { createReader } from './readAloud';
import { resolveSpeech } from './ttsLang';
import { cachedVoices, loadVoices } from './voices';

// React wrapper around the read-aloud controller. Returns its state plus the controller's actions.
export function useReadAloud({ title, rate, webRef, getFallback, ttsLang, ttsVoices }) {
  const live = useRef({});
  live.current = { title, rate, getFallback, ttsLang, ttsVoices };
  const [state, setState] = useState({ open: false, playing: false, current: -1, mapped: false, now: '', langMissing: '' });
  const ref = useRef(null);
  if (!ref.current) {
    ref.current = createReader({
      speech: Speech,
      getRate: () => live.current.rate || 1,
      getTitle: () => live.current.title || '',
      getFallback: () => live.current.getFallback(),
      getSpeechOpts: (sample) =>
        resolveSpeech({
          text: sample,
          setting: live.current.ttsLang || 'auto',
          voiceByLang: live.current.ttsVoices || {},
          voices: cachedVoices(),
        }),
      inject: (js) => {
        try {
          if (webRef.current) webRef.current.injectJavaScript(`${js};true;`);
        } catch {
          /* the page may be gone; nothing to highlight */
        }
      },
      onChange: setState,
    });
  }
  useEffect(() => () => ref.current.destroy(), []);
  // Load the phone's voices once, and re-pick whenever the language setting changes.
  useEffect(() => {
    loadVoices().then(() => ref.current.refreshLanguage());
  }, []);
  useEffect(() => {
    ref.current.refreshLanguage();
  }, [ttsLang, ttsVoices]);
  return { ...state, ctl: ref.current };
}
