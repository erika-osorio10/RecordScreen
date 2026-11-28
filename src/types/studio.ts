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
