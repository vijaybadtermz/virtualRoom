import React, { useEffect, useRef } from 'react';

/**
 * Full-screen pure live rear-camera feed (zero wireframe overlays).
 * Automatically falls back to a clean realistic ambient background if camera is
 * unavailable on desktop or permission is denied.
 */
export default function LiveCameraFeed({ active, onStatusChange }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const stop = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    if (!active) {
      stop();
      return undefined;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      onStatusChange?.('unavailable');
      return undefined;
    }

    onStatusChange?.('requesting');

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        onStatusChange?.('live');
      })
      .catch(() => {
        if (!cancelled) onStatusChange?.('denied');
      });

    return () => {
      cancelled = true;
      stop();
    };
  }, [active, onStatusChange]);

  return (
    <div className="live-cam-layer" aria-hidden="true">
      <div className="ambient-cam-fallback">
        <div className="ambient-ceiling" />
        <div className="ambient-corridor" />
        <div className="ambient-floor" />
      </div>
      <video ref={videoRef} className="live-cam-video" playsInline muted autoPlay />
      <div className="live-cam-scrim" />
    </div>
  );
}
