'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { currentLanguage } from '@/i18n/I18nProvider';

// The Web Speech recognition API is not in TypeScript's DOM lib; these cover what we use.
interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  isFinal: boolean;
  0: RecognitionAlternative;
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface RecognitionErrorEvent {
  error: string;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

const getRecognitionCtor = (): RecognitionCtor | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const noopSubscribe = () => () => {};

// Android Chrome repeats earlier words in every result of a continuous session, so there each
// phrase is its own session and recording restarts until the user stops.
const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/**
 * The language to listen in: the app's language, in the browser's own region when the two agree
 * ("en-NG" for a Nigerian browser in English), so accents and local words are recognised.
 */
const recognitionLanguage = (): string => {
  const app = currentLanguage();
  const browser = typeof navigator === 'undefined' ? '' : navigator.language || '';
  return browser.split('-')[0] === app ? browser : app;
};

/** Everything a session heard: finished phrases, then the one still being spoken. O(n). */
const readResults = (results: ArrayLike<RecognitionResult>) => {
  let final = '';
  let interim = '';
  for (let i = 0; i < results.length; i++) {
    const text = results[i][0].transcript.trim();
    if (!text) continue;
    if (results[i].isFinal) final += `${text} `;
    else interim += `${text} `;
  }
  return { final: final.trim(), interim: interim.trim() };
};

const join = (...parts: string[]) => parts.filter(Boolean).join(' ');

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings to talk.',
  'service-not-allowed': 'Microphone access is blocked. Allow it in your browser settings to talk.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice input needs an internet connection.',
};

interface UseSpeechRecognitionOptions {
  /** Called once when recording ends, with everything that was said. */
  onFinish: (transcript: string) => void;
}

export function useSpeechRecognition({ onFinish }: UseSpeechRecognitionOptions) {
  const isSupported = useSyncExternalStore(
    noopSubscribe,
    () => Boolean(getRecognitionCtor()),
    () => false
  );
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState('');

  const recognitionRef = useRef<Recognition | null>(null);
  // Text from sessions that already ended; a recording can span several (see onend).
  const committedRef = useRef('');
  // What the running session has finished and is still hearing.
  const sessionRef = useRef({ final: '', interim: '' });
  // False once the user stops or cancels, so an end from the browser restarts instead.
  const wantedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const finish = useCallback(() => {
    recognitionRef.current = null;
    setIsListening(false);
    setInterimTranscript('');
    // A phrase cut off by stop() still counts: keep its last interim words.
    const { final, interim } = sessionRef.current;
    const transcript = join(committedRef.current, final || interim).trim();
    committedRef.current = '';
    sessionRef.current = { final: '', interim: '' };
    if (transcript) onFinishRef.current(transcript);
  }, []);

  const startSession = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return false;

    const recognition = new Ctor();
    recognition.lang = recognitionLanguage();
    recognition.continuous = !isAndroid();
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    sessionRef.current = { final: '', interim: '' };

    // Rebuilt from every result each time, so no phrase is lost or counted twice.
    recognition.onresult = (e) => {
      sessionRef.current = readResults(e.results);
      const { final, interim } = sessionRef.current;
      setInterimTranscript(join(committedRef.current, final, interim));
    };
    recognition.onerror = (e) => {
      // 'aborted' comes from our own cancel; 'no-speech' just ends a quiet stretch.
      if (e.error === 'aborted' || e.error === 'no-speech') return;
      wantedRef.current = false;
      setError(ERROR_MESSAGES[e.error] ?? 'Voice input stopped unexpectedly. Please try again.');
    };
    // Fires for stop(), abort(), errors and the browser's own pause timeout. While the user is
    // still talking, the heard text is kept and listening carries on in a new session.
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      if (wantedRef.current) {
        const { final, interim } = sessionRef.current;
        committedRef.current = join(committedRef.current, final || interim);
        sessionRef.current = { final: '', interim: '' };
        if (startSession()) return;
      }
      finish();
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      recognitionRef.current = null;
      return false;
    }
  }, [finish]);

  const start = useCallback(() => {
    if (!getRecognitionCtor() || recognitionRef.current) return;
    committedRef.current = '';
    wantedRef.current = true;
    setError('');
    setIsListening(true);
    if (!startSession()) {
      wantedRef.current = false;
      setIsListening(false);
      setError('Could not start voice input. Please try again.');
    }
  }, [startSession]);

  const stop = useCallback(() => {
    wantedRef.current = false;
    recognitionRef.current?.stop();
  }, []);

  /** Ends recording without delivering the transcript. */
  const cancel = useCallback(() => {
    wantedRef.current = false;
    committedRef.current = '';
    sessionRef.current = { final: '', interim: '' };
    recognitionRef.current?.abort();
  }, []);

  useEffect(
    () => () => {
      wantedRef.current = false;
      const recognition = recognitionRef.current;
      if (!recognition) return;
      recognition.onend = null;
      recognition.abort();
    },
    []
  );

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    clearError: () => setError(''),
    start,
    stop,
    cancel,
  };
}
