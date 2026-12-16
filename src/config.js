import * as THREE from 'three';

export const TAU = Math.PI * 2;

/** 海平面高度 */
export const WATER_Y = 0;

/** 岛屿最大半径（米） */
export const ISLAND_R = 42;

/** 园区主要地面高度 */
export const PARK_Y = 1.05;

/** 太阳方向（白天） */
export const SUN_DIR = new THREE.Vector3(-0.46, 0.6, 0.52).normalize();

/** 太阳方向（黄金时刻：低太阳） */
export const GOLDEN_SUN_DIR = new THREE.Vector3(-0.76, 0.255, 0.48).normalize();

/** 太阳方向（黄昏：更低、偏暖紫） */
export const DUSK_SUN_DIR = new THREE.Vector3(-0.82, 0.13, 0.42).normalize();

export const PALETTE = {
  // 白天（晴空）
  day: {
    skyTop: '#1673d9',
    skyMid: '#4fb4f2',
    horizon: '#c4ebff',
    deep: '#0a5f9e',
    shallow: '#12a9c0',
    lagoon: '#4fe6d2',
    sun: '#fff3d1',
    sunIntensity: 3.0,
    hemiSky: '#cfeeff',
    hemiGround: '#8fae86',
    hemiIntensity: 1.05,
    fog: '#c4e8ff',
  },
  // 黄金时刻（默认：低太阳、暖金天光）
  golden: {
    skyTop: '#244a9c',
    skyMid: '#c96f8c',
    horizon: '#ffb56e',
    deep: '#0d4a7e',
    shallow: '#1fa6b4',
    lagoon: '#6fe4cf',
    sun: '#ffb066',
    sunIntensity: 2.9,
    hemiSky: '#ffd0a8',
    hemiGround: '#6e6484',
    hemiIntensity: 0.78,
    fog: '#f3b489',
  },
  // 黄昏（暮色）
  dusk: {
    skyTop: '#1d2054',
    skyMid: '#8f4a86',
    horizon: '#ff8a5c',
    deep: '#16386a',
    shallow: '#2f6f9a',
    lagoon: '#5fa8bf',
    sun: '#ff8a4d',
    sunIntensity: 2.3,
    hemiSky: '#c99ac8',
    hemiGround: '#4f4a78',
    hemiIntensity: 0.62,
    fog: '#d98774',
  },
};

export const COLORS = {
  sand: '#f6e2b3',
  sandWet: '#dcc38e',
  sandPath: '#ecd7a4',
  path: '#e9d3a2',
  pathEdge: '#c9a06a',
  grass: '#7fd463',
  grassDark: '#4ea94f',
  plaza: '#f2dcae',
  teal: '#2ec4b6',
  coral: '#ff6b5e',
  sun: '#ffd166',
  pink: '#ff7aa2',
  purple: '#9b6bff',
  lemon: '#ffe66d',
  blue: '#3d8bff',
  sky: '#63c7ff',
  orange: '#ff9f43',
  mint: '#6fe6a3',
  white: '#fffaf0',
  cream: '#ffeccc',
  wood: '#a86f45',
  woodDark: '#7a4d2c',
  trunk: '#9a6a44',
  rock: '#9aa0a8',
  rockDark: '#737a86',
  roofRed: '#e6483d',
  roofTeal: '#1ea79f',
  roofPink: '#f0648c',
  roofYellow: '#ffb52e',
  roofPurple: '#7d5cf5',
  roofBlue: '#3e7bfa',
  metalDark: '#3b3f52',
  metalLight: '#e9eef5',
};
