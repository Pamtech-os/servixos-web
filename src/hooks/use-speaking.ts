'use client';

import { useEffect, useState } from 'react';

/** RMS loudness (0–1) above which a track counts as someone talking. */
const SPEAKING_THRESHOLD = 0.02;
const SAMPLE_INTERVAL_MS = 150;

/**
 * Whether the stream's audio track is picking up sound right now. Re-renders only when
 * that flips, not on every sample, so a grid of tiles stays cheap.
 */
export function useSpeaking(stream: MediaStream | null, enabled = true): boolean {
  const [speaking, setSpeaking] = useState(false);
  const track = stream?.getAudioTracks()[0] ?? null;
  const active = enabled && !!track;

  useEffect(() => {
    if (!active || !track || typeof AudioContext === 'undefined') return;

    const ctx = new AudioContext();
    // Created before the first click, the context starts suspended and reads silence.
    void ctx.resume().catch(() => undefined);
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    let last = false;
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      const next = Math.sqrt(sum / samples.length) > SPEAKING_THRESHOLD;
      if (next !== last) {
        last = next;
        setSpeaking(next);
      }
    }, SAMPLE_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      source.disconnect();
      void ctx.close().catch(() => undefined);
      setSpeaking(false);
    };
  }, [active, track]);

  return active && speaking;
}
