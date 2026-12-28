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
