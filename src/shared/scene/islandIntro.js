import * as THREE from 'three';

/* ================================================================== */
/*  登岛开场镜头：地标近景 → 高空环绕一周 → 缓慢切入出生点第一人称视角        */
/*  - 每座岛通用：由地形高度采样自动求岛屿中心、半径与山顶高度            */
/*  - 环绕一周后沿「岛屿中心 → 出生点」延伸方向缓降到出生点背后           */
/*  - 最后一帧精确对齐步行相机（眼高 1.68m + 出生朝向），无缝接管        */
/* ================================================================== */

const EYE_HEIGHT = 1.68;
// The opening postcard is a dolly through the live scene. Cut to the
// survey orbit rather than interpolating through roofs or the bridge deck.
const ESTABLISH = 2.4;
const VIEWS = {
  coral:     [[35, 5.6, 68], [32, 6.7, 63], [-2, 9.8, 2], 39],
  emerald:   [[-4, 22, -17], [-3, 23, -21], [-3, 30, -53], 62],
  cloudveil: [[-21, 2.58, 26.8], [-16, 2.45, 26.55], [14, 5.9, 26], 44],
  dream:     [[-16, 11, 39], [-13, 10, 34], [-1, 23, -9], 52],
  neon:      [[26, 10, -4], [22, 7, -1], [0, 10, 0], 54],
};
// 竖屏以摩天轮和南星桥为中心，避免横屏边缘的主体被裁掉。
const PORTRAIT_VIEWS = {
  coral: [[35, 5.6, 68], [32, 6.7, 63], [-14, 9.8, 13], 42],
  neon: [[33, 14, -3], [29, 12, -1], [0, 10, 0], 55],
  dream: [[3, 9, 39], [3, 9.5, 35], [-5, 23, -9], 53],
};
const ORBIT_DURATION = 4.6;
const DIVE_DURATION = 3.4;
const SAMPLE_RANGE = 86;
const SAMPLE_STEP = 2.0;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};
const easeInOutCubic = (t) => {
  const k = clamp(t, 0, 1);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};

