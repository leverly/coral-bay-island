import * as THREE from 'three';
import { M } from '../island-kit/kit.js';

/* ================================================================== */
/*  五岛通用服务设施：酒店 + 能量补给亭。设施不参与项目完成度统计。          */
/* ================================================================== */

export const FACILITY_SPOTS = {
  coral: {
    hotel: { x: -8.6, z: -0.6 },
    energy: { x: 5.4, z: 8.85 },
  },
  emerald: {
    hotel: { x: 10.5, z: 9.5 },
    energy: { x: 7.6, z: 11.9 },
  },
  cloudveil: {
    hotel: { x: -7.6, z: 15.5 },
    energy: { x: 2.6, z: 12.2 },
  },
  dream: {
    hotel: { x: 7.6, z: 4.0 },
    energy: { x: 10.6, z: 2.8 },
  },
  neon: {
    hotel: { x: -8.8, z: 8.4 },
    energy: { x: -5.5, z: 5.8 },
  },
};

const STYLES = {
  coral: { wall: '#d5a66f', roof: '#8c513b', trim: '#ffe1a4', accent: '#2c9a8d', glow: '#ffd17c', sign: '#8e4d3b' },
  emerald: { wall: '#806045', roof: '#4c3422', trim: '#f2d18e', accent: '#4d9c68', glow: '#ffd17c', sign: '#2f5d3a' },
  cloudveil: { wall: '#e5e0d5', roof: '#a13f41', trim: '#f6d27d', accent: '#b75a67', glow: '#ffd38e', sign: '#7d2834' },
  dream: { wall: '#8d83b8', roof: '#3a356b', trim: '#f5c8ff', accent: '#8e70ed', glow: '#f4c8ff', sign: '#413787' },
  neon: { wall: '#223858', roof: '#111c37', trim: '#7fe7ff', accent: '#22c8d8', glow: '#8aefff', sign: '#163d72' },
};

function makeLamp(group, style, x, y, z, size = 0.14) {
  const material = new THREE.MeshStandardMaterial({
    color: style.glow, emissive: style.glow, emissiveIntensity: 1.8, roughness: 0.35,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), material);
  bulb.position.set(x, y, z);
  group.add(bulb);
  const light = new THREE.PointLight(style.glow, 0.65, 8, 2);
  light.position.set(x, y + 0.04, z);
  group.add(light);
  return { bulb, light };
}

function buildHotel(style, spot, heightAt) {
  const y = heightAt(spot.x, spot.z);
  const group = new THREE.Group();
  group.name = 'facility-hotel';
  group.position.set(spot.x, y, spot.z);
  const wall = M(style.wall, { roughness: 0.84 });
  const roof = M(style.roof, { roughness: 0.9 });
  const trim = M(style.trim, { roughness: 0.6, metalness: 0.08 });
  const glass = new THREE.MeshStandardMaterial({ color: '#fff2c4', emissive: style.glow, emissiveIntensity: 0.45, roughness: 0.4 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 3.5), trim);
  deck.position.y = 0.13;
  deck.castShadow = deck.receiveShadow = true;
  group.add(deck);
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.75, 2.15, 2.75), wall);
  body.position.y = 1.2;
  body.castShadow = body.receiveShadow = true;
  group.add(body);
  const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.35, 4), roof);
  roofMesh.rotation.y = Math.PI / 4;
  roofMesh.position.y = 3.0;
  roofMesh.castShadow = true;
  group.add(roofMesh);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.25, 0.08), M(style.sign, { roughness: 0.7 }));
  door.position.set(0, 0.83, 1.405);
  group.add(door);
  for (const x of [-1.2, 1.2]) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.58, 0.06), glass);
    window.position.set(x, 1.55, 1.41);
    group.add(window);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.65, 0.08), trim);
    mullion.position.set(x, 1.55, 1.46);
    group.add(mullion);
  }
  for (const x of [-1.85, 1.85]) makeLamp(group, style, x, 2.18, 1.48, 0.13);
  makeLamp(group, style, 0, 3.55, 0.05, 0.1);
  return { group, y, collider: { t: 'r', x: spot.x, z: spot.z, hx: 2.25, hz: 1.85, rot: 0 } };
}

