import React, { useCallback, useEffect, useRef, useState } from 'react';
import { triggerFeedback } from '../../core/feedback/feedback';
import { useAppStore } from '../../core/persistence/appStore';
import type { LiveModuleViewProps } from '../../core/presentation/LocalPresentationSurface';
import { StatusBadge } from '../../ui/components/StatusBadge';
import { ApexIcon } from '../../ui/icons/Icons';

export function CameraPerformanceModule({
  role,
  config,
  performerCueNote,
  onUpdateConfig,
  onEnterSpectator,
}: LiveModuleViewProps): React.ReactElement {
  const { settings } = useAppStore();
  const preferredLens = config.preferredLens === 'user' ? 'user' : 'environment';

  const [lens, setLens] = useState<'environment' | 'user'>(preferredLens);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (role !== 'spectator' || capturedDataUrl) {
      stopStream();
      return;
    }

    let active = true;
    setCameraError(null);

    async function startCamera() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          'Browser camera API (getUserMedia) is unavailable in this environment.',
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: lens },
          audio: false,
        });
        if (!active) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setCameraError(
          'Camera permission was denied or no camera hardware is available.',
        );
      }
    }

    void startCamera();

    return () => {
      active = false;
      stopStream();
    };
  }, [role, lens, capturedDataUrl, stopStream]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      setCapturedDataUrl(canvas.toDataURL('image/jpeg', 0.88));
      triggerFeedback('confirm', settings);
    }
  };

  if (role === 'performer') {
    return (
      <div className="apex-stack-md" data-testid="camera-performer-mode">
        <div className="apex-card apex-stack-sm">
          <div className="apex-row">
            <span className="apex-caption">In-App PWA Camera</span>
            <StatusBadge label="getUserMedia Only" tone="neutral" dot />
          </div>
          <p className="apex-body-sm">
            Uses standard Safari camera permissions inside this PWA—never accesses or
            controls the native iOS Camera app.
          </p>

          <div className="apex-field">
            <span className="apex-field-label">Default Lens</span>
            <div className="apex-segmented">
              <button
                type="button"
                aria-pressed={preferredLens === 'environment'}
                onClick={() => {
                  setLens('environment');
                  onUpdateConfig({ preferredLens: 'environment' });
                  triggerFeedback('tap', settings);
                }}
              >
                Rear Camera
              </button>
              <button
                type="button"
                aria-pressed={preferredLens === 'user'}
                onClick={() => {
                  setLens('user');
                  onUpdateConfig({ preferredLens: 'user' });
                  triggerFeedback('tap', settings);
                }}
              >
                Front Camera
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="apex-btn apex-btn-primary apex-btn-full"
          onClick={() => {
            setCapturedDataUrl(null);
            setLens(preferredLens);
            onEnterSpectator();
          }}
        >
          <ApexIcon name="camera" size={16} />
          <span>Launch Camera View</span>
        </button>

        {performerCueNote.trim() ? (
          <div className="apex-card">
            <span className="apex-caption">Performer Cue Note</span>
            <p className="apex-body-sm" style={{ marginTop: 4, color: 'var(--text-primary)' }}>
              {performerCueNote}
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 'var(--shell-max-width)',
        height: '100dvh',
        background: '#000000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 'calc(16px + var(--safe-top)) 16px calc(24px + var(--safe-bottom))',
      }}
      data-testid="camera-spectator-mode"
    >
      <div
        style={{
          flex: 1,
          borderRadius: 18,
          overflow: 'hidden',
          background: '#0b0b0e',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        {capturedDataUrl ? (
          <img
            src={capturedDataUrl}
            alt="Captured souvenir"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : cameraError ? (
          <p className="apex-body-sm" style={{ padding: 24, textAlign: 'center' }}>
            {cameraError}
          </p>
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
      </div>

      <div
        className="apex-row"
        style={{ justifyContent: 'space-around', paddingTop: 18 }}
      >
        <button
          type="button"
          className="apex-btn apex-btn-secondary"
          onClick={() => {
            setCapturedDataUrl(null);
            setLens((prev) => (prev === 'environment' ? 'user' : 'environment'));
            triggerFeedback('tap', settings);
          }}
        >
          <ApexIcon name="refresh" size={16} />
          <span>Flip</span>
        </button>

        <button
          type="button"
          aria-label="Capture photo"
          onClick={capturedDataUrl ? () => setCapturedDataUrl(null) : handleCapture}
          style={{
            width: 68,
            height: 68,
            borderRadius: 999,
            border: '4px solid #ffffff',
            background: capturedDataUrl ? 'transparent' : '#ffffff',
            color: capturedDataUrl ? '#ffffff' : '#000000',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          {capturedDataUrl ? 'Retake' : ''}
        </button>

        <div style={{ width: 74 }} />
      </div>
    </div>
  );
}
