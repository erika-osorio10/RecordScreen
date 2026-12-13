import React from 'react';
import {
  Camera,
  Crop,
  Download,
  Film,
  FlipHorizontal,
  Mic,
  MicOff,
  Monitor,
  Play,
  RefreshCw,
  Sliders,
  Subtitles,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CameraAspectRatio,
  CameraOverlayConfig,
  CaptureMode,
  MaskShape,
  MediaDeviceLists,
  RecordingClip,
  RecordingStatus,
  ResolutionPreset,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import { buildMaskSvgPath } from '../utils/canvasMasks';
import { SUBTITLE_LANGUAGES } from '../utils/subtitleRenderer';
import { formatBytes, formatDuration } from '../utils/videoExporter';
import { SubtitleSettingsForm } from './SubtitleSettingsForm';

export type InspectorTab = 'sources' | 'mask' | 'subtitles' | 'clips';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  captureMode: CaptureMode;
  onSelectCaptureMode: (mode: CaptureMode) => void;
  screenStream: MediaStream | null;
  onRequestScreenShare: (mode: CaptureMode) => void;
  onStopScreenShare: () => void;
  isEditingCrop: boolean;
  onSetIsEditingCrop: (v: boolean) => void;
  resolutionPreset: ResolutionPreset;
  onResolutionChange: (r: ResolutionPreset) => void;
  fps: number;
  onFpsChange: (fps: number) => void;
  devices: MediaDeviceLists;
  selectedCameraId: string;
  onSelectCameraId: (id: string) => void;
  selectedMicId: string;
  onSelectMicId: (id: string) => void;
  selectedSpeakerId: string;
  onSelectSpeakerId: (id: string) => void;
  onRefreshDevices: () => void;
  cameraEnabled: boolean;
  onToggleCamera: () => void;
  cameraConfig: CameraOverlayConfig;
  onCameraConfigChange: React.Dispatch<React.SetStateAction<CameraOverlayConfig>>;
  micEnabled: boolean;
  onToggleMic: () => void;
  micGain: number;
  onMicGainChange: (v: number) => void;
  micLevel: number;
  systemAudioEnabled: boolean;
  onToggleSystemAudio: () => void;
  systemGain: number;
  onSystemGainChange: (v: number) => void;
  systemLevel: number;
  hasSystemAudioTrack: boolean;
  recordingStatus: RecordingStatus;
  clips: RecordingClip[];
  onOpenExportModal: (clip: RecordingClip) => void;
  onQuickDownloadClip: (clip: RecordingClip) => void;
  onDeleteClip: (id: string) => void;
  subtitleStyle: SubtitleStyle;
  onSubtitleStyleChange: React.Dispatch<React.SetStateAction<SubtitleStyle>>;
  speechSupported: boolean;
  isSpeechListening: boolean;
  isTestingDictation: boolean;
  onToggleTestDictation: () => void;
  speechError: string | null;
  liveCues: SubtitleCue[];
  liveInterimText: string;
}

const MASK_OPTIONS: { id: MaskShape; label: string }[] = [
  { id: 'circle', label: 'Circular' },
  { id: 'rounded-rect', label: 'Cuadrada' },
  { id: 'triangle', label: 'Triángulo' },
  { id: 'diamond', label: 'Diamante' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'octagon', label: 'Octágono' },
  { id: 'star', label: 'Estrella' },
  { id: 'custom-polygon', label: 'Polígono' },
];

