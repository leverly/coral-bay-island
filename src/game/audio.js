/* ================================================================== */
/*  轻量 WebAudio 合成音效（无外部资源）                                */
/* ================================================================== */

export function createSfx() {
  let ctx = null;
  let master = null;
  let volume = 1.0;
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master && ctx) master.gain.value = 0.3 * volume;
    if (ctx) unlock();
  }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.3 * volume;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, { dur = 0.16, type = 'sine', vol = 0.5, at = 0, slide = null } = {}) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  return {
    unlock,
    setVolume,
    click() {
      unlock();
      tone(640, { dur: 0.07, type: 'triangle', vol: 0.22 });
    },
    deny() {
      unlock();
      tone(220, { dur: 0.12, type: 'square', vol: 0.18 });
      tone(165, { dur: 0.18, type: 'square', vol: 0.18, at: 0.11 });
    },
    ticket() {
      unlock();
      tone(880, { dur: 0.08, type: 'triangle', vol: 0.28 });
      tone(1174.66, { dur: 0.14, type: 'triangle', vol: 0.28, at: 0.07 });
      tone(1567.98, { dur: 0.2, type: 'sine', vol: 0.24, at: 0.14 });
    },
    gate() {
      unlock();
      tone(300, { dur: 0.22, type: 'sawtooth', vol: 0.12, slide: 460 });
    },
    pickup() {
      unlock();
      tone(880, { dur: 0.12, type: 'sine', vol: 0.38 });
      tone(1320, { dur: 0.2, type: 'sine', vol: 0.32, at: 0.07 });
    },
    reward() {
      unlock();
      [523.25, 659.25, 783.99].forEach((f, i) => tone(f, { dur: 0.22, type: 'triangle', vol: 0.32, at: i * 0.09 }));
    },
    fanfare() {
      unlock();
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(f, { dur: 0.28, type: 'triangle', vol: 0.34, at: i * 0.11 });
        tone(f / 2, { dur: 0.3, type: 'sine', vol: 0.18, at: i * 0.11 });
      });
    },
    collectAll() {
      unlock();
      [659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => tone(f, { dur: 0.3, type: 'triangle', vol: 0.34, at: i * 0.1 }));
    },
    /* ---- 逐晖航线 ---- */
    gate(perfect = false) {
      unlock();
      if (perfect) {
        tone(1046.5, { dur: 0.1, type: 'triangle', vol: 0.34 });
        tone(1567.98, { dur: 0.16, type: 'sine', vol: 0.28, at: 0.05 });
      } else {
        tone(880, { dur: 0.09, type: 'triangle', vol: 0.28 });
      }
    },
    boost() {
      unlock();
      tone(220, { dur: 0.22, type: 'sawtooth', vol: 0.14, slide: 660 });
    },
    hit() {
      unlock();
      tone(150, { dur: 0.2, type: 'sawtooth', vol: 0.34, slide: 60 });
      tone(90, { dur: 0.26, type: 'square', vol: 0.22, slide: 40 });
    },
    smash() {
      unlock();
      tone(300, { dur: 0.14, type: 'square', vol: 0.3, slide: 90 });
      tone(700, { dur: 0.1, type: 'triangle', vol: 0.22, at: 0.02 });
    },
    graze() {
      unlock();
      tone(1320, { dur: 0.07, type: 'sine', vol: 0.18 });
    },
    core() {
      unlock();
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { dur: 0.3, type: 'triangle', vol: 0.34, at: i * 0.07 }));
      tone(261.63, { dur: 0.5, type: 'sine', vol: 0.22, at: 0.05 });
    },
    crash() {
      unlock();
      tone(180, { dur: 0.5, type: 'sawtooth', vol: 0.4, slide: 40 });
      tone(70, { dur: 0.6, type: 'square', vol: 0.3, slide: 30, at: 0.05 });
    },
  };
}
