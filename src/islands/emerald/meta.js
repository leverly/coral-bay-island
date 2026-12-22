/* ================================================================== */
/*  翡翠峡谷雨林 EMERALD CANYON —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "emerald",
  "name": "翡翠峡谷雨林",
  "en": "EMERALD CANYON RAINFOREST",
  "theme": "自然风光",
  "voyage": "emerald_rafting",
  "tagline": "沿峡谷吊桥寻访古水道，从石拱下的瀑顶绳降。",
  "description": "瀑顶的残拱曾把山泉引到补水码头。船队离去后，筏手用四组浮标标出西岸急流里的安全水路。",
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
    "飞瀑绳降",
    "林海滑翔伞"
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
          "desc": "俯身轻触冷泉，看涟漪荡开"
        }
      ]
    },
    {
      "id": "canopy",
      "name": "古树观景台",
      "short": "古树",
      "icon": "🌳",
      "hint": "东岸古树和西岸观鸟屋",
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
          "desc": "提前划桨对抗弯道侧流，四组浮标至少穿过三组",
          "x": -11, "z": -32, "radius": 3.2,
          "controls": "steerSpeedAct",
          "landmark": "西岸上游码头"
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
          "name": "峡谷玄武岩台地",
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
          "x": 33, "z": 24, "radius": 4.0,
          "controls": "horizontal",
          "landmark": "东岭南麓"
        }
      ]
    },
    {
      "id": "heights",
      "name": "雨林之巅",
      "short": "崖顶",
      "icon": "⛰️",
      "hint": "北崖瀑降与东岭滑翔",
      "projects": [
        {
          "key": "emerald_rappel", "name": "飞瀑绳降", "icon": "🧗",
          "type": "experience", "reward": 35,
          "desc": "中段摆回时蹬壁，入水前减速到 2.5 m/s 以内",
          "x": 5, "z": -60, "radius": 3.2, "controls": "rappel", "landmark": "北崖瀑顶"
        },
        {
          "key": "emerald_paraglide", "name": "林海滑翔伞", "icon": "🪂",
          "type": "experience", "reward": 35,
          "desc": "从东岭起飞，修正横风，在南岸双旗之间落地",
          "x": 55, "z": -21, "radius": 3.2, "controls": "horizontalAct", "landmark": "东岭风口"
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
          "desc": "至少穿过 4 个靶环，在落地前制动到 63 km/h 以内"
        }
      ]
    }
  ]
};
