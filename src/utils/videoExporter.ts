import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import type { ExportFormat, ExportQuality, RecordingClip } from '../types/studio';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

export interface ExportFormatInfo {
  id: ExportFormat;
  label: string;
  extension: string;
  mimeType: string;
  summary: string;
}

export const EXPORT_FORMATS: ExportFormatInfo[] = [
  {
    id: 'mp4',
    label: 'MP4',
    extension: 'mp4',
    mimeType: 'video/mp4',
    summary: 'H.264 + AAC · Máxima compatibilidad universal',
  },
  {
    id: 'webm',
    label: 'WebM',
    extension: 'webm',
    mimeType: 'video/webm',
    summary: 'VP8/VP9 + Opus · Optimizado para web y navegadores',
  },
  {
    id: 'mov',
    label: 'MOV',
    extension: 'mov',
    mimeType: 'video/quicktime',
    summary: 'QuickTime H.264 · Ideal para edición en macOS y Premiere',
  },
  {
    id: 'mkv',
    label: 'MKV',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    summary: 'Matroska · Contenedor flexible sin pérdida de pistas',
  },
  {
    id: 'avi',
    label: 'AVI',
    extension: 'avi',
    mimeType: 'video/x-msvideo',
    summary: 'MPEG-4 + MP3 · Compatibilidad con reproductores clásicos',
  },
  {
    id: 'gif',
    label: 'GIF',
    extension: 'gif',
    mimeType: 'image/gif',
    summary: 'Animación sin audio · Ideal para documentación y demos',
  },
];

async function getFFmpeg(onLog?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadPromise) {
    return ffmpegLoadPromise;
  }

  ffmpegLoadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    if (onLog) {
      ffmpeg.on('log', ({ message }) => onLog(message));
    }
    const basePrefix = import.meta.env.BASE_URL || './';
    const coreURL = new URL(`${basePrefix}ffmpeg/ffmpeg-core.js`, document.baseURI).href;
    const wasmURL = new URL(`${basePrefix}ffmpeg/ffmpeg-core.wasm`, document.baseURI).href;
    await ffmpeg.load({
      coreURL,
      wasmURL,
    });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadPromise;
  } catch (err) {
    ffmpegLoadPromise = null;
    throw err;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function getNativeExportFormat(mimeType: string): ExportFormat {
  if (mimeType.toLowerCase().includes('mp4')) return 'mp4';
  return 'webm';
}

export interface ConversionEstimate {
  isInstant: boolean;
  isRemuxOnly: boolean;
  minSeconds: number;
  maxSeconds: number;
  label: string;
}

export function formatEstimatedDuration(minSec: number, maxSec: number): string {
  const fmt = (sec: number) => {
    if (sec < 60) return `${sec} s`;
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return rem > 0 ? `${mins} min ${rem} s` : `${mins} min`;
  };
  if (minSec === maxSec) return `~${fmt(minSec)}`;
  return `~${fmt(minSec)} – ${fmt(maxSec)}`;
}

export function estimateConversionTime(
  clip: RecordingClip,
  targetFormat: ExportFormat,
  quality: ExportQuality
): ConversionEstimate {
  const nativeFormat = getNativeExportFormat(clip.mimeType);
  if (targetFormat === nativeFormat) {
    return {
      isInstant: true,
      isRemuxOnly: false,
      minSeconds: 0,
      maxSeconds: 0,
      label: 'Instantáneo (sin conversión)',
    };
  }

  const durationSec = Math.max(1, Math.round(clip.durationMs / 1000));
  const pixelScale = Math.max(0.45, (clip.width * clip.height) / (1920 * 1080));
  const qualityMultiplier =
    quality === 'high' ? 1.25 : quality === 'balanced' ? 1.0 : 0.8;

  if (targetFormat === 'mkv') {
    const minSeconds = Math.max(3, Math.round(3 + durationSec * 0.08));
    const maxSeconds = Math.max(6, Math.round(5 + durationSec * 0.18));
    return {
      isInstant: false,
      isRemuxOnly: true,
      minSeconds,
      maxSeconds,
      label: formatEstimatedDuration(minSeconds, maxSeconds),
    };
  }

  let speedFactorMin = 1.6;
  let speedFactorMax = 3.2;

  if (targetFormat === 'mp4' || targetFormat === 'mov') {
    speedFactorMin = 1.8;
    speedFactorMax = 3.8;
  } else if (targetFormat === 'webm') {
    speedFactorMin = 2.2;
    speedFactorMax = 4.4;
  } else if (targetFormat === 'avi') {
    speedFactorMin = 1.0;
    speedFactorMax = 2.0;
  } else if (targetFormat === 'gif') {
    speedFactorMin = 1.3;
    speedFactorMax = 2.6;
  }

  const baseOverhead = 3; // FFmpeg WASM init + muxing
  const minSeconds = Math.max(
    4,
    Math.round(baseOverhead + durationSec * speedFactorMin * pixelScale * qualityMultiplier)
  );
  const maxSeconds = Math.max(
    minSeconds + 3,
    Math.round(baseOverhead + 2 + durationSec * speedFactorMax * pixelScale * qualityMultiplier)
  );

  return {
    isInstant: false,
    isRemuxOnly: false,
    minSeconds,
    maxSeconds,
    label: formatEstimatedDuration(minSeconds, maxSeconds),
  };
}

export function cancelFFmpegConversion(): void {
  if (ffmpegInstance) {
    try {
      ffmpegInstance.terminate();
    } catch {
      // ignore terminate error
    }
    ffmpegInstance = null;
    ffmpegLoadPromise = null;
  }
}

export function pickBestRecordingMimeType(preferMp4 = false): string {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
  ];
  const candidates = preferMp4
    ? [...mp4Candidates, ...webmCandidates]
    : [...webmCandidates, ...mp4Candidates];

  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sanitizeFilename(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'grabacion';
}

function getInputExtension(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('quicktime') || mimeType.includes('mov')) return 'mov';
  return 'webm';
}

