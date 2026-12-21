'use client';

import {
  createElement, forwardRef, useEffect, useImperativeHandle,
  useLayoutEffect, useMemo, useRef,
} from 'react';
import { createInlay } from './index.js';

export const Inlay = forwardRef(function Inlay({
  from, to, duration, hold, autoplay, loop, background, color,
  pieces, stripBackground, respectReducedMotion, label,
  onReady, onError, children, dangerouslySetInnerHTML, ...attributes
}, ref) {
  // Some SSR environments import the module before providing a DOM for hydration.
  const useClientEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
  const container = useRef(null);
  const controller = useRef(null);
  const handlers = useRef({ onReady, onError });

  // Callback identities can change on every React render. Only a new
  // animation input should make the engine recompute the cut.
  useClientEffect(() => {
    handlers.current = { onReady, onError };
  }, [onReady, onError]);

  const options = useMemo(() => {
    const input = {
      from, to, duration, hold, autoplay, loop, background, color,
      pieces, stripBackground, respectReducedMotion, label,
    };
    for (const key of Object.keys(input)) {
      if (input[key] === undefined) delete input[key];
    }
    return input;
  }, [
    from, to, duration, hold, autoplay, loop, background, color,
    pieces, stripBackground, respectReducedMotion, label,
  ]);

  useClientEffect(() => {
    let disposed = false;
    function report(reason) {
      if (disposed || reason?.name === 'AbortError') return;
      const error = reason instanceof Error ? reason : new Error(String(reason));
      if (handlers.current.onError) handlers.current.onError(error);
      else console.error(error);
    }
    try {
      const player = createInlay(container.current, options);
      controller.current = player;
      player.ready.then(() => {
        if (!disposed) handlers.current.onReady?.(player);
      }, report);
    } catch (error) {
      // Let the first StrictMode cleanup discard a failed provisional mount.
      queueMicrotask(() => report(error));
    }

    return () => {
      disposed = true;
      const player = controller.current;
      controller.current = null;
      player?.destroy();
    };
  }, [options]);

  // The engine is created before this hook runs. Replacing a callback ref
  // therefore never creates a second player or restarts playback.
  useImperativeHandle(ref, () => controller.current, [options]);
  return createElement('div', { ...attributes, ref: container });
});

export default Inlay;
