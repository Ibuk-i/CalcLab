import type { Scan } from '../lib/scan';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CameraDialog } from './CameraDialog';
import { Camera, ImagePlus, LoaderCircle } from 'lucide-react';
import { extractExpressionFromImage, hasAiConfigured } from '../lib/aiHelper';
import { OpenAiSettings } from '../lib/aiSettingsContext';
import { useAiRequest } from '../hooks/useAiRequest';

const gallery = registerPlugin<{ pick(): Promise<{ uri?: string }> }>('CalcLabGallery');
const nativeGallery = Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('CalcLabGallery');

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
  onScan,
}: {
  expression: string;
  onScan: (scan: Scan) => void;
  onInsert: (value: string) => void;
}) {
  const settings = useContext(OpenAiSettings);
  const supportsPreview = typeof navigator.mediaDevices?.getUserMedia === 'function';
  const { request, busy, error, cancel } = useAiRequest();
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState<File | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [camera, setCamera] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickerError, setPickerError] = useState('');
  const closeCamera = useCallback(() => setCamera(false), []);
  const [review, setReview] = useState<{ expression: string; note?: string } | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const previous = useRef(expression);
  useLayoutEffect(() => {
    if (previous.current !== expression) {
      previous.current = expression;
      setScan(null);
      cancel();
      setPreview(null);
      setPendingPhoto(null);
      closeCamera();
      setMenu(false);
      setReview((r) => (r?.expression === expression ? r : null));
    }
  }, [expression, cancel, closeCamera]);
  function previewFile(file: File) {
    setMenu(false);
    setScan(null);
    setReview(null);
    setPendingPhoto(null);
    cancel();
    setPreview(file);
  }
  async function pickNativePhoto() {
    setPicking(true);
    setPickerError('');
    try {
      const { uri } = await gallery.pick();
      if (!uri) return;
      if (!uri.startsWith('content://')) throw new Error();
      // Capacitor reads this local URI through Android's ContentResolver.
      const response = await fetch(Capacitor.convertFileSrc(uri));
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!blob.size) throw new Error();
      previewFile(new File([blob], 'gallery-photo', { type: blob.type }));
    } catch {
      setPickerError('Could not open that photo. Choose another image or use Camera.');
    } finally {
      setPicking(false);
    }
  }
  function upload(file: File) {
    setPendingPhoto(file);
    closeCamera();
    setMenu(false);
    setReview(null);
    setScan(null);
    void request(
      async (signal) => {
        const data = await readImage(file);
        signal.throwIfAborted();
        return extractExpressionFromImage(data, file.type, signal);
      },
      (result) => {
        setPendingPhoto(null);
        if (result.scan && (result.scan.mode !== 'CALCULATE' || result.scan.unit)) {
          setScan(result.scan);
          return;
        }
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
        onClick={() => {
          if (!hasAiConfigured()) return settings();
          setPickerError('');
          setPreview(null);
          setScan(null);
          setMenu(!menu);
        }}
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
          {nativeGallery && (
            <button type="button" className={action} disabled={picking} onClick={pickNativePhoto}>
              <ImagePlus size={13} />{picking ? 'Opening…' : 'Upload'}
            </button>
          )}
          {pickerError && <span role="alert">{pickerError}</span>}
          {['Camera', 'Upload'].map((label, i) =>
            (i ? nativeGallery : supportsPreview) ? null : (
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
                    if (file) previewFile(file);
                  }}
                />
              </label>
            ),
          )}
        </div>
      )}
      {preview && (
        <PhotoReview
          file={preview}
          dismiss={() => setPreview(null)}
          send={(file) => {
            setPreview(null);
            upload(file);
          }}
        />
      )}
      {scan && (
        <ScanReview
          scan={scan}
          dismiss={() => setScan(null)}
          open={(value) => {
            setScan(null);
            onScan(value);
          }}
        />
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

function ScanReview({
  scan,
  open,
  dismiss,
}: {
  scan: Scan;
  open: (scan: Scan) => void;
  dismiss: () => void;
}) {
  let title: string,
    content: string,
    hint = '',
    action = '';
  let target = scan;
  switch (scan.mode) {
    case 'MATRIX': {
      const { left, right } = scan;
      title = 'Matrix';
      content = JSON.stringify(left) + ' × ' + JSON.stringify(right);
      hint = 'Opens a temporary MatA and MatB. Stored matrices stay unchanged.';
      if (left[0].length !== right.length) {
        hint = 'These dimensions do not match. Use the right vector as a column instead? ' + hint;
        action = 'Transpose right & open Matrix';
        target = { ...scan, right: right[0].map((v) => [v]) };
      } else if (right[0].length === 1) {
        hint = 'Confirm the second factor is a vertical column. ' + hint;
        action = 'Confirm column & open Matrix';
      }
      break;
    }
    case 'EQUATION':
      title = 'Equation';
      content = scan.rows
        ? scan.rows
            .map(
              (row) =>
                row
                  .slice(0, -1)
                  .map((v, i) => v + '·' + 'xyzw'[i])
                  .join(' + ')
                  .replaceAll('+ -', '− ') +
                ' = ' +
                row.at(-1),
            )
            .join('\n')
        : 'Coefficients, highest power first · ' + scan.coefficients?.join(', ');
      hint = 'Check the coefficients before solving.';
      break;
    case 'BASE_N':
      title = 'Base-N';
      content =
        scan.expression.slice(1) +
        ' (' +
        { b: 'BIN', h: 'HEX', d: 'DEC', o: 'OCT' }[scan.expression[0]] +
        ') → ' +
        scan.base;
      break;
    case 'GRAPH':
      title = 'Graph';
      content = scan.curves.map((curve, i) => 'fghk'[i] + '(x) = ' + curve).join('\n');
      hint = 'Replaces the current graph functions and sets ' + scan.unit + '.';
      break;
    case 'SYMBOLIC':
      title = scan.integral ? 'Indefinite integral' : 'Derivative';
      content = scan.question + ' = ' + scan.answer + (scan.integral ? ' + C' : '');
      hint = scan.integral
        ? 'AI antiderivative checked at sample points. Radians.'
        : 'Differentiated locally in radians.';
      target = { mode: 'CALCULATE', expression: scan.answer, unit: 'RAD' };
      action = scan.integral ? 'Insert primitive without C' : 'Insert derivative';
      break;
    default:
      title = scan.mode === 'COMPLEX' ? 'Complex' : 'Calculate';
      content = scan.expression;
      hint = [scan.note, scan.unit ? 'Sets ' + scan.unit + '.' : ''].filter(Boolean).join(' ');
  }
  const button = 'rounded-full border border-lab-border px-2 py-1 bg-lab-action text-lab-ink cursor-pointer';
  return (
    <div
      role="region"
      aria-label="Review scan"
      className="w-full my-1 space-y-1.5 rounded-lg bg-lab-deep p-2 text-xs text-lab-light"
    >
      <strong>{title}</strong>
      <div className="whitespace-pre-wrap break-all font-mono">{content}</div>
      {hint && <p className="text-lab-soft">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => open(target)}>
          {action || 'Open ' + title}
        </button>
        <button type="button" className={button} onClick={dismiss}>
          Discard
        </button>
      </div>
    </div>
  );
}

function PhotoReview({
  file,
  send,
  dismiss,
}: {
  file: File;
  send: (file: File) => void;
  dismiss: () => void;
}) {
  const [turns, setTurns] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    if (img.current) img.current.src = src;
    return () => URL.revokeObjectURL(src);
  }, [file]);
  async function submit() {
    const image = img.current;
    // Android's picker may supply an empty MIME type or a temporary content URI.
    // Send the decoded preview pixels even when no rotation was requested.
    if (!image?.naturalWidth) {
      if (!turns && /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) return send(file);
      return setError('Wait for the preview or choose another photo.');
    }
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
      const w = Math.max(1, Math.round(image.naturalWidth * scale)),
        h = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.width = turns % 2 ? h : w;
      canvas.height = turns % 2 ? w : h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((turns * Math.PI) / 2);
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      const png = file.type === 'image/png' && w * h < 3000000;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, png ? 'image/png' : 'image/jpeg', 0.94),
      );
      if (!blob) throw new Error();
      if (img.current === image) send(new File([blob], png ? 'math.png' : 'math.jpg', { type: blob.type }));
    } catch {
      setBusy(false);
      setError('Could not prepare this image. Try a smaller photo.');
    }
  }
  const button = 'cursor-pointer rounded-full px-2 py-1 border border-lab-border bg-lab-action text-lab-ink';
  return (
    <div className="w-full space-y-2 my-1 text-xs text-lab-light">
      <div className="flex items-center justify-center bg-lab-deep rounded-lg h-36 overflow-hidden">
        <img
          ref={img}
          alt="Math photo preview"
          className="object-contain"
          style={{
            transform: 'rotate(' + turns * 90 + 'deg)',
            width: turns % 2 ? 144 : '100%',
            height: turns % 2 ? 260 : 144,
          }}
          onError={() => setError('No preview available. Send the original or choose a different photo.')}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-1">
        <button className={button} type="button" disabled={busy} onClick={() => setTurns((turns + 3) % 4)}>
          Rotate left
        </button>
        <button className={button} type="button" disabled={busy} onClick={() => setTurns((turns + 1) % 4)}>
          Rotate right
        </button>
        <button className={button} type="button" disabled={busy} onClick={submit}>
          Send to Gemini
        </button>
        <button className={button} type="button" onClick={dismiss}>
          Discard
        </button>
      </div>
    </div>
  );
}
