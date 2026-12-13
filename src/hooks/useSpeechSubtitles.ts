import { useCallback, useEffect, useRef, useState } from 'react';
import type { SubtitleCue } from '../types/studio';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface UseSpeechSubtitlesOptions {
  enabled: boolean;
  language: string;
  maxWordsPerCue: number;
  isRecordingActive: boolean;
  isTesting: boolean;
  getRecordingTimeMs: () => number;
}

function splitWordsIntoSegments(text: string, maxWords: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return words.length ? [words.join(' ')] : [];
  }
  const segments: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    segments.push(words.slice(i, i + maxWords).join(' '));
  }
  return segments;
}

export function useSpeechSubtitles({
  enabled,
  language,
  maxWordsPerCue,
  isRecordingActive,
  isTesting,
  getRecordingTimeMs,
}: UseSpeechSubtitlesOptions) {
  const isSupported = Boolean(getSpeechRecognitionCtor());

  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [interimText, setInterimText] = useState<string>('');
  const [interimStartMs, setInterimStartMs] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldListenRef = useRef<boolean>(false);
  const utteranceStartMsRef = useRef<number | null>(null);
  const latestInterimRef = useRef<string>('');
  const cuesRef = useRef<SubtitleCue[]>([]);
  cuesRef.current = cues;

  const isRecordingActiveRef = useRef(isRecordingActive);
  isRecordingActiveRef.current = isRecordingActive;

  const maxWordsRef = useRef(maxWordsPerCue);
  maxWordsRef.current = maxWordsPerCue;

  const getRecordingTimeRef = useRef(getRecordingTimeMs);
  getRecordingTimeRef.current = getRecordingTimeMs;

  const commitSegments = useCallback((rawText: string, startMs: number, endMs: number) => {
    const clean = rawText.trim();
    if (!clean) return;
    const segments = splitWordsIntoSegments(clean, Math.max(3, maxWordsRef.current));
    if (segments.length === 0) return;

    const totalSpan = Math.max(900 * segments.length, endMs - startMs);
    const sliceMs = totalSpan / segments.length;

    const newCues: SubtitleCue[] = segments.map((seg, idx) => {
      const s = Math.round(startMs + idx * sliceMs);
      const e = Math.round(startMs + (idx + 1) * sliceMs);
      return {
        id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
        startMs: s,
        endMs: Math.max(s + 650, e),
        text: seg,
      };
    });

    setCues((prev) => {
      const next = [...prev, ...newCues];
      cuesRef.current = next;
      return next;
    });
  }, []);

  const flushPendingInterim = useCallback((): SubtitleCue[] => {
    const pending = latestInterimRef.current.trim();
    if (pending && isRecordingActiveRef.current) {
      const nowMs = getRecordingTimeRef.current();
      const startMs =
        utteranceStartMsRef.current !== null
          ? utteranceStartMsRef.current
          : Math.max(0, nowMs - 1400);
      commitSegments(pending, startMs, Math.max(startMs + 800, nowMs));
    }
    latestInterimRef.current = '';
    utteranceStartMsRef.current = null;
    setInterimText('');
    return cuesRef.current;
  }, [commitSegments]);

  const resetCues = useCallback(() => {
    latestInterimRef.current = '';
    utteranceStartMsRef.current = null;
    setInterimText('');
    setCues([]);
    cuesRef.current = [];
  }, []);

  const activeMode = (enabled && isRecordingActive) || isTesting;

  useEffect(() => {
    shouldListenRef.current = activeMode;

    if (!activeMode) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'El dictado de voz nativo requiere Google Chrome o un navegador basado en Chromium.'
      );
      return;
    }

    setSpeechError(null);
    let restartTimer: number | null = null;
    let disposed = false;

    const startInstance = () => {
      if (disposed || !shouldListenRef.current) return;

      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = language || 'es-ES';
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (!disposed) {
          setIsListening(true);
        }
      };

      rec.onresult = (ev: SpeechRecognitionEventLike) => {
        if (disposed) return;

        let interimAccum = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const transcript = res[0]?.transcript ?? '';
          if (res.isFinal) {
            if (isRecordingActiveRef.current) {
              const endMs = getRecordingTimeRef.current();
              const startMs =
                utteranceStartMsRef.current !== null
                  ? utteranceStartMsRef.current
                  : Math.max(0, endMs - 1800);
              commitSegments(transcript, startMs, Math.max(startMs + 850, endMs));
            } else {
              // Testing mode: display latest final phrase briefly
              setInterimText(transcript.trim());
              setInterimStartMs(Date.now());
            }
            utteranceStartMsRef.current = null;
            latestInterimRef.current = '';
          } else {
            interimAccum += transcript;
          }
        }

        const cleanInterim = interimAccum.trim();
        if (cleanInterim) {
          if (utteranceStartMsRef.current === null) {
            const startTs = isRecordingActiveRef.current
              ? getRecordingTimeRef.current()
              : Date.now();
            utteranceStartMsRef.current = startTs;
            setInterimStartMs(startTs);
          }
          latestInterimRef.current = cleanInterim;
          setInterimText(cleanInterim);
        } else if (isRecordingActiveRef.current) {
          latestInterimRef.current = '';
          setInterimText('');
        }
      };

      rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
        if (disposed) return;
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setSpeechError(
            'Permiso de dictado denegado por el navegador. Verifica el acceso al micrófono.'
          );
          shouldListenRef.current = false;
          setIsListening(false);
          return;
        }
        if (ev.error === 'network') {
          setSpeechError(
            'El dictado de voz de Chrome necesita conexión activa para transcribir frases en tiempo real.'
          );
        }
      };

      rec.onend = () => {
        if (disposed) return;
        setIsListening(false);
        if (shouldListenRef.current) {
          restartTimer = window.setTimeout(() => {
            startInstance();
          }, 180);
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore if already started
      }
    };

    startInstance();

    return () => {
      disposed = true;
      shouldListenRef.current = false;
      if (restartTimer) window.clearTimeout(restartTimer);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      setIsListening(false);
    };
  }, [activeMode, language, commitSegments]);

  return {
    isSupported,
    isListening,
    cues,
    interimText,
    interimStartMs,
    speechError,
    setSpeechError,
    flushPendingInterim,
    resetCues,
  };
}
