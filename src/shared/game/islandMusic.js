// 每座岛只在到访时下载自己的曲子。切岛期间旧曲继续播放，等新曲解码完成再交叉淡化。
export function createIslandMusic(ctx, output) {
  const bus = ctx.createGain();
  bus.gain.value = 0;
  bus.connect(output);
  let active = null, pending = null, level = 0;

  function retire(seconds) {
    if (!active) return;
    const { source, gain } = active;
    const now = ctx.currentTime;
    const value = gain.gain.value;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(value, now);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source.stop(now + seconds);
    active = null;
  }

  async function select(id) {
    if (pending && pending.id === id) return;
    pending?.controller.abort();
    pending = null;
    if (!id) return retire(.12);
    if (active?.id === id) return;

    const controller = new AbortController();
    const { signal } = controller;
    pending = { id, controller };
    try {
      const response = await fetch(new URL(`./music/${id}.mp3`, import.meta.url), { signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      // decodeAudioData 不支持取消，完成时可能已换岛或关掉音乐。
      if (signal.aborted) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(bus);
      source.onended = () => { source.disconnect(); gain.disconnect(); };

      const fade = active ? 1.4 : .65;
      retire(fade);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + fade);
      source.start();
      active = { id, source, gain };
    } catch (err) {
      if (signal.aborted) return;
      retire(.5);
      console.warn('岛屿配乐载入失败', id, err);
    } finally {
      if (!signal.aborted) pending = null;
    }
  }

  function setLevel(value) {
    if (value === level) return;
    level = value;
    bus.gain.setTargetAtTime(level, ctx.currentTime, .08);
  }
  return { select, setLevel };
}
