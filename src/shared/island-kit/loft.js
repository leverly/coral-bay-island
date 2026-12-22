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
