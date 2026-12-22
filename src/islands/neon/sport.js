import * as THREE from 'three';
import { createMaglevWorld } from './extreme.js';
import { clamp, up, createExtremeRideBase } from '../../extreme/rideBase.js';

import { maglevCurve } from './circuit.js';
export { maglevCurve };
export const MAGLEV_SCALE = 1;

export function maglevPoint(curve, u, lane, out = new THREE.Vector3(), side = new THREE.Vector3()) {
  curve.getPointAt(u, out);
  curve.getTangentAt(u, side).cross(up).normalize();
  return out.addScaledVector(side, lane * MAGLEV_SCALE);
}

export function createMaglevRide(worldData) {
  const sim = createMaglevWorld();
  const track = worldData?.sport?.maglev;
  const loop = track?.curve ?? maglevCurve();
  const side = new THREE.Vector3();
  const ride = createExtremeRideBase('neon', sim, { scrape: 0, heatWarnT: 0 }, (run, state, eye, target, dt, t, steer) => {
    state.heatWarnT = Math.max(0, state.heatWarnT - dt * 1.6);
    if (run.events.some(e => e.type === 'overheat')) state.heatWarnT = 1;
    state.scrape = Math.abs(run.lane) > sim.LANE_HALF - 0.22 ? 1 : 0;
    const u = run.s / sim.LENGTH;
    maglevPoint(loop, u, run.lane, eye, side);
    eye.y += 1.52 + (run.s ? Math.sin(t * 18) * 0.012 * (run.speed / 50) : 0);
    maglevPoint(loop, (u + 20 / sim.LENGTH) % 1, run.lane * 0.45, target, side);
    target.y += 0.52;
    state.steerSmooth += (steer - state.steerSmooth) * (1 - Math.exp(-dt * 8));
    const lean = -.12 * state.steerSmooth - run.laneVel * .018
      + sim.curveAt(run.s) * .15 * (run.speed / 55) ** 2;
    state.bank += (lean - state.bank) * (1 - Math.exp(-dt * 6));
    state.speedNorm = clamp((run.speed - 18) / 44, 0, 1);
    return 66 + state.speedNorm * 18 + (run.boosting && !run.overheating ? 6 : 0);
  });
  if (!track?.express) return ride;
  return {
    ...ride,
    start(cb) { track.express.visible = false; ride.start(cb); },
    stop() { ride.stop(); track.express.visible = true; },
  };
}
