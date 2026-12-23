import * as T from 'three';
import { bakeStatic, canvasTex, M } from '../../shared/island-kit/kit.js';
import { loft, inlay } from '../../shared/island-kit/loft.js';
import { applySurface } from '../../shared/core/realMaterials.js';

// 侧窗共用一张内饰纹理，保留车厢内的顶灯、座椅和窗边反光。
function sideGlass() {
  const map = canvasTex('express-saloon', 256, 192, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of [
      [0, '#203461'],
      [0.18, '#63879f'],
      [0.42, '#94cbd1'],
      [0.79, '#3a6e8b'],
      [1, '#0c183a'],
    ]) {
      sky.addColorStop(t, c);
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d8fffe';
    ctx.fillRect(0, 24, w, 6);
    for (const x of [26, 141]) {
      ctx.fillStyle = '#16324e';
      ctx.fillRect(x, 119, 83, 70);
      ctx.fillRect(x + 11, 103, 61, 27);
      ctx.fillStyle = '#648aa6';
      ctx.fillRect(x + 14, 105, 54, 5);
    }
    ctx.fillStyle = 'rgba(205, 242, 255, .22)';
    for (const x of [56, 119]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 42, 0);
      ctx.lineTo(x - 45, h);
      ctx.lineTo(x - 87, h);
      ctx.fill();
    }
    ctx.strokeStyle = '#122d46';
    ctx.lineWidth = 15;
    ctx.strokeRect(0, 0, w, h);
  });
  return M('#cde5ee', {
    map,
    emissiveMap: map,
    emissive: '#92ddff',
    emissiveIntensity: 0.65,
    metalness: 0.24,
    roughness: 0.185,
  });
}

