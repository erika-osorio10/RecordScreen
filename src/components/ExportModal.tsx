import React, { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import type { ExportFormat, ExportQuality, RecordingClip } from '../types/studio';
import {
  EXPORT_FORMATS,
  exportClipToFormat,
  formatBytes,
  formatDuration,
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
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<ExportQuality>('balanced');
  const [nameInput, setNameInput] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (clip) {
      setNameInput(clip.name);
      setIsExporting(false);
      setProgress(0);
      setStatusText('');
      setErrorMsg(null);
    }
  }, [clip]);

  if (!clip) return null;

  const activeFormatInfo =
    EXPORT_FORMATS.find((f) => f.id === selectedFormat) ?? EXPORT_FORMATS[0];

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setProgress(2);
    setErrorMsg(null);
    setStatusText('Iniciando exportación...');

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
          setProgress(pct);
          setStatusText(txt);
        }
      );
      triggerDownload(blob, filename);
    } catch (err) {
      console.error('Export error:', err);
      setErrorMsg(
        err instanceof Error
          ? `No se pudo convertir el archivo (${err.message}). Puedes usar la descarga directa original.`
          : 'No se pudo completar la conversión.'
      );
    } finally {
      setIsExporting(false);
    }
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
            <div className="text-xs text-slate-400 font-mono-tabular mt-0.5 flex items-center gap-2">
              <span>{formatDuration(clip.durationMs)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {clip.width} × {clip.height}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(clip.sizeBytes)}</span>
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
                <span className="block text-xs font-medium text-slate-300">
                  Formato de exportación
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {EXPORT_FORMATS.map((fmt) => {
                    const active = selectedFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setSelectedFormat(fmt.id)}
                        className={`py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          active
                            ? 'bg-rose-600/20 border-rose-500 text-white'
                            : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        .{fmt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {activeFormatInfo.summary}
                </p>
              </div>

              {selectedFormat !== 'mkv' && (
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-300">
                    Calidad y compresión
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
              {(isExporting || progress > 0) && (
                <div className="p-3 rounded-lg bg-[#0B0D11] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 truncate">{statusText}</span>
                    <span className="font-mono-tabular text-slate-200">{progress}%</span>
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
              <button
                type="button"
                disabled={isExporting}
                onClick={handleExport}
                className="w-full py-2.5 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:bg-rose-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Exportando {activeFormatInfo.label}…
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Exportar como {activeFormatInfo.label}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
