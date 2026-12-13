import React, { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Sparkles,
} from 'lucide-react';
import type {
  Subtitle3DEffect,
  SubtitleAlign,
  SubtitleAnimation,
  SubtitleBackgroundMode,
  SubtitleCue,
  SubtitlePositionPreset,
  SubtitleStyle,
} from '../types/studio';
import {
  SUBTITLE_FONT_OPTIONS,
  SUBTITLE_GRADIENT_PRESETS,
  drawSubtitlesOnCanvas,
} from '../utils/subtitleRenderer';

interface SubtitleSettingsFormProps {
  style: SubtitleStyle;
  onChange: React.Dispatch<React.SetStateAction<SubtitleStyle>>;
  compact?: boolean;
}

const SubtitleLivePreview: React.FC<{ style: SubtitleStyle }> = ({ style }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const cycleStart = Date.now();

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = 960;
      const h = 540;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Subtle studio stage backdrop so transparency & contrast are clearly visible
      ctx.fillStyle = '#0D1017';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      for (let gx = 48; gx < w; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 48; gy < h; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const cycleMs = (Date.now() - cycleStart) % 2800;
      const previewCue: SubtitleCue = {
        id: 'inspector-sample',
        startMs: 0,
        endMs: 2800,
        text: 'Así se verán tus subtítulos con efectos en vivo',
      };
      drawSubtitlesOnCanvas(ctx, w, h, cycleMs, [previewCue], style, previewCue);
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [style]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">Vista previa en vivo</span>
        <span className="text-[11px] text-slate-500">
          {style.maxLines === 0 ? 'Libre' : `Máx. ${style.maxLines} ${style.maxLines === 1 ? 'fila' : 'filas'}`}
        </span>
      </div>
      <div className="rounded-lg overflow-hidden border border-white/[0.08] bg-[#0D1017] aspect-video">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
    </div>
  );
};

const SOLID_SWATCHES = [
  '#FFFFFF',
  '#FDE047',
  '#FB7185',
  '#38BDF8',
  '#4ADE80',
  '#F97316',
];

const EFFECT_3D_OPTIONS: { id: Subtitle3DEffect; label: string }[] = [
  { id: 'none', label: 'Ninguno' },
  { id: 'extrude', label: 'Relieve 3D' },
  { id: 'long-shadow', label: 'Sombra larga' },
  { id: 'neon-glow', label: 'Neón' },
  { id: 'anaglyph', label: 'Anaglifo 3D' },
];

const BG_MODE_OPTIONS: { id: SubtitleBackgroundMode; label: string }[] = [
  { id: 'none', label: 'Sin fondo' },
  { id: 'box', label: 'Caja' },
  { id: 'pill', label: 'Cápsula' },
  { id: 'karaoke-word', label: 'Palabra activa' },
];

const ANIMATION_OPTIONS: { id: SubtitleAnimation; label: string }[] = [
  { id: 'none', label: 'Sin animación' },
  { id: 'pop', label: 'Pop elástico' },
  { id: 'fade', label: 'Desvanecer' },
  { id: 'slide-up', label: 'Subir suave' },
  { id: 'slide-down', label: 'Bajar suave' },
  { id: 'bounce', label: 'Rebote' },
  { id: 'typewriter', label: 'Máquina escribir' },
  { id: 'word-pop', label: 'Resaltar palabra' },
];