// 三节车厢分别绕自己的轨道采样点转弯，尾车反向建模，保留车厢根节点给行驶动画。
export function expressCar(i, shell, frame, lights) {
  const car = new T.Group(),
    panels = new T.Group();
  car.add(panels);
  if (i === 2) panels.rotation.y = Math.PI;
  const cab = i !== 1,
    last = cab ? 1.48 : 4.08;
  const glazing = M('#123153', { metalness: 0.35, roughness: 0.105, envMapIntensity: 2.1 });
  const window = sideGlass();
  const ceramic = M('#ecf4fc', { roughness: 0.235, metalness: 0.32 });
  const put = (geo, mat, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(geo, mat);
    o.position.set(x, y, z);
    panels.add(o);
    return o;
  };
  const block = (m, x, y, z, w, h, d) => put(new T.BoxGeometry(w, h, d), m, x, y, z);
  const waist = [
    [-4.38, 1.51, 1.23, 0.68],
    [-4.15, 1.51, 1.356, 0.781],
    [last, 1.51, 1.356, 0.781],
  ];
  waist.push(
    ...(cab
      ? [
          [2.21, 1.48, 1.34, 0.705],
          [3.17, 1.359, 1.22, 0.535],
          [4.11, 1.26, 0.941, 0.368],
          [4.61, 1.228, 0.64, 0.241],
          [4.87, 1.24, 0.271, 0.095],
          [4.915, 1.241, 0.078, 0.04],
        ]
      : [[4.38, 1.51, 1.23, 0.68]]),
  );
  put(loft(waist, 0.45, 36), ceramic);
  const paint = M('#215798', {metalness:.53,roughness:.29});
  const seam = M('#46556c', {metalness:.62,roughness:.26});
  for (const s of [-1, 1]) {
    put(inlay(waist, .45, [[-4.29,-.335,-.105],[-3.45,-.321,-.068],
      [-1.53,-.243,.142],[last,-.19,.109],...(cab ? [[2.47,-.22,.044],[3.5,-.194,-.164]] : [])],s),paint);
    for (const z of [-2.91,1.101]) {
      put(inlay(waist,.45,[[z,-.968,-.41],[z+.031,-.968,-.41]],s,.026),seam);
      for (let j=0;j<6;j++) block(seam,s*1.346,.994,z-.45+j*.09,.051,.135,.039).rotation.x=.32;
    }
    if (!cab) continue;
    put(inlay(waist,.45,[[2.36,.142,.181],[3.17,-.035,.271],[4.11,-.181,.261],[4.76,.03,.094]],s,.014),frame);
    put(inlay(waist,.45,[[3.17,.038,.142],[4.11,-.054,.093],[4.61,.059,.109]],s,.023), lights);
  }
  put(
    loft(
      waist.map(([z, y, w, h]) => [z, y - 0.56 * h, w * 1.009, h * 0.165]),
      0.4,
    ),
    frame,
  );
  put(
    loft(
      waist.map(([z, y, w, h]) => [z, y - 0.444 * h, w * 1.02, h * 0.038]),
      0.4,
    ),
    lights,
  );
  const cabin = [
    [-4.362, 2, 1.28, 0.559],
    [-4.09, 2.06, 1.393, 0.581],
    [last, 2.06, 1.393, 0.581],
  ];
  cabin.push(
    ...(cab
      ? [
          [2.11, 2.018, 1.337, 0.536],
          [2.76, 1.894, 1.229, 0.412],
          [3.53, 1.723, 0.894, 0.175],
          [4.13, 1.566, 0.412, 0.06],
        ]
      : [[4.36, 2, 1.28, 0.559]]),
  );
  put(loft(cabin, 0.43, 40), glazing);
  if (cab) {
    const trim = M('#94b5c7',{metalness:.65,roughness:.24});
    for (const s of [-1,1]) {
      put(inlay(cabin,.43,[[1.29,-.79,.72],[1.46,-.719,.738],[2.11,.56,.71],[2.266,.7,.747]],s), trim);
      put(inlay(cabin,.43,[[2.12,.74,.762],[2.76,.756,.838],[3.53,.611,.804],[4.12,.22,.498]],s),seam);
      put(inlay(cabin,.43,[[2.26,-.682,-.673],[2.76,-.711,-.605],[3.53,-.649,-.55]],s),paint);
      const trimLine = new T.CatmullRomCurve3([new T.Vector3(.512*s,2.571,1.917),
        new T.Vector3(.491*s,2.296,2.76),new T.Vector3(.406*s,1.893,3.53),new T.Vector3(.21*s,1.624,4.13)]);
      put(new T.TubeGeometry(trimLine,18,.023,6),seam);
    }
  }
  const roof = [
    [-4.31, 2.537, 1.183, 0.105],
    [-4.06, 2.564, 1.287, 0.143],
    [last, 2.564, 1.287, 0.143],
    ...(cab
      ? [
          [1.96, 2.546, 1.195, 0.097],
          [2.233, 2.499, 0.934, 0.031],
        ]
      : [[4.31, 2.537, 1.183, 0.105]]),
  ];
  put(loft(roof, 0.53), ceramic);
  block(shell, 0, 2.708, -1.4, 1.246, 0.052, 3.62);
  for (const side of [-1,1]) {
    block(seam,side*.61,2.742,-1.401,.024,.029,3.59);
    for (const z of [-3.22,-1.58,-.66,.422])
      block(seam,0,2.743,z,1.23,.024,.024);
    for (let j=0;j<9;j++) block(seam,side*.847,2.691,-2.78+j*.155,.196,.024,.046);
  }
  for (let k = 0; k < 11; k++) block(frame, 0, 2.743, -2.826 + 0.106 * k, 0.907, 0.023, 0.045);
  for (const side of [-1, 1]) {
    const x = side * 1.392;
    for (let j = 0; j < (cab ? 5 : 8); j++) {
      const z = -2.802 + j * 0.864;
      block(window, x, 2.081, z, 0.018, 0.524, 0.752);
      block(frame, x * 1.004, 2.306, z, 0.02, 0.045, 0.768);
      block(frame, x * 1.004, 1.812, z, 0.02, 0.033, 0.768);
    }
    block(frame, x, 1.823, -3.655, 0.049, 1.42, 0.715);
    block(window, x * 1.018, 2.081, -3.655, 0.024, 0.55, 0.548);
    block(ceramic, x * 1.019, 1.828, -3.655, 0.026, 1.411, 0.047);
    for (const k of [-1, 1]) block(lights, x * 1.02, 1.825, -3.655 + k * 0.34, 0.022, 1.31, 0.026);
    for (const z of [-3.11, 1.16]) {
      block(frame, side * 0.92, 0.855, z, 0.434, 0.345, 1.41);
      block(lights, side * 1.14, 0.83, z, 0.031, 0.066, 0.98);
    }
    if (cab) {
      const points = [
        new T.Vector3(side * 1.233, 1.51, 3.08),
        new T.Vector3(side * 1.06, 1.453, 3.73),
        new T.Vector3(side * 0.824, 1.403, 4.286),
        new T.Vector3(side * 0.426, 1.344, 4.767),
      ];
      for (const [r, mat] of [
        [0.089, glazing],
        [0.046, lights],
      ]) {
        put(new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, r, 7), mat, 0, r < 0.06 ? 0.068 : 0, 0);
      }
    }
  }
  if (cab) {
    // 在车鼻上嵌入 V 形识别灯，灯带顺着前罩收拢。
    for (const side of [-1, 1]) {
      const stripe = new T.CatmullRomCurve3([
        new T.Vector3(side * 0.27, 1.512, 4.44),
        new T.Vector3(side * 0.154, 1.477, 4.606),
        new T.Vector3(0, 1.416, 4.735),
      ]);
      put(new T.TubeGeometry(stripe, 6, 0.018, 6), lights);
    }
  }
  if (i !== 2) {
    block(frame, 0, 1.751, -4.66, 1.77, 1.463, 0.64);
    for (let j = 0; j < 4; j++) block(glazing, 0, 1.751, -4.45 - j * 0.119, 1.91, 1.514, 0.069);
  }
  bakeStatic(panels);
  return car;
}

