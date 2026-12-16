/* ================================================================== */
/*  轻量 2D 碰撞系统（零依赖，可在 Node 测试）                           */
/*  - 碰撞体：圆形 {t:'c', x, z, r}（或数组 [x,z,r]）                    */
/*            旋转矩形 {t:'r', x, z, hx, hz, rot}（rot 同 THREE rotation.y）*/
/*  - 提供：圆与碰撞体解除穿透、带滑动的步进移动                          */
/* ================================================================== */

export function makeCircle(x, z, r) { return { t: 'c', x, z, r }; }
export function makeRect(x, z, hx, hz, rot = 0) { return { t: 'r', x, z, hx, hz, rot }; }

/** 把可能的外部格式（[x,z,r] / {t,...}）规范成内部格式 */
export function normalizeCollider(o) {
  if (!o) return null;
  if (Array.isArray(o)) {
    if (o.length < 3) return null;
    return { t: 'c', x: +o[0], z: +o[1], r: +o[2] };
  }
  if (o.t === 'c') return o;
  if (o.t === 'r') return o;
  if (o.type === 'circle') return { t: 'c', x: o.x, z: o.z, r: o.r };
  if (o.type === 'rect') return { t: 'r', x: o.x, z: o.z, hx: o.hx, hz: o.hz, rot: o.rot || 0 };
  return null;
}

/**
 * 计算圆 (x,z,r) 与单个碰撞体的穿透量。
 * 返回 null 表示不重叠；否则返回 {nx, nz, depth}：把圆心沿 (nx,nz) 推出 depth 即可分离。
 */
export function penetrateCircle(x, z, r, o) {
  if (o.t === 'c') {
    const dx = x - o.x, dz = z - o.z;
    const rr = r + o.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr) return null;
    const d = Math.sqrt(d2);
    if (d < 1e-6) return { nx: 1, nz: 0, depth: rr };
    return { nx: dx / d, nz: dz / d, depth: rr - d };
  }
  // 旋转矩形：先把圆心转到矩形局部坐标
  const c = Math.cos(o.rot), s = Math.sin(o.rot);
  const dx = x - o.x, dz = z - o.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const qx = Math.max(-o.hx, Math.min(o.hx, lx));
  const qz = Math.max(-o.hz, Math.min(o.hz, lz));
  let ddx = lx - qx, ddz = lz - qz;
  const d2 = ddx * ddx + ddz * ddz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-10) {
    // 圆心在矩形外：沿最近点方向推出
    const d = Math.sqrt(d2);
    const nlx = ddx / d, nlz = ddz / d;
    const depth = r - d;
    // 局部法线转回世界
    return { nx: nlx * c + nlz * s, nz: -nlx * s + nlz * c, depth };
  }
  // 圆心在矩形内部：选择穿透最浅的一边
  const px = o.hx - Math.abs(lx);
  const pz = o.hz - Math.abs(lz);
  let nlx, nlz;
  if (px < pz) {
    nlx = lx >= 0 ? 1 : -1; nlz = 0;
    return { nx: nlx * c + nlz * s, nz: -nlx * s + nlz * c, depth: px + r };
  }
  nlx = 0; nlz = lz >= 0 ? 1 : -1;
  return { nx: nlx * c + nlz * s, nz: -nlx * s + nlz * c, depth: pz + r };
}

/**
 * 对圆 (x,z,r) 做碰撞解除，返回推出后的新位置。
 * colliders 为未规范化/规范化列表均可；返回 {x,z,hit:boolean}
 */
export function resolveCircle(x, z, r, colliders, iterations = 3) {
  let px = x, pz = z, hit = false;
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < colliders.length; i++) {
      const o = colliders[i];
      const p = penetrateCircle(px, pz, r, o);
      if (p) {
        px += p.nx * (p.depth + 1e-4);
        pz += p.nz * (p.depth + 1e-4);
        hit = true; moved = true;
      }
    }
    if (!moved) break;
  }
  return { x: px, z: pz, hit };
}

/** 点/圆是否与任一碰撞体相交 */
export function collides(x, z, r, colliders) {
  for (let i = 0; i < colliders.length; i++) {
    if (penetrateCircle(x, z, r, colliders[i])) return true;
  }
  return false;
}

/**
 * 带滑动的步进移动：
 * 从 (x0,z0) 朝 (x1,z1) 走，半径 r，碰到碰撞体沿边缘滑行，不穿透。
 * maxStep 控制子步长度，防止高速穿薄墙（默认 r*0.8，至少 0.12）。
 * allowed(x,z) 可选，用于水域/围栏等额外规则；不满足时该子步撤销。
 */
export function moveWithCollision(x0, z0, x1, z1, r, colliders, { maxStep = null, allowed = null, iterations = 3 } = {}) {
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-9) return { x: x0, z: z0, moved: 0, blocked: false, hit: false };
  const stepLen = Math.max(0.08, maxStep ?? Math.max(0.12, r * 0.8));
  const n = Math.max(1, Math.ceil(dist / stepLen));
  const sx = dx / n, sz = dz / n;
  let px = x0, pz = z0, hitAny = false, blockedAny = false;
  for (let s = 0; s < n; s++) {
    let tx = px + sx, tz = pz + sz;
    if (colliders && colliders.length) {
      const res = resolveCircle(tx, tz, r, colliders, iterations);
      tx = res.x; tz = res.z;
      if (res.hit) hitAny = true;
      // 若解除后反而比起点更远或位置异常，回退
      if (!Number.isFinite(tx) || !Number.isFinite(tz)) {
        blockedAny = true; break;
      }
    }
    if (allowed && !allowed(tx, tz)) {
      // 先尝试只走一个轴（贴边滑动）；对应轴分量为 0 时不算有效滑动
      const ax = px + sx, az = pz;
      const bx = px, bz = pz + sz;
      const okA = Math.abs(sx) > 1e-9 && (!colliders || !collides(ax, az, r, colliders)) && allowed(ax, az);
      const okB = Math.abs(sz) > 1e-9 && (!colliders || !collides(bx, bz, r, colliders)) && allowed(bx, bz);
      if (okA && (!okB || Math.abs(sx) >= Math.abs(sz))) { px = ax; }
      else if (okB) { pz = bz; }
      else { blockedAny = true; break; }
    } else {
      px = tx; pz = tz;
    }
  }
  return { x: px, z: pz, moved: Math.hypot(px - x0, pz - z0), blocked: blockedAny, hit: hitAny };
}

/**
 * 在圆 (x,z) 附近找一个可站立的最近点（用于传送后脱困）。
 * 从中心向外环采样，返回 null 表示没找到。
 */
export function findFreeSpot(x, z, r, colliders, allowed = null, maxRadius = 12, step = 0.45) {
  const ok = (px, pz) => (!colliders || !collides(px, pz, r, colliders)) && (!allowed || allowed(px, pz));
  if (ok(x, z)) return { x, z };
  for (let rad = step; rad <= maxRadius; rad += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * rad) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      if (ok(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
