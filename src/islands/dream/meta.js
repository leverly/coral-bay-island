// 星图、碰撞和项目入口共用这些坐标。
export const META = {
  "id": "dream",
  "name": "星梦浮岛",
  "en": "DREAMWEAVER ISLES",
  "theme": "奇幻想象",
  "voyage": "dream_whale",
  "tagline": "乘热气球越过王城，循鲸群的航迹追逐星光。",
  "description": "双月升起，浮鲸沿高低交替的风带重返云上诸城。西岸的气球观测风向，东岬的骑手把星芒送回鲸港。",
  "color": "#9b6bff",
  "accent": "#ff8ad8",
  "deep": "#2a1c55",
  "icon": "🪁",
  "map": {
    "x": 0.74,
    "y": 0.22
  },
  "highlights": [
    "浮鲸巡游",
    "彗星矿车",
    "王城星门",
    "星穹翼行"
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
          "desc": "触碰水晶树，听它回应一段旋律",
          "x": 39,
          "z": -10,
          "landmark": "东岸晶林",
          "radius": 2.9,
          "controls": "act"
        },
        {
          "key": "dream_echo",
          "name": "回声蘑菇",
          "icon": "🍄",
          "type": "experience",
          "reward": 25,
          "desc": "记住三朵蘑菇亮起的顺序，奏出两段回声",
          "x": 32,
          "z": -44,
          "radius": 2.9,
          "landmark": "北坡蘑菇谷",
          "controls": "echo"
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
          "desc": "绕城时提前调节热力，依次进入高、低、高三段风带",
          "x": -32,
          "z": 4,
          "landmark": "西岸系留台",
          "radius": 2.9,
          "controls": "verticalAct"
        },
        {
          "key": "dream_orrery",
          "name": "星轨观测台",
          "icon": "🪐",
          "type": "experience",
          "reward": 20,
          "desc": "先向右、再向左转动黄铜星仪，让双星在金色刻线上会合",
          "x": -44,
          "z": 34,
          "radius": 2.9,
          "controls": "horizontal",
          "landmark": "西南花径",
          "bg": "#42306f",
          "fg": "#fff6e2",
          "ring": "#ffd178"
        },
        {
          "key": "dream_gate",
          "name": "王城星门",
          "icon": "🗝️",
          "type": "experience",
          "reward": 30,
          "desc": "转动三重星锁，让三道星芒指向王冠，揭开门后的星河",
          "x": 0,
          "z": -1.3,
          "radius": 2.9,
          "landmark": "王城前庭",
          "controls": "horizontalAct"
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
          "desc": "从南岸观景台依次对准水面的粉月和蓝月",
          "x": -12,
          "z": 25,
          "landmark": "月湖南岸",
          "radius": 2.9,
          "controls": "look"
        },
        {
          "key": "dream_harp",
          "name": "风弦琴台",
          "icon": "♫",
          "type": "experience",
          "reward": 25,
          "desc": "依次拨响五根发光琴弦，召来掠过云海的浮鲸",
          "x": 16,
          "z": 62,
          "radius": 2.9,
          "controls": "act",
          "landmark": "南岸云台",
          "bg": "#315877",
          "fg": "#edffff",
          "ring": "#8ffaff"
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
          "desc": "沿 360 米航线穿过至少 5 道风环，避开浮岩",
          "x": 0,
          "z": -52,
          "landmark": "北岭御风台",
          "radius": 2.9
        }
      ]
    },
    {
      "id": "cart",
      "name": "西谷矿站",
      "short": "西谷",
      "icon": "🚂",
      "hint": "乘矿车穿越水晶矿脉，控制车速，在终点停稳",
      "projects": [
        {
          "key": "dream_cart",
          "name": "彗星矿车",
          "icon": "🚂",
          "type": "experience",
          "reward": 35,
          "desc": "乘矿车穿越水晶矿脉，控制车速，在终点停稳",
          "x": -50,
          "z": 10,
          "radius": 2.9,
          "landmark": "西谷矿站",
          "controls": "cart"
        }
      ]
    },
    {
      "id": "whale",
      "name": "东岬鲸港",
      "short": "东岬",
      "icon": "🐋",
      "hint": "骑浮鲸沿海巡游，转向收集至少三颗星芒",
      "projects": [
        {
          "key": "dream_whale",
          "name": "浮鲸巡游",
          "icon": "🐋",
          "type": "experience",
          "reward": 35,
          "desc": "骑浮鲸沿海巡游，转向收集至少三颗星芒",
          "x": 55,
          "z": 12,
          "radius": 2.9,
          "landmark": "东岬鲸港",
          "controls": "whale"
        }
      ]
    },
    {
      "id": "mill",
      "name": "西北风车岭",
      "short": "西北",
      "icon": "🌬️",
      "hint": "转动风车迎风，等四盏灯亮起后放飞风帆",
      "projects": [
        {
          "key": "dream_mill",
          "name": "风车引风",
          "icon": "🌬️",
          "type": "experience",
          "reward": 25,
          "desc": "转动风车迎风，等四盏灯亮起后放飞风帆",
          "x": -39,
          "z": -37,
          "radius": 2.9,
          "landmark": "西北风车岭",
          "controls": "horizontalAct"
        }
      ]
    },
    {
      "id": "bloom",
      "name": "东南星花田",
      "short": "东南",
      "icon": "🦋",
      "hint": "引导蓝蝶飞到三朵星花上，停留片刻让花瓣舒展",
      "projects": [
        {
          "key": "dream_bloom",
          "name": "蝶舞星花",
          "icon": "🦋",
          "type": "experience",
          "reward": 30,
          "desc": "引导蓝蝶飞到三朵星花上，停留片刻让花瓣舒展",
          "x": 31,
          "z": 47,
          "radius": 2.9,
          "landmark": "东南星花田",
          "controls": "bloom"
        }
      ]
    },
    {
      "id": "fishing",
      "name": "西南月湾",
      "short": "西南",
      "icon": "🎣",
      "hint": "甩竿，等鱼漂下沉时提竿，控制线的张力收回月光鱼",
      "projects": [
        {
          "key": "dream_fishing",
          "name": "月光垂钓",
          "icon": "🎣",
          "type": "experience",
          "reward": 30,
          "desc": "甩竿，等鱼漂下沉时提竿，控制线的张力收回月光鱼",
          "x": -32,
          "z": 75,
          "radius": 2.9,
          "landmark": "西南月湾",
          "controls": "fishing"
        }
      ]
    }
  ]
};
