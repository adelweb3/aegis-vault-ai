"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Progressive text reveal used for the copilot's streamed output.
 * The animation plays once per `resetKey`; edits to the text under an already revealed key
 * (for example typing a new amount) update instantly instead of restarting the effect.
 */
export function useTypewriter(text: string, resetKey: string, charsPerFrame = 5): { output: string; done: boolean } {
  const [length, setLength] = useState(0);
  const revealedKey = useRef<string | null>(null);

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (revealedKey.current === resetKey || reduceMotion) {
      revealedKey.current = resetKey;
      setLength(text.length);
      return;
    }
    setLength(0);
    let frame = 0;
    let current = 0;
    const tick = () => {
      current = Math.min(text.length, current + charsPerFrame);
      setLength(current);
      if (current < text.length) frame = requestAnimationFrame(tick);
      else revealedKey.current = resetKey;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, resetKey, charsPerFrame]);

  return { output: text.slice(0, length), done: length >= text.length };
}