function buildEnergyStation(style, spot, heightAt) {
  const y = heightAt(spot.x, spot.z);
  const group = new THREE.Group();
  group.name = 'facility-energy-station';
  group.position.set(spot.x, y, spot.z);
  const bodyMat = M(style.accent, { roughness: 0.55, metalness: 0.25 });
  const dark = M(style.roof, { roughness: 0.72, metalness: 0.12 });
  const glowMat = new THREE.MeshStandardMaterial({ color: style.glow, emissive: style.glow, emissiveIntensity: 1.35, roughness: 0.28 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.0), dark);
  base.position.y = 0.12;
  base.castShadow = base.receiveShadow = true;
  group.add(base);
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 1.4), bodyMat);
  kiosk.position.y = 0.92;
  kiosk.castShadow = kiosk.receiveShadow = true;
  group.add(kiosk);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.16, 1.9), dark);
  canopy.position.y = 1.78;
  canopy.castShadow = true;
  group.add(canopy);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.54, 0.035), glowMat);
  panel.position.set(0, 1.03, 0.72);
  group.add(panel);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), glowMat);
  orb.position.set(0, 2.12, 0);
  group.add(orb);
  makeLamp(group, style, -1.05, 1.95, 0.1, 0.1);
  makeLamp(group, style, 1.05, 1.95, 0.1, 0.1);
  return { group, y, collider: { t: 'r', x: spot.x, z: spot.z, hx: 1.45, hz: 1.15, rot: 0 } };
}

function serviceMarker(service, heightAt) {
  const markerX = service.type === 'hotel' ? service.x + 2.55 : service.x + 1.9;
  const markerZ = service.type === 'hotel' ? service.z + 2.25 : service.z + 1.75;
  return {
    key: service.type === 'hotel' ? 'hotel' : 'energy-shop',
    facility: service.type,
    x: markerX,
    z: markerZ,
    y: heightAt(markerX, markerZ),
    radius: service.type === 'hotel' ? 2.6 : 2.35,
    height: 2.55,
    signScale: 0.98,
    bg: service.bg,
    fg: service.fg,
    ring: service.ring,
    icon: service.type === 'hotel' ? '🛏️' : '🍙',
    title: service.type === 'hotel' ? '海岛酒店' : '能量补给站',
    sub: service.type === 'hotel' ? '雨林休憩屋 · 仅供观景' : '20 点 · 按 E 补充体力',
  };
}

/**
 * 创建一座岛的服务建筑。parent 可是 scene（珊瑚湾）或岛屿 root（主题岛）。
 */
export function createServiceFacilities({ islandId, parent, heightAt, includeHotel = true, includeEnergy = true } = {}) {
  const id = islandId || 'coral';
  const spots = FACILITY_SPOTS[id] || FACILITY_SPOTS.coral;
  const style = STYLES[id] || STYLES.coral;
  const group = new THREE.Group();
  group.name = `service-facilities-${id}`;
  const colliders = [];
  const services = [];
  const built = [];

  if (includeHotel) {
    const hotel = buildHotel(style, spots.hotel, heightAt);
    group.add(hotel.group); colliders.push(hotel.collider); built.push(hotel);
    services.push(serviceMarker({ type: 'hotel', ...spots.hotel, bg: style.sign, fg: '#fff4dc', ring: style.trim }, heightAt));
  }
  if (includeEnergy) {
    const energy = buildEnergyStation(style, spots.energy, heightAt);
    group.add(energy.group); colliders.push(energy.collider); built.push(energy);
    services.push(serviceMarker({ type: 'energy', ...spots.energy, bg: style.accent, fg: '#f3ffff', ring: style.trim }, heightAt));
  }

  group.traverse((obj) => {
    if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; }
  });
  parent?.add(group);
  return { group, services, colliders, built, spots, style };
}
