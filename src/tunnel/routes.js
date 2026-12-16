/* ================================================================== */
/*  海底隧道与跨岛旅行：纯逻辑（可 Node 测试）                           */
/*  - 五岛在「星图」上的环形航线：任意两岛可直达（直达缆车）            */
/*  - 每段隧道用抛物线路径 + 门框编号；舱内体验由 TunnelRide 驱动       */
/* ================================================================== */

export const TUNNEL_STOPS = ['coral', 'neon', 'dream', 'cloudveil', 'emerald'];

export function tunnelKey(a, b) {
  return [a, b].sort().join('::');
}

/** 五岛间直达航线表（每段带主题色调） */
export function buildTunnelRoutes() {
  const routes = {};
  const palette = {
    coral: '#ff8a5b', emerald: '#3fd08a', cloudveil: '#f0c46a', dream: '#c58cff', neon: '#36d8f0',
  };
  for (let i = 0; i < TUNNEL_STOPS.length; i++) {
    for (let j = i + 1; j < TUNNEL_STOPS.length; j++) {
      const a = TUNNEL_STOPS[i], b = TUNNEL_STOPS[j];
      routes[tunnelKey(a, b)] = {
        from: a, to: b, a, b,
        colorA: palette[a], colorB: palette[b],
        distanceM: 620 + (j - i) * 90,
        depthM: 22 + (j - i) * 4,
      };
    }
  }
  return routes;
}

export const TUNNEL_ROUTES = buildTunnelRoutes();

export function getTunnelRoute(a, b) {
  if (!a || !b || a === b) return null;
  return TUNNEL_ROUTES[tunnelKey(a, b)] || null;
}

/** 隧道行进进度：返回 0..1 的位置与当前深度（用于场景动画） */
export function tunnelPose(progress, depthM = 24) {
  const k = Math.min(1, Math.max(0, progress));
  const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  // 纵向拱形：起点/终点在 0，中间潜到 -depthM
  const y = k <= 0 || k >= 1 ? 0 : -Math.sin(ease * Math.PI) * depthM;
  return { x: 0, y, z: ease, ease, depth: -y };
}
