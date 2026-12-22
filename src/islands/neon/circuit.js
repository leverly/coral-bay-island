import { CatmullRomCurve3, Vector3 } from 'three';

export const LAP_METRES = 420;

// Closed tidal viaduct. Keep 1 world unit = 1 metre for distance, width
// and speed. The outer lobes come back to the coast in two reverse bends.
export function maglevCurve() {
  const points = Array.from({ length: 96 }, (_, i) => {
    const a = (i * Math.PI) / 48;
    const r = 65 - 5.6 * Math.cos(3 * a) + 2.6 * Math.sin(5 * a);
    return new Vector3(
      r * Math.cos(a),
      8.1 + 2.5 * Math.sin(2 * a) - 1.8 * Math.cos(3 * a),
      r * Math.sin(a),
    );
  });
  const curve = new CatmullRomCurve3(points, true);
  curve.arcLengthDivisions = 960;
  const scale = LAP_METRES / curve.getLength();
  for (const p of points) p.multiplyScalar(scale);
  curve.updateArcLengths();
  return curve;
}

// Sample once, never ask Three for a tangent inside the physics loop.
// Positive lane points right. A right bend pushes the vehicle to the left.
export function sampleCircuit(curve) {
  const count = LAP_METRES;
  const curvature = [],
    slope = [];
  for (let i = 0; i < count; i++) {
    const a = curve.getTangentAt(((i + count - 3) % count) / count);
    const b = curve.getTangentAt(((i + 3) % count) / count);
    curvature.push(Math.atan2(a.z * b.x - a.x * b.z, a.x * b.x + a.z * b.z) / 6);
    slope.push((a.y + b.y) * 0.5);
  }
  function value(data, s) {
    const u = ((s % count) + count) % count,
      i = Math.floor(u);
    return data[i] + (data[(i + 1) % count] - data[i]) * (u - i);
  }
  return { curvature, bend: s => value(curvature, s), grade: s => value(slope, s) };
}
