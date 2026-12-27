import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { CameraDialog } from './CameraDialog';
import { Camera, ImagePlus, LoaderCircle } from 'lucide-react';
import { extractExpressionFromImage, hasAiConfigured } from '../lib/aiHelper';
import { OpenAiSettings } from '../lib/aiSettingsContext';
import { useAiRequest } from '../hooks/useAiRequest';

function readImage(file: File) {
  if (file.size > 13 * 1024 * 1024) throw new Error('Choose a smaller photo (up to 13 MB).');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read this photo.'));
    reader.readAsDataURL(file);
  });
}

export function ImageInput({
  expression,
  onInsert,
}: {
  expression: string;
  onInsert: (value: string) => void;
}) {
  const settings = useContext(OpenAiSettings);
  const supportsPreview = typeof navigator.mediaDevices?.getUserMedia === 'function';
  const { request, busy, error, cancel } = useAiRequest();
  const [menu, setMenu] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [camera, setCamera] = useState(false);
  const closeCamera = useCallback(() => setCamera(false), []);
  const [review, setReview] = useState<{ expression: string; note?: string } | null>(null);
  const previous = useRef(expression);
  useLayoutEffect(() => {
    if (previous.current !== expression) {
      previous.current = expression;
      cancel();
      setPendingPhoto(null);
      closeCamera();
      setMenu(false);
      setReview((r) => (r?.expression === expression ? r : null));
    }
  }, [expression, cancel, closeCamera]);
  function upload(file: File) {
    setPendingPhoto(file);
    closeCamera();
    setMenu(false);
    setReview(null);
    void request(
      async (signal) => {
        const data = await readImage(file);
        signal.throwIfAborted();
        return extractExpressionFromImage(data, file.type, signal);
      },
      (result) => {
        setPendingPhoto(null);
        setReview(result);
        onInsert(result.expression);
      },
    );
  }
  const action =
    'inline-flex items-center gap-1 cursor-pointer text-lab-ink rounded-full border border-lab-ink/35 bg-lab-action/60 px-2 py-1 hover:bg-lab-action-hover';
  return (
    <>
      <button
        type="button"
        title="Scan or upload math"
        aria-label="Scan or upload math"
        className={action}
        disabled={busy}
        aria-expanded={menu}
        onClick={() => (hasAiConfigured() ? setMenu(!menu) : settings())}
      >
        {busy ? <LoaderCircle className="animate-spin" size={15} /> : <Camera size={15} />}
      </button>
      {menu && (
        <div className="flex flex-wrap items-center gap-2 w-full text-[11px] text-lab-soft">
          <span>Send a photo to Gemini</span>
          {supportsPreview && (
            <button type="button" className={action} onClick={() => setCamera(true)}>
              <Camera size={13} />
              Camera
            </button>
          )}
          {['Camera', 'Upload'].map((label, i) =>
            !i && supportsPreview ? null : (
              <label key={label} className={action + ' focus-within:ring-1'}>
                {i ? <ImagePlus size={13} /> : <Camera size={13} />}
                {label}
                <input
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  capture={i ? undefined : 'environment'}
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = '';
                    if (file) upload(file);
                  }}
                />
              </label>
            ),
          )}
        </div>
      )}
      {camera && <CameraDialog onClose={closeCamera} onSend={upload} />}
      {(busy || error || review) && (
        <div role="status" className="w-full text-[11px] text-lab-soft break-words">
          {busy ? 'Reading photo…' : error || review?.note || 'Review the expression before calculating.'}
          {error && pendingPhoto && (
            <div className="mt-1 flex gap-2">
              {pendingPhoto.size <= 13 * 1024 * 1024 && (
                <button type="button" className={action} onClick={() => upload(pendingPhoto)}>
                  Retry photo
                </button>
              )}
              <button
                type="button"
                className={action}
                onClick={() => {
                  cancel();
                  setPendingPhoto(null);
                }}
              >
                Discard
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
