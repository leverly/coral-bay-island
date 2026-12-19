/* ================================================================== */
/*  翡翠原屿 EMERALD WILDS —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "emerald",
  "name": "翡翠峡谷雨林",
  "en": "EMERALD CANYON RAINFOREST",
  "theme": "自然风光",
  "tagline": "两岸峡壁、热带雨林与奔涌河流交织的原始秘境",
  "description": "一座被热带雨林覆盖的峡谷岛：穿过板根巨树和瀑布湿地，沿河流漂过急弯，再从峡壁上空滑翔穿越云雾。",
  "color": "#2fae6f",
  "accent": "#ffd166",
  "deep": "#123c2c",
  "icon": "🌿",
  "map": {
    "x": 0.19,
    "y": 0.69
  },
  "highlights": [
    "峡谷上空飞行",
    "峡谷激流漂流",
    "板根巨树雨林",
    "瀑布河流湿地"
  ],
  "sport": {
    "key": "zipline",
    "name": "峡谷上空飞行",
    "icon": "🪂",
    "cost": 55,
    "kind": "zipline"
  },
  "zones": [
    {
      "id": "camp",
      "name": "雨林驿站",
      "short": "驿站",
      "icon": "🌿",
      "hint": "登岛栈道与飞瀑冷泉",
      "projects": [
        {
          "key": "emerald_spring",
          "name": "林间冷泉",
          "icon": "💧",
          "type": "experience",
          "reward": 20,
          "desc": "在瀑布下的天然冷泉泡脚听水声"
        }
      ]
    },
    {
      "id": "canopy",
      "name": "古树观景台",
      "short": "古树",
      "icon": "🌳",
      "hint": "千年巨树与树冠吊桥",
      "projects": [
        {
          "key": "emerald_canopy",
          "name": "树冠观景台",
          "icon": "🌳",
          "type": "experience",
          "reward": 25,
          "desc": "登上巨树平台俯瞰雨林与海岸"
        },
        {
          "key": "emerald_birds",
          "name": "雨林观鸟屋",
          "icon": "🦜",
          "type": "experience",
          "reward": 20,
          "desc": "吹响鸟哨，近看彩羽鸟落枝、侧耳与展翅",
          "x": -20, "z": 4, "radius": 2.4,
          "controls": "act",
          "landmark": "西岸林径"
        }
      ]
    },
    {
      "id": "canyon",
      "name": "峡谷河流",
      "short": "峡谷",
      "icon": "🏞️",
      "hint": "两岸岩壁、瀑布湿地与急流河道",
      "projects": [
        {
          "key": "emerald_rafting",
          "name": "峡谷激流漂流",
          "icon": "🛶",
          "type": "experience",
          "reward": 30,
          "desc": "坐筏冲过峡谷河流的急弯、落差与白沫浪头",
          "x": -8, "z": 24, "radius": 3.2,
          "controls": "horizontalAct",
          "landmark": "南峡谷河口"
        }
      ]
    },
    {
      "id": "volcano",
      "name": "玄武岩台地",
      "short": "岩台",
      "icon": "🪨",
      "hint": "峡壁高台与地热烟雾观景点",
      "projects": [
        {
          "key": "emerald_crater",
          "name": "峡壁玄武岩台地",
          "icon": "🪨",
          "type": "experience",
          "reward": 25,
          "desc": "沿栈道走到火山口边，感受地热气流"
        },
        {
          "key": "emerald_geyser",
          "name": "地热泉眼",
          "icon": "♨️",
          "type": "experience",
          "reward": 25,
          "desc": "左右转动阀门，让压力表指针停在绿区，唤醒间歇泉",
          "x": 1, "z": 15, "radius": 4.0,
          "controls": "horizontal",
          "landmark": "火山南麓"
        }
      ]
    },
    {
      "id": "zipline",
      "name": "峡谷飞行营地",
      "short": "飞行",
      "icon": "🪂",
      "hint": "从西侧峡壁滑翔进入河谷上空",
      "projects": [
        {
          "key": "zipline",
          "name": "峡谷上空飞行",
          "icon": "🪂",
          "type": "sport",
          "cost": 55,
          "desc": "沿峡谷滑翔穿越 11 个靶环：A/D 横移，W/S 调整高度，末段 S 刹停"
        }
      ]
    }
  ]
};
