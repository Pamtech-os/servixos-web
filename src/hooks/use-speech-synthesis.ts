'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { currentLanguage } from '@/i18n/I18nProvider';

const noopSubscribe = () => () => {};

// Chrome silently stops long utterances after ~15s, so text is queued as short chunks.
const MAX_CHUNK_LENGTH = 200;

const toSpeakableText = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#`>~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Splits on sentence ends, then packs sentences into chunks of at most MAX_CHUNK_LENGTH. O(n). */
const chunkText = (text: string): string[] => {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > MAX_CHUNK_LENGTH) {
      chunks.push(current.trim());
      current = '';
    }
    current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
};

// Female voices shipped by the main browsers and systems, clearest first. Matched by name since
// the Web Speech API does not say which voices are female.
const FEMALE_VOICE_NAMES = [
  'google uk english female',
  'google us english',
  'microsoft aria',
  'microsoft jenny',
  'microsoft sonia',
  'microsoft libby',
  'microsoft denise',
  'microsoft elvira',
  'microsoft francisca',
  'microsoft katja',
  'microsoft salma',
  'microsoft zira',
  'samantha',
  'serena',
  'karen',
  'moira',
  'tessa',
  'victoria',
  'fiona',
  'amelie',
  'audrey',
  'marie',
  'monica',
  'paulina',
  'luciana',
  'joana',
  'anna',
  'petra',
  'mariam',
  'laila',
  'female',
];

/** A clear female voice in `lang`, else in its base language, else none. O(voices × names). */
const pickVoice = (voices: SpeechSynthesisVoice[], lang: string) => {
  const base = lang.split('-')[0];
  const inLang = voices.filter((v) => v.lang === lang);
  const inBase = voices.filter((v) => v.lang.split('-')[0] === base);
  for (const pool of [inLang, inBase]) {
    for (const name of FEMALE_VOICE_NAMES) {
      const match = pool.find((v) => v.name.toLowerCase().includes(name));
      if (match) return match;
    }
  }
  return inLang[0] ?? inBase[0];
};

/** The language to speak in: the app's, in the browser's region when the two agree. */
const speechLanguage = (): string => {
  const app = currentLanguage();
  const browser = typeof navigator === 'undefined' ? '' : navigator.language || '';
  return browser.split('-')[0] === app ? browser : app;
};

// A slightly higher, quicker delivery reads as crisp and sharp rather than flat.
const VOICE_PITCH = 1.15;
const VOICE_RATE = 1.05;

export function useSpeechSynthesis() {
  const isSupported = useSyncExternalStore(
    noopSubscribe,
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
    () => false
  );
  // Which message is being read, so only its button shows the stop state.
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, []);

  const speak = useCallback((id: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();

    const chunks = chunkText(toSpeakableText(text));
    if (!chunks.length) return;

    const lang = speechLanguage();
    const voice = pickVoice(synth.getVoices(), lang);

    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = voice?.lang ?? lang;
      if (voice) utterance.voice = voice;
      utterance.pitch = VOICE_PITCH;
      utterance.rate = VOICE_RATE;
      if (index === chunks.length - 1) {
        // Only clear if a newer speak() hasn't taken over in the meantime.
        utterance.onend = () => setSpeakingId((cur) => (cur === id ? null : cur));
      }
      utterance.onerror = (e) => {
        // cancel() fires these on queued chunks; stop()/speak() already set the state.
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        setSpeakingId((cur) => (cur === id ? null : cur));
      };
      synth.speak(utterance);
    });
    setSpeakingId(id);
  }, []);

  // Chrome loads its voice list after the page; asking early means it is ready for the first reply.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const load = () => void synth.getVoices();
    load();
    synth.addEventListener('voiceschanged', load);
    return () => synth.removeEventListener('voiceschanged', load);
  }, []);

  useEffect(() => stop, [stop]);

  return { isSupported, speakingId, speak, stop };
}
