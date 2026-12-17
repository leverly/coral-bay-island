import * as THREE from 'three';
import { canvasTex } from '../../shared/island-kit/kit.js';

// 幕景与雕皮只绘制一次。四片关节皮影和两根签杆共用一盏灯的中心投影，
// 不需要每帧重绘 Canvas、第二台相机或额外的阴影贴图。
const ink = '#271519', cinnabar = '#a43021', amber = '#f0a948', jade = '#255354';
function polygon(c, color, ...coords) {
  c.fillStyle = color;
  c.beginPath(); c.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  c.closePath(); c.fill();
}
function dot(c, color, x, y, r) {
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
}

function silkScreen(c, w, h) {
  const light = c.createRadialGradient(512, 260, 40, 512, 260, 565);
  light.addColorStop(0, '#fff6cb'); light.addColorStop(.7, '#f5c47b'); light.addColorStop(1, '#9f4d29');
  c.fillStyle = light; c.fillRect(0, 0, w, h);
  dot(c, '#fff7ce', 711, 123, 72);
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ['#9e614229', '#7734253d', '#4318244d'][j];
    c.beginPath(); c.moveTo(0, h);
    for (let i = 0; i <= w; i += 4) {
      const y = 336 + j * 43 + (45 * Math.sin(i * .022 + j) + 8 * Math.sin(i * .073) - 112) * Math.abs(i / 512 - 1);
      c.lineTo(i, y);
    }
    c.lineTo(w, h); c.fill();
  }
  c.fillStyle = '#fde1a667';
  for (let i = 0; i < 87; i++) c.fillRect(i * 83 % w, 412 + i * 33 % 91, 8 + i * 21 % 66, 2);
  for (let i = 0; i < 4; i++) {
    const x = 235 + i * 44, y = 142 - Math.sin(i * 1.15) * 30;
    polygon(c, '#52212a99', x - 18,y - 9, x - 5,y - 7, x,y, x + 7,y - 10, x + 19,y - 10, x,y + 5);
  }
  c.fillStyle = '#7d371310';
  for (let i = 0; i < w; i += 4) c.fillRect(i, 0, 1, h);
  for (let i = 0; i < h; i += 3) c.fillRect(0, i, w, 1);
  c.strokeStyle = '#692d2080'; c.lineWidth = 3;
  c.strokeRect(13, 11, w - 26, h - 22);
}

function dancer(c) {
  // 旦角侧脸、凤冠珠花、长绦和鱼鳞纹裙。腰轴在 (128, 253)。
  polygon(c, ink, 103,95, 159,88, 172,108, 172,119, 187,129, 175,133, 173,151, 153,154, 148,172, 116,170, 120,147, 99,131);
  polygon(c, amber, 119,98, 161,104, 168,122, 180,128, 170,131, 168,144, 144,148, 124,135);
  polygon(c, ink, 138,118, 164,119, 152,125, 145,123);
  polygon(c, cinnabar, 153,138, 172,135, 166,141);
  polygon(c, ink, 123,111, 103,129, 92,185, 52,226, 15,216, 51,208, 69,174, 71,113, 55,94, 112,66);
  polygon(c, cinnabar, 74,113, 87,115, 79,173, 53,210, 32,214, 58,193, 72,161);
  polygon(c, ink, 87,99, 57,38, 107,63, 130,12, 151,56, 193,34, 167,102);
  for (const [x, y, r] of [[80,74,23],[118,62,29],[151,79,24],[119,91,19]]) {
    dot(c, ink, x,y,r); dot(c, cinnabar, x,y,r - 4); dot(c, amber, x,y,5);
    for (let i = 0; i < 8; i++) dot(c, amber, x + .61 * r * Math.sin(i * Math.PI / 4), y + .61 * r * Math.cos(i * Math.PI / 4), 2.8);
  }
  for (let i = 0; i < 6; i++) dot(c, amber, 106,118 + i * 7,4);
  polygon(c, ink, 119,153, 153,158, 174,192, 154,240, 202,301, 119,317, 37,294, 96,238, 81,187);
  polygon(c, jade, 117,163, 148,166, 165,196, 145,232, 105,231, 92,190);
  polygon(c, cinnabar, 101,249, 150,249, 188,295, 117,309, 55,291);
  polygon(c, amber, 92,231, 159,235, 157,246, 94,242);
  for (let i = 0; i < 7; i++) {
    const x = 77 + i * 15, y = 289 - Math.abs(3 - i) * 3;
    polygon(c, amber, x,y - 11, x + 5,y, x,y + 10, x - 5,y);
  }
}

