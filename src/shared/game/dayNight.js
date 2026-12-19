/* ================================================================== */
/*  每座岛独立的昼夜循环：白天 3 分钟，酒店睡眠 30 秒后迎来白天            */
/* ================================================================== */

export const DAY_DURATION = 180;
export const SLEEP_DURATION = 30;
export const DAY_NIGHT_PHASES = ['day', 'night', 'sleeping'];

const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function freshState() {
  return { phase: 'day', dayElapsed: 0, sleepElapsed: 0 };
}

function cloneState(state) {
  return { phase: state.phase, dayElapsed: state.dayElapsed, sleepElapsed: state.sleepElapsed };
}

/**
 * 运行时昼夜状态机。状态按 islandId 保存，跨岛时暂停当前岛而不是重置。
 * update 返回本帧发生的事件数组：['night'] 或 ['day']。
 */
export function createDayNightCycle({ dayDuration = DAY_DURATION, sleepDuration = SLEEP_DURATION } = {}) {
  const dayLimit = Math.max(1, finite(dayDuration, DAY_DURATION));
  const sleepLimit = Math.max(0.1, finite(sleepDuration, SLEEP_DURATION));
  const states = new Map();
  let activeIsland = null;

  function ensure(islandId) {
    const id = String(islandId || 'coral');
    if (!states.has(id)) states.set(id, freshState());
    return states.get(id);
  }

  function enterIsland(islandId) {
    activeIsland = String(islandId || 'coral');
    return snapshot(activeIsland);
  }

  function update(dt, islandId = activeIsland) {
    const id = String(islandId || activeIsland || 'coral');
    const state = ensure(id);
    const seconds = Math.max(0, finite(dt, 0));
    const events = [];
    if (state.phase === 'day') {
      state.dayElapsed = Math.min(dayLimit, state.dayElapsed + seconds);
      if (state.dayElapsed >= dayLimit) {
        state.phase = 'night';
        state.sleepElapsed = 0;
        events.push('night');
      }
    } else if (state.phase === 'sleeping') {
      state.sleepElapsed = Math.min(sleepLimit, state.sleepElapsed + seconds);
      if (state.sleepElapsed >= sleepLimit) {
        state.phase = 'day';
        state.dayElapsed = 0;
        state.sleepElapsed = 0;
        events.push('day');
      }
    }
    return events;
  }

  function startSleep(islandId = activeIsland) {
    const id = String(islandId || activeIsland || 'coral');
    const state = ensure(id);
    if (state.phase !== 'night') return false;
    state.phase = 'sleeping';
    state.sleepElapsed = 0;
    return true;
  }

  function reset(islandId = activeIsland) {
    const id = String(islandId || activeIsland || 'coral');
    states.set(id, freshState());
    return snapshot(id);
  }

  function snapshot(islandId = activeIsland) {
    const id = String(islandId || activeIsland || 'coral');
    const state = ensure(id);
    const remaining = state.phase === 'day'
      ? Math.max(0, dayLimit - state.dayElapsed)
      : state.phase === 'sleeping'
        ? Math.max(0, sleepLimit - state.sleepElapsed)
        : 0;
    return {
      islandId: id,
      phase: state.phase,
      dayElapsed: state.dayElapsed,
      sleepElapsed: state.sleepElapsed,
      remaining,
      dayDuration: dayLimit,
      sleepDuration: sleepLimit,
    };
  }

  function allStates() {
    return Object.fromEntries([...states].map(([id, state]) => [id, cloneState(state)]));
  }

  return {
    enterIsland,
    update,
    startSleep,
    reset,
    snapshot,
    allStates,
    get activeIsland() { return activeIsland; },
    get phase() { return snapshot().phase; },
    get remaining() { return snapshot().remaining; },
    dayDuration: dayLimit,
    sleepDuration: sleepLimit,
  };
}
