/* ================================================================== */
/*  星梦浮岛 DREAMWEAVER ISLES —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "dream",
  "name": "星梦浮岛",
  "en": "DREAMWEAVER ISLES",
  "theme": "奇幻想象",
  "tagline": "巨型水晶树、浮空城堡与双月同框的梦之群岛",
  "description": "在这里，岛屿悬在云上，水晶树会唱歌。唤醒晶语森林，乘热气球环绕浮空王城，然后在浮岛之间展开三维翼行。",
  "color": "#9b6bff",
  "accent": "#ff8ad8",
  "deep": "#2a1c55",
  "icon": "🪁",
  "map": {
    "x": 0.74,
    "y": 0.22
  },
  "highlights": [
    "星穹翼行",
    "浮空王城",
    "晶语森林",
    "幻月湖"
  ],
  "sport": {
    "key": "skyglider",
    "name": "星穹翼行",
    "icon": "🪁",
    "cost": 70,
    "kind": "skyglider"
  },
  "zones": [
    {
      "id": "grove",
      "name": "晶语森林",
      "short": "晶林",
      "icon": "🔮",
      "hint": "会发光的巨型水晶树",
      "projects": [
        {
          "key": "dream_crystal",
          "name": "唤醒水晶树",
          "icon": "🔮",
          "type": "experience",
          "reward": 25,
          "desc": "触碰水晶树，听它回应一段旋律"
        }
      ]
    },
    {
      "id": "castle",
      "name": "浮空王城",
      "short": "王城",
      "icon": "🏰",
      "hint": "悬在云端的童话城堡",
      "projects": [
        {
          "key": "dream_balloon",
          "name": "云顶热气球",
          "icon": "🎈",
          "type": "experience",
          "reward": 25,
          "desc": "乘热气球绕浮空城堡一圈"
        },
        {
          "key": "dream_orrery",
          "name": "星轨观测台",
          "icon": "🪐",
          "type": "experience",
          "reward": 20,
          "desc": "先向右、再向左转动黄铜星仪，让双星在金色刻线上会合",
          "x": -12, "z": 10, "radius": 2.6,
          "controls": "horizontal", "landmark": "西南花径",
          "bg": "#42306f", "fg": "#fff6e2", "ring": "#ffd178"
        }
      ]
    },
    {
      "id": "lake",
      "name": "幻月湖",
      "short": "月湖",
      "icon": "🌙",
      "hint": "倒映双月与星河的湖泊",
      "projects": [
        {
          "key": "dream_moon",
          "name": "幻月倒影",
          "icon": "🌙",
          "type": "experience",
          "reward": 20,
          "desc": "在湖边找到双月同框的瞬间"
        },
        {
          "key": "dream_harp",
          "name": "风弦琴台",
          "icon": "♫",
          "type": "experience",
          "reward": 25,
          "desc": "依次拨响五根发光琴弦，召来掠过云海的浮鲸",
          "x": 0, "z": 14, "radius": 2.6,
          "controls": "act", "landmark": "月湖西侧",
          "bg": "#315877", "fg": "#edffff", "ring": "#8ffaff"
        }
      ]
    },
    {
      "id": "glider",
      "name": "御风台",
      "short": "御风台",
      "icon": "🪁",
      "hint": "浮空岛之间的翼装航线",
      "projects": [
        {
          "key": "skyglider",
          "name": "星穹翼行",
          "icon": "🪁",
          "type": "sport",
          "cost": 70,
          "desc": "360 m 三维翼行：A/D 横滚、W/S 升降、Shift 冲刺穿环"
        }
      ]
    }
  ]
};
