import { useCallback, useEffect, useState } from 'react';
import type { MediaDeviceLists } from '../types/studio';

export function useMediaDevices() {
  const [devices, setDevices] = useState<MediaDeviceLists>({
    cameras: [],
    microphones: [],
    speakers: [],
  });
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>('');
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const enumerate = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cameras = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Cámara ${idx + 1}`,
        }));
      const microphones = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Micrófono ${idx + 1}`,
        }));
      const speakers = list
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Salida de audio ${idx + 1}`,
        }));

      setDevices({ cameras, microphones, speakers });

      setSelectedCameraId((prev) =>
        cameras.some((c) => c.deviceId === prev) ? prev : cameras[0]?.deviceId ?? ''
      );
      setSelectedMicId((prev) =>
        microphones.some((m) => m.deviceId === prev) ? prev : microphones[0]?.deviceId ?? ''
      );
      setSelectedSpeakerId((prev) =>
        speakers.some((s) => s.deviceId === prev) ? prev : speakers[0]?.deviceId ?? ''
      );
    } catch (err) {
      console.error('Error enumerating devices:', err);
    }
  }, []);

  const requestDeviceLabels = useCallback(async () => {
    setPermissionError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionError('Tu navegador no soporta captura multimedia.');
      return;
    }
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      tempStream.getTracks().forEach((t) => t.stop());
      await enumerate();
    } catch {
      // Fallback: try audio-only or video-only in case one device is missing
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioOnly.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({ video: true });
        videoOnly.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      await enumerate();
    }
  }, [enumerate]);

  useEffect(() => {
    enumerate();
    const handler = () => {
      enumerate();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handler);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handler);
    };
  }, [enumerate]);

  return {
    devices,
    selectedCameraId,
    setSelectedCameraId,
    selectedMicId,
    setSelectedMicId,
    selectedSpeakerId,
    setSelectedSpeakerId,
    permissionError,
    setPermissionError,
    refreshDevices: enumerate,
    requestDeviceLabels,
  };
}