function fan(c) {
  // 肩轴在 (32, 128)，扇骨在手腕交汇。
  polygon(c, ink, 16,103, 62,92, 141,114, 182,107, 179,123, 139,137, 133,195, 48,159, 16,147);
  polygon(c, cinnabar, 28,110, 62,103, 129,120, 117,175, 34,143);
  polygon(c, amber, 111,115, 124,119, 110,171, 99,166);
  dot(c, ink, 32,128,19); dot(c, amber, 32,128,8);
  for (let i = 0; i < 10; i++) {
    const a = -1.78 + i * .21;
    polygon(c, i % 2 ? cinnabar : ink, 172,117, 172 + 107 * Math.cos(a),117 + 107 * Math.sin(a),
      172 + 107 * Math.cos(a + .21),117 + 107 * Math.sin(a + .21));
    dot(c, amber, 172 + 91 * Math.cos(a + .1),117 + 91 * Math.sin(a + .1), 3);
  }
}

function boot(c) {
  polygon(c, ink, 19,4, 56,7, 55,104, 93,109, 96,126, 25,126, 12,70);
  polygon(c, jade, 23,17, 49,17, 46,86, 28,86);
  polygon(c, amber, 28,91, 49,91, 49,98, 29,98);
}

function cutout(parent, map, width, height, pivotX, pivotY, depth) {
  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(width * (.5 - pivotX), height * (pivotY - .5), 0);
  const material = new THREE.MeshBasicMaterial({ map, alphaTest: .46, side: THREE.DoubleSide, toneMapped: false });
  const item = new THREE.Mesh(geo, material);
  item.position.z = depth;
  parent.add(item);
  return item;
}

export function makePuppetStage(venue) {
  const screenZ = .66, lampZ = -.74, lampY = 1.48, puppetZ = .36;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.63, 1.77), new THREE.MeshBasicMaterial({
    map: canvasTex('cv-silk-screen', 1024, 512, silkScreen), side: THREE.DoubleSide, toneMapped: false,
  }));
  screen.position.set(0, lampY, screenZ);
  venue.add(screen);

  const actor = new THREE.Group();
  const body = cutout(actor, canvasTex('cv-shadow-dancer', 256, 320, dancer), .76, .95, .5, 253 / 320, .006);
  const arm = cutout(body, canvasTex('cv-shadow-fan', 320, 224, fan), .72, .504, .1, 128 / 224, .004);
  arm.position.y = .194;
  const shoe = canvasTex('cv-shadow-boot', 100, 128, boot);
  const legs = [-1, 1].map((s, i) => {
    const leg = cutout(actor, shoe, .252, .365, .38, .065, i * .002);
    leg.position.x = s * .047;
    return leg;
  });
  const rodGeo = new THREE.PlaneGeometry(.009, 1).translate(0, -.5, 0);
  const rodMat = new THREE.MeshBasicMaterial({ color: ink, side: THREE.DoubleSide });
  const hipRod = new THREE.Mesh(rodGeo, rodMat), handRod = hipRod.clone();
  actor.add(hipRod, handRod);
  hipRod.position.z = -.003; handRod.position.z = -.003;
  const shadow = new THREE.Group();
  shadow.name = 'cloudveil-projection';
  const joints = [];
  function projectParts(source, projection) {
    for (const piece of source.children) {
      const shade = piece.clone(false);
      shade.material = piece.material.clone();
      shade.material.color.multiplyScalar(.53);
      projection.add(shade);
      joints.push({ piece, shade });
      projectParts(piece, shade);
    }
  }
  projectParts(actor, shadow);
  venue.add(actor, shadow);
  const gain = (screenZ - lampZ) / (puppetZ - lampZ);
  return (x, stride, turn, bow, t) => {
    const y = 1.155 + .052 * Math.abs(stride) - .042 * bow;
    const facing = (turn < .5 ? 1 : -1) * Math.max(.14, Math.abs(1 - 2 * turn));
    actor.position.set(x / gain, lampY + (y - lampY) / gain, puppetZ);
    actor.scale.set(facing / gain, 1 / gain, 1);
    body.rotation.z = -.08 * stride - .83 * bow;
    arm.rotation.z = .17 + .54 * stride + .1 * Math.sin(t * 4) + .76 * bow;
    legs[0].rotation.z = .52 * stride;
    legs[1].rotation.z = -.52 * stride;
    hipRod.scale.y = y - .64;
    const a = arm.rotation.z + body.rotation.z;
    handRod.position.x = .315 * Math.cos(a) - .194 * Math.sin(body.rotation.z);
    handRod.position.y = .315 * Math.sin(a) + .194 * Math.cos(body.rotation.z);
    handRod.scale.y = hipRod.scale.y + handRod.position.y;
    shadow.position.set(actor.position.x * gain, lampY + (actor.position.y - lampY) * gain, screenZ + .008);
    shadow.scale.set(actor.scale.x * gain, actor.scale.y * gain, 1);
    for (const { piece, shade } of joints) {
      shade.position.copy(piece.position);
      shade.quaternion.copy(piece.quaternion);
      shade.scale.copy(piece.scale);
    }
  };
}