// 纵向每 5 m 一块预制板，包括导磁线圈、检查井、排水接缝和两侧的防滑带。
export function guideway() {
  const map = canvasTex(
    'neon-guideway',
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#475972';
      ctx.fillRect(0, 0, 512, 512);
      function stripe(x, w, col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, 0, w, 512);
      }
      for (const left of [true, false]) {
        const band = (x, w, col) => stripe(left ? x : 512 - x - w, w, col);
        band(20, 55, '#28344b');
        band(37, 4, '#ffc473');
        band(62, 3, '#a3bfd1');
        band(127, 35, '#172738');
        band(134, 19, '#709baf');
        for (let i = 0; i < 28; i++) {
          ctx.fillStyle = '#364655';
          ctx.fillRect(left ? 128 : 351, i * 18, 33, 4);
          ctx.fillStyle = '#607893';
          ctx.fillRect(left ? 22 : 462, i * 18, 28, 6);
        }
      }
      stripe(254, 4, '#263445');
      for (const y of [0, 256]) {
        ctx.fillStyle = '#1f2e44';
        ctx.fillRect(0, y, 512, 3);
        ctx.fillStyle = '#8ba8bf';
        ctx.fillRect(0, y + 3, 512, 2);
        for (const x of [82, 178, 324, 418]) ctx.fillRect(x, y + 12, 11, 5);
      }
      ctx.strokeStyle = '#89bed4';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(209, 270);
      ctx.lineTo(256, 226);
      ctx.lineTo(303, 270);
      ctx.stroke();
    },
    { repeat: [1, 84] },
  );
  return applySurface(new T.MeshStandardMaterial({ map, metalness: 0.48, roughness: 0.437 }), 'metal', {
    repeat: [2, 132],
    strength: 0.58,
  });
}
