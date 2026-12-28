// Remove large blank borders before previewing and sending a photograph.
// Keep every non-white pixel, including isolated decimals and integral limits.
export function mathPhotoBounds({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i] >= 248 && data[i + 1] >= 248 && data[i + 2] >= 248) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
    if (top === 0 && left === 0 && right === width - 1 && y > height * 0.8) return null;
  }
  if (right < left) return null;
  const padding = Math.max(8, Math.ceil(Math.max(width, height) * 0.015));
  const x = Math.max(0, left - padding), y = Math.max(0, top - padding);
  const w = Math.min(width, right + 1 + padding) - x;
  const h = Math.min(height, bottom + 1 + padding) - y;
  return w * h < width * height * 0.8 ? { x, y, w, h } : null;
}

// Return cleanup immediately, even while permission or playback is still pending.
export function startCamera(player: HTMLVideoElement, onError: (message: string) => void) {
  let active = true;
  let stream: MediaStream | undefined;
  function stop() {
    stream?.getTracks().forEach((t) => t.stop());
    player.srcObject = null;
  }
  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (!active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks()[0].onended = () => {
        if (active) {
          onError('Camera disconnected. Close and try again or upload a photo.');
          stop();
        }
      };
      player.srcObject = stream;
      await player.play();
    } catch (error) {
      if (active) {
        stop();
        onError(
          error instanceof Error && error.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow Camera in app or site settings, then try again. You can also upload a photo.'
            : 'Camera unavailable. Check camera permission or upload a photo.',
        );
      }
    }
  }

  // StrictMode replays effects before the browser should be asked for permission.
  queueMicrotask(() => {
    if (active) void start();
  });
  return () => {
    active = false;
    stop();
  };
}