export function createIslandIntro() {
  let cfg = null;
  let time = 0;
  let active = false;
  let done = false;
  let skipped = false;
  let islandId = null;
  let aerialBlend = 0;

  const _pos = new THREE.Vector3();
  const _look = new THREE.Vector3();


  /** 依据岛屿地形与出生点，预计算环绕与切入轨迹 */
  function prepare({ islandId: id, origin, heightAt, spawn }) {
    islandId = id || islandId;
    const o = origin || { x: 0, z: 0 };
    // 1) 采样陆地网格：质心 / 最大半径 / 平均高度 / 最高峰
    let sx = 0, sz = 0, sumH = 0, n = 0, maxH = -Infinity;
    const landPts = [];
    const range = id === 'emerald' ? 130 : id === 'cloudveil' || id === 'dream' ? 114 : SAMPLE_RANGE;
    for (let x = -range; x <= range; x += SAMPLE_STEP) {
      for (let z = -range; z <= range; z += SAMPLE_STEP) {
        const hh = heightAt(x, z);
        if (hh > 0.08) {
          landPts.push(x, z);
          sx += x; sz += z; sumH += hh; n++;
          if (hh > maxH) maxH = hh;
        }
      }
    }
    let cx = 0, cz = 0, avgH = 0, maxR = 42;
    if (n > 0) {
      cx = sx / n; cz = sz / n; avgH = sumH / n;
      let mr2 = 0;
      for (let i = 0; i < landPts.length; i += 2) {
        const dx = landPts[i] - cx, dz = landPts[i + 1] - cz;
        const r2 = dx * dx + dz * dz;
        if (r2 > mr2) mr2 = r2;
      }
      maxR = Math.sqrt(mr2) || 42;
    }
    const rainforest = id === 'emerald';
    const wide = rainforest || id === 'cloudveil' || id === 'dream';
    const lookY = wide ? 6 : Math.max(2, avgH * 0.45 + Math.max(0, maxH) * 0.28);
    const orbitCenter = new THREE.Vector3(o.x + cx, lookY, o.z + cz);
    const orbitR = wide ? maxR * 1.59 : maxR * 1.14 + 5;
    const orbitH = wide ? maxR * 1.05 : Math.max(maxR * 1.12 + 10, 28);

    // 2) 出生点第一人称眼位与朝向（世界坐标）
    const spawnPitch = spawn.pitch || 0;
    const ground = heightAt(spawn.x, spawn.z);
    const eye = new THREE.Vector3(o.x + spawn.x, ground + EYE_HEIGHT, o.z + spawn.z);
    const cp = Math.cos(spawnPitch), sp = Math.sin(spawnPitch);
    const fwd = new THREE.Vector3(-Math.sin(spawn.yaw) * cp, sp, -Math.cos(spawn.yaw) * cp);
    const finalLook = eye.clone().addScaledVector(fwd, 12);

    // 3) 环绕起始/结束方位角：对齐出生点相对于岛屿中心的方向（所有出生点均在岸边面向岛内）
    const phi0 = rainforest ? 1.28 : Math.atan2(eye.z - orbitCenter.z, eye.x - orbitCenter.x);
    const orbitPosAt = (theta, out = new THREE.Vector3()) => {
      // 环绕中段略微拉高拉远，收尾回到起止半径/高度
      const bulge = Math.sin(clamp(theta / (Math.PI * 2), 0, 1) * Math.PI);
      const rr = orbitR * (1 + 0.05 * bulge);
      const hh = orbitH + bulge * (maxH * 0.35 + 4);
      return out.set(
        orbitCenter.x + Math.cos(phi0 + theta) * rr,
        hh,
        orbitCenter.z + Math.sin(phi0 + theta) * rr
      );
    };
    const orbitEnd = orbitPosAt(Math.PI * 2);

    // 4) 切入曲线：环绕终点 → 出生点后方上空 → 身后低空 → 精确眼位
    const backX = -fwd.x, backZ = -fwd.z;
    const bLen = Math.hypot(backX, backZ) || 1;
    const bx = backX / bLen, bz = backZ / bLen;
    const behind = (dist) => {
      const lx = spawn.x + bx * dist, lz = spawn.z + bz * dist;
      return { x: o.x + lx, z: o.z + lz, ground: heightAt(lx, lz) };
    };
    const farB = behind(8 + maxR * 0.14);
    const nearB = behind(3.2);
    if (rainforest) {
      farB.x = o.x + 2; farB.z = o.z - 18;
      nearB.x = eye.x + .6; nearB.z = eye.z + 2;
    }
    const p1 = new THREE.Vector3(
      farB.x,
      rainforest ? 51 : Math.max(eye.y + 11, farB.ground + 12, orbitH * 0.42),
      farB.z
    );
    const p2 = new THREE.Vector3(
      nearB.x,
      wide ? eye.y + 7 : Math.max(eye.y + 1.15, nearB.ground + 2.2),
      nearB.z
    );
    const diveCurve = new THREE.CatmullRomCurve3(
      [orbitEnd.clone(), p1, p2, eye.clone()],
      false, 'centripetal', 0.5
    );
    // 视线目标：环绕看岛心 → 接近时看向出生点前方 → 精确第一人称朝向
    const approachLook = new THREE.Vector3(
      eye.x + fwd.x * 10,
      ground + 2.3,
      eye.z + fwd.z * 10
    );
    const lookCurve = new THREE.CatmullRomCurve3(
      [orbitCenter.clone(), orbitCenter.clone().lerp(approachLook, 0.55), approachLook, finalLook.clone()],
      false, 'centripetal', 0.5
    );

    cfg = {
      islandId,
      origin: o,
      heightAt,
      eye: eye.clone(),
      fwd: fwd.clone(),
      finalLook: finalLook.clone(),
      orbitCenter: orbitCenter.clone(),
      orbitR,
      orbitH,
      phi0,
      orbitPosAt,
      orbitEnd,
      diveCurve,
      lookCurve,
      view: VIEWS[id],
      duration: ESTABLISH + ORBIT_DURATION + DIVE_DURATION,
    };
    time = 0;
    aerialBlend = 0;
    active = false;
    done = false;
    skipped = false;
  }

  /** 计算某一时刻（秒）的镜头位姿并写入相机 */
  function applyAt(t, camera) {
    if (!cfg || !camera) return;
    const tt = clamp(t, 0, cfg.duration) - ESTABLISH;
    camera.up.set(0, 1, 0);
    let fov;
    if (tt < 0 && cfg.view) {
      const portrait = camera.aspect < 0.85 && PORTRAIT_VIEWS[islandId];
      const [from, to, aim, lens] = portrait || cfg.view;
      _pos.fromArray(from).lerp(_look.fromArray(to), 1 + tt / ESTABLISH);
      _look.fromArray(aim);
      for (const v of [_pos, _look]) { v.x += cfg.origin.x; v.z += cfg.origin.z; }
      fov = lens + clamp(1 - camera.aspect, 0, .65) * 38;
    } else if (tt <= ORBIT_DURATION) {
      // —— 全景俯视环绕一周 ——
      const raw = tt / ORBIT_DURATION;
      // 起步先略微停留，末段缓出，让整圈环绕更从容
      const k = raw * raw * (3 - 2 * raw);
      const theta = (k * 0.94 + raw * 0.06) * Math.PI * 2;
      cfg.orbitPosAt(theta, _pos);
      // 视线轻扫：中心点 + 微小俯仰漂移
      _look.copy(cfg.orbitCenter);
      _look.y += Math.sin(raw * Math.PI * 2) * 1.6;
      fov = 50 + Math.sin(raw * Math.PI) * 2.5;
    } else {
      // —— 缓慢切入出生点 ——
      const raw = clamp((tt - ORBIT_DURATION) / DIVE_DURATION, 0, 1);
      const k = easeInOutCubic(raw);
      cfg.diveCurve.getPointAt(k, _pos);
      // 贴近地形时保持安全净空，避免穿入山坡
      if (raw < 0.96) {
        const lx = _pos.x - cfg.origin.x, lz = _pos.z - cfg.origin.z;
        const minY = cfg.heightAt(lx, lz) + 1.5;
        if (_pos.y < minY) _pos.y = minY;
      }
      cfg.lookCurve.getPointAt(k, _look);
      // 收尾精确对齐出生视角
      if (raw >= 0.995) {
        _pos.copy(cfg.eye);
        _look.copy(cfg.finalLook);
      }
      fov = 50 + (62 - 50) * k;
    }
    // 地标特写沿用步行光照。环绕后按相对落点的高度恢复雾，兼顾高山出生点和跳过开场。
    aerialBlend = tt < 0 ? 0 : THREE.MathUtils.smoothstep(_pos.y - cfg.eye.y, 2, 44);
    camera.position.copy(_pos);
    camera.lookAt(_look);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function poseInitial(camera) {
    if (!cfg) return;
    applyAt(0, camera);
  }

  function begin() {
    if (!cfg || done) return;
    active = true;
    time = 0;
  }

  function skip() {
    if (!active || done) return;
    skipped = true;
  }

  function update(dt, camera) {
    if (done || !cfg) return true;
    if (skipped) {
      done = true;
      active = false;
      applyAt(cfg.duration, camera);
      return true;
    }
    if (!active) return false;
    time = Math.min(cfg.duration, time + dt);
    applyAt(time, camera);
    if (time >= cfg.duration) {
      done = true;
      active = false;
      return true;
    }
    return false;
  }

  return {
    prepare,
    poseInitial,
    begin,
    skip,
    update,
    get active() { return active; },
    get done() { return done; },
    get islandId() { return islandId; },
    get aerialBlend() { return aerialBlend; },
    get duration() { return cfg ? cfg.duration : ESTABLISH + ORBIT_DURATION + DIVE_DURATION; },
    get progress() { return cfg ? time / cfg.duration : 0; },
    /** 调试：直接跳到某一进度（0..1） */
    seek(u, camera) { if (cfg) applyAt(clamp(u, 0, 1) * cfg.duration, camera); },
    /** 调试：跳到某一秒 */
    seekSeconds(s, camera) { if (cfg) applyAt(s, camera); },
  };
}
