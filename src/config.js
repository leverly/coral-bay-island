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

/** 太阳方向（黄昏模式） */
export const DUSK_SUN_DIR = new THREE.Vector3(-0.72, 0.24, 0.42).normalize();

export const PALETTE = {
  // 白天
  day: {
    skyTop: '#1673d9',
    skyMid: '#4fb4f2',
    horizon: '#c4ebff',
    deep: '#0a6aa6',
    shallow: '#16c6c2',
    lagoon: '#5df0d8',
    sun: '#fff3d1',
    sunIntensity: 3.1,
    hemiSky: '#cfeeff',
    hemiGround: '#8fae86',
    hemiIntensity: 1.05,
    fog: '#c4e8ff',
  },
  // 黄昏
  dusk: {
    skyTop: '#2f3a8f',
    skyMid: '#b65d92',
    horizon: '#ffc27a',
    deep: '#244a8a',
    shallow: '#4a86b8',
    lagoon: '#8fd0d8',
    sun: '#ffb066',
    sunIntensity: 2.6,
    hemiSky: '#ffc3a8',
    hemiGround: '#6b6a8f',
    hemiIntensity: 0.72,
    fog: '#f7b98e',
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
