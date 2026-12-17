/* ================================================================== */
/*  翡翠原屿 EMERALD WILDS —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "emerald",
  "name": "翡翠原屿",
  "en": "EMERALD WILDS",
  "theme": "自然风光",
  "tagline": "活火山、雨林飞瀑与千年巨树的原始秘境",
  "description": "一座被雨林覆盖的火山岛：从林间冷泉一路走到火山口边缘，再从火山腰乘飞索滑进树冠深处。",
  "color": "#2fae6f",
  "accent": "#ffd166",
  "deep": "#123c2c",
  "icon": "🌿",
  "map": {
    "x": 0.19,
    "y": 0.69
  },
  "highlights": [
    "火山飞索",
    "林间冷泉",
    "古树观景台",
    "火山口瞭望"
  ],
  "sport": {
    "key": "zipline",
    "name": "火山飞索",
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
      "id": "volcano",
      "name": "火山口瞭望",
      "short": "火山",
      "icon": "🌋",
      "hint": "活火山口边缘的熔岩景观",
      "projects": [
        {
          "key": "emerald_crater",
          "name": "火山口边缘",
          "icon": "🌋",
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
          "x": 1, "z": 15, "radius": 2.4,
          "controls": "horizontal",
          "landmark": "火山南麓"
        }
      ]
    },
    {
      "id": "zipline",
      "name": "飞索营地",
      "short": "飞索",
      "icon": "🪂",
      "hint": "从火山腰滑向雨林深处",
      "projects": [
        {
          "key": "zipline",
          "name": "火山飞索",
          "icon": "🪂",
          "type": "sport",
          "cost": 55,
          "desc": "150 m 高空飞索：A/D 压身过环，S 在终点前制动"
        }
      ]
    }
  ]
};
