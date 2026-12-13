import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Subtitles,
  Timer,
  Video,
} from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { StageCanvas } from './components/StageCanvas';
import { useAudioMixer } from './hooks/useAudioMixer';
import { useMediaDevices } from './hooks/useMediaDevices';
import { useSpeechSubtitles } from './hooks/useSpeechSubtitles';
import type {
  CameraOverlayConfig,
  CaptureMode,
  CropArea,
  RecordingClip,
  RecordingStatus,
  ResolutionPreset,
  SubtitleCue,
  SubtitleStyle,
} from './types/studio';
import { DEFAULT_SUBTITLE_STYLE } from './utils/subtitleRenderer';
import {
  formatDuration,
  pickBestRecordingMimeType,
  triggerDownload,
} from './utils/videoExporter';

const DEFAULT_CAMERA_CONFIG: CameraOverlayConfig = {
  enabled: false,
  x: 0.85,
  y: 0.78,
  widthRatio: 0.22,
  aspectRatio: '1:1',
  opacity: 1,
  maskShape: 'circle',
  cornerRadius: 18,
  polygonSides: 6,
  polygonRotation: 0,
  polygonInnerRatio: 1,
  mirror: true,
  borderWidth: 3,
  borderColor: '#FFFFFF',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<number | null>(null);

  // Accurate elapsed time tracking across pauses
  const activeStartTimestampRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);

  const [activeTab, setActiveTab] = useState<InspectorTab>('sources');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('screen');
  const [resolutionPreset, setResolutionPreset] = useState<ResolutionPreset>('1080p');
  const [fps, setFps] = useState<number>(30);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({
    w: 1920,
    h: 1080,
  });

  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const [cameraConfig, setCameraConfig] =
    useState<CameraOverlayConfig>(DEFAULT_CAMERA_CONFIG);

  const [cropArea, setCropArea] = useState<CropArea>({
    x: 0.12,
    y: 0.12,
    width: 0.76,
    height: 0.76,
  });
  const [isEditingCrop, setIsEditingCrop] = useState<boolean>(false);

  const [micEnabled, setMicEnabled] = useState<boolean>(false);
  const [micGain, setMicGain] = useState<number>(1.0);
  const [systemAudioEnabled, setSystemAudioEnabled] = useState<boolean>(true);
  const [systemGain, setSystemGain] = useState<number>(1.0);

  const [useCountdown, setUseCountdown] = useState<boolean>(true);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [clips, setClips] = useState<RecordingClip[]>([]);
  const [exportModalClip, setExportModalClip] = useState<RecordingClip | null>(null);

  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(
    DEFAULT_SUBTITLE_STYLE
  );
  const [isTestingDictation, setIsTestingDictation] = useState<boolean>(false);

  const subtitleStyleRef = useRef<SubtitleStyle>(subtitleStyle);
  subtitleStyleRef.current = subtitleStyle;

  const getRecordingTimeMs = useCallback(() => {
    const seg =
      activeStartTimestampRef.current > 0
        ? Date.now() - activeStartTimestampRef.current
        : 0;
    return accumulatedMsRef.current + seg;
  }, []);

  const {
    isSupported: speechSupported,
    isListening: isSpeechListening,
    cues: liveCues,
    interimText: liveInterimText,
    interimStartMs: liveInterimStartMs,
    speechError,
    flushPendingInterim,
    resetCues,
  } = useSpeechSubtitles({
    enabled: subtitleStyle.enabled,
    language: subtitleStyle.language,
    maxWordsPerCue: subtitleStyle.maxWordsPerCue,
    isRecordingActive: recordingStatus === 'recording',
    isTesting: isTestingDictation && recordingStatus === 'idle',
    getRecordingTimeMs,
  });

  const flushPendingInterimRef = useRef(flushPendingInterim);
  flushPendingInterimRef.current = flushPendingInterim;

  const {
    devices,
    selectedCameraId,
    setSelectedCameraId,
    selectedMicId,
    setSelectedMicId,
    selectedSpeakerId,
    setSelectedSpeakerId,
    refreshDevices,
  } = useMediaDevices();

  const {
    mixedStream,
    micLevel,
    systemLevel,
    hasSystemAudioTrack,
    ensureAudioResumed,
  } = useAudioMixer({
    micStream,
    micEnabled,
    micGain,
    systemStream: screenStream,
    systemAudioEnabled,
    systemGain,
  });

  // Clean up streams on unmount
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  screenStreamRef.current = screenStream;
  cameraStreamRef.current = cameraStream;
  micStreamRef.current = micStream;

  useEffect(() => {
    return () => {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (countdownTimerRef.current) {
        window.clearInterval(countdownTimerRef.current);
      }
    };
  }, []);

  // Manage camera stream whenever enabled or selectedCameraId changes
  useEffect(() => {
    let cancelled = false;

    const syncCamera = async () => {
      if (!cameraConfig.enabled) {
        setCameraStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return null;
        });
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorBanner('Tu navegador no admite acceso a la cámara web.');
        setCameraConfig((p) => ({ ...p, enabled: false }));
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          ...(selectedCameraId ? { deviceId: { exact: selectedCameraId } } : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        setCameraStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        setErrorBanner(null);
        // Refresh device labels after permission grant
        refreshDevices();
      } catch (err) {
        console.error('Camera access error:', err);
        if (!cancelled) {
          setErrorBanner(
            'No se pudo acceder a la cámara seleccionada. Verifica los permisos del navegador.'
          );
          setCameraConfig((p) => ({ ...p, enabled: false }));
        }
      }
    };

    syncCamera();
    return () => {
      cancelled = true;
    };
  }, [cameraConfig.enabled, selectedCameraId, refreshDevices]);

  // Manage microphone stream whenever micEnabled or selectedMicId changes
  useEffect(() => {
    let cancelled = false;

    const syncMic = async () => {
      if (!micEnabled) {
        setMicStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return null;
        });
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorBanner('Tu navegador no admite captura de micrófono.');
        setMicEnabled(false);
        return;
      }

      try {
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(selectedMicId ? { deviceId: { exact: selectedMicId } } : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        setMicStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        setErrorBanner(null);
        refreshDevices();
      } catch (err) {
        console.error('Microphone access error:', err);
        if (!cancelled) {
          setErrorBanner(
            'No se pudo acceder al micrófono. Revisa los permisos de audio del navegador.'
          );
          setMicEnabled(false);
        }
      }
    };

    syncMic();
    return () => {
      cancelled = true;
    };
  }, [micEnabled, selectedMicId, refreshDevices]);

  // Recording elapsed timer interval
  useEffect(() => {
    if (recordingStatus !== 'recording') return;
    const id = window.setInterval(() => {
      const currentSegment = Date.now() - activeStartTimestampRef.current;
      setElapsedMs(accumulatedMsRef.current + currentSegment);
    }, 120);
    return () => window.clearInterval(id);
  }, [recordingStatus]);

  const [displayCaptureBlocked, setDisplayCaptureBlocked] = useState<boolean>(false);

  const handleRequestScreenShare = useCallback(
    async (mode: CaptureMode) => {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setDisplayCaptureBlocked(true);
        setErrorBanner(
          'Tu navegador o este visor incrustado no permite la captura de pantalla (getDisplayMedia no disponible).'
        );
        return;
      }

      setCaptureMode(mode);
      setErrorBanner(null);
      setDisplayCaptureBlocked(false);

      const displaySurface =
        mode === 'window' ? 'window' : mode === 'screen' ? 'monitor' : undefined;

      const tryGetDisplayMedia = async (
        constraints: DisplayMediaStreamOptions
      ): Promise<MediaStream> => {
        return navigator.mediaDevices.getDisplayMedia(constraints);
      };

      try {
        let stream: MediaStream;
        try {
          stream = await tryGetDisplayMedia({
            video: displaySurface
              ? ({ displaySurface } as MediaTrackConstraints)
              : true,
            audio: true,
          });
        } catch (firstErr) {
          // If browser rejects displaySurface constraint or audio capture, fall back cleanly
          if (
            firstErr instanceof DOMException &&
            (firstErr.name === 'OverconstrainedError' ||
              firstErr.name === 'TypeError' ||
              firstErr.name === 'NotSupportedError')
          ) {
            try {
              stream = await tryGetDisplayMedia({ video: true, audio: true });
            } catch {
              stream = await tryGetDisplayMedia({ video: true, audio: false });
            }
          } else {
            throw firstErr;
          }
        }

        // Listen for user stopping share from browser Chrome UI
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            setScreenStream(null);
            setIsEditingCrop(false);
          };
        }

        setScreenStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });

        if (mode === 'custom-area') {
          setIsEditingCrop(true);
        } else {
          setIsEditingCrop(false);
        }
      } catch (err) {
        const domErr = err instanceof DOMException ? err : null;
        const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
        const policyApi =
          (document as unknown as {
            featurePolicy?: { allowsFeature?: (f: string) => boolean };
            permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
          }).permissionsPolicy ??
          (document as unknown as {
            featurePolicy?: { allowsFeature?: (f: string) => boolean };
          }).featurePolicy;

        const isPolicyBlocked =
          msg.includes('permissions policy') ||
          msg.includes('disallowed') ||
          msg.includes('display-capture') ||
          policyApi?.allowsFeature?.('display-capture') === false;

        if (isPolicyBlocked) {
          setDisplayCaptureBlocked(true);
          setErrorBanner(
            'El visor incrustado bloqueó el permiso de captura de pantalla (display-capture). Abre la aplicación en una nueva pestaña para elegir pantalla, ventana o área.'
          );
          return;
        }

        // User cancelled the browser picker dialog
        if (domErr && (domErr.name === 'AbortError' || domErr.name === 'NotAllowedError')) {
          return;
        }

        console.error('Screen share error:', err);
        setErrorBanner(
          'No se pudo iniciar la captura de pantalla. Verifica los permisos del navegador.'
        );
      }
    },
    []
  );

  const handleSelectCaptureMode = useCallback(
    (mode: CaptureMode) => {
      setCaptureMode(mode);
      if (mode === 'custom-area') {
        if (screenStream) {
          setIsEditingCrop(true);
        } else {
          handleRequestScreenShare('custom-area');
        }
      } else {
        setIsEditingCrop(false);
        handleRequestScreenShare(mode);
      }
    },
    [screenStream, handleRequestScreenShare]
  );

  const handleStopScreenShare = useCallback(() => {
    setScreenStream((prev) => {
      prev?.getTracks().forEach((t) => t.stop());
      return null;
    });
    setIsEditingCrop(false);
  }, []);

  const beginMediaRecorder = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    await ensureAudioResumed();
    setIsEditingCrop(false);

    // Wait a frame so any crop-mode canvas resize settles before captureStream
    await new Promise((r) => requestAnimationFrame(r));

    const canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    let hasAudio = false;
    if (mixedStream) {
      const audioTracks = mixedStream.getAudioTracks();
      if (audioTracks.length > 0) {
        tracks.push(...audioTracks);
        hasAudio = true;
      }
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = pickBestRecordingMimeType(false);
    const videoBitsPerSecond =
      resolutionPreset === '4k'
        ? 12_000_000
        : resolutionPreset === '1080p'
          ? 6_000_000
          : 3_500_000;

    recordedChunksRef.current = [];
    accumulatedMsRef.current = 0;
    activeStartTimestampRef.current = Date.now();
    setElapsedMs(0);
    setIsTestingDictation(false);
    resetCues();

    try {
      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalDuration =
          accumulatedMsRef.current +
          (activeStartTimestampRef.current > 0
            ? Date.now() - activeStartTimestampRef.current
            : 0);
        const capturedCues = flushPendingInterimRef.current();
        const finalBlob = new Blob(recordedChunksRef.current, { type: mimeType });
        const clipUrl = URL.createObjectURL(finalBlob);
        const now = new Date();
        const timestampLabel = now.toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const newClip: RecordingClip = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: `Grabación ${timestampLabel}`,
          blob: finalBlob,
          url: clipUrl,
          mimeType,
          createdAt: Date.now(),
          durationMs: Math.max(1000, finalDuration),
          width: canvas.width,
          height: canvas.height,
          sizeBytes: finalBlob.size,
          hasAudio,
          subtitles: capturedCues,
          subtitleStyle: { ...subtitleStyleRef.current },
        };

        setClips((prev) => [newClip, ...prev]);
        setRecordingStatus('idle');
        setElapsedMs(0);
        setActiveTab('clips');
        setExportModalClip(newClip);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setRecordingStatus('recording');
      setErrorBanner(null);
    } catch (err) {
      console.error('MediaRecorder start error:', err);
      setErrorBanner('No se pudo iniciar la grabación con el códec seleccionado.');
      setRecordingStatus('idle');
    }
  }, [ensureAudioResumed, fps, mixedStream, resetCues, resolutionPreset]);

  const handleStartRecording = useCallback(() => {
    if (recordingStatus !== 'idle') return;
    if (!screenStream && !cameraConfig.enabled) {
      setErrorBanner(
        'Activa al menos una fuente (pantalla o cámara) antes de iniciar la grabación.'
      );
      return;
    }

    setErrorBanner(null);

    if (!useCountdown) {
      beginMediaRecorder();
      return;
    }

    setIsEditingCrop(false);
    setRecordingStatus('countdown');
    let remaining = 3;
    setCountdownValue(remaining);

    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdownValue(null);
        beginMediaRecorder();
      } else {
        setCountdownValue(remaining);
      }
    }, 1000);
  }, [
    recordingStatus,
    screenStream,
    cameraConfig.enabled,
    useCountdown,
    beginMediaRecorder,
  ]);

  const handleCancelCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownValue(null);
    setRecordingStatus('idle');
  }, []);

  const handlePauseOrResume = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (recordingStatus === 'recording' && recorder.state === 'recording') {
      flushPendingInterimRef.current();
      recorder.pause();
      accumulatedMsRef.current += Date.now() - activeStartTimestampRef.current;
      activeStartTimestampRef.current = 0;
      setElapsedMs(accumulatedMsRef.current);
      setRecordingStatus('paused');
    } else if (recordingStatus === 'paused' && recorder.state === 'paused') {
      recorder.resume();
      activeStartTimestampRef.current = Date.now();
      setRecordingStatus('recording');
    }
  }, [recordingStatus]);

  const handleStopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    flushPendingInterimRef.current();
    if (recorder.state === 'recording') {
      accumulatedMsRef.current += Date.now() - activeStartTimestampRef.current;
      activeStartTimestampRef.current = 0;
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  const handleQuickDownload = useCallback((clip: RecordingClip) => {
    const ext = clip.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const cleanName = clip.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'grabacion';
    triggerDownload(clip.blob, `${cleanName}.${ext}`);
  }, []);

  const handleDeleteClip = useCallback((id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((c) => c.id !== id);
    });
  }, []);

  const handleRenameClip = useCallback((id: string, name: string) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
    setExportModalClip((prev) => (prev && prev.id === id ? { ...prev, name } : prev));
  }, []);

  const handleUpdateClipSubtitles = useCallback(
    (id: string, subtitles: SubtitleCue[], nextStyle: SubtitleStyle) => {
      setClips((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, subtitles, subtitleStyle: nextStyle } : c
        )
      );
      setExportModalClip((prev) =>
        prev && prev.id === id
          ? { ...prev, subtitles, subtitleStyle: nextStyle }
          : prev
      );
    },
    []
  );

  const handleCanvasDimensionsChange = useCallback((w: number, h: number) => {
    setCanvasDims({ w, h });
  }, []);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0D11] text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.08] bg-[#0E1117] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('sources');
          }}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Captura Studio
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('sources')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'sources'
                ? 'border-rose-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Fuentes y audio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mask')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'mask'
                ? 'border-rose-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Máscara de cámara
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('subtitles')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'subtitles'
                ? 'border-rose-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Subtítulos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('clips')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'clips'
                ? 'border-rose-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Grabaciones ({clips.length})
          </button>
        </nav>

        {/* Zone 3: Single Primary Action Button */}
        <div className="flex items-center shrink-0">
          {clips.length > 0 && recordingStatus === 'idle' ? (
            <button
              type="button"
              onClick={() => setExportModalClip(clips[0])}
              className="px-4 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Exportar último clip
            </button>
          ) : (
            <button
              type="button"
              disabled={recordingStatus !== 'idle'}
              onClick={() => handleRequestScreenShare(captureMode)}
              className="px-4 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-200 disabled:opacity-50 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {screenStream ? 'Cambiar pantalla' : 'Compartir pantalla'}
            </button>
          )}
        </div>
      </header>

      {/* Non-blocking Error Banner */}
      {errorBanner && (
        <div className="px-6 py-2.5 bg-rose-950/75 border-b border-rose-500/35 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-100">
          <span>{errorBanner}</span>
          <div className="flex items-center gap-3 shrink-0">
            {displayCaptureBlocked && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1 rounded-md bg-white text-slate-900 hover:bg-slate-200 font-semibold transition-colors whitespace-nowrap"
              >
                Abrir en pestaña nueva
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorBanner(null);
                setDisplayCaptureBlocked(false);
              }}
              className="text-rose-300 hover:text-white underline whitespace-nowrap cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Main Studio Workspace */}
      <main className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col lg:flex-row gap-4 lg:gap-5 max-w-[1600px] w-full mx-auto">
        {/* Left: Live Stage + Transport Bar */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3.5">
          <StageCanvas
            canvasRef={canvasRef}
            screenStream={screenStream}
            cameraStream={cameraStream}
            captureMode={captureMode}
            resolutionPreset={resolutionPreset}
            fps={fps}
            recordingStatus={recordingStatus}
            countdownValue={countdownValue}
            cameraConfig={cameraConfig}
            onCameraConfigChange={setCameraConfig}
            cropArea={cropArea}
            onCropAreaChange={setCropArea}
            isEditingCrop={isEditingCrop}
            onSetIsEditingCrop={setIsEditingCrop}
            onRequestScreenShare={handleRequestScreenShare}
            onToggleCamera={() =>
              setCameraConfig((p) => ({ ...p, enabled: !p.enabled }))
            }
            onCanvasDimensionsChange={handleCanvasDimensionsChange}
            subtitleStyle={subtitleStyle}
            liveSubtitleText={liveInterimText}
            liveSubtitleStartMs={liveInterimStartMs}
            showSubtitleSamplePreview={
              activeTab === 'subtitles' || subtitleStyle.enabled
            }
            getRecordingTimeMs={getRecordingTimeMs}
          />

          {/* Bottom Recording Transport Bar */}
          <div className="shrink-0 px-4 py-3 rounded-xl bg-[#131720] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
            {/* Timer & Real State Indicator */}
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                {recordingStatus === 'recording' && (
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                )}
                {recordingStatus === 'paused' && (
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-amber-400 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="font-mono-tabular text-lg font-medium text-white tracking-tight">
                  {formatDuration(elapsedMs)}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
                <span>
                  {recordingStatus === 'recording'
                    ? 'Grabando'
                    : recordingStatus === 'paused'
                      ? 'En pausa'
                      : recordingStatus === 'countdown'
                        ? 'Iniciando…'
                        : 'Listo para grabar'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {canvasDims.w}×{canvasDims.h}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{fps} fps</span>
              </div>
            </div>

            {/* Primary Transport Actions */}
            <div className="flex items-center gap-2.5">
              {recordingStatus === 'idle' && (
                <>
                  <button
                    type="button"
                    onClick={() => setUseCountdown((v) => !v)}
                    title="Cuenta regresiva de 3 segundos antes de grabar"
                    className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      useCountdown
                        ? 'bg-white/[0.08] border-white/15 text-white'
                        : 'bg-transparent border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    3s
                  </button>

                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    Iniciar grabación
                  </button>
                </>
              )}

              {recordingStatus === 'countdown' && (
                <button
                  type="button"
                  onClick={handleCancelCountdown}
                  className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cancelar
                </button>
              )}

              {(recordingStatus === 'recording' || recordingStatus === 'paused') && (
                <>
                  <button
                    type="button"
                    onClick={handlePauseOrResume}
                    className="px-4 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {recordingStatus === 'paused' ? (
                      <>
                        <Play className="w-4 h-4" />
                        Reanudar
                      </>
                    ) : (
                      <>
                        <Pause className="w-4 h-4" />
                        Pausar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Detener
                  </button>
                </>
              )}
            </div>

            {/* Quick Mic, Camera & Subtitles Toggles */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSubtitleStyle((p) => ({ ...p, enabled: !p.enabled }))
                }
                aria-label={
                  subtitleStyle.enabled
                    ? 'Desactivar subtítulos por voz'
                    : 'Activar subtítulos por voz'
                }
                className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  subtitleStyle.enabled
                    ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span>Subtítulos</span>
              </button>

              <button
                type="button"
                onClick={() => setMicEnabled((v) => !v)}
                aria-label={micEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
                className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  micEnabled
                    ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {micEnabled ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>Mic</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setCameraConfig((p) => ({ ...p, enabled: !p.enabled }))
                }
                aria-label={
                  cameraConfig.enabled ? 'Apagar cámara' : 'Encender cámara'
                }
                className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  cameraConfig.enabled
                    ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {cameraConfig.enabled ? (
                  <Camera className="w-3.5 h-3.5" />
                ) : (
                  <CameraOff className="w-3.5 h-3.5" />
                )}
                <span>Cámara</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Inspector Panel */}
        <InspectorPanel
          activeTab={activeTab}
          onTabChange={setActiveTab}
          captureMode={captureMode}
          onSelectCaptureMode={handleSelectCaptureMode}
          screenStream={screenStream}
          onRequestScreenShare={handleRequestScreenShare}
          onStopScreenShare={handleStopScreenShare}
          isEditingCrop={isEditingCrop}
          onSetIsEditingCrop={setIsEditingCrop}
          resolutionPreset={resolutionPreset}
          onResolutionChange={setResolutionPreset}
          fps={fps}
          onFpsChange={setFps}
          devices={devices}
          selectedCameraId={selectedCameraId}
          onSelectCameraId={setSelectedCameraId}
          selectedMicId={selectedMicId}
          onSelectMicId={setSelectedMicId}
          selectedSpeakerId={selectedSpeakerId}
          onSelectSpeakerId={setSelectedSpeakerId}
          onRefreshDevices={refreshDevices}
          cameraEnabled={cameraConfig.enabled}
          onToggleCamera={() =>
            setCameraConfig((p) => ({ ...p, enabled: !p.enabled }))
          }
          cameraConfig={cameraConfig}
          onCameraConfigChange={setCameraConfig}
          micEnabled={micEnabled}
          onToggleMic={() => setMicEnabled((v) => !v)}
          micGain={micGain}
          onMicGainChange={setMicGain}
          micLevel={micLevel}
          systemAudioEnabled={systemAudioEnabled}
          onToggleSystemAudio={() => setSystemAudioEnabled((v) => !v)}
          systemGain={systemGain}
          onSystemGainChange={setSystemGain}
          systemLevel={systemLevel}
          hasSystemAudioTrack={hasSystemAudioTrack}
          recordingStatus={recordingStatus}
          clips={clips}
          onOpenExportModal={(clip) => setExportModalClip(clip)}
          onQuickDownloadClip={handleQuickDownload}
          onDeleteClip={handleDeleteClip}
          subtitleStyle={subtitleStyle}
          onSubtitleStyleChange={setSubtitleStyle}
          speechSupported={speechSupported}
          isSpeechListening={isSpeechListening}
          isTestingDictation={isTestingDictation}
          onToggleTestDictation={() => setIsTestingDictation((v) => !v)}
          speechError={speechError}
          liveCues={liveCues}
          liveInterimText={liveInterimText}
        />
      </main>

      {/* Preview & Multi-format Export Modal */}
      <ExportModal
        clip={exportModalClip}
        onClose={() => setExportModalClip(null)}
        onRenameClip={handleRenameClip}
        onUpdateClipSubtitles={handleUpdateClipSubtitles}
      />
    </div>
  );
}
