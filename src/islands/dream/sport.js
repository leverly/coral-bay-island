import * as THREE from 'three';
import { createSkygliderWorld } from './extreme.js';
import { clamp, createExtremeRideBase } from '../../extreme/rideBase.js';

// 以相同缩尺投影里程、横移、升降和目标半径。向 +Z 转弯时，右侧朝圆心。
export const GLIDE_SCALE = 1;
export function glidePoint(s, x = 0, y = 0, out = new THREE.Vector3()) {
  const a = (s * GLIDE_SCALE) / 60 - Math.PI / 2;
  const radius = 60 - x * GLIDE_SCALE;
  return out.set(Math.cos(a) * radius, 34 + Math.sin(a * 2.0 + 0.8) * 5 + y * GLIDE_SCALE, Math.sin(a) * radius);
}

export function createSkygliderRide(worldData) {
  const sim = createSkygliderWorld();
  const rocks = worldData?.sport?.glide?.obstacles ?? [];
  const ride = createExtremeRideBase(
    'dream',
    sim,
    { crashT: 0 },
    (run, state, eye, target, dt, t, steer, lift) => {
      state.crashT = Math.max(0, state.crashT - dt * 1.5);
      for (const e of run.events) {
        if (e.type === 'hit') {
          state.crashT = 1;
          // 被撞碎的障碍不再遮挡视野，重开时恢复。
          if (rocks[e.id]) rocks[e.id].visible = false;
        }
      }
      const x = run.x * sim.LANE_X,
        y = run.y * sim.LANE_Y;
      glidePoint(run.s, x, y, eye);
      glidePoint(run.s + 24, x * 0.6, y * 0.6, target);
      target.y += lift * 0.65;
      state.steerSmooth += (steer - state.steerSmooth) * (1 - Math.exp(-dt * 5));
      state.bank = -state.steerSmooth * 0.32 + Math.sin(t * 26) * 0.018 * state.crashT;
      state.speedNorm = clamp((run.speed - 18) / 18, 0, 1);
      return 68 + state.speedNorm * 16 + (run.boosting ? 7 : 0);
    },
    {
      resetScene() {
        for (const rock of rocks) rock.visible = true;
        if (worldData?.sport?.glide?.course) worldData.sport.glide.course.visible = ride.state.active;
      },
    },
  );
  ride.routePoint = glidePoint;
  return ride;
}