export async function exportClipToFormat(
  clip: RecordingClip,
  targetFormat: ExportFormat,
  quality: ExportQuality,
  onProgress: (progressPercent: number, statusText: string) => void
): Promise<{ blob: Blob; filename: string }> {
  const formatMeta = EXPORT_FORMATS.find((f) => f.id === targetFormat) ?? EXPORT_FORMATS[0];
  const safeBaseName = sanitizeFilename(clip.name);
  const filename = `${safeBaseName}.${formatMeta.extension}`;

  const inputExt = getInputExtension(clip.mimeType);
  const isNativeWebm = inputExt === 'webm' && targetFormat === 'webm';
  const isNativeMp4 = inputExt === 'mp4' && targetFormat === 'mp4';

  // Fast path: if recorded container already matches requested format and high/balanced quality
  if (isNativeWebm || isNativeMp4) {
    onProgress(100, 'Descargando archivo nativo');
    return { blob: clip.blob, filename };
  }

  onProgress(5, 'Cargando motor de conversión FFmpeg...');
  const ffmpeg = await getFFmpeg();

  const progressHandler = ({ progress }: { progress: number }) => {
    const clamped = Math.max(0, Math.min(100, Math.round(progress * 100)));
    onProgress(Math.max(12, Math.min(96, clamped)), `Codificando a ${formatMeta.label}...`);
  };

  ffmpeg.on('progress', progressHandler);

  const inputName = `input_${clip.id}.${inputExt}`;
  const outputName = `output_${clip.id}.${formatMeta.extension}`;

  const crfH264 = quality === 'high' ? '20' : quality === 'balanced' ? '25' : '30';
  const crfVp8 = quality === 'high' ? '10' : quality === 'balanced' ? '18' : '26';
  const gifScale = quality === 'high' ? '960' : quality === 'balanced' ? '680' : '480';
  const gifFps = quality === 'high' ? '15' : quality === 'balanced' ? '12' : '10';

  try {
    onProgress(10, 'Preparando pista de video...');
    const fileData = await fetchFile(clip.blob);
    await ffmpeg.writeFile(inputName, fileData);

    const args: string[] = ['-i', inputName];

    switch (targetFormat) {
      case 'mp4': {
        if (inputExt === 'mp4') {
          args.push('-c', 'copy');
        } else {
          args.push(
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            crfH264,
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart'
          );
          if (clip.hasAudio) {
            args.push('-c:a', 'aac', '-b:a', '128k');
          } else {
            args.push('-an');
          }
        }
        break;
      }

      case 'mov': {
        args.push(
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          crfH264,
          '-pix_fmt',
          'yuv420p'
        );
        if (clip.hasAudio) {
          args.push('-c:a', 'aac', '-b:a', '128k');
        } else {
          args.push('-an');
        }
        break;
      }

      case 'mkv': {
        // Matroska supports VP8/VP9/H264/Opus/AAC directly — fast stream copy!
        args.push('-c', 'copy');
        break;
      }

      case 'webm': {
        args.push(
          '-c:v',
          'libvpx',
          '-deadline',
          'realtime',
          '-cpu-used',
          '5',
          '-crf',
          crfVp8,
          '-b:v',
          quality === 'high' ? '2500k' : quality === 'balanced' ? '1400k' : '800k'
        );
        if (clip.hasAudio) {
          args.push('-c:a', 'libopus', '-b:a', '128k');
        } else {
          args.push('-an');
        }
        break;
      }

      case 'avi': {
        args.push(
          '-c:v',
          'mpeg4',
          '-q:v',
          quality === 'high' ? '3' : quality === 'balanced' ? '6' : '10'
        );
        if (clip.hasAudio) {
          args.push('-c:a', 'libmp3lame', '-b:a', '128k');
        } else {
          args.push('-an');
        }
        break;
      }

      case 'gif': {
        args.push(
          '-vf',
          `fps=${gifFps},scale=${gifScale}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
          '-loop',
          '0'
        );
        break;
      }
    }

    args.push('-y', outputName);

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`FFmpeg finalizó con código ${exitCode}`);
    }

    onProgress(98, 'Empaquetando archivo final...');
    const outputData = await ffmpeg.readFile(outputName);
    const bytes =
      typeof outputData === 'string'
        ? new TextEncoder().encode(outputData)
        : new Uint8Array(outputData);
    const resultBlob = new Blob([bytes], { type: formatMeta.mimeType });
    onProgress(100, 'Exportación completada');
    return { blob: resultBlob, filename };
  } finally {
    ffmpeg.off('progress', progressHandler);
    try {
      await ffmpeg.deleteFile(inputName);
    } catch {
      // ignore cleanup error
    }
    try {
      await ffmpeg.deleteFile(outputName);
    } catch {
      // ignore cleanup error
    }
  }
}
