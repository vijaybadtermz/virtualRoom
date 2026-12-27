import React, { useEffect, useRef } from 'react';

/**
 * Manages live getUserMedia camera feed (rear camera preferred on mobile)
 * with a clean procedural "Demo Room Background" fallback when no webcam is
 * available or permission is denied.
 */
export default function CameraBackdrop({
  active,
  useDemoRoom,
  onStatusChange,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    if (!active || useDemoRoom) {
      stopStream();
      if (active && useDemoRoom) {
        onStatusChange?.('demo');
      }
      return undefined;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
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
        if (cancelled) return;
        onStatusChange?.('denied');
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [active, useDemoRoom, onStatusChange]);

  if (!active) return null;

  return (
    <div className="camera-backdrop" aria-hidden="true">
      {useDemoRoom ? (
        <div className="demo-room-bg">
          <div className="demo-room-ceiling" />
          <div className="demo-room-lights">
            <span />
            <span />
            <span />
          </div>
          <div className="demo-room-aisle demo-aisle-left" />
          <div className="demo-room-aisle demo-aisle-right" />
          <div className="demo-room-horizon" />
          <div className="demo-room-floor" />
        </div>
      ) : (
        <video
          ref={videoRef}
          className="camera-video"
          playsInline
          muted
          autoPlay
        />
      )}
      <div className="camera-vignette" />
    </div>
  );
}
