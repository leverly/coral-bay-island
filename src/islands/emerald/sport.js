import * as THREE from 'three';
import { createZiplineWorld } from './extreme.js';
import { clamp, up, createExtremeRideBase } from '../../extreme/rideBase.js';

// 岛上实景为缩尺索道；判定和镜头都以同一条滑行线为基准。
export const ZIP_LANE_SCALE = 0.35;
export const ZIP_EYE_Y = 1.55;
export function ziplinePoint(curve, u, lane, out = new THREE.Vector3(), tangent = new THREE.Vector3(), side = new THREE.Vector3()) {
  curve.getPointAt(u, out);
  curve.getTangentAt(u, tangent);
  side.crossVectors(tangent, up).normalize();
  out.addScaledVector(side, lane * ZIP_LANE_SCALE);
  out.y += ZIP_EYE_Y;
  return out;
}

export function createZiplineRide(worldData) {
  const sim = createZiplineWorld();
  const track = worldData?.sport?.zipline;
  const curve = track?.curve ?? new THREE.LineCurve3(
    track?.startPos ?? new THREE.Vector3(-8, 28, 14), track?.endPos ?? new THREE.Vector3(2, 23, -6),
  );
  const tangent = new THREE.Vector3(), side = new THREE.Vector3();
  return createExtremeRideBase('emerald', sim, { crashT: 0, aimLane: 0 }, (run, state, eye, target, dt, t, steer) => {
    state.steerSmooth += (steer - state.steerSmooth) * (1 - Math.exp(-dt * 6));
    state.crashT = Math.max(0, state.crashT - dt * 1.4);
    for (const e of run.events) if (e.type === 'finish' && !e.ok) state.crashT = 1;
    state.bank = -state.steerSmooth * 0.24 + Math.sin(t * 24) * 0.014 * state.crashT;
    const u = clamp(run.s / sim.LENGTH, 0, 1);
    ziplinePoint(curve, u, run.lane, eye, tangent, side);
    // 缩尺索道的相邻靶环横跨视野；提前引导视线，过环时缓变到下一侧。
    const next = run.rings.find(r => !r.taken);
    const lead = next ? next.lane * clamp((next.s - run.s) / 8, 0, 1) : 0;
    state.aimLane += (lead - state.aimLane) * (run.s ? 1 - Math.exp(-dt * 7) : 1);
    target.copy(eye).addScaledVector(tangent, 2.5).addScaledVector(side, (state.aimLane - run.lane) * ZIP_LANE_SCALE);
    state.speedNorm = clamp((run.speed - 5) / 28, 0, 1);
    return 68 + state.speedNorm * 14;
  });
}
