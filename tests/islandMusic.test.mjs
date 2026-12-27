import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { createIslandMusic } from '../src/shared/game/islandMusic.js';
import { ISLANDS } from '../src/shared/world/registry.js';

function audio(t) {
  const sources = [], gains = [], requests = [];
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    requests.push({ url, signal });
    return { ok: true, arrayBuffer: async () => url };
  });
  const ctx = {
    currentTime: 1,
    decodeAudioData: async data => data,
    createGain() {
      const gain = {
        value: 1,
        setTargetAtTime(v) { this.value = v; },
        setValueAtTime(v) { this.value = v; },
        linearRampToValueAtTime(v, time) { this.value = v; this.end = time; },
        cancelScheduledValues() {},
      };
      gains.push(gain);
      return { gain, connect() {}, disconnect() {} };
    },
    createBufferSource() {
      const source = {
        connect() {}, disconnect() {},
        start() { sources.push(this); },
        stop(time) { this.stopTime = time; },
      };
      return source;
    },
  };
  const music = createIslandMusic(ctx, {});
  return { ctx, music, sources, gains, requests };
}

test('选岛后才加载音乐，每岛独立循环，换岛时旧曲与新曲交叉淡化', async t => {
  const { music, ctx, sources, gains, requests } = audio(t);
  assert.equal(requests.length, 0);
  const tracks = new Set();
  for (const [i, { id }] of ISLANDS.entries()) {
    ctx.currentTime += 10;
    await music.select(id);
    await music.select(id);
    assert.equal(requests.length, i + 1);
    assert.equal(sources.length, i + 1);
    assert.equal(sources[i].loop, true);
    const file = sources[i].buffer;
    assert.ok(file.pathname.endsWith('/music/' + id + '.mp3'));
    const bytes = await readFile(file);
    assert.equal(bytes.toString('ascii', 0, 3), 'ID3');
    tracks.add(bytes.toString('base64', 1024, 2048));
    if (i) {
      assert.equal(gains[i].value, 0);
      assert.ok(sources[i-1].stopTime > ctx.currentTime);
      assert.equal(sources[i-1].stopTime, gains[i+1].end);
    }
  }
  assert.equal(tracks.size, ISLANDS.length);
  music.setLevel(.5);
  assert.equal(gains[0].value, .5);
  music.setLevel(0);
  assert.equal(gains[0].value, 0);
  await music.select(null);
  assert.ok(sources.at(-1).stopTime <= ctx.currentTime + .2);
});

test('快速切岛和静音丢弃延迟完成的解码，不会叠播旧曲', async t => {
  const { music, ctx, sources, requests } = audio(t);
  const deferred = Promise.withResolvers();
  ctx.decodeAudioData = async url => url.pathname.endsWith('dream.mp3') ? deferred.promise : url;
  const late = music.select('dream');
  await setImmediate();
  await music.select('cloudveil');
  assert.equal(requests[0].signal.aborted, true);
  deferred.resolve({});
  await late;
  assert.equal(sources.length, 1);
  assert.ok(sources[0].buffer.pathname.endsWith('cloudveil.mp3'));
  const last = music.select('neon');
  await music.select(null);
  await last;
  assert.equal(requests[2].signal.aborted, true);
  assert.equal(sources.length, 1);
  assert.ok(sources[0].stopTime);
});
