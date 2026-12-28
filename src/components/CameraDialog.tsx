import { mathPhotoBounds, startCamera } from '../lib/camera';
import { useEffect, useRef, useState } from 'react';

const button =
  'rounded-lg border border-lab-border px-3 py-2 text-lab-ink bg-lab-action cursor-pointer disabled:opacity-50';

export function CameraDialog({ onClose, onSend }: { onClose: () => void; onSend: (file: File) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (photo) return;
    const player = video.current!;
    const release = startCamera(player, (message) => {
      setReady(false);
      setError(message);
    });
    const hide = () => {
      if (document.hidden) onClose();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      release();
    };
  }, [photo, onClose]);

  function capture() {
    const v = video.current!;
    if (!v.videoWidth || !v.videoHeight) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 2048 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Cannot capture a frame. Try uploading a photo.');
      return;
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const bounds = mathPhotoBounds(pixels);
    if (bounds) {
      canvas.width = bounds.w;
      canvas.height = bounds.h;
      ctx.putImageData(pixels, -bounds.x, -bounds.y);
    }
    setReady(false);
    setPhoto(canvas.toDataURL('image/jpeg', 0.92));
  }
  function send() {
    const bytes = Uint8Array.from(atob(photo.split(',')[1]), (c) => c.charCodeAt(0));
    onSend(new File([bytes], 'math.jpg', { type: 'image/jpeg' }));
  }
  return (
    <dialog
      ref={dialog}
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={onClose}
      aria-label="Scan math"
      className="m-auto w-[min(94vw,32rem)] rounded-xl border border-lab-border bg-lab-deep p-4 text-lab-soft backdrop:bg-black/60"
    >
      <strong className="text-lab-ink">Scan math</strong>
      <p className="my-2 text-xs">Frame just the problem. Only the photo you send goes to Gemini.</p>
      {photo ? (
        <img src={photo} alt="Review captured math" className="mx-auto max-h-[55dvh]" />
      ) : (
        <video
          ref={video}
          muted
          playsInline
          onPlaying={() => setReady(true)}
          className="w-full max-h-[55dvh] rounded-lg bg-black"
        />
      )}
      {error && (
        <p role="alert" className="my-2 text-sm">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-2 text-sm">
        <button type="button" className={button} onClick={onClose}>
          Cancel
        </button>
        {photo ? (
          <>
            <button type="button" className={button} onClick={() => setPhoto('')}>
              Retake
            </button>
            <button type="button" className={button} onClick={send}>
              Send to Gemini
            </button>
          </>
        ) : (
          <button type="button" className={button} disabled={!ready || !!error} onClick={capture}>
            Capture
          </button>
        )}
      </div>
    </dialog>
  );
}
