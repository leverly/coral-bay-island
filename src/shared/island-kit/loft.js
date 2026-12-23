import * as T from 'three';

// 由尾至首沿 +Z 放样。截面依次为 z、中心高度、半宽、半高。
// 指数 1 是椭圆，较小的指数把肩部撑开，留下圆角。端盖与外皮分离，避免法线被拉平。
export function loft(sections, exponent = 0.62, sides = 20) {
  const pos = [],
    uv = [],
    index = [];
  const curve = (v) => Math.sign(v) * Math.abs(v) ** exponent;
  for (const [i, [z, y, w, h]] of sections.entries()) {
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      const x = curve(Math.cos(angle)),
        t = curve(Math.sin(angle));
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      pos.push(x * w, y + t * h, z);
      uv.push(z, (x + t * 0.5) * 0.5 + 0.5);
      if (i) index.push(a - sides, b - sides, a, a, b - sides, b);
    }
  }
  for (const end of [0, sections.length - 1]) {
    const start = pos.length / 3;
    for (let j = 0; j < sides; j++) {
      const p = (end * sides + j) * 3;
      pos.push(pos[p], pos[p + 1], pos[p + 2]);
      uv.push(pos[p], pos[p + 1]);
      if (j >= 2) index.push(start, start + j - (end ? 1 : 0), start + j - (end ? 0 : 1));
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// A raised, tapered inlay bonded to the side of a loft. Its coordinates are
// [z, bottom, top] where both heights are fractions of the local half-height.
// Split at every station so a stripe cannot cut through the curved shoulder.
export function inlay(sections, exponent, outline, side, lift = .008) {
  const position = [], uv = [], index = [];
  function at(rows, z) {
    let j = 1;
    while (j < rows.length - 1 && rows[j][0] < z) j++;
    const a = rows[j - 1], b = rows[j], u = (z - a[0]) / (b[0] - a[0]);
    return a.slice(1).map((val, i) => T.MathUtils.lerp(val, b[i + 1], u));
  }
  const start = outline[0][0], end = outline.at(-1)[0];
  const stations = new Set([...sections, ...outline].map(row => row[0]).filter(z => z >= start && z <= end));
  for (const z of [...stations].sort((a,b) => a - b)) {
    const [center, w, h] = at(sections, z);
    const [bottom, top] = at(outline, z);
    for (let j = 0; j <= 4; j++) {
      const v = j / 4, t = T.MathUtils.lerp(bottom, top, v);
      const x = w * Math.max(0, 1 - Math.abs(t) ** (2 / exponent)) ** (exponent / 2);
      const i = position.length / 3;
      position.push(side * (x + lift), center + t * h, z);
      uv.push((z - start) / (end - start), v);
      if (i >= 5 && j > 0) {
        if (side > 0) index.push(i-6,i-5,i, i-6,i,i-1);
        else index.push(i-6,i,i-5, i-6,i-1,i);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
