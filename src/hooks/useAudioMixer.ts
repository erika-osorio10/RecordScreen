import { useEffect, useRef, useState } from 'react';

interface UseAudioMixerOptions {
  micStream: MediaStream | null;
  micEnabled: boolean;
  micGain: number; // 0..1.5
  systemStream: MediaStream | null;
  systemAudioEnabled: boolean;
  systemGain: number; // 0..1.5
}

export function useAudioMixer({
  micStream,
  micEnabled,
  micGain,
  systemStream,
  systemAudioEnabled,
  systemGain,
}: UseAudioMixerOptions) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const destinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micGainNodeRef = useRef<GainNode | null>(null);
  const sysGainNodeRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);

  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);
  const [mixedStream, setMixedStream] = useState<MediaStream | null>(null);

  const hasMicTrack = Boolean(micStream && micStream.getAudioTracks().length > 0);
  const hasSystemAudioTrack = Boolean(
    systemStream && systemStream.getAudioTracks().length > 0
  );

  // Initialize / rebuild audio graph when input streams change
  useEffect(() => {
    if (!hasMicTrack && !hasSystemAudioTrack) {
      setMixedStream(null);
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = audioCtxRef.current ?? new AudioCtx();
    audioCtxRef.current = ctx;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const destination = ctx.createMediaStreamDestination();
    destinationRef.current = destination;

    let micSource: MediaStreamAudioSourceNode | null = null;
    let sysSource: MediaStreamAudioSourceNode | null = null;

    if (hasMicTrack && micStream) {
      const audioOnlyMic = new MediaStream(micStream.getAudioTracks());
      micSource = ctx.createMediaStreamSource(audioOnlyMic);
      const gain = ctx.createGain();
      gain.gain.value = micEnabled ? micGain : 0;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      micSource.connect(gain);
      gain.connect(analyser);
      analyser.connect(destination);
      micGainNodeRef.current = gain;
      micAnalyserRef.current = analyser;
    } else {
      micGainNodeRef.current = null;
      micAnalyserRef.current = null;
    }

    if (hasSystemAudioTrack && systemStream) {
      const audioOnlySys = new MediaStream(systemStream.getAudioTracks());
      sysSource = ctx.createMediaStreamSource(audioOnlySys);
      const gain = ctx.createGain();
      gain.gain.value = systemAudioEnabled ? systemGain : 0;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      sysSource.connect(gain);
      gain.connect(analyser);
      analyser.connect(destination);
      sysGainNodeRef.current = gain;
      sysAnalyserRef.current = analyser;
    } else {
      sysGainNodeRef.current = null;
      sysAnalyserRef.current = null;
    }

    setMixedStream(destination.stream);

    return () => {
      micSource?.disconnect();
      sysSource?.disconnect();
    };
  }, [hasMicTrack, hasSystemAudioTrack, micStream, systemStream]);

  // Smoothly update gains without recreating audio graph
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (micGainNodeRef.current && ctx) {
      micGainNodeRef.current.gain.setTargetAtTime(
        micEnabled ? micGain : 0,
        ctx.currentTime,
        0.02
      );
    }
  }, [micEnabled, micGain]);

  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (sysGainNodeRef.current && ctx) {
      sysGainNodeRef.current.gain.setTargetAtTime(
        systemAudioEnabled ? systemGain : 0,
        ctx.currentTime,
        0.02
      );
    }
  }, [systemAudioEnabled, systemGain]);

  // Real-time VU meter polling
  useEffect(() => {
    let rafId = 0;
    const micData = new Uint8Array(128);
    const sysData = new Uint8Array(128);

    const computeLevel = (analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer>): number => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const normalized = (buf[i] - 128) / 128;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / buf.length);
      return Math.min(1, rms * 3.2);
    };

    const tick = () => {
      setMicLevel(micEnabled ? computeLevel(micAnalyserRef.current, micData) : 0);
      setSystemLevel(systemAudioEnabled ? computeLevel(sysAnalyserRef.current, sysData) : 0);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [micEnabled, systemAudioEnabled]);

  const ensureAudioResumed = async () => {
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }
  };

  return {
    mixedStream,
    micLevel,
    systemLevel,
    hasMicTrack,
    hasSystemAudioTrack,
    ensureAudioResumed,
  };
}