const BORDER_SWATCHES = ['#FFFFFF', '#0F172A', '#E11D48', '#3B82F6', '#F59E0B', '#10B981'];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onTabChange,
  captureMode,
  onSelectCaptureMode,
  screenStream,
  onRequestScreenShare,
  onStopScreenShare,
  isEditingCrop,
  onSetIsEditingCrop,
  resolutionPreset,
  onResolutionChange,
  fps,
  onFpsChange,
  devices,
  selectedCameraId,
  onSelectCameraId,
  selectedMicId,
  onSelectMicId,
  selectedSpeakerId,
  onSelectSpeakerId,
  onRefreshDevices,
  cameraEnabled,
  onToggleCamera,
  cameraConfig,
  onCameraConfigChange,
  micEnabled,
  onToggleMic,
  micGain,
  onMicGainChange,
  micLevel,
  systemAudioEnabled,
  onToggleSystemAudio,
  systemGain,
  onSystemGainChange,
  systemLevel,
  hasSystemAudioTrack,
  recordingStatus,
  clips,
  onOpenExportModal,
  onQuickDownloadClip,
  onDeleteClip,
  subtitleStyle,
  onSubtitleStyleChange,
  speechSupported,
  isSpeechListening,
  isTestingDictation,
  onToggleTestDictation,
  speechError,
  liveCues,
  liveInterimText,
}) => {
  const isBusyRecording = recordingStatus !== 'idle';

  const handleShapeSelect = (shape: MaskShape) => {
    onCameraConfigChange((prev) => {
      if (shape === 'star') {
        return {
          ...prev,
          maskShape: shape,
          polygonSides: prev.polygonSides >= 3 ? prev.polygonSides : 5,
          polygonInnerRatio: prev.polygonInnerRatio >= 0.9 ? 0.45 : prev.polygonInnerRatio,
        };
      }
      if (shape === 'custom-polygon') {
        return {
          ...prev,
          maskShape: shape,
          polygonInnerRatio: prev.polygonInnerRatio < 0.3 ? 1 : prev.polygonInnerRatio,
        };
      }
      return { ...prev, maskShape: shape };
    });
  };

  const snapPosition = (x: number, y: number) => {
    onCameraConfigChange((prev) => ({ ...prev, x, y }));
  };

  const isPolygonFamily =
    cameraConfig.maskShape !== 'circle' && cameraConfig.maskShape !== 'rounded-rect';

  return (
    <aside className="w-full lg:w-[404px] shrink-0 bg-[#131720] border border-white/[0.08] rounded-xl flex flex-col overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="p-2 border-b border-white/[0.08] bg-[#10141C]">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0D11]">
          <button
            type="button"
            onClick={() => onTabChange('sources')}
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              activeTab === 'sources'
                ? 'bg-[#1D2330] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            <span>Fuentes</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('mask')}
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              activeTab === 'mask'
                ? 'bg-[#1D2330] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Máscara</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('subtitles')}
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              activeTab === 'subtitles'
                ? 'bg-[#1D2330] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Subtitles className="w-3.5 h-3.5 shrink-0" />
            <span>Subtítulos</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('clips')}
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              activeTab === 'clips'
                ? 'bg-[#1D2330] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span>Clips</span>
            {clips.length > 0 && (
              <span className="font-mono-tabular text-[10px] text-rose-400">
                ({clips.length})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
        {activeTab === 'sources' && (
          <>
            {/* Screen Capture Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">
                  Captura de pantalla
                </h3>
                <span className="text-xs text-slate-400">
                  {screenStream ? 'Fuente conectada' : 'Sin fuente'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
                {(
                  [
                    { id: 'screen', label: 'Pantalla' },
                    { id: 'window', label: 'Ventana' },
                    { id: 'custom-area', label: 'Área' },
                  ] as { id: CaptureMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isBusyRecording}
                    onClick={() => onSelectCaptureMode(m.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      captureMode === m.id
                        ? 'bg-[#1E2534] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isBusyRecording}
                  onClick={() => onRequestScreenShare(captureMode)}
                  className="flex-1 px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {screenStream ? 'Cambiar fuente de pantalla' : 'Seleccionar pantalla / ventana'}
                </button>
                {screenStream && !isBusyRecording && (
                  <button
                    type="button"
                    onClick={onStopScreenShare}
                    className="px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/20 border border-white/10 text-xs font-medium text-slate-300 hover:text-rose-300 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Quitar
                  </button>
                )}
              </div>

              {captureMode === 'custom-area' && screenStream && (
                <button
                  type="button"
                  disabled={isBusyRecording}
                  onClick={() => onSetIsEditingCrop(!isEditingCrop)}
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                    isEditingCrop
                      ? 'bg-rose-600/20 border-rose-500/50 text-rose-200'
                      : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  {isEditingCrop
                    ? 'Editando área en el lienzo…'
                    : 'Ajustar área personalizada'}
                </button>
              )}

              {/* Resolution and FPS */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <label className="space-y-1">
                  <span className="block text-xs text-slate-400">Resolución</span>
                  <select
                    value={resolutionPreset}
                    disabled={isBusyRecording}
                    onChange={(e) => onResolutionChange(e.target.value as ResolutionPreset)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500 disabled:opacity-50"
                  >
                    <option value="native">Nativa</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="720p">720p HD</option>
                    <option value="4k">4K UHD</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-slate-400">Cuadros / seg</span>
                  <select
                    value={fps}
                    disabled={isBusyRecording}
                    onChange={(e) => onFpsChange(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500 disabled:opacity-50"
                  >
                    <option value={24}>24 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </label>
              </div>
            </section>

            <hr className="border-white/[0.07]" />

            {/* Camera Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">Cámara web</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    title="Actualizar dispositivos detectados"
                    className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                      cameraEnabled
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/[0.06] text-slate-300 border border-white/10 hover:bg-white/[0.1]'
                    }`}
                  >
                    {cameraEnabled ? (
                      <>
                        <Video className="w-3.5 h-3.5" />
                        Activa
                      </>
                    ) : (
                      <>
                        <VideoOff className="w-3.5 h-3.5" />
                        Apagada
                      </>
                    )}
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="block text-xs text-slate-400">Dispositivo de cámara</span>
                <select
                  value={selectedCameraId}
                  onChange={(e) => onSelectCameraId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                >
                  {devices.cameras.length === 0 ? (
                    <option value="">Ninguna cámara detectada</option>
                  ) : (
                    devices.cameras.map((cam) => (
                      <option key={cam.deviceId} value={cam.deviceId}>
                        {cam.label}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <button
                type="button"
                onClick={() =>
                  onCameraConfigChange((prev) => ({ ...prev, mirror: !prev.mirror }))
                }
                className={`w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                  cameraConfig.mirror
                    ? 'bg-white/[0.08] border-white/20 text-white'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  Voltear cámara horizontalmente
                </span>
                <span>{cameraConfig.mirror ? 'Sí' : 'No'}</span>
              </button>
            </section>

            <hr className="border-white/[0.07]" />

            {/* Audio Sources & Mixing Section */}
            <section className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">
                Audio del equipo y micrófono
              </h3>

              {/* Microphone Controls */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Micrófono</span>
                  <button
                    type="button"
                    onClick={onToggleMic}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      micEnabled
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/[0.06] text-slate-400 border border-white/10 hover:text-slate-200'
                    }`}
                  >
                    {micEnabled ? (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        Activo
                      </>
                    ) : (
                      <>
                        <MicOff className="w-3.5 h-3.5" />
                        Silenciado
                      </>
                    )}
                  </button>
                </div>

                <select
                  value={selectedMicId}
                  onChange={(e) => onSelectMicId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                >
                  {devices.microphones.length === 0 ? (
                    <option value="">Ningún micrófono detectado</option>
                  ) : (
                    devices.microphones.map((mic) => (
                      <option key={mic.deviceId} value={mic.deviceId}>
                        {mic.label}
                      </option>
                    ))
                  )}
                </select>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Ganancia de micrófono</span>
                    <span className="font-mono-tabular text-slate-200">
                      {Math.round(micGain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round(micGain * 100)}
                    onChange={(e) => onMicGainChange(Number(e.target.value) / 100)}
                    className="w-full studio-slider"
                  />
                  {/* Live VU meter */}
                  <div className="h-1.5 w-full rounded-full bg-[#0B0D11] overflow-hidden border border-white/[0.06]">
                    <div
                      className="h-full transition-[width] duration-75 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
                      style={{ width: `${Math.round(micLevel * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* System Audio Controls */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    Audio del sistema / pestaña
                  </span>
                  <button
                    type="button"
                    onClick={onToggleSystemAudio}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      systemAudioEnabled
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/[0.06] text-slate-400 border border-white/10 hover:text-slate-200'
                    }`}
                  >
                    {systemAudioEnabled ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        Activo
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        Silenciado
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Volumen del equipo</span>
                    <span className="font-mono-tabular text-slate-200">
                      {Math.round(systemGain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round(systemGain * 100)}
                    onChange={(e) => onSystemGainChange(Number(e.target.value) / 100)}
                    className="w-full studio-slider"
                  />
                  {/* Live System Audio VU meter */}
                  <div className="h-1.5 w-full rounded-full bg-[#0B0D11] overflow-hidden border border-white/[0.06]">
                    <div
                      className="h-full transition-[width] duration-75 rounded-full bg-gradient-to-r from-sky-500 via-emerald-400 to-amber-400"
                      style={{ width: `${Math.round(systemLevel * 100)}%` }}
                    />
                  </div>
                </div>

                {screenStream && !hasSystemAudioTrack && (
                  <p className="text-xs text-amber-300/90 leading-relaxed">
                    La fuente actual no comparte pista de audio. Al elegir pantalla o pestaña, marca la casilla «Compartir audio».
                  </p>
                )}
              </div>

              {/* Audio Output Reference */}
              {devices.speakers.length > 0 && (
                <label className="block space-y-1 pt-1">
                  <span className="block text-xs text-slate-400">
                    Salida de audio del equipo (referencia)
                  </span>
                  <select
                    value={selectedSpeakerId}
                    onChange={(e) => onSelectSpeakerId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                  >
                    {devices.speakers.map((spk) => (
                      <option key={spk.deviceId} value={spk.deviceId}>
                        {spk.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </section>
          </>
        )}

        {activeTab === 'mask' && (
          <>
            {!cameraEnabled && (
              <div className="p-3.5 rounded-lg bg-[#0B0D11] border border-white/10 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-300">
                  Activa tu cámara para previsualizar la máscara en vivo.
                </div>
                <button
                  type="button"
                  onClick={onToggleCamera}
                  className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Activar
                </button>
              </div>
            )}

            {/* Shape Picker */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">
                  Máscara de cámara
                </h3>
                <span className="text-xs text-slate-400">
                  {MASK_OPTIONS.find((m) => m.id === cameraConfig.maskShape)?.label}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {MASK_OPTIONS.map((opt) => {
                  const active = cameraConfig.maskShape === opt.id;
                  const svgPath = buildMaskSvgPath(
                    opt.id,
                    100,
                    100,
                    opt.id === 'rounded-rect' ? cameraConfig.cornerRadius : 8,
                    opt.id === 'star'
                      ? Math.max(3, cameraConfig.polygonSides)
                      : cameraConfig.polygonSides,
                    opt.id === cameraConfig.maskShape ? cameraConfig.polygonRotation : 0,
                    opt.id === 'star'
                      ? Math.min(0.65, cameraConfig.polygonInnerRatio)
                      : opt.id === 'custom-polygon'
                        ? cameraConfig.polygonInnerRatio
                        : 1
                  );

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleShapeSelect(opt.id)}
                      className={`p-2 rounded-lg border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-rose-600/15 border-rose-500 text-white'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:border-white/20'
                      }`}
                    >
                      <svg viewBox="0 0 100 100" className="w-7 h-7">
                        <path
                          d={svgPath}
                          fill={active ? 'rgba(244,63,94,0.35)' : 'rgba(255,255,255,0.12)'}
                          stroke={active ? '#FB7185' : 'rgba(255,255,255,0.45)'}
                          strokeWidth="6"
                        />
                      </svg>
                      <span className="text-[11px] font-medium whitespace-nowrap">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-white/[0.07]" />

            {/* Shape-specific Geometry Controls */}
            <section className="space-y-3.5">
              <h3 className="font-display text-sm font-semibold text-white">
                Geometría y proporción
              </h3>

              {/* Aspect ratio selector for non-circle shapes */}
              {cameraConfig.maskShape !== 'circle' && (
                <div className="space-y-1.5">
                  <span className="block text-xs text-slate-400">Proporción del marco</span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
                    {(['1:1', '4:3', '16:9'] as CameraAspectRatio[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() =>
                          onCameraConfigChange((prev) => ({ ...prev, aspectRatio: ratio }))
                        }
                        className={`py-1.5 rounded-md text-xs font-mono-tabular transition-colors cursor-pointer ${
                          cameraConfig.aspectRatio === ratio
                            ? 'bg-[#1D2330] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rounded-Rect corner radius */}
              {cameraConfig.maskShape === 'rounded-rect' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Redondez de esquinas</span>
                    <span className="font-mono-tabular text-slate-200">
                      {cameraConfig.cornerRadius}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={cameraConfig.cornerRadius}
                    onChange={(e) =>
                      onCameraConfigChange((prev) => ({
                        ...prev,
                        cornerRadius: Number(e.target.value),
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
              )}

              {/* Polygon Controls */}
              {isPolygonFamily && (
                <>
                  {(cameraConfig.maskShape === 'custom-polygon' ||
                    cameraConfig.maskShape === 'star') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">
                          {cameraConfig.maskShape === 'star' ? 'Puntas' : 'Número de lados'}
                        </span>
                        <span className="font-mono-tabular text-slate-200">
                          {cameraConfig.polygonSides}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={12}
                        step={1}
                        value={cameraConfig.polygonSides}
                        onChange={(e) =>
                          onCameraConfigChange((prev) => ({
                            ...prev,
                            polygonSides: Number(e.target.value),
                          }))
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  {(cameraConfig.maskShape === 'custom-polygon' ||
                    cameraConfig.maskShape === 'star') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Radio interior (estrella)</span>
                        <span className="font-mono-tabular text-slate-200">
                          {Math.round(cameraConfig.polygonInnerRatio * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={25}
                        max={100}
                        value={Math.round(cameraConfig.polygonInnerRatio * 100)}
                        onChange={(e) =>
                          onCameraConfigChange((prev) => ({
                            ...prev,
                            polygonInnerRatio: Number(e.target.value) / 100,
                          }))
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Rotación</span>
                      <span className="font-mono-tabular text-slate-200">
                        {cameraConfig.polygonRotation}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={cameraConfig.polygonRotation}
                      onChange={(e) =>
                        onCameraConfigChange((prev) => ({
                          ...prev,
                          polygonRotation: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Suavizado de vértices</span>
                      <span className="font-mono-tabular text-slate-200">
                        {Math.min(35, cameraConfig.cornerRadius)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={35}
                      value={Math.min(35, cameraConfig.cornerRadius)}
                      onChange={(e) =>
                        onCameraConfigChange((prev) => ({
                          ...prev,
                          cornerRadius: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </>
              )}
            </section>

            <hr className="border-white/[0.07]" />

            {/* Opacity, Size, Border & Position */}
            <section className="space-y-3.5">
              <h3 className="font-display text-sm font-semibold text-white">
                Opacidad, tamaño y posición
              </h3>

              {/* Opacity */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Opacidad</span>
                  <span className="font-mono-tabular text-slate-200">
                    {Math.round(cameraConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(cameraConfig.opacity * 100)}
                  onChange={(e) =>
                    onCameraConfigChange((prev) => ({
                      ...prev,
                      opacity: Number(e.target.value) / 100,
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              {/* Size */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Tamaño en pantalla</span>
                  <span className="font-mono-tabular text-slate-200">
                    {Math.round(cameraConfig.widthRatio * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={75}
                  value={Math.round(cameraConfig.widthRatio * 100)}
                  onChange={(e) =>
                    onCameraConfigChange((prev) => ({
                      ...prev,
                      widthRatio: Number(e.target.value) / 100,
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              {/* Border Width & Color */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Grosor de borde</span>
                  <span className="font-mono-tabular text-slate-200">
                    {cameraConfig.borderWidth} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  value={cameraConfig.borderWidth}
                  onChange={(e) =>
                    onCameraConfigChange((prev) => ({
                      ...prev,
                      borderWidth: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
                {cameraConfig.borderWidth > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    {BORDER_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Color de borde ${hex}`}
                        onClick={() =>
                          onCameraConfigChange((prev) => ({ ...prev, borderColor: hex }))
                        }
                        className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                          cameraConfig.borderColor.toLowerCase() === hex.toLowerCase()
                            ? 'scale-115 border-rose-400 ring-2 ring-rose-500/40'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={cameraConfig.borderColor}
                      onChange={(e) =>
                        onCameraConfigChange((prev) => ({
                          ...prev,
                          borderColor: e.target.value,
                        }))
                      }
                      aria-label="Color personalizado de borde"
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Quick Positions */}
              <div className="space-y-1.5 pt-1">
                <span className="block text-xs text-slate-400">Posición rápida</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { label: 'Sup. I', x: 0.14, y: 0.2 },
                    { label: 'Sup. D', x: 0.86, y: 0.2 },
                    { label: 'Centro', x: 0.5, y: 0.5 },
                    { label: 'Inf. I', x: 0.14, y: 0.8 },
                    { label: 'Inf. D', x: 0.86, y: 0.8 },
                  ].map((pos) => (
                    <button
                      key={pos.label}
                      type="button"
                      onClick={() => snapPosition(pos.x, pos.y)}
                      className="py-1.5 px-1 rounded-md bg-[#0B0D11] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-medium text-slate-300 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  También puedes arrastrar y redimensionar la cámara directamente sobre la vista previa.
                </p>
              </div>
            </section>
          </>
        )}

        {activeTab === 'subtitles' && (
          <div className="space-y-5">
            {/* Voice Dictation Activation */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Dictado por voz en vivo
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Transcripción directa del navegador sin claves ni APIs externas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSubtitleStyleChange((p) => ({ ...p, enabled: !p.enabled }))
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    subtitleStyle.enabled
                      ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/35'
                      : 'bg-white/[0.07] text-slate-300 border border-white/10 hover:bg-white/[0.12]'
                  }`}
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  {subtitleStyle.enabled ? 'Activo' : 'Activar'}
                </button>
              </div>

              {!speechSupported && (
                <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200 leading-relaxed">
                  Tu navegador actual no soporta el dictado de voz nativo (Web Speech API). Usa Google Chrome o Chromium para transcribir automáticamente, o añade y edita subtítulos manualmente al exportar.
                </div>
              )}

              {speechError && (
                <div className="p-2.5 rounded-lg bg-rose-950/45 border border-rose-500/35 text-xs text-rose-200 leading-relaxed">
                  {speechError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="block text-xs text-slate-400">Idioma de voz</span>
                  <select
                    value={subtitleStyle.language}
                    onChange={(e) =>
                      onSubtitleStyleChange((p) => ({
                        ...p,
                        language: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                  >
                    {SUBTITLE_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-xs text-slate-400">
                    Palabras por bloque
                  </span>
                  <select
                    value={subtitleStyle.maxWordsPerCue}
                    onChange={(e) =>
                      onSubtitleStyleChange((p) => ({
                        ...p,
                        maxWordsPerCue: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                  >
                    <option value={5}>5 palabras (corto)</option>
                    <option value={8}>8 palabras (estándar)</option>
                    <option value={11}>11 palabras (medio)</option>
                    <option value={15}>15 palabras (largo)</option>
                  </select>
                </label>
              </div>

              {speechSupported && recordingStatus === 'idle' && (
                <button
                  type="button"
                  onClick={onToggleTestDictation}
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isTestingDictation
                      ? 'bg-rose-600/20 border-rose-500 text-rose-200'
                      : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:text-white hover:border-white/20'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  {isTestingDictation
                    ? 'Detener prueba de dictado'
                    : 'Probar dictado en el lienzo'}
                </button>
              )}

              {/* Live Transcript Readout */}
              {(isSpeechListening || liveCues.length > 0 || liveInterimText) && (
                <div className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {isSpeechListening
                        ? 'Escuchando dictado…'
                        : 'Transcripción capturada'}
                    </span>
                    <span className="font-mono-tabular">
                      {liveCues.length} {liveCues.length === 1 ? 'frase' : 'frases'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed line-clamp-3">
                    {liveInterimText ||
                      liveCues[liveCues.length - 1]?.text ||
                      'Habla frente al micrófono para ver tus subtítulos…'}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Los subtítulos se guardan como pista editable aparte y se incrustan recién al exportar el video.
              </p>
            </section>

            <hr className="border-white/[0.07]" />

            <SubtitleSettingsForm
              style={subtitleStyle}
              onChange={onSubtitleStyleChange}
            />
          </div>
        )}

        {activeTab === 'clips' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">
                Grabaciones recientes
              </h3>
              <span className="text-xs text-slate-400 font-mono-tabular">
                {clips.length} {clips.length === 1 ? 'clip' : 'clips'}
              </span>
            </div>

            {clips.length === 0 ? (
              <div className="py-12 px-4 text-center rounded-xl bg-[#0B0D11] border border-white/[0.06]">
                <Film className="w-8 h-8 text-slate-500 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-300 mb-1">
                  Aún no hay grabaciones
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Pulsa «Iniciar grabación» debajo del lienzo. Cuando detengas la captura, el video aparecerá aquí listo para editar subtítulos y exportar.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {clips.map((clip) => (
                  <div
                    key={clip.id}
                    className="p-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {clip.name}
                        </div>
                        <div className="text-xs text-slate-400 font-mono-tabular mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>{formatDuration(clip.durationMs)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {clip.width}×{clip.height}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(clip.sizeBytes)}</span>
                          {clip.subtitles.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-300">
                                {clip.subtitles.length} subt.
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        title="Eliminar grabación"
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenExportModal(clip)}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Ver y exportar
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickDownloadClip(clip)}
                        title="Descarga rápida en formato original"
                        className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Original
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
