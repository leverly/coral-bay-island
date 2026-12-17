import * as THREE from 'three';
import { createHighlineWorld } from './extreme.js';
import { clamp, up, createExtremeRideBase } from '../../extreme/rideBase.js';

export function highlinePoint(track, u, out = new THREE.Vector3()) {
  out.lerpVectors(track.startPos, track.endPos, u);
  out.y -= Math.sin(u * Math.PI) * 1.1;
  return out;
}

export function createHighlineRide(worldData) {
  const sim = createHighlineWorld();
  const track = worldData?.sport?.highline ?? {
    startPos: new THREE.Vector3(-8.2, 26, -1.6), endPos: new THREE.Vector3(7.4, 27.6, -3.4),
  };
  const forward = track.endPos.clone().sub(track.startPos);
  const side = new THREE.Vector3().crossVectors(forward, up).normalize();
  const ahead = Math.min(0.4, 5 / forward.length());
  return createExtremeRideBase('cloudveil', sim, { fallT: 0 }, (run, state, eye, target, dt, t) => {
    const u = clamp(run.s / sim.LENGTH, 0, 1);
    highlinePoint(track, u, eye).addScaledVector(side, run.tilt * 1.6);
    eye.y += 1.58;
    // 向前俯看脚下扁带；接近终点仍保持向东，不在端点翻转。
    const next = Math.min(1, u + ahead);
    highlinePoint(track, next, target).addScaledVector(forward, u + ahead - next);
    target.y += 0.25;
    if (run.events.some(e => e.type === 'fall')) state.fallT = 1;
    state.bank = -run.tilt * 1.25 + (run.s ? Math.sin(t * 2.8) * 0.004 : 0);
    return 64 + Math.abs(run.tilt) * 8;
  }, { steerSign: -1 }); // 模拟 steer 是反向恢复力矩，而按键是身体倾斜方向。
}
