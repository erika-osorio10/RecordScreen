import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Download,
  FileText,
  Info,
  Loader2,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Subtitles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ExportFormat,
  ExportQuality,
  RecordingClip,
  SubtitleCue,
  SubtitleEmbedMode,
  SubtitleStyle,
} from '../types/studio';
import {
  drawSubtitlesOnCanvas,
  exportSubtitlesAsSrt,
} from '../utils/subtitleRenderer';
import {
  EXPORT_FORMATS,
  cancelFFmpegConversion,
  estimateConversionTime,
  exportClipToFormat,
  formatBytes,
  formatDuration,
  getNativeExportFormat,
  triggerDownload,
} from '../utils/videoExporter';
import { SubtitleSettingsForm } from './SubtitleSettingsForm';

interface ExportModalProps {
  clip: RecordingClip | null;
  onClose: () => void;
  onRenameClip: (id: string, name: string) => void;
  onUpdateClipSubtitles: (
    id: string,
    subtitles: SubtitleCue[],
    subtitleStyle: SubtitleStyle
  ) => void;
}

type ModalTab = 'export' | 'cues' | 'style';

function formatSec(ms: number): string {
  return (ms / 1000).toFixed(1);
}

export const ExportModal: React.FC<ExportModalProps> = ({
  clip,
  onClose,
  onRenameClip,
  onUpdateClipSubtitles,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [modalTab, setModalTab] = useState<ModalTab>('export');
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('webm');
  const [quality, setQuality] = useState<ExportQuality>('balanced');
  const [nameInput, setNameInput] = useState('');
  const [embedMode, setEmbedMode] = useState<SubtitleEmbedMode>('none');

  const [editCues, setEditCues] = useState<SubtitleCue[]>([]);
  const [editStyle, setEditStyle] = useState<SubtitleStyle | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nativeFormat: ExportFormat = clip
    ? getNativeExportFormat(clip.mimeType)
    : 'webm';

  useEffect(() => {
    if (clip) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setModalTab('export');
      setSelectedFormat(getNativeExportFormat(clip.mimeType));
      setNameInput(clip.name);
      setEditCues(clip.subtitles);
      setEditStyle(clip.subtitleStyle);
      setEmbedMode('none');
      setIsExporting(false);
      setProgress(0);
      setStatusText('');
      setErrorMsg(null);
    }
  }, [clip]);

  // Persist cue/style edits back to clip list
  useEffect(() => {
    if (!clip || !editStyle) return;
    onUpdateClipSubtitles(clip.id, editCues, editStyle);
  }, [clip?.id, editCues, editStyle]); // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveEmbedMode: SubtitleEmbedMode =
    editCues.length === 0 ? 'none' : embedMode;

  // Synchronize live subtitle Canvas overlay over the video player
  useEffect(() => {
    if (!clip || !editStyle) return;
    let rafId = 0;

    const shouldRenderPreview =
      editCues.length > 0 &&
      (effectiveEmbedMode !== 'none' ||
        modalTab === 'cues' ||
        modalTab === 'style');

    const renderSubtitlePreview = () => {
      const video = videoRef.current;
      const canvas = previewCanvasRef.current;
      if (video && canvas) {
        const w = clip.width || 1280;
        const h = clip.height || 720;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          if (shouldRenderPreview) {
            const currentMs = (video.currentTime || 0) * 1000;
            drawSubtitlesOnCanvas(ctx, w, h, currentMs, editCues, editStyle);
          }
        }
      }
      rafId = requestAnimationFrame(renderSubtitlePreview);
    };

    rafId = requestAnimationFrame(renderSubtitlePreview);
    return () => cancelAnimationFrame(rafId);
  }, [clip, editCues, editStyle, effectiveEmbedMode, modalTab]);

  const estimate = useMemo(() => {
    if (!clip) return null;
    return estimateConversionTime(
      clip,
      selectedFormat,
      quality,
      effectiveEmbedMode
    );
  }, [clip, selectedFormat, quality, effectiveEmbedMode]);

  if (!clip || !editStyle) return null;

  const activeFormatInfo =
    EXPORT_FORMATS.find((f) => f.id === selectedFormat) ?? EXPORT_FORMATS[0];
  const nativeFormatInfo =
    EXPORT_FORMATS.find((f) => f.id === nativeFormat) ?? EXPORT_FORMATS[1];

  const isNativeSelected = selectedFormat === nativeFormat;
  const isInstantDownload =
    isNativeSelected && effectiveEmbedMode === 'none';

  const handleSelectEmbedMode = (mode: SubtitleEmbedMode) => {
    if (isExporting) return;
    setEmbedMode(mode);
    setProgress(0);
    setStatusText('');
    setErrorMsg(null);
    if (mode === 'soft-mkv') {
      setSelectedFormat('mkv');
    } else if (mode === 'none' && selectedFormat === 'mkv') {
      setSelectedFormat(nativeFormat);
    }
  };

  const handleSelectFormat = (fmtId: ExportFormat) => {
    if (isExporting) return;
    setSelectedFormat(fmtId);
    setProgress(0);
    setStatusText('');
    setErrorMsg(null);
    if (effectiveEmbedMode === 'soft-mkv' && fmtId !== 'mkv') {
      setEmbedMode('none');
    }
  };

  const handleExport = async () => {
    if (isExporting) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsExporting(true);
    setProgress(isInstantDownload ? 100 : 2);
    setErrorMsg(null);
    setStatusText(
      isInstantDownload
        ? `Preparando descarga directa en ${nativeFormatInfo.label}...`
        : effectiveEmbedMode === 'soft-mkv'
          ? 'Empaquetando pista .SRT en contenedor .MKV...'
          : effectiveEmbedMode === 'burn-effects'
            ? 'Preparando renderizado de subtítulos con efectos...'
            : 'Iniciando conversión en el navegador...'
    );

    const clipToExport: RecordingClip = {
      ...clip,
      name: nameInput.trim() || clip.name,
      subtitles: editCues,
      subtitleStyle: editStyle,
    };

    if (clipToExport.name !== clip.name) {
      onRenameClip(clip.id, clipToExport.name);
    }

    try {
      const { blob, filename } = await exportClipToFormat(
        clipToExport,
        selectedFormat,
        quality,
        (pct, txt) => {
          if (!controller.signal.aborted) {
            setProgress(pct);
            setStatusText(txt);
          }
        },
        {
          embedMode: effectiveEmbedMode,
          cues: editCues,
          style: editStyle,
          signal: controller.signal,
        }
      );
      if (!controller.signal.aborted) {
        triggerDownload(blob, filename);
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      console.error('Export error:', err);
      setErrorMsg(
        err instanceof Error
          ? `No se pudo exportar (${err.message}). Puedes descargar el video original sin subtítulos incrustados o descargar los subtítulos en .SRT.`
          : 'No se pudo completar la exportación.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsExporting(false);
      }
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    cancelFFmpegConversion();
    setIsExporting(false);
    setProgress(0);
    setStatusText('');
  };

  const handleDownloadSrt = () => {
    if (editCues.length === 0) return;
    const srtContent = exportSubtitlesAsSrt(editCues);
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const baseName =
      (nameInput.trim() || clip.name).replace(/[^a-zA-Z0-9_-]+/g, '_') ||
      'subtitulos';
    triggerDownload(blob, `${baseName}.srt`);
  };

  const handleJumpToCue = (startMs: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, startMs / 1000);
    videoRef.current.play().catch(() => {});
  };

  const handleAddCueAtCurrentTime = () => {
    const currentMs = Math.round((videoRef.current?.currentTime ?? 0) * 1000);
    const maxMs = Math.max(2000, clip.durationMs);
    const startMs = Math.min(maxMs - 500, currentMs);
    const endMs = Math.min(maxMs, startMs + 2200);
    const newCue: SubtitleCue = {
      id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startMs,
      endMs: Math.max(startMs + 600, endMs),
      text: 'Nuevo subtítulo',
    };
    setEditCues((prev) =>
      [...prev, newCue].sort((a, b) => a.startMs - b.startMs)
    );
    if (embedMode === 'none') {
      setEmbedMode('burn-effects');
    }
  };

  const handleUpdateCue = (id: string, patch: Partial<SubtitleCue>) => {
    setEditCues((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, ...patch } : c))
        .sort((a, b) => a.startMs - b.startMs)
    );
  };

  const handleDeleteCue = (id: string) => {
    setEditCues((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        if (!isExporting) onClose();
      }}
    >
      <div
        className="w-full max-w-5xl bg-[#131720] border border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-white truncate">
              Previsualizar, editar subtítulos y exportar
            </h2>
            <div className="text-xs text-slate-400 font-mono-tabular mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{formatDuration(clip.durationMs)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {clip.width} × {clip.height}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(clip.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-300">
                Original {nativeFormatInfo.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-300">
                {editCues.length}{' '}
                {editCues.length === 1 ? 'subtítulo' : 'subtítulos'}
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Cerrar ventana de exportación"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Video Player + Synchronized WYSIWYG Subtitle Canvas */}
          <div className="lg:col-span-7 p-5 flex flex-col gap-3 border-b lg:border-b-0 lg:border-r border-white/[0.08] overflow-y-auto studio-scroll">
            <div className="relative bg-[#090B0F] border border-white/[0.08] rounded-lg overflow-hidden aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                src={clip.url}
                controls
                className="w-full h-full object-contain"
              />
              <canvas
                ref={previewCanvasRef}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <label className="flex-1 space-y-1">
                <span className="block text-xs text-slate-400">
                  Nombre del archivo
                </span>
                <input
                  type="text"
                  value={nameInput}
                  disabled={isExporting}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={() => {
                    const trimmed = nameInput.trim();
                    if (trimmed && trimmed !== clip.name) {
                      onRenameClip(clip.id, trimmed);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </label>

              {editCues.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadSrt}
                  className="px-3.5 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Descargar .SRT
                </button>
              )}
            </div>

            {/* Subtitle Export Mode Selector */}
            <div className="p-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-white">
                  Modo de subtítulos al exportar
                </span>
                {editCues.length === 0 && (
                  <span className="text-[11px] text-slate-500">
                    Sin subtítulos capturados
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleSelectEmbedMode('none')}
                  className={`p-2 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-45 ${
                    effectiveEmbedMode === 'none'
                      ? 'bg-emerald-600/15 border-emerald-500/45 text-emerald-200'
                      : 'bg-[#131720] border-white/[0.07] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    Sin incrustar
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                    0 s · Original directo
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isExporting || editCues.length === 0}
                  onClick={() => handleSelectEmbedMode('soft-mkv')}
                  className={`p-2 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-45 ${
                    effectiveEmbedMode === 'soft-mkv'
                      ? 'bg-sky-600/15 border-sky-500/45 text-sky-200'
                      : 'bg-[#131720] border-white/[0.07] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                    <Subtitles className="w-3.5 h-3.5 shrink-0" />
                    Pista .MKV
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                    ~2-4 s · Sin recodificar
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isExporting || editCues.length === 0}
                  onClick={() => handleSelectEmbedMode('burn-effects')}
                  className={`p-2 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-45 ${
                    effectiveEmbedMode === 'burn-effects'
                      ? 'bg-rose-600/20 border-rose-500/50 text-rose-200'
                      : 'bg-[#131720] border-white/[0.07] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    Con efectos
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                    ~1× duración · 3D/color
                  </div>
                </button>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                {editCues.length === 0
                  ? 'No hay subtítulos en este clip. Puedes dictarlos al grabar o añadirlos en la pestaña Texto.'
                  : effectiveEmbedMode === 'none'
                    ? 'Descarga inmediata sin reprocesar el video. Puedes bajar los subtítulos aparte como .SRT.'
                    : effectiveEmbedMode === 'soft-mkv'
                      ? 'Añade los subtítulos como pista activable en .MKV sin recodificar la imagen (no incluye 3D/degradados/animación).'
                      : 'Dibuja tus subtítulos, degradados, efectos 3D y animaciones cuadro a cuadro sobre el video (~1× su duración).'}
              </p>
            </div>
          </div>

          {/* Right: Tabs (Exportar / Texto / Estilos) */}
          <div className="lg:col-span-5 flex flex-col min-h-0">
            {/* Sub-navigation */}
            <div className="p-2.5 border-b border-white/[0.08] bg-[#10141C] shrink-0">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11]">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setModalTab('export')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    modalTab === 'export'
                      ? 'bg-[#1D2330] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setModalTab('cues')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    modalTab === 'cues'
                      ? 'bg-[#1D2330] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  Texto ({editCues.length})
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setModalTab('style')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    modalTab === 'style'
                      ? 'bg-[#1D2330] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Estilos
                </button>
              </div>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto studio-scroll p-5">
              {modalTab === 'export' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">
                        Formato de exportación
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Original: {nativeFormatInfo.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {EXPORT_FORMATS.map((fmt) => {
                        const active = selectedFormat === fmt.id;
                        const isFmtNative = fmt.id === nativeFormat;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            disabled={isExporting}
                            onClick={() => handleSelectFormat(fmt.id)}
                            className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex flex-col items-center gap-0.5 ${
                              active
                                ? 'bg-rose-600/20 border-rose-500 text-white'
                                : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                            }`}
                          >
                            <span>.{fmt.label}</span>
                            <span className="text-[10px] font-normal text-slate-400">
                              {isFmtNative ? 'Original' : 'Convertir'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      {activeFormatInfo.summary}
                    </p>
                  </div>

                  {/* Instant vs Conversion / Burn-in Time Warning */}
                  {isInstantDownload ? (
                    <div className="p-3 rounded-lg bg-emerald-950/35 border border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-100">
                      <Zap className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5 leading-relaxed">
                        <div className="font-medium text-emerald-200">
                          Descarga instantánea (0 s)
                        </div>
                        <p className="text-emerald-200/80">
                          Formato original de grabación sin recodificación ni quemado de subtítulos.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-100">
                      <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 leading-relaxed">
                        <div className="font-medium text-amber-200">
                          Tiempo estimado: {estimate?.label}
                        </div>
                        <p className="text-amber-200/80">
                          {effectiveEmbedMode === 'soft-mkv'
                            ? `Empaquetado rápido: añade los ${editCues.length} subtítulos como pista .SRT en .MKV sin recodificar el video.`
                            : effectiveEmbedMode === 'burn-effects' && isNativeSelected
                              ? `Quemar efectos cuadro a cuadro requiere reproducir el video en tiempo real (1×) para dibujar los ${editCues.length} subtítulos.`
                              : effectiveEmbedMode === 'burn-effects'
                                ? `Se quemarán los efectos cuadro a cuadro (1×) y luego se convertirá a ${activeFormatInfo.label}.`
                                : estimate?.isRemuxOnly
                                  ? `Se reempaquetará a ${activeFormatInfo.label} sin recodificar la imagen.`
                                  : `Convertir de ${nativeFormatInfo.label} a ${activeFormatInfo.label} se procesa localmente en tu navegador.`}
                        </p>
                        {(!isNativeSelected || effectiveEmbedMode !== 'none') && (
                          <button
                            type="button"
                            disabled={isExporting}
                            onClick={() => {
                              setSelectedFormat(nativeFormat);
                              setEmbedMode('none');
                            }}
                            className="text-amber-200 hover:text-white underline font-medium cursor-pointer disabled:opacity-50"
                          >
                            Volver a descarga instantánea ({nativeFormatInfo.label} sin incrustar)
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {!isNativeSelected && selectedFormat !== 'mkv' && (
                    <div className="space-y-2">
                      <span className="block text-xs font-medium text-slate-300">
                        Calidad de conversión
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.08]">
                        {(
                          [
                            { id: 'high', label: 'Alta' },
                            { id: 'balanced', label: 'Equilibrada' },
                            { id: 'compact', label: 'Ligera' },
                          ] as { id: ExportQuality; label: string }[]
                        ).map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            disabled={isExporting}
                            onClick={() => setQuality(q.id)}
                            className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              quality === q.id
                                ? 'bg-[#1E2534] text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(isExporting || (progress > 0 && !isInstantDownload)) && (
                    <div className="p-3 rounded-lg bg-[#0B0D11] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-slate-300 truncate flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {statusText}
                        </span>
                        <span className="font-mono-tabular text-slate-200 shrink-0">
                          {progress}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-rose-500 transition-[width] duration-200"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 leading-relaxed">
                      {errorMsg}
                    </div>
                  )}
                </div>
              )}

              {modalTab === 'cues' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Línea de subtítulos ({editCues.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCueAtCurrentTime}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Añadir en {formatSec((videoRef.current?.currentTime ?? 0) * 1000)}s
                    </button>
                  </div>

                  {editCues.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-xl bg-[#0B0D11] border border-white/[0.06]">
                      <Subtitles className="w-7 h-7 text-slate-500 mx-auto mb-2.5" />
                      <p className="text-xs font-medium text-slate-300 mb-1">
                        Sin subtítulos en este clip
                      </p>
                      <p className="text-[11px] text-slate-500 leading-relaxed mb-3">
                        Activa el dictado por voz antes de grabar o añade subtítulos manualmente en el punto actual del video.
                      </p>
                      <button
                        type="button"
                        onClick={handleAddCueAtCurrentTime}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Crear primer subtítulo
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {editCues.map((cue, index) => (
                        <div
                          key={cue.id}
                          className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular">
                              <span className="text-slate-500">#{index + 1}</span>
                              <input
                                type="number"
                                step="0.2"
                                min={0}
                                value={Number((cue.startMs / 1000).toFixed(1))}
                                onChange={(e) => {
                                  const nextStart = Math.max(
                                    0,
                                    Math.round(Number(e.target.value) * 1000)
                                  );
                                  handleUpdateCue(cue.id, {
                                    startMs: nextStart,
                                    endMs: Math.max(nextStart + 300, cue.endMs),
                                  });
                                }}
                                aria-label="Inicio en segundos"
                                className="w-14 px-1.5 py-0.5 rounded bg-[#131720] border border-white/10 text-slate-200 text-right"
                              />
                              <span className="text-slate-500">s →</span>
                              <input
                                type="number"
                                step="0.2"
                                min={0.3}
                                value={Number((cue.endMs / 1000).toFixed(1))}
                                onChange={(e) => {
                                  const nextEnd = Math.max(
                                    cue.startMs + 300,
                                    Math.round(Number(e.target.value) * 1000)
                                  );
                                  handleUpdateCue(cue.id, { endMs: nextEnd });
                                }}
                                aria-label="Fin en segundos"
                                className="w-14 px-1.5 py-0.5 rounded bg-[#131720] border border-white/10 text-slate-200 text-right"
                              />
                              <span className="text-slate-500">s</span>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleJumpToCue(cue.startMs)}
                                title="Reproducir desde este subtítulo"
                                className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCue(cue.id)}
                                title="Eliminar subtítulo"
                                className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={cue.text}
                            onChange={(e) =>
                              handleUpdateCue(cue.id, { text: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 rounded-md bg-[#131720] border border-white/10 text-xs text-white focus:outline-none focus:border-rose-500 resize-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {modalTab === 'style' && (
                <SubtitleSettingsForm
                  style={editStyle}
                  onChange={(updater) =>
                    setEditStyle((prev) => {
                      if (!prev) return prev;
                      return typeof updater === 'function'
                        ? updater(prev)
                        : updater;
                    })
                  }
                  compact
                />
              )}
            </div>

            {/* Footer Action */}
            <div className="p-4 border-t border-white/[0.08] bg-[#10141C] shrink-0">
              {isExporting ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled
                    className="flex-1 py-2.5 px-4 rounded-lg bg-rose-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {effectiveEmbedMode === 'soft-mkv'
                      ? 'Empaquetando .MKV…'
                      : effectiveEmbedMode === 'burn-effects'
                        ? `Incrustando en ${activeFormatInfo.label}…`
                        : `Convirtiendo a ${activeFormatInfo.label}…`}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    className="py-2.5 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleExport}
                  className="w-full py-2.5 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isInstantDownload
                    ? `Descargar ${activeFormatInfo.label} (Instantáneo)`
                    : effectiveEmbedMode === 'soft-mkv'
                      ? 'Exportar .MKV con pista de subtítulos (~3 s)'
                      : effectiveEmbedMode === 'burn-effects'
                        ? `Exportar ${activeFormatInfo.label} con efectos`
                        : `Convertir y exportar a ${activeFormatInfo.label}`}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
