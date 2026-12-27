import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { startCamera } from '../src/lib/camera.ts';

function setup(open) {
  const errors = [];
  const player = { srcObject: null, play: async () => {} };
  const track = {
    stopped: false,
    stop() {
      this.stopped = true;
    },
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaDevices: { getUserMedia: open ?? (async () => stream) } },
  });
  const release = startCamera(player, (message) => errors.push(message));
  return { errors, player, track, stream, release };
}

test('requests video only and releases it on close', async () => {
  let options;
  const camera = setup(async (constraints) => {
    options = constraints;
    return camera.stream;
  });
  await flush();
  assert.equal(options.audio, false);
  assert.equal(options.video.facingMode.ideal, 'environment');
  assert.equal(camera.player.srcObject, camera.stream);
  camera.release();
  assert.equal(camera.track.stopped, true);
  assert.equal(camera.player.srcObject, null);
  assert.deepEqual(camera.errors, []);
});

test('releasing during permission request closes late streams without attaching', async () => {
  const pending = Promise.withResolvers();
  const camera = setup(() => pending.promise);
  await flush();
  camera.release();
  pending.resolve(camera.stream);
  await flush();
  assert.ok(camera.track.stopped);
  assert.equal(camera.player.srcObject, null);
  assert.deepEqual(camera.errors, []);
});

test('denial, playback failure and device removal show recovery and stop streams', async () => {
  const denied = setup(async () => {
    throw Error('denied');
  });
  await flush();
  assert.match(denied.errors[0], /permission/);
  denied.release();
  const failed = setup();
  failed.player.play = async () => {
    throw Error('blocked');
  };
  await flush();
  assert.ok(failed.track.stopped);
  assert.match(failed.errors[0], /upload/);
  failed.release();
  const lost = setup();
  await flush();
  lost.track.onended();
  assert.match(lost.errors[0], /disconnected/);
  assert.equal(lost.player.srcObject, null);
  lost.release();
});
