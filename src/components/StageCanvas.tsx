import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Monitor,
  Move,
  RotateCcw,
} from 'lucide-react';
import type {
  CameraOverlayConfig,
  CaptureMode,
  CropArea,
  CropAspectPreset,
  RecordingStatus,
  ResolutionPreset,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import { getCameraBoxDimensions, traceMaskPath } from '../utils/canvasMasks';
import { drawSubtitlesOnCanvas } from '../utils/subtitleRenderer';

interface StageCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  screenStream: MediaStream | null;
  cameraStream: MediaStream | null;
  captureMode: CaptureMode;
  resolutionPreset: ResolutionPreset;
  fps: number;
  recordingStatus: RecordingStatus;
  countdownValue: number | null;
  cameraConfig: CameraOverlayConfig;
  onCameraConfigChange: React.Dispatch<React.SetStateAction<CameraOverlayConfig>>;
  cropArea: CropArea;
  onCropAreaChange: React.Dispatch<React.SetStateAction<CropArea>>;
  isEditingCrop: boolean;
  onSetIsEditingCrop: (val: boolean) => void;
  onRequestScreenShare: (mode: CaptureMode) => void;
  onToggleCamera: () => void;
  onCanvasDimensionsChange?: (width: number, height: number) => void;
  subtitleStyle: SubtitleStyle;
  liveSubtitleText: string;
  liveSubtitleStartMs: number;
  showSubtitleSamplePreview: boolean;
  getRecordingTimeMs: () => number;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

function getTargetMaxHeight(preset: ResolutionPreset): number {
  switch (preset) {
    case '720p':
      return 720;
    case '1080p':
      return 1080;
    case '4k':
      return 2160;
    case 'native':
    default:
      return 4320;
  }
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  canvasRef,
  screenStream,
  cameraStream,
  captureMode,
  resolutionPreset,
  fps,
  recordingStatus,
  countdownValue,
  cameraConfig,
  onCameraConfigChange,
  cropArea,
  onCropAreaChange,
  isEditingCrop,
  onSetIsEditingCrop,
  onRequestScreenShare,
  onToggleCamera,
  onCanvasDimensionsChange,
  subtitleStyle,
  liveSubtitleText,
  liveSubtitleStartMs,
  showSubtitleSamplePreview,
  getRecordingTimeMs,
}) => {
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const subtitleOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sourceSize, setSourceSize] = useState<{ w: number; h: number }>({
    w: 1920,
    h: 1080,
  });
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: 1920,
    h: 1080,
  });
  const [cameraSelected, setCameraSelected] = useState(false);
  const [activeCamDrag, setActiveCamDrag] = useState<DragHandle | null>(null);
  const [activeCropDrag, setActiveCropDrag] = useState<DragHandle | null>(null);
  const [cropAspect, setCropAspect] = useState<CropAspectPreset>('free');

  const camDragStartRef = useRef<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
    origWidthRatio: number;
  } | null>(null);

  const cropDragStartRef = useRef<{
    clientX: number;
    clientY: number;
    orig: CropArea;
  } | null>(null);

  // Attach screen stream to hidden video element
  useEffect(() => {
    const video = screenVideoRef.current;
    if (!video) return;
    if (screenStream) {
      video.srcObject = screenStream;
      video.play().catch(() => {});
      const handleMeta = () => {
        if (video.videoWidth && video.videoHeight) {
          setSourceSize({ w: video.videoWidth, h: video.videoHeight });
        }
      };
      video.addEventListener('loadedmetadata', handleMeta);
      video.addEventListener('resize', handleMeta);
      return () => {
        video.removeEventListener('loadedmetadata', handleMeta);
        video.removeEventListener('resize', handleMeta);
      };
    } else {
      video.srcObject = null;
      setSourceSize({ w: 1920, h: 1080 });
    }
  }, [screenStream]);

  // Attach camera stream to hidden video element
  useEffect(() => {
    const video = cameraVideoRef.current;
    if (!video) return;
    if (cameraStream) {
      video.srcObject = cameraStream;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [cameraStream]);

  // Compute output canvas dimensions based on source, crop mode, and resolution preset
  useEffect(() => {
    let rawW = sourceSize.w || 1920;
    let rawH = sourceSize.h || 1080;

    if (screenStream && captureMode === 'custom-area' && !isEditingCrop) {
      rawW = Math.max(320, Math.round(rawW * cropArea.width));
      rawH = Math.max(240, Math.round(rawH * cropArea.height));
    }

    const maxH = getTargetMaxHeight(resolutionPreset);
    let outW = rawW;
    let outH = rawH;

    if (outH > maxH) {
      const ratio = maxH / outH;
      outW = Math.round(outW * ratio);
      outH = maxH;
    }

    // Ensure even dimensions for H.264/VP9 hardware compatibility
    outW = Math.max(320, outW - (outW % 2));
    outH = Math.max(240, outH - (outH % 2));

    setCanvasSize({ w: outW, h: outH });
    onCanvasDimensionsChange?.(outW, outH);
  }, [
    sourceSize,
    screenStream,
    captureMode,
    isEditingCrop,
    cropArea,
    resolutionPreset,
    onCanvasDimensionsChange,
  ]);

  // Keep latest props in refs for the render loop so worker ticks never go stale
  const renderStateRef = useRef({
    screenStream,
    cameraStream,
    captureMode,
    isEditingCrop,
    cropArea,
    cameraConfig,
    canvasSize,
  });

  useEffect(() => {
    renderStateRef.current = {
      screenStream,
      cameraStream,
      captureMode,
      isEditingCrop,
      cropArea,
      cameraConfig,
      canvasSize,
    };
  }, [
    screenStream,
    cameraStream,
    captureMode,
    isEditingCrop,
    cropArea,
    cameraConfig,
    canvasSize,
  ]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      screenStream: activeScreen,
      cameraStream: activeCam,
      captureMode: mode,
      isEditingCrop: editingCrop,
      cropArea: crop,
      cameraConfig: camCfg,
      canvasSize: size,
    } = renderStateRef.current;

    if (canvas.width !== size.w || canvas.height !== size.h) {
      canvas.width = size.w;
      canvas.height = size.h;
    }

    // 1. Studio dark background
    ctx.fillStyle = '#0D1017';
    ctx.fillRect(0, 0, size.w, size.h);

    // 2. Screen video layer
    const screenVid = screenVideoRef.current;
    if (
      activeScreen &&
      screenVid &&
      screenVid.readyState >= 2 &&
      screenVid.videoWidth > 0 &&
      screenVid.videoHeight > 0
    ) {
      const vw = screenVid.videoWidth;
      const vh = screenVid.videoHeight;

      if (mode === 'custom-area' && !editingCrop) {
        const sx = Math.max(0, Math.min(vw - 2, crop.x * vw));
        const sy = Math.max(0, Math.min(vh - 2, crop.y * vh));
        const sw = Math.max(2, Math.min(vw - sx, crop.width * vw));
        const sh = Math.max(2, Math.min(vh - sy, crop.height * vh));
        ctx.drawImage(screenVid, sx, sy, sw, sh, 0, 0, size.w, size.h);
      } else {
        ctx.drawImage(screenVid, 0, 0, vw, vh, 0, 0, size.w, size.h);
      }
    } else {
      // Subtle precision grid backdrop when no screen share is active yet
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      const step = 64;
      for (let gx = step; gx < size.w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, size.h);
        ctx.stroke();
      }
      for (let gy = step; gy < size.h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(size.w, gy);
        ctx.stroke();
      }
    }

    // 3. Camera overlay layer (with mask, opacity, mirror, border)
    const camVid = cameraVideoRef.current;
    if (
      camCfg.enabled &&
      activeCam &&
      camVid &&
      camVid.readyState >= 2 &&
      camVid.videoWidth > 0
    ) {
      const { w: boxW, h: boxH } = getCameraBoxDimensions(size.w, size.h, camCfg);
      const boxX = camCfg.x * size.w - boxW / 2;
      const boxY = camCfg.y * size.h - boxH / 2;

      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, camCfg.opacity));

      // Clip to mask shape
      traceMaskPath(ctx, boxX, boxY, boxW, boxH, camCfg);
      ctx.clip();

      // Object-cover crop calculation so webcam never distorts inside square/circle/polygon
      const camRatio = camVid.videoWidth / camVid.videoHeight;
      const boxRatio = boxW / boxH;
      let sx = 0;
      let sy = 0;
      let sw = camVid.videoWidth;
      let sh = camVid.videoHeight;

      if (camRatio > boxRatio) {
        sw = camVid.videoHeight * boxRatio;
        sx = (camVid.videoWidth - sw) / 2;
      } else {
        sh = camVid.videoWidth / boxRatio;
        sy = (camVid.videoHeight - sh) / 2;
      }

      if (camCfg.mirror) {
        const cx = boxX + boxW / 2;
        const cy = boxY + boxH / 2;
        ctx.translate(cx, cy);
        ctx.scale(-1, 1);
        ctx.translate(-cx, -cy);
      }

      ctx.drawImage(camVid, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
      ctx.restore();

      // Optional crisp border stroke following exact mask path
      if (camCfg.borderWidth > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, camCfg.opacity));
        traceMaskPath(ctx, boxX, boxY, boxW, boxH, camCfg);
        ctx.strokeStyle = camCfg.borderColor;
        ctx.lineWidth = camCfg.borderWidth * (size.w / 1280);
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [canvasRef]);

  // Render loop: rAF when idle, plus background Web Worker timer when recording/paused
  useEffect(() => {
    let rafId = 0;
    let active = true;

    const rafLoop = () => {
      if (!active) return;
      drawFrame();
      rafId = requestAnimationFrame(rafLoop);
    };

    if (recordingStatus === 'recording') {
      // Inline Web Worker prevents browser background-tab throttling of frame rendering
      const workerCode = `
        let timer = null;
        self.onmessage = function(e) {
          if (e.data.cmd === 'start') {
            if (timer) clearInterval(timer);
            timer = setInterval(() => self.postMessage('tick'), e.data.interval);
          } else if (e.data.cmd === 'stop') {
            if (timer) clearInterval(timer);
            timer = null;
          }
        };
      `;
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      const worker = new Worker(workerUrl);
      worker.onmessage = () => {
        drawFrame();
      };
      worker.postMessage({ cmd: 'start', interval: Math.max(15, Math.round(1000 / fps)) });

      return () => {
        active = false;
        worker.postMessage({ cmd: 'stop' });
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
      };
    }

    rafId = requestAnimationFrame(rafLoop);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [drawFrame, recordingStatus, fps]);

  // Non-destructive subtitle preview overlay (renders on separate canvas above recording canvas)
  useEffect(() => {
    let rafId = 0;
    const sampleCueStart = Date.now();

    const drawOverlay = () => {
      const overlay = subtitleOverlayCanvasRef.current;
      if (!overlay) return;
      if (overlay.width !== canvasSize.w || overlay.height !== canvasSize.h) {
        overlay.width = canvasSize.w;
        overlay.height = canvasSize.h;
      }
      const ctx = overlay.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, overlay.width, overlay.height);

      const hasLiveText = liveSubtitleText.trim().length > 0;
      const shouldShowSample =
        !hasLiveText && showSubtitleSamplePreview && recordingStatus === 'idle';

      if (hasLiveText) {
        const nowTime =
          recordingStatus === 'recording' ? getRecordingTimeMs() : Date.now();
        const liveCue: SubtitleCue = {
          id: 'live-preview',
          startMs: liveSubtitleStartMs,
          endMs: Math.max(liveSubtitleStartMs + 2200, nowTime + 600),
          text: liveSubtitleText,
        };
        drawSubtitlesOnCanvas(
          ctx,
          overlay.width,
          overlay.height,
          nowTime,
          [liveCue],
          subtitleStyle,
          liveCue
        );
      } else if (shouldShowSample) {
        const cycleMs = (Date.now() - sampleCueStart) % 2800;
        const sampleCue: SubtitleCue = {
          id: 'sample-preview',
          startMs: 0,
          endMs: 2800,
          text: 'Vista previa de tus subtítulos con efectos en vivo',
        };
        drawSubtitlesOnCanvas(
          ctx,
          overlay.width,
          overlay.height,
          cycleMs,
          [sampleCue],
          subtitleStyle,
          sampleCue
        );
      }

      if (hasLiveText || shouldShowSample) {
        rafId = requestAnimationFrame(drawOverlay);
      }
    };

    drawOverlay();
    return () => cancelAnimationFrame(rafId);
  }, [
    canvasSize,
    subtitleStyle,
    liveSubtitleText,
    liveSubtitleStartMs,
    showSubtitleSamplePreview,
    recordingStatus,
    getRecordingTimeMs,
  ]);

  // --- Camera Drag & Resize Interaction ---
  const handleCameraPointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    e.stopPropagation();
    e.preventDefault();
    setCameraSelected(true);
    setActiveCamDrag(handle);
    camDragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: cameraConfig.x,
      origY: cameraConfig.y,
      origWidthRatio: cameraConfig.widthRatio,
    };
  };

  useEffect(() => {
    if (!activeCamDrag) return;

    const onMove = (e: PointerEvent) => {
      const container = stageContainerRef.current;
      const start = camDragStartRef.current;
      if (!container || !start) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - start.clientX) / rect.width;
      const dy = (e.clientY - start.clientY) / rect.height;

      if (activeCamDrag === 'move') {
        onCameraConfigChange((prev) => ({
          ...prev,
          x: Math.max(0.02, Math.min(0.98, start.origX + dx)),
          y: Math.max(0.02, Math.min(0.98, start.origY + dy)),
        }));
      } else {
        // Corner resize: adjust widthRatio smoothly
        const signX = activeCamDrag.includes('e') ? 1 : -1;
        const signY = activeCamDrag.includes('s') ? 1 : -1;
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx * signX : dy * signY;
        const nextWidth = Math.max(
          0.08,
          Math.min(0.75, start.origWidthRatio + delta * 1.4)
        );
        onCameraConfigChange((prev) => ({
          ...prev,
          widthRatio: Number(nextWidth.toFixed(3)),
        }));
      }
    };

    const onUp = () => {
      setActiveCamDrag(null);
      camDragStartRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeCamDrag, onCameraConfigChange]);

  // --- Custom Area Crop Interaction ---
  const applyAspectPreset = (preset: CropAspectPreset) => {
    setCropAspect(preset);
    if (preset === 'free') return;

    const stageRatio = (sourceSize.w || 1920) / (sourceSize.h || 1080);
    const targetRatio =
      preset === '16:9'
        ? 16 / 9
        : preset === '9:16'
          ? 9 / 16
          : preset === '4:3'
            ? 4 / 3
            : 1;

    // Normalized height = (normalizedWidth * stageRatio) / targetRatio
    onCropAreaChange((prev) => {
      const cx = prev.x + prev.width / 2;
      const cy = prev.y + prev.height / 2;
      let w = prev.width;
      let h = (w * stageRatio) / targetRatio;

      if (h > 0.9) {
        h = 0.9;
        w = (h * targetRatio) / stageRatio;
      }
      if (w > 0.95) {
        w = 0.95;
        h = (w * stageRatio) / targetRatio;
      }

      const x = Math.max(0, Math.min(1 - w, cx - w / 2));
      const y = Math.max(0, Math.min(1 - h, cy - h / 2));
      return { x, y, width: w, height: h };
    });
  };

  const handleCropPointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    e.stopPropagation();
    e.preventDefault();
    setActiveCropDrag(handle);
    cropDragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      orig: { ...cropArea },
    };
  };

  useEffect(() => {
    if (!activeCropDrag) return;

    const onMove = (e: PointerEvent) => {
      const container = stageContainerRef.current;
      const start = cropDragStartRef.current;
      if (!container || !start) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - start.clientX) / rect.width;
      const dy = (e.clientY - start.clientY) / rect.height;
      const o = start.orig;
      const minSize = 0.12;

      if (activeCropDrag === 'move') {
        const nextX = Math.max(0, Math.min(1 - o.width, o.x + dx));
        const nextY = Math.max(0, Math.min(1 - o.height, o.y + dy));
        onCropAreaChange({ ...o, x: nextX, y: nextY });
        return;
      }

      let x = o.x;
      let y = o.y;
      let width = o.width;
      let height = o.height;

      if (activeCropDrag.includes('w')) {
        const clampedDx = Math.min(dx, o.width - minSize);
        const nextX = Math.max(0, o.x + clampedDx);
        width = o.x + o.width - nextX;
        x = nextX;
      }
      if (activeCropDrag.includes('e')) {
        width = Math.max(minSize, Math.min(1 - o.x, o.width + dx));
      }
      if (activeCropDrag.includes('n')) {
        const clampedDy = Math.min(dy, o.height - minSize);
        const nextY = Math.max(0, o.y + clampedDy);
        height = o.y + o.height - nextY;
        y = nextY;
      }
      if (activeCropDrag.includes('s')) {
        height = Math.max(minSize, Math.min(1 - o.y, o.height + dy));
      }

      if (cropAspect !== 'free') {
        const stageRatio = (sourceSize.w || 1920) / (sourceSize.h || 1080);
        const targetRatio =
          cropAspect === '16:9'
            ? 16 / 9
            : cropAspect === '9:16'
              ? 9 / 16
              : cropAspect === '4:3'
                ? 4 / 3
                : 1;
        height = Math.max(minSize, Math.min(1 - y, (width * stageRatio) / targetRatio));
        width = (height * targetRatio) / stageRatio;
      }

      onCropAreaChange({ x, y, width, height });
    };

    const onUp = () => {
      setActiveCropDrag(null);
      cropDragStartRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeCropDrag, cropAspect, onCropAreaChange, sourceSize]);

  // Compute camera DOM box overlay percentages for interactive handles
  const camBox = getCameraBoxDimensions(canvasSize.w, canvasSize.h, cameraConfig);
  const camLeftPct = ((cameraConfig.x * canvasSize.w - camBox.w / 2) / canvasSize.w) * 100;
  const camTopPct = ((cameraConfig.y * canvasSize.h - camBox.h / 2) / canvasSize.h) * 100;
  const camWidthPct = (camBox.w / canvasSize.w) * 100;
  const camHeightPct = (camBox.h / canvasSize.h) * 100;

  const cropPixelW = Math.round(sourceSize.w * cropArea.width);
  const cropPixelH = Math.round(sourceSize.h * cropArea.height);

  return (
    <div
      className="relative flex-1 flex items-center justify-center bg-[#090B0F] border border-white/[0.08] rounded-xl overflow-hidden p-4 select-none min-h-[380px]"
      onPointerDown={() => setCameraSelected(false)}
    >
      {/* Hidden video decoders */}
      <video ref={screenVideoRef} muted playsInline autoPlay className="hidden" />
      <video ref={cameraVideoRef} muted playsInline autoPlay className="hidden" />

      {/* Centered Aspect-Matched Stage Viewport */}
      <div
        ref={stageContainerRef}
        className="relative max-w-full max-h-full shadow-2xl rounded-lg overflow-hidden border border-white/10 bg-[#0D1017]"
        style={{
          aspectRatio: `${canvasSize.w} / ${canvasSize.h}`,
          width: canvasSize.w >= canvasSize.h ? '100%' : 'auto',
          height: canvasSize.h > canvasSize.w ? '100%' : 'auto',
          maxHeight: '100%',
        }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block object-contain"
        />

        {/* Non-destructive WYSIWYG Subtitle Preview Overlay */}
        <canvas
          ref={subtitleOverlayCanvasRef}
          className="absolute inset-0 w-full h-full block pointer-events-none"
        />

        {/* Empty State Prompt when no screen share is active */}
        {!screenStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
            <div className="pointer-events-auto max-w-md bg-[#131720]/90 backdrop-blur-md border border-white/10 rounded-xl p-6 shadow-xl">
              <div className="w-11 h-11 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center mx-auto mb-4 text-slate-200">
                <Monitor className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold text-white mb-1.5 text-balance">
                Selecciona una fuente para empezar
              </h2>
              <p className="text-sm text-slate-400 mb-5 leading-relaxed">
                Captura tu pantalla completa, una ventana específica o delimita un área personalizada. También puedes posicionar tu cámara antes de grabar.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onRequestScreenShare('screen')}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Compartir pantalla
                </button>
                <button
                  type="button"
                  onClick={() => onRequestScreenShare('window')}
                  className="px-4 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 text-sm font-medium border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Elegir ventana
                </button>
                <button
                  type="button"
                  onClick={() => onRequestScreenShare('custom-area')}
                  className="px-3.5 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 text-sm font-medium border border-white/10 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Crop className="w-4 h-4" />
                  Área personalizada
                </button>
                {!cameraStream && (
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 text-sm font-medium border border-white/10 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Activar cámara
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Interactive Camera Drag & Resize Overlay */}
        {cameraConfig.enabled && cameraStream && !(captureMode === 'custom-area' && isEditingCrop) && (
          <div
            onPointerDown={(e) => handleCameraPointerDown(e, 'move')}
            style={{
              left: `${camLeftPct}%`,
              top: `${camTopPct}%`,
              width: `${camWidthPct}%`,
              height: `${camHeightPct}%`,
            }}
            className={`group absolute cursor-move transition-colors ${
              cameraSelected || activeCamDrag
                ? 'ring-1 ring-rose-400/90 bg-rose-500/[0.04]'
                : 'hover:ring-1 hover:ring-white/40'
            }`}
            title="Arrastra para mover la cámara; usa las esquinas para redimensionar"
          >
            {/* Corner Resize Handles */}
            {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
              const posClass =
                corner === 'nw'
                  ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                  : corner === 'ne'
                    ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                    : corner === 'sw'
                      ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                      : '-bottom-1.5 -right-1.5 cursor-nwse-resize';

              return (
                <button
                  key={corner}
                  type="button"
                  aria-label={`Redimensionar cámara ${corner}`}
                  onPointerDown={(e) => handleCameraPointerDown(e, corner)}
                  className={`absolute w-3 h-3 rounded-sm bg-white border border-slate-900 shadow transition-opacity ${posClass} ${
                    cameraSelected || activeCamDrag
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100'
                  }`}
                />
              );
            })}

            {/* Live coordinates tooltip while dragging/resizing */}
            {activeCamDrag && (
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-slate-950/90 border border-white/15 text-[11px] font-mono-tabular text-slate-200 whitespace-nowrap pointer-events-none">
                {Math.round(cameraConfig.widthRatio * 100)}% ancho ·{' '}
                {Math.round(cameraConfig.opacity * 100)}% opacidad
              </div>
            )}
          </div>
        )}

        {/* Custom Area Interactive Cropper Overlay */}
        {screenStream && captureMode === 'custom-area' && isEditingCrop && (
          <div className="absolute inset-0 z-20">
            {/* 4-region dark outer scrim */}
            <div
              className="absolute bg-black/65 pointer-events-none"
              style={{
                left: 0,
                top: 0,
                right: 0,
                height: `${cropArea.y * 100}%`,
              }}
            />
            <div
              className="absolute bg-black/65 pointer-events-none"
              style={{
                left: 0,
                top: `${(cropArea.y + cropArea.height) * 100}%`,
                right: 0,
                bottom: 0,
              }}
            />
            <div
              className="absolute bg-black/65 pointer-events-none"
              style={{
                left: 0,
                top: `${cropArea.y * 100}%`,
                width: `${cropArea.x * 100}%`,
                height: `${cropArea.height * 100}%`,
              }}
            />
            <div
              className="absolute bg-black/65 pointer-events-none"
              style={{
                left: `${(cropArea.x + cropArea.width) * 100}%`,
                top: `${cropArea.y * 100}%`,
                right: 0,
                height: `${cropArea.height * 100}%`,
              }}
            />

            {/* Active Crop Box */}
            <div
              onPointerDown={(e) => handleCropPointerDown(e, 'move')}
              style={{
                left: `${cropArea.x * 100}%`,
                top: `${cropArea.y * 100}%`,
                width: `${cropArea.width * 100}%`,
                height: `${cropArea.height * 100}%`,
              }}
              className="absolute border-2 border-rose-500 cursor-move shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
            >
              {/* Rule of thirds guides */}
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                <div className="border-r border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-b border-white/15" />
                <div className="border-r border-white/15" />
                <div className="border-r border-white/15" />
                <div />
              </div>

              {/* 8 Crop Resize Handles */}
              {(
                [
                  { id: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                  { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                  { id: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                  { id: 'e', cls: 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize' },
                  { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                  { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                  { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                  { id: 'w', cls: 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize' },
                ] as const
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  aria-label={`Ajustar borde ${h.id}`}
                  onPointerDown={(e) => handleCropPointerDown(e, h.id)}
                  className={`absolute w-3 h-3 rounded-sm bg-rose-500 border border-white shadow ${h.cls}`}
                />
              ))}

              {/* Center readout badge */}
              <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/85 border border-white/15 text-[11px] font-mono-tabular text-slate-200 pointer-events-none flex items-center gap-1.5">
                <Crop className="w-3 h-3 text-rose-400" />
                <span>
                  {cropPixelW} × {cropPixelH} px
                </span>
              </div>
            </div>

            {/* Crop Action Toolbar */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#131720]/95 backdrop-blur-md border border-white/15 shadow-2xl">
              <span className="text-xs text-slate-400 px-1.5 flex items-center gap-1 whitespace-nowrap">
                <Move className="w-3.5 h-3.5" />
                Área:
              </span>
              {(['free', '16:9', '9:16', '4:3', '1:1'] as CropAspectPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyAspectPreset(p)}
                  className={`px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cropAspect === p
                      ? 'bg-white text-slate-900'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {p === 'free' ? 'Libre' : p}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCropAspect('free');
                  onCropAreaChange({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
                }}
                className="p-1.5 rounded text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
                title="Restablecer recorte"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSetIsEditingCrop(false)}
                className="ml-1 px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Aplicar área
              </button>
            </div>
          </div>
        )}

        {/* Active Crop Re-edit floating button when crop is applied */}
        {screenStream && captureMode === 'custom-area' && !isEditingCrop && recordingStatus === 'idle' && (
          <button
            type="button"
            onClick={() => onSetIsEditingCrop(true)}
            className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#131720]/90 hover:bg-[#1B202C] border border-white/15 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
          >
            <Crop className="w-3.5 h-3.5 text-rose-400" />
            Editar área ({cropPixelW} × {cropPixelH})
          </button>
        )}

        {/* 3-Second Countdown Overlay */}
        {countdownValue !== null && (
          <div className="absolute inset-0 z-30 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center">
            <div className="font-display text-7xl font-bold text-white tabular-nums tracking-tight">
              {countdownValue}
            </div>
            <p className="text-sm text-slate-300 mt-2">Preparando grabación…</p>
          </div>
        )}
      </div>
    </div>
  );
};
