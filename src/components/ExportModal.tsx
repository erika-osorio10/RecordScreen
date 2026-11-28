import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Download, Info, Loader2, X, Zap } from 'lucide-react';
import type { ExportFormat, ExportQuality, RecordingClip } from '../types/studio';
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

interface ExportModalProps {
  clip: RecordingClip | null;
  onClose: () => void;
  onRenameClip: (id: string, name: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  clip,
  onClose,
  onRenameClip,
}) => {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('webm');
  const [quality, setQuality] = useState<ExportQuality>('balanced');
  const [nameInput, setNameInput] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const cancelledRef = useRef(false);

  const nativeFormat: ExportFormat = clip
    ? getNativeExportFormat(clip.mimeType)
    : 'webm';

  useEffect(() => {
    if (clip) {
      cancelledRef.current = false;
      setSelectedFormat(getNativeExportFormat(clip.mimeType));
      setNameInput(clip.name);
      setIsExporting(false);
      setProgress(0);
      setStatusText('');
      setErrorMsg(null);
    }
  }, [clip]);

  const estimate = useMemo(() => {
    if (!clip) return null;
    return estimateConversionTime(clip, selectedFormat, quality);
  }, [clip, selectedFormat, quality]);

  if (!clip) return null;

  const activeFormatInfo =
    EXPORT_FORMATS.find((f) => f.id === selectedFormat) ?? EXPORT_FORMATS[0];
  const nativeFormatInfo =
    EXPORT_FORMATS.find((f) => f.id === nativeFormat) ?? EXPORT_FORMATS[1];

  const isNativeSelected = selectedFormat === nativeFormat;

  const handleExport = async () => {
    if (isExporting) return;
    cancelledRef.current = false;
    setIsExporting(true);
    setProgress(isNativeSelected ? 100 : 2);
    setErrorMsg(null);
    setStatusText(
      isNativeSelected
        ? `Preparando descarga directa en ${nativeFormatInfo.label}...`
        : 'Iniciando conversión en el navegador...'
    );

    const clipToExport: RecordingClip = {
      ...clip,
      name: nameInput.trim() || clip.name,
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
          if (!cancelledRef.current) {
            setProgress(pct);
            setStatusText(txt);
          }
        }
      );
      if (!cancelledRef.current) {
        triggerDownload(blob, filename);
      }
    } catch (err) {
      if (cancelledRef.current) {
        return;
      }
      console.error('Export error:', err);
      setErrorMsg(
        err instanceof Error
          ? `No se pudo convertir el archivo (${err.message}). Puedes descargarlo al instante en su formato original (${nativeFormatInfo.label}).`
          : 'No se pudo completar la conversión.'
      );
    } finally {
      if (!cancelledRef.current) {
        setIsExporting(false);
      }
    }
  };

  const handleCancelConversion = () => {
    cancelledRef.current = true;
    cancelFFmpegConversion();
    setIsExporting(false);
    setProgress(0);
    setStatusText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        if (!isExporting) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl bg-[#131720] border border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-white truncate">
              Previsualizar y exportar video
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
                Grabado en {nativeFormatInfo.label}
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
        <div className="flex-1 overflow-y-auto studio-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Video Preview */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="bg-[#090B0F] border border-white/[0.08] rounded-lg overflow-hidden aspect-video flex items-center justify-center">
              <video
                src={clip.url}
                controls
                className="w-full h-full object-contain"
              />
            </div>

            <label className="space-y-1">
              <span className="block text-xs text-slate-400">Nombre del archivo</span>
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
          </div>

          {/* Format & Quality Options */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    Formato de exportación
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Por defecto: {nativeFormatInfo.label} (original)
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
                        onClick={() => {
                          setSelectedFormat(fmt.id);
                          setProgress(0);
                          setStatusText('');
                          setErrorMsg(null);
                        }}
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

              {/* Instant vs Conversion Time Warning */}
              {isNativeSelected ? (
                <div className="p-3 rounded-lg bg-emerald-950/35 border border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-100">
                  <Zap className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-medium text-emerald-200">
                      Descarga instantánea (sin conversión)
                    </div>
                    <p className="text-emerald-200/80">
                      Este es el formato exacto con el que se grabó el video. Se descargará al instante sin recodificación.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-100">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 leading-relaxed">
                    <div className="font-medium text-amber-200">
                      Requiere conversión · Tiempo estimado: {estimate?.label}
                    </div>
                    <p className="text-amber-200/80">
                      {estimate?.isRemuxOnly
                        ? `El video se reempaquetará de ${nativeFormatInfo.label} a ${activeFormatInfo.label} en tu navegador sin recodificar la imagen.`
                        : `Convertir de ${nativeFormatInfo.label} a ${activeFormatInfo.label} se procesa localmente en tu navegador y puede tardar ${estimate?.label} según tu equipo y la duración del video.`}
                    </p>
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => setSelectedFormat(nativeFormat)}
                      className="text-amber-200 hover:text-white underline font-medium cursor-pointer disabled:opacity-50"
                    >
                      Volver al formato original ({nativeFormatInfo.label}) para descargar al instante
                    </button>
                  </div>
                </div>
              )}

              {/* Quality selector only shown when re-encoding */}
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

              {/* Conversion progress */}
              {(isExporting || (progress > 0 && !isNativeSelected)) && (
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

            {/* Action buttons */}
            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              {isExporting ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled
                    className="flex-1 py-2.5 px-4 rounded-lg bg-rose-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Convirtiendo a {activeFormatInfo.label}…
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelConversion}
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
                  {isNativeSelected
                    ? `Descargar ${activeFormatInfo.label} (Instantáneo)`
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
