import { CatmullRomCurve3, Vector3 } from 'three';
import { ISLAND_ORIGIN } from '../shared/world/origins.js';
import { LAYOUT } from '../islands/coral/layout.js';
import { heightAt as coral } from '../islands/coral/terrain.js';
import { height as emerald } from '../islands/emerald/terrain.js';
import { height as cloudveil } from '../islands/cloudveil/terrain.js';
import { CASTLE, height as dream } from '../islands/dream/terrain.js';
import { height as neon } from '../islands/neon/terrain.js';

// Only the island origins use the chart scale. Terrain and park sites use the same local metre.
export const SCALE = 24;
export const SEGMENTS = 176;
const profiles = { coral, emerald, cloudveil, dream, neon };
function isle(id, name, rise) {
  const { x, z } = ISLAND_ORIGIN[id];
  const step = id === 'coral' ? 29 : id === 'emerald' ? 36 : id === 'cloudveil' ? 31 : id === 'dream' ? 28 : 18;
  return { id, name, x: x * 28, z: z * 28, rise, step, half: step * SEGMENTS / 2 };
}
export const ISLES = [
  isle('coral', '珊瑚湾', 16), isle('emerald', '翡翠峡谷雨林', 13),
  isle('cloudveil', '云阙古洲', 10), isle('dream', '星梦浮岛', 20), isle('neon', '霓虹环礁', 16),
];

// Signed soundings, shared by the render mesh, reef texture and flight physics. No scene required.
const fields = new Map();
export function heightField(island) {
  if (fields.has(island)) return fields.get(island);
  const { id, half, step, rise } = island;
  const data = new Float32Array((SEGMENTS + 1) ** 2);
  let i = 0;
  for (let z = -half; z <= half; z += step) {
    for (let x = -half; x <= half; x += step) {
      const h = profiles[id](x / SCALE, z / SCALE) * rise;
      // Break up smooth mountain flanks without moving beaches, platforms or the crater floor.
      const ridges = Math.sin(x * .047 + Math.cos(z * .025)) * Math.sin(z * .036 + x * .013)
        + .42 * Math.sin(x * .093 - z * .078);
      data[i++] = h + Math.min(9, Math.max(0, (h - 46) * .046)) * ridges;
    }
  }
  fields.set(island, data);
  return data;
}

export function groundHeight(x, z) {
  for (const island of ISLES) {
    const dx = x - island.x, dz = z - island.z;
    if (Math.abs(dx) >= island.half || Math.abs(dz) >= island.half) continue;
    const u = (dx + island.half) / island.step, v = (dz + island.half) / island.step;
    const col = Math.floor(u), row = Math.floor(v), a = u - col, b = v - row;
    const field = heightField(island), n = SEGMENTS + 1, i = row * n + col;
    // Same diagonal as Three's PlaneGeometry. Bilinear interpolation can miss a ridge.
    return Math.max(0, a + b <= 1
      ? field[i] * (1 - a - b) + field[i + 1] * a + field[i + n] * b
      : field[i + n + 1] * (a + b - 1) + field[i + 1] * (1 - b) + field[i + n] * (1 - a));
  }
  return 0;
}

// Landmark coordinates below are relative to each island, heights are MSL.
const site = ({ x, z }) => ({ x: x * SCALE, z: z * SCALE });
export const WHEEL = { ...site(LAYOUT.wheel), y: 267, r: LAYOUT.wheel.radius * SCALE };
export const BEACON = { ...site(LAYOUT.lighthouse), top: 152 };
export const PAGODA = { x: 0, z: -49 * SCALE, y: 180, top: 486 };
export const KEEP = { ...site(CASTLE), y: CASTLE.y * 20, top: 775, r: CASTLE.r * SCALE, depth: 180, rim: 21 };
export const RING = { radius: 531, y: 103, width: 56 };
export const TOWERS = Array.from({ length: 16 }, (_, i) => {
  const angle = i * Math.PI / 8;
  const r = i % 2 ? 622 : 437;
  return { x: r * Math.cos(angle), z: r * Math.sin(angle), top: 99 + (i * 97) % 226 };
});
let rails;
export function coasterRail() {
  if (!rails) {
    const points = LAYOUT.coaster.points.map(([x, z, h]) => new Vector3(
      x * SCALE, groundHeight(x * SCALE, z * SCALE) + h * 20, z * SCALE));
    rails = new CatmullRomCurve3(points, true).getSpacedPoints(120);
  }
  return rails;
}

// Return the top of solid obstacles, not airspace markers. Passing altitude allows underflight.
export function obstacleHeight(x, z, altitude = Infinity) {
  let h = groundHeight(x, z);
  for (const island of ISLES) {
    const u = x - island.x, v = z - island.z;
    if (Math.abs(u) > island.half || Math.abs(v) > island.half) continue;
    switch (island.id) {
      case 'coral': {
        const dx = u - WHEEL.x, dz = Math.abs(v - WHEEL.z);
        if (dz < 25 && Math.abs(dx) < WHEEL.r + 16) {
          h = Math.max(h, WHEEL.y + Math.sqrt((WHEEL.r + 16) ** 2 - dx * dx));
        }
        if (dz < 61 && Math.abs(dx) < 100) h = Math.max(h, WHEEL.y);
        if (Math.hypot(u - BEACON.x, v - BEACON.z) < 25) h = BEACON.top;
        if (u > 40 && u < 600 && v > -330 && v < 230) {
          const track = coasterRail();
          for (let i = 0; i < track.length; i++) {
            const p = track[i];
            if ((i % 4 === 0 || altitude >= p.y - 18) && (u - p.x) ** 2 + (v - p.z) ** 2 < 19 ** 2) {
              h = Math.max(h, p.y + 10);
            }
          }
        }
        break;
      }
      case 'cloudveil': {
        const d = Math.hypot(u - PAGODA.x, v - PAGODA.z);
        if (d < 94) h = Math.max(h, d < 15 ? PAGODA.top : Math.min(439, 230 + (94 - d) * 5));
        break;
      }
      case 'dream': {
        const d = Math.hypot(u - KEEP.x, v - KEEP.z);
        // The lower frustum in skyKeep widens from 9% to the full radius at the stone rim.
        const fraction = Math.max(0, (d / KEEP.r - .09) / .91);
        if (d < KEEP.r && altitude >= KEEP.y - KEEP.depth + (KEEP.depth - KEEP.rim) * fraction) {
          h = Math.max(h, d < 49 ? KEEP.top : d < 126 ? KEEP.y + 172 : KEEP.y);
        }
        break;
      }
      case 'neon': {
        const r = Math.hypot(u, v);
        if (Math.abs(r - RING.radius) < RING.width / 2 + 5) {
          const foot = Math.sin(Math.atan2(v, u) * 16);
          if (altitude >= RING.y - 15 || Math.abs(foot) < .34) h = RING.y + 12;
        }
        for (const p of TOWERS) {
          if (Math.abs(u - p.x) < 33 && Math.abs(v - p.z) < 33) h = Math.max(h, p.top);
        }
        break;
      }
    }
    break;
  }
  return h;
}
