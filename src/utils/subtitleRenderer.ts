import type { SubtitleCue, SubtitleStyle } from '../types/studio';

export const SUBTITLE_LANGUAGES: { code: string; label: string }[] = [
  { code: 'es-ES', label: 'Español (España)' },
  { code: 'es-MX', label: 'Español (México / Latam)' },
  { code: 'es-AR', label: 'Español (Argentina)' },
  { code: 'es-CO', label: 'Español (Colombia)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'it-IT', label: 'Italiano' },
];

export const SUBTITLE_FONT_OPTIONS: { value: string; label: string }[] = [
  { value: 'Outfit', label: 'Outfit (Moderna)' },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta (Editorial)' },
  { value: 'Bricolage Grotesque', label: 'Bricolage (Expresiva)' },
  { value: 'Anton', label: 'Anton (Impacto Reels)' },
  { value: 'Oswald', label: 'Oswald (Condensada)' },
  { value: 'Playfair Display', label: 'Playfair (Serif)' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono (Código)' },
];

export const SUBTITLE_GRADIENT_PRESETS: {
  id: string;
  label: string;
  from: string;
  to: string;
}[] = [
  { id: 'sunset', label: 'Ámbar Solar', from: '#FDE047', to: '#F97316' },
  { id: 'ocean', label: 'Océano', from: '#38BDF8', to: '#6366F1' },
  { id: 'rose', label: 'Carmesí', from: '#FB7185', to: '#E11D48' },
  { id: 'emerald', label: 'Esmeralda', from: '#6EE7B7', to: '#10B981' },
  { id: 'silver', label: 'Platino', from: '#FFFFFF', to: '#94A3B8' },
  { id: 'gold', label: 'Dorado', from: '#FEF08A', to: '#CA8A04' },
];

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  enabled: false,
  language: 'es-ES',
  maxWordsPerCue: 9,
  positionPreset: 'bottom',
  x: 0.5,
  y: 0.87,
  maxWidthRatio: 0.82,
  maxLines: 2,
  align: 'center',
  fontFamily: 'Outfit',
  fontSize: 44,
  fontWeight: 700,
  italic: false,
  uppercase: false,
  letterSpacing: 0,
  lineHeight: 1.25,
  fillMode: 'solid',
  textColor: '#FFFFFF',
  gradientFrom: '#FDE047',
  gradientTo: '#F97316',
  gradientAngle: 90,
  outlineEnabled: true,
  outlineColor: '#090B0F',
  outlineWidth: 5,
  shadowEnabled: true,
  shadowColor: '#000000',
  shadowBlur: 12,
  shadowOffsetX: 0,
  shadowOffsetY: 4,
  effect3D: 'none',
  effect3DDepth: 5,
  effect3DColor: '#E11D48',
  backgroundMode: 'none',
  backgroundColor: '#090B0F',
  backgroundOpacity: 0,
  backgroundPadding: 14,
  backgroundRadius: 12,
  highlightColor: '#F59E0B',
  animation: 'pop',
  animationDurationMs: 220,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(9, 11, 15, ${alpha})`;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeOutBack(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
}

interface WordToken {
  text: string;
  index: number;
  width: number;
}

function measureTextWithTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number
): number {
  if (!text) return 0;
  const baseWidth = ctx.measureText(text).width;
  if (letterSpacing === 0 || text.length <= 1) return baseWidth;
  return baseWidth + letterSpacing * (text.length - 1);
}

function drawTextWithTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  strokeOnly: boolean
): void {
  if (Math.abs(letterSpacing) < 0.1) {
    if (strokeOnly) {
      ctx.strokeText(text, x, y);
    } else {
      ctx.fillText(text, x, y);
    }
    return;
  }

  let cursorX = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (strokeOnly) {
      ctx.strokeText(ch, cursorX, y);
    } else {
      ctx.fillText(ch, cursorX, y);
    }
    cursorX += ctx.measureText(ch).width + letterSpacing;
  }
}

/**
 * Finds the active subtitle cue for a given playback time in ms.
 */
export function findActiveCue(
  cues: SubtitleCue[],
  currentTimeMs: number
): SubtitleCue | null {
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (currentTimeMs >= cue.startMs && currentTimeMs <= cue.endMs) {
      return cue;
    }
  }
  return null;
}

/**
 * Renders an active cue (or preview text) onto a Canvas 2D context scaled to canvasHeight.
 * Used identically for live Stage preview, ExportModal player preview, and Export burn-in.
 */
export function drawSubtitlesOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTimeMs: number,
  cues: SubtitleCue[],
  style: SubtitleStyle,
  overrideCue?: SubtitleCue | null
): void {
  const cue = overrideCue ?? findActiveCue(cues, currentTimeMs);
  if (!cue || !cue.text.trim()) return;

  const scale = height / 1080;
  const fontSize = Math.max(14, style.fontSize * scale);
  const letterSpacing = style.letterSpacing * scale;
  const outlineWidth = style.outlineWidth * scale;
  const shadowBlur = style.shadowBlur * scale;
  const shadowOffsetX = style.shadowOffsetX * scale;
  const shadowOffsetY = style.shadowOffsetY * scale;
  const paddingX = style.backgroundPadding * 1.35 * scale;
  const paddingY = style.backgroundPadding * 0.72 * scale;
  const radius = style.backgroundRadius * scale;
  const depth3D = Math.max(1, Math.round(style.effect3DDepth * scale));

  const rawText = style.uppercase ? cue.text.toUpperCase() : cue.text;
  const cueDuration = Math.max(250, cue.endMs - cue.startMs);
  const elapsedInCue = Math.max(0, currentTimeMs - cue.startMs);
  const animDuration = Math.max(80, Math.min(style.animationDurationMs, cueDuration * 0.75));
  const animProgress = Math.min(1, elapsedInCue / animDuration);
  const cueProgress = Math.max(0, Math.min(1, elapsedInCue / cueDuration));

  // Typewriter reveals characters progressively over first 70% of cue duration
  let visibleText = rawText;
  if (style.animation === 'typewriter') {
    const charRatio = Math.min(1, elapsedInCue / Math.max(220, cueDuration * 0.65));
    const charCount = Math.max(1, Math.ceil(rawText.length * charRatio));
    visibleText = rawText.slice(0, charCount);
  }

  ctx.save();

  const fontStyle = style.italic ? 'italic ' : '';
  ctx.font = `${fontStyle}${style.fontWeight} ${fontSize}px "${style.fontFamily}", "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Word wrap into lines respecting maxWidthRatio
  const maxBoxWidth = Math.max(160, width * style.maxWidthRatio);
  const spaceWidth = ctx.measureText(' ').width + letterSpacing;
  const words = visibleText.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    ctx.restore();
    return;
  }

  const allLines: { tokens: WordToken[]; width: number }[] = [];
  let currentLineTokens: WordToken[] = [];
  let currentLineWidth = 0;

  words.forEach((word, idx) => {
    const wWidth = measureTextWithTracking(ctx, word, letterSpacing);
    const addedWidth = currentLineTokens.length === 0 ? wWidth : spaceWidth + wWidth;
    if (currentLineTokens.length > 0 && currentLineWidth + addedWidth > maxBoxWidth) {
      allLines.push({ tokens: currentLineTokens, width: currentLineWidth });
      currentLineTokens = [{ text: word, index: idx, width: wWidth }];
      currentLineWidth = wWidth;
    } else {
      currentLineTokens.push({ text: word, index: idx, width: wWidth });
      currentLineWidth += addedWidth;
    }
  });
  if (currentLineTokens.length > 0) {
    allLines.push({ tokens: currentLineTokens, width: currentLineWidth });
  }

  // Enforce maxLines cleanly: roll latest lines during live dictation, paginate during playback
  let lines = allLines;
  const maxLines = style.maxLines ?? 2;
  if (maxLines > 0 && allLines.length > maxLines) {
    if (cue.id === 'live-preview') {
      lines = allLines.slice(-maxLines);
    } else {
      const totalPages = Math.ceil(allLines.length / maxLines);
      const pageIndex = Math.min(
        totalPages - 1,
        Math.floor(cueProgress * totalPages)
      );
      const startLine = pageIndex * maxLines;
      lines = allLines.slice(startLine, startLine + maxLines);
    }
  }

  const lineHeightPx = fontSize * style.lineHeight;
  const totalTextHeight = lines.length * lineHeightPx;
  const maxLineWidth = Math.max(...lines.map((l) => l.width));

  // Anchor coordinates
  let anchorY = height * style.y;
  if (style.positionPreset === 'top') anchorY = height * 0.14;
  else if (style.positionPreset === 'middle') anchorY = height * 0.5;
  else if (style.positionPreset === 'bottom') anchorY = height * 0.87;

  let anchorX = width * style.x;
  if (style.align === 'left' && style.positionPreset !== 'custom') {
    anchorX = width * 0.08;
  } else if (style.align === 'right' && style.positionPreset !== 'custom') {
    anchorX = width * 0.92;
  } else if (style.positionPreset !== 'custom') {
    anchorX = width * 0.5;
  }

  // Clamp vertically so multi-line blocks never go off-screen
  const halfBlockH = totalTextHeight / 2 + paddingY;
  const clampedCenterY = Math.max(halfBlockH + 8 * scale, Math.min(height - halfBlockH - 8 * scale, anchorY));

  // Animation transform
  let animAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  switch (style.animation) {
    case 'fade':
      animAlpha = easeOutCubic(animProgress);
      break;
    case 'pop':
      animAlpha = Math.min(1, animProgress * 2);
      animScale = 0.72 + 0.28 * easeOutBack(animProgress);
      break;
    case 'slide-up':
      animAlpha = easeOutCubic(animProgress);
      animOffsetY = (1 - easeOutCubic(animProgress)) * 28 * scale;
      break;
    case 'slide-down':
      animAlpha = easeOutCubic(animProgress);
      animOffsetY = -(1 - easeOutCubic(animProgress)) * 28 * scale;
      break;
    case 'bounce': {
      animAlpha = Math.min(1, animProgress * 2.5);
      const bounce = Math.sin(animProgress * Math.PI) * 14 * scale * (1 - animProgress * 0.4);
      animOffsetY = -bounce;
      animScale = 0.9 + 0.1 * easeOutBack(animProgress);
      break;
    }
    default:
      break;
  }

  ctx.globalAlpha = Math.max(0, Math.min(1, animAlpha));
  ctx.translate(anchorX, clampedCenterY + animOffsetY);
  ctx.scale(animScale, animScale);

  // Compute block horizontal offset relative to anchorX based on align
  const getLineStartX = (lineW: number) => {
    if (style.align === 'left') return 0;
    if (style.align === 'right') return -lineW;
    return -lineW / 2;
  };

  const blockLeftX =
    style.align === 'left'
      ? 0
      : style.align === 'right'
        ? -maxLineWidth
        : -maxLineWidth / 2;
  const blockTopY = -totalTextHeight / 2;

  // 1. Background Box or Pill (behind all lines)
  if (
    (style.backgroundMode === 'box' || style.backgroundMode === 'pill') &&
    style.backgroundOpacity > 0.01
  ) {
    const bgX = blockLeftX - paddingX;
    const bgY = blockTopY - paddingY;
    const bgW = maxLineWidth + paddingX * 2;
    const bgH = totalTextHeight + paddingY * 2;
    const bgR =
      style.backgroundMode === 'pill'
        ? Math.min(bgH / 2, Math.max(radius, 18 * scale))
        : radius;

    ctx.save();
    ctx.fillStyle = hexToRgba(style.backgroundColor, style.backgroundOpacity);
    ctx.beginPath();
    ctx.roundRect(bgX, bgY, bgW, bgH, bgR);
    ctx.fill();
    ctx.restore();
  }

  // Active word index for karaoke / word-pop modes
  const totalWords = Math.max(1, words.length);
  const activeWordIndex = Math.min(
    totalWords - 1,
    Math.floor(cueProgress * totalWords)
  );

  // Build fill style (solid or linear gradient across text block)
  const buildTextFill = (lineStartX: number, lineY: number, lineW: number): string | CanvasGradient => {
    if (style.fillMode !== 'gradient') {
      return style.textColor;
    }
    const angleRad = ((style.gradientAngle - 90) * Math.PI) / 180;
    const halfSpan = Math.max(lineW, fontSize) * 0.6;
    const cx = lineStartX + lineW / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(angleRad) * halfSpan,
      lineY - Math.sin(angleRad) * halfSpan,
      cx + Math.cos(angleRad) * halfSpan,
      lineY + Math.sin(angleRad) * halfSpan
    );
    grad.addColorStop(0, style.gradientFrom);
    grad.addColorStop(1, style.gradientTo);
    return grad;
  };

  // 2. Render each line & word
  lines.forEach((line, lineIdx) => {
    const lineY = blockTopY + (lineIdx + 0.5) * lineHeightPx;
    const lineStartX = getLineStartX(line.width);
    let wordX = lineStartX;

    line.tokens.forEach((token) => {
      const isActiveWord = token.index === activeWordIndex;
      const wordCenterX = wordX + token.width / 2;

      // Karaoke word highlight pill behind active word
      if (style.backgroundMode === 'karaoke-word' && isActiveWord) {
        const padX = 8 * scale;
        const padY = 4 * scale;
        ctx.save();
        ctx.fillStyle = hexToRgba(style.highlightColor, Math.max(0.7, style.backgroundOpacity));
        ctx.beginPath();
        ctx.roundRect(
          wordX - padX,
          lineY - fontSize * 0.56 - padY,
          token.width + padX * 2,
          fontSize * 1.12 + padY * 2,
          Math.min(12 * scale, radius)
        );
        ctx.fill();
        ctx.restore();
      }

      // Word-level pop scale if animation === 'word-pop'
      ctx.save();
      if (style.animation === 'word-pop' && isActiveWord) {
        ctx.translate(wordCenterX, lineY);
        ctx.scale(1.12, 1.12);
        ctx.translate(-wordCenterX, -lineY);
      }

      // 2a. 3D Effects behind text
      if (style.effect3D === 'extrude') {
        ctx.save();
        ctx.fillStyle = style.effect3DColor;
        const steps = Math.max(2, depth3D);
        for (let s = steps; s >= 1; s--) {
          drawTextWithTracking(ctx, token.text, wordX + s, lineY + s, letterSpacing, false);
        }
        ctx.restore();
      } else if (style.effect3D === 'long-shadow') {
        ctx.save();
        const steps = Math.max(4, depth3D * 2);
        for (let s = steps; s >= 1; s--) {
          const alpha = 0.25 * (1 - s / (steps + 1));
          ctx.fillStyle = hexToRgba(style.effect3DColor, alpha);
          drawTextWithTracking(
            ctx,
            token.text,
            wordX + s * 0.9,
            lineY + s * 0.9,
            letterSpacing,
            false
          );
        }
        ctx.restore();
      } else if (style.effect3D === 'anaglyph') {
        ctx.save();
        const shift = Math.max(2, depth3D * 0.8);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
        drawTextWithTracking(ctx, token.text, wordX - shift, lineY, letterSpacing, false);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.85)';
        drawTextWithTracking(ctx, token.text, wordX + shift, lineY, letterSpacing, false);
        ctx.restore();
      }

      // 2b. Drop Shadow or Neon Glow
      ctx.save();
      if (style.effect3D === 'neon-glow') {
        ctx.shadowColor = style.effect3DColor;
        ctx.shadowBlur = Math.max(12 * scale, depth3D * 4);
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else if (style.shadowEnabled) {
        ctx.shadowColor = hexToRgba(style.shadowColor, 0.85);
        ctx.shadowBlur = shadowBlur;
        ctx.shadowOffsetX = shadowOffsetX;
        ctx.shadowOffsetY = shadowOffsetY;
      }

      // 2c. Outline Stroke
      if (style.outlineEnabled && outlineWidth > 0.2) {
        ctx.strokeStyle = style.outlineColor;
        ctx.lineWidth = outlineWidth * 2;
        drawTextWithTracking(ctx, token.text, wordX, lineY, letterSpacing, true);
      }

      // 2d. Main Text Fill (Solid, Gradient, or Highlighted word)
      if (style.animation === 'word-pop' && isActiveWord) {
        ctx.fillStyle = style.highlightColor;
      } else {
        ctx.fillStyle = buildTextFill(lineStartX, lineY, line.width);
      }
      drawTextWithTracking(ctx, token.text, wordX, lineY, letterSpacing, false);
      ctx.restore();

      // Second crisp glow pass for neon-glow
      if (style.effect3D === 'neon-glow') {
        ctx.save();
        ctx.shadowColor = style.effect3DColor;
        ctx.shadowBlur = Math.max(6 * scale, depth3D * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha *= 0.45;
        drawTextWithTracking(ctx, token.text, wordX, lineY, letterSpacing, false);
        ctx.restore();
      }

      ctx.restore();
      wordX += token.width + spaceWidth;
    });
  });

  ctx.restore();
}

function formatSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3_600_000);
  const mins = Math.floor((safe % 3_600_000) / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function exportSubtitlesAsSrt(cues: SubtitleCue[]): string {
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${cue.text.trim()}\n`
    )
    .join('\n');
}
