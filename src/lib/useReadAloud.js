import { useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import { createReader } from './readAloud';

// React wrapper around the read-aloud controller. Returns its state plus the controller's actions.
export function useReadAloud({ title, rate, webRef, getFallback }) {
  const live = useRef({});
  live.current = { title, rate, getFallback };
  const [state, setState] = useState({ open: false, playing: false, current: -1, mapped: false, now: '' });
  const ref = useRef(null);
  if (!ref.current) {
    ref.current = createReader({
      speech: Speech,
      getRate: () => live.current.rate || 1,
      getTitle: () => live.current.title || '',
      getFallback: () => live.current.getFallback(),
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
  return { ...state, ctl: ref.current };
}
