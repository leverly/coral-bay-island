import * as T from 'three';
import { makeLabelTexture } from '../../shared/island-kit/index.js';
import { makeRect } from '../../shared/core/collision.js';

export const TAU = Math.PI * 2;
export const light = (color) => new T.MeshBasicMaterial({ color });
export const paint = (color) => new T.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.24 });
export function place(parent, obj, x = 0, y = 0, z = 0) {
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
export const group = (parent, ...pos) => place(parent, new T.Group(), ...pos);
export const mesh = (parent, geometry, mat, ...pos) => place(parent, new T.Mesh(geometry, mat), ...pos);
export const box = (g, mat, x, y, z, w, h, d) => mesh(g, new T.BoxGeometry(w, h, d), mat, x, y, z);
export const drum = (g, mat, y, r, h, base = r, n = 32) =>
  mesh(g, new T.CylinderGeometry(r, base, h, n), mat, 0, y, 0);
export function oval(g, mat, x, y, z, w, h, d) {
  const o = mesh(g, new T.SphereGeometry(1, 14, 10), mat, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
export function rim(g, mat, y, r, tube = 0.035) {
  const o = mesh(g, new T.TorusGeometry(r, tube, 6, 64), mat, 0, y, 0);
  o.rotation.x = Math.PI / 2;
  return o;
}
export function pipe(g, mat, points, r) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return mesh(g, new T.TubeGeometry(path, 24, r, 7), mat);
}
export function panel(g, title, sub, color, width, x, y, z) {
  const map = makeLabelTexture(title, { bg: '#061831', fg: '#fff7e9', sub, w: 768, h: 194, border: color });
  return mesh(g, new T.PlaneGeometry(width, width / 4), new T.MeshBasicMaterial({ map }), x, y, z);
}

// 街区只绕 Y 转动。相机、碰撞与标牌均使用同一组岛内坐标，避免叠加世界偏移。
export function local(g, out, x, y, z) {
  return out.set(x, y, z).applyQuaternion(g.quaternion).add(g.position);
}
export function block(g, x, z, hx, hz) {
  const p = local(g, new T.Vector3(), x, 0, z);
  return makeRect(p.x, p.z, hx, hz, g.rotation.y);
}
export function frameStage(g, frame, y, z, distance, halfWidth, lift = 0) {
  const { eye, target, aspect } = frame;
  const depth = Math.max(distance, halfWidth / (0.59 * aspect));
  local(g, eye, 0, y + lift, z + depth);
  local(g, target, 0, y, z);
}
