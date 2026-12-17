import * as THREE from 'three';
import { createMaglevWorld } from './extreme.js';
import { clamp, up, createExtremeRideBase } from '../../extreme/rideBase.js';

export const MAGLEV_SCALE = 0.34;
export function maglevCurve(radius = 21.5, railY = 7.2) {
  // 南北两端向外绕开中继站和高塔。
  const points = Array.from({ length: 64 }, (_, i) => {
    const a = i / 64 * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * radius, railY, Math.sin(a) * (radius + 1.7));
  });
  return new THREE.CatmullRomCurve3(points, true);
}

export function maglevPoint(curve, u, lane, out = new THREE.Vector3(), side = new THREE.Vector3()) {
  curve.getPointAt(u, out);
  curve.getTangentAt(u, side).cross(up).normalize();
  return out.addScaledVector(side, lane * MAGLEV_SCALE);
}

export function createMaglevRide(worldData) {
  const sim = createMaglevWorld();
  const track = worldData?.sport?.maglev;
  const loop = track?.curve ?? maglevCurve(track?.radius, track?.railY);
  const side = new THREE.Vector3();
  return createExtremeRideBase('neon', sim, { scrape: 0, heatWarnT: 0 }, (run, state, eye, target, dt, t, steer) => {
    state.heatWarnT = Math.max(0, state.heatWarnT - dt * 1.6);
    if (run.events.some(e => e.type === 'overheat')) state.heatWarnT = 1;
    state.scrape = Math.abs(run.lane) > sim.LANE_HALF - 0.22 ? 1 : 0;
    const u = run.s / sim.LENGTH;
    maglevPoint(loop, u, run.lane, eye, side);
    eye.y += 1.52 + (run.s ? Math.sin(t * 18) * 0.012 * (run.speed / 50) : 0);
    maglevPoint(loop, (u + 30 / sim.LENGTH) % 1, run.lane * 0.45, target, side);
    target.y += 0.52;
    state.steerSmooth += (steer - state.steerSmooth) * (1 - Math.exp(-dt * 8));
    const lean = -state.steerSmooth * 0.21 - run.laneVel * 0.025;
    state.bank += (lean - state.bank) * (1 - Math.exp(-dt * 6));
    state.speedNorm = clamp((run.speed - 18) / 44, 0, 1);
    return 66 + state.speedNorm * 18 + (run.boosting && !run.overheating ? 6 : 0);
  });
}