export const SubtitleSettingsForm: React.FC<SubtitleSettingsFormProps> = ({
  style,
  onChange,
  compact = false,
}) => {
  const setPositionPreset = (preset: SubtitlePositionPreset) => {
    onChange((prev) => {
      if (preset === 'top') return { ...prev, positionPreset: preset, x: 0.5, y: 0.14 };
      if (preset === 'middle') return { ...prev, positionPreset: preset, x: 0.5, y: 0.5 };
      if (preset === 'bottom') return { ...prev, positionPreset: preset, x: 0.5, y: 0.87 };
      return { ...prev, positionPreset: preset };
    });
  };

  return (
    <div className="space-y-5">
      {!compact && <SubtitleLivePreview style={style} />}

      {/* Posición y alineación */}
      <section className="space-y-3">
        <h4 className="font-display text-xs font-semibold text-white">
          Posición y alineación
        </h4>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
          {(
            [
              { id: 'top', label: 'Arriba' },
              { id: 'middle', label: 'Centro' },
              { id: 'bottom', label: 'Abajo' },
              { id: 'custom', label: 'Libre' },
            ] as { id: SubtitlePositionPreset; label: string }[]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPositionPreset(p.id)}
              className={`py-1.5 px-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                style.positionPreset === p.id
                  ? 'bg-[#1D2330] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Altura Y</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(style.y * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={94}
              value={Math.round(style.y * 100)}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  positionPreset: 'custom',
                  y: Number(e.target.value) / 100,
                }))
              }
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Posición X</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(style.x * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              value={Math.round(style.x * 100)}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  positionPreset: 'custom',
                  x: Number(e.target.value) / 100,
                }))
              }
              className="w-full studio-slider"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06] shrink-0">
            {(
              [
                { id: 'left', icon: AlignLeft, label: 'Izquierda' },
                { id: 'center', icon: AlignCenter, label: 'Centro' },
                { id: 'right', icon: AlignRight, label: 'Derecha' },
              ] as { id: SubtitleAlign; icon: typeof AlignLeft; label: string }[]
            ).map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-label={`Alinear ${a.label}`}
                  onClick={() => onChange((p) => ({ ...p, align: a.id }))}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    style.align === a.id
                      ? 'bg-[#1D2330] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Ancho máx.</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(style.maxWidthRatio * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={95}
              value={Math.round(style.maxWidthRatio * 100)}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  maxWidthRatio: Number(e.target.value) / 100,
                }))
              }
              className="w-full studio-slider"
            />
          </div>
        </div>

        {/* Máximo de filas */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Máximo de filas visibles</span>
            <span className="font-mono-tabular text-slate-200">
              {style.maxLines === 0
                ? 'Sin límite'
                : `${style.maxLines} ${style.maxLines === 1 ? 'fila' : 'filas'}`}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
            {[
              { value: 1, label: '1' },
              { value: 2, label: '2' },
              { value: 3, label: '3' },
              { value: 4, label: '4' },
              { value: 0, label: 'Libre' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChange((p) => ({ ...p, maxLines: opt.value }))
                }
                className={`py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  style.maxLines === opt.value
                    ? 'bg-[#1D2330] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <hr className="border-white/[0.07]" />

      {/* Tipografía y tamaño */}
      <section className="space-y-3">
        <h4 className="font-display text-xs font-semibold text-white">
          Tipografía y tamaño
        </h4>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="block text-xs text-slate-400">Fuente</span>
            <select
              value={style.fontFamily}
              onChange={(e) =>
                onChange((p) => ({ ...p, fontFamily: e.target.value }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
            >
              {SUBTITLE_FONT_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-xs text-slate-400">Grosor</span>
            <select
              value={style.fontWeight}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  fontWeight: Number(e.target.value) as 400 | 600 | 700 | 800,
                }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
            >
              <option value={400}>Normal</option>
              <option value={600}>Seminegrita</option>
              <option value={700}>Negrita</option>
              <option value={800}>Extra gruesa</option>
            </select>
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Tamaño de texto</span>
            <span className="font-mono-tabular text-slate-200">
              {style.fontSize} px
            </span>
          </div>
          <input
            type="range"
            min={22}
            max={84}
            value={style.fontSize}
            onChange={(e) =>
              onChange((p) => ({ ...p, fontSize: Number(e.target.value) }))
            }
            className="w-full studio-slider"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, uppercase: !p.uppercase }))}
            className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              style.uppercase
                ? 'bg-white/[0.1] border-white/25 text-white'
                : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
            Mayúsculas
          </button>
          <button
            type="button"
            onClick={() => onChange((p) => ({ ...p, italic: !p.italic }))}
            className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              style.italic
                ? 'bg-white/[0.1] border-white/25 text-white'
                : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
            Cursiva
          </button>
        </div>

        {!compact && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Espaciado</span>
                <span className="font-mono-tabular text-slate-200">
                  {style.letterSpacing} px
                </span>
              </div>
              <input
                type="range"
                min={-2}
                max={10}
                value={style.letterSpacing}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    letterSpacing: Number(e.target.value),
                  }))
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Interlineado</span>
                <span className="font-mono-tabular text-slate-200">
                  {style.lineHeight.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={160}
                step={5}
                value={Math.round(style.lineHeight * 100)}
                onChange={(e) =>
                  onChange((p) => ({
                    ...p,
                    lineHeight: Number(e.target.value) / 100,
                  }))
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </section>

      <hr className="border-white/[0.07]" />

      {/* Color y Degradado */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-display text-xs font-semibold text-white">
            Color y degradado
          </h4>
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0B0D11] border border-white/[0.06]">
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, fillMode: 'solid' }))}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                style.fillMode === 'solid'
                  ? 'bg-[#1D2330] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sólido
            </button>
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, fillMode: 'gradient' }))}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                style.fillMode === 'gradient'
                  ? 'bg-[#1D2330] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Degradado
            </button>
          </div>
        </div>

        {style.fillMode === 'solid' ? (
          <div className="flex items-center gap-2">
            {SOLID_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Color ${hex}`}
                onClick={() => onChange((p) => ({ ...p, textColor: hex }))}
                className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                  style.textColor.toLowerCase() === hex.toLowerCase()
                    ? 'scale-110 border-rose-400 ring-2 ring-rose-500/40'
                    : 'border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <input
              type="color"
              value={style.textColor}
              onChange={(e) =>
                onChange((p) => ({ ...p, textColor: e.target.value }))
              }
              aria-label="Color personalizado de texto"
              className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              {SUBTITLE_GRADIENT_PRESETS.map((preset) => {
                const active =
                  style.gradientFrom.toLowerCase() === preset.from.toLowerCase() &&
                  style.gradientTo.toLowerCase() === preset.to.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChange((p) => ({
                        ...p,
                        gradientFrom: preset.from,
                        gradientTo: preset.to,
                      }))
                    }
                    className={`p-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-rose-600/15 border-rose-500 text-white'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/20"
                      style={{
                        background: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
                      }}
                    />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>Inicio</span>
                <input
                  type="color"
                  value={style.gradientFrom}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, gradientFrom: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>Fin</span>
                <input
                  type="color"
                  value={style.gradientTo}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, gradientTo: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <div className="flex-1 space-y-0.5">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Ángulo</span>
                  <span className="font-mono-tabular">{style.gradientAngle}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={style.gradientAngle}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      gradientAngle: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      <hr className="border-white/[0.07]" />

      {/* Contorno, Sombra y Efectos 3D */}
      <section className="space-y-3">
        <h4 className="font-display text-xs font-semibold text-white">
          Efectos de texto (3D, contorno y sombra)
        </h4>

        {/* Outline */}
        <div className="space-y-2 p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              Contorno (Outline)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((p) => ({ ...p, outlineEnabled: !p.outlineEnabled }))
              }
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                style.outlineEnabled
                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.outlineEnabled ? 'Activo' : 'Desactivado'}
            </button>
          </div>
          {style.outlineEnabled && (
            <div className="flex items-center gap-3 pt-1">
              <input
                type="color"
                value={style.outlineColor}
                onChange={(e) =>
                  onChange((p) => ({ ...p, outlineColor: e.target.value }))
                }
                aria-label="Color de contorno"
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer shrink-0"
              />
              <div className="flex-1 space-y-0.5">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Grosor</span>
                  <span className="font-mono-tabular">{style.outlineWidth} px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={14}
                  value={style.outlineWidth}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      outlineWidth: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}
        </div>

        {/* Shadow */}
        <div className="space-y-2 p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              Sombra paralela
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((p) => ({ ...p, shadowEnabled: !p.shadowEnabled }))
              }
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                style.shadowEnabled
                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.shadowEnabled ? 'Activa' : 'Desactivada'}
            </button>
          </div>
          {style.shadowEnabled && (
            <div className="flex items-center gap-3 pt-1">
              <input
                type="color"
                value={style.shadowColor}
                onChange={(e) =>
                  onChange((p) => ({ ...p, shadowColor: e.target.value }))
                }
                aria-label="Color de sombra"
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer shrink-0"
              />
              <div className="flex-1 space-y-0.5">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Desenfoque</span>
                  <span className="font-mono-tabular">{style.shadowBlur} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={style.shadowBlur}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      shadowBlur: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}
        </div>

        {/* 3D Effects */}
        <div className="space-y-2">
          <span className="block text-xs text-slate-400">
            Efecto 3D / luminoso
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {EFFECT_3D_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange((p) => ({ ...p, effect3D: opt.id }))}
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  style.effect3D === opt.id
                    ? 'bg-rose-600/20 border-rose-500 text-white'
                    : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {style.effect3D !== 'none' && (
            <div className="flex items-center gap-3 pt-1">
              {style.effect3D !== 'anaglyph' && (
                <input
                  type="color"
                  value={style.effect3DColor}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, effect3DColor: e.target.value }))
                  }
                  aria-label="Color del efecto 3D"
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              )}
              <div className="flex-1 space-y-0.5">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Intensidad / profundidad</span>
                  <span className="font-mono-tabular">{style.effect3DDepth}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={style.effect3DDepth}
                  onChange={(e) =>
                    onChange((p) => ({
                      ...p,
                      effect3DDepth: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <hr className="border-white/[0.07]" />

      {/* Resaltado / Fondo y Animación */}
      <section className="space-y-3">
        <h4 className="font-display text-xs font-semibold text-white">
          Resaltado y animación
        </h4>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Fondo y resaltado</span>
            <span className="text-[11px] text-slate-500">
              {style.backgroundMode === 'none' ? '100% transparente' : 'Personalizado'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BG_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onChange((p) => ({
                    ...p,
                    backgroundMode: opt.id,
                    backgroundOpacity:
                      opt.id === 'none'
                        ? 0
                        : p.backgroundOpacity <= 0.01
                          ? 0.75
                          : p.backgroundOpacity,
                  }))
                }
                className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  style.backgroundMode === opt.id
                    ? 'bg-rose-600/20 border-rose-500 text-white'
                    : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {style.backgroundMode !== 'none' && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={
                    style.backgroundMode === 'karaoke-word'
                      ? style.highlightColor
                      : style.backgroundColor
                  }
                  onChange={(e) =>
                    onChange((p) =>
                      p.backgroundMode === 'karaoke-word'
                        ? { ...p, highlightColor: e.target.value }
                        : { ...p, backgroundColor: e.target.value }
                    )
                  }
                  aria-label="Color de fondo o resaltado"
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
                <div className="flex-1 space-y-0.5">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Opacidad fondo</span>
                    <span className="font-mono-tabular">
                      {Math.round(style.backgroundOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(style.backgroundOpacity * 100)}
                    onChange={(e) =>
                      onChange((p) => ({
                        ...p,
                        backgroundOpacity: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>

              {(style.backgroundMode === 'box' ||
                style.backgroundMode === 'pill') && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Relleno</span>
                      <span className="font-mono-tabular">
                        {style.backgroundPadding} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={32}
                      value={style.backgroundPadding}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          backgroundPadding: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Redondez</span>
                      <span className="font-mono-tabular">
                        {style.backgroundRadius} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      value={style.backgroundRadius}
                      onChange={(e) =>
                        onChange((p) => ({
                          ...p,
                          backgroundRadius: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
              Animación de entrada
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ANIMATION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange((p) => ({ ...p, animation: opt.id }))}
                className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  style.animation === opt.id
                    ? 'bg-rose-600/20 border-rose-500 text-white'
                    : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {style.animation === 'word-pop' && (
            <label className="flex items-center justify-between pt-1 text-xs text-slate-400">
              <span>Color de palabra activa</span>
              <input
                type="color"
                value={style.highlightColor}
                onChange={(e) =>
                  onChange((p) => ({ ...p, highlightColor: e.target.value }))
                }
                className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
          )}
        </div>
      </section>
    </div>
  );
};
