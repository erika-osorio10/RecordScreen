export type CaptureMode = 'screen' | 'window' | 'custom-area';

export type MaskShape =
  | 'circle'
  | 'rounded-rect'
  | 'hexagon'
  | 'octagon'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'custom-polygon';

export type CameraAspectRatio = '1:1' | '4:3' | '16:9';

export type CropAspectPreset = 'free' | '16:9' | '9:16' | '4:3' | '1:1';

export type ResolutionPreset = 'native' | '1080p' | '720p' | '4k';

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'avi' | 'gif';

export type ExportQuality = 'high' | 'balanced' | 'compact';

export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';

export interface CameraOverlayConfig {
  enabled: boolean;
  /** Normalized center X (0..1 across stage width) */
  x: number;
  /** Normalized center Y (0..1 across stage height) */
  y: number;
  /** Normalized width relative to stage width (0.08..0.75) */
  widthRatio: number;
  aspectRatio: CameraAspectRatio;
  /** Opacity from 0.1 to 1.0 */
  opacity: number;
  maskShape: MaskShape;
  /** 0..50 (%) for rounded-rect, or 0..35 (%) corner smoothing for polygons */
  cornerRadius: number;
  /** Number of vertices/points (3..12) */
  polygonSides: number;
  /** Rotation in degrees (0..360) */
  polygonRotation: number;
  /** Inner radius ratio for stars/concave polygons (0.25..1.0; 1.0 = regular polygon) */
  polygonInnerRatio: number;
  mirror: boolean;
  borderWidth: number;
  borderColor: string;
}

export interface CropArea {
  /** Normalized 0..1 coordinates on the captured screen frame */
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SubtitlePositionPreset = 'bottom' | 'middle' | 'top' | 'custom';
export type SubtitleAlign = 'left' | 'center' | 'right';
export type SubtitleFillMode = 'solid' | 'gradient';
export type SubtitleEmbedMode = 'none' | 'soft-mkv' | 'burn-effects';
export type Subtitle3DEffect =
  | 'none'
  | 'extrude'
  | 'long-shadow'
  | 'neon-glow'
  | 'anaglyph';
export type SubtitleBackgroundMode = 'none' | 'box' | 'pill' | 'karaoke-word';
export type SubtitleAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'slide-down'
  | 'typewriter'
  | 'bounce'
  | 'word-pop';

export interface SubtitleCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface SubtitleStyle {
  enabled: boolean;
  language: string;
  maxWordsPerCue: number;
  positionPreset: SubtitlePositionPreset;
  /** Normalized 0..1 horizontal anchor */
  x: number;
  /** Normalized 0..1 vertical anchor */
  y: number;
  /** Normalized max text width 0.35..0.95 */
  maxWidthRatio: number;
  /** Maximum visible rows per subtitle block (0 = unlimited) */
  maxLines: number;
  align: SubtitleAlign;
  fontFamily: string;
  /** Font size in px at 1080p reference height */
  fontSize: number;
  fontWeight: 400 | 600 | 700 | 800;
  italic: boolean;
  uppercase: boolean;
  letterSpacing: number;
  lineHeight: number;
  fillMode: SubtitleFillMode;
  textColor: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidth: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  effect3D: Subtitle3DEffect;
  effect3DDepth: number;
  effect3DColor: string;
  backgroundMode: SubtitleBackgroundMode;
  backgroundColor: string;
  backgroundOpacity: number;
  backgroundPadding: number;
  backgroundRadius: number;
  highlightColor: string;
  animation: SubtitleAnimation;
  animationDurationMs: number;
}

export interface RecordingClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  createdAt: number;
  durationMs: number;
  width: number;
  height: number;
  sizeBytes: number;
  hasAudio: boolean;
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
}

export interface DeviceOption {
  deviceId: string;
  label: string;
}

export interface MediaDeviceLists {
  cameras: DeviceOption[];
  microphones: DeviceOption[];
  speakers: DeviceOption[];
}
