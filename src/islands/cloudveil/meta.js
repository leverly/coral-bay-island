/* ================================================================== */
/*  云阙古洲 CLOUDVEIL HERITAGE —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "cloudveil",
  "name": "云阙古洲",
  "en": "CLOUDVEIL HERITAGE",
  "theme": "人文古迹",
  "tagline": "灯笼古街、茶山梯田与云海高阁的东方古洲",
  "description": "青瓦飞檐藏在云雾里：在古街点亮河灯，去茶山品一盏新茶，登云阙阁撞钟，再走上横跨天峡的钢索。",
  "color": "#d9824b",
  "accent": "#e9c46a",
  "deep": "#3a2a2a",
  "icon": "🏮",
  "map": {
    "x": 0.25,
    "y": 0.23
  },
  "highlights": [
    "云峡走钢丝",
    "灯笼古街",
    "茶山梯田",
    "云阙阁钟声"
  ],
  "sport": {
    "key": "highline",
    "name": "云峡走钢丝",
    "icon": "🌉",
    "cost": 45,
    "kind": "highline"
  },
  "zones": [
    {
      "id": "street",
      "name": "灯笼古街",
      "short": "古街",
      "icon": "🏮",
      "hint": "青瓦飞檐与千盏灯笼",
      "projects": [
        {
          "key": "cloudveil_lantern",
          "name": "点亮河灯",
          "icon": "🏮",
          "type": "experience",
          "reward": 20,
          "desc": "在古街河畔放一盏许愿灯"
        },
        {
          "key": "cloudveil_pottery",
          "name": "山窑陶坊",
          "icon": "🏺",
          "type": "experience",
          "reward": 20,
          "desc": "转动陶轮，提坯收口，切下一只小梅瓶",
          "x": -14,
          "z": 12.2,
          "radius": 2.1,
          "controls": "verticalAct",
          "landmark": "古街西段"
        },
        {
          "key": "cloudveil_shadow",
          "name": "水岸皮影戏台",
          "icon": "🎭",
          "type": "experience",
          "reward": 25,
          "desc": "在水岸灯幕前操纵影偶，演一折月下舞扇",
          "x": -24.6,
          "z": 12.2,
          "radius": 2.2,
          "controls": "horizontalAct",
          "landmark": "古街尽头西岸"
        }
      ]
    },
    {
      "id": "tea",
      "name": "茶山梯田",
      "short": "茶山",
      "icon": "🍵",
      "hint": "云雾间的层层茶垄",
      "projects": [
        {
          "key": "cloudveil_tea",
          "name": "云雾品茶",
          "icon": "🍵",
          "type": "experience",
          "reward": 20,
          "desc": "在茶亭品尝新采山茶"
        }
      ]
    },
    {
      "id": "pagoda",
      "name": "云阙阁",
      "short": "云阙阁",
      "icon": "🏯",
      "hint": "九层古阁与晨钟暮鼓",
      "projects": [
        {
          "key": "cloudveil_bell",
          "name": "撞响云阙钟",
          "icon": "🔔",
          "type": "experience",
          "reward": 25,
          "desc": "登阁撞钟，钟声传遍全岛"
        }
      ]
    },
    {
      "id": "gorge",
      "name": "天峡高线",
      "short": "天峡",
      "icon": "🌉",
      "hint": "两山之间的万丈钢索",
      "projects": [
        {
          "key": "highline",
          "name": "云峡走钢丝",
          "icon": "🌉",
          "type": "sport",
          "cost": 45,
          "desc": "64 m 高空走钢丝：轻推 A/D 修正重心，更宽容地抵抗山谷横风"
        }
      ]
    },
    {
      "id": "garden",
      "name": "留园水院",
      "short": "水院",
      "icon": "🌿",
      "hint": "曲桥、漏窗与太湖石围成的静雅园林",
      "projects": [
        {
          "key": "cloudveil_garden",
          "name": "游园寻景",
          "icon": "🌿",
          "type": "experience",
          "reward": 25,
          "desc": "沿曲桥寻找三处花窗借景，完成一段园林漫游"
        },
        {
          "key": "cloudveil_stone",
          "name": "太湖石叠景",
          "icon": "🪨",
          "type": "experience",
          "reward": 25,
          "desc": "调整园石与花窗的视线，叠出一幅山水框景"
        }
      ]
    },
    {
      "id": "craft",
      "name": "苏作工坊",
      "short": "工坊",
      "icon": "🖌️",
      "hint": "木版、园印与水榭曲声相伴",
      "projects": [
        {
          "key": "cloudveil_print",
          "name": "苏作木版印花",
          "icon": "🖌️",
          "type": "experience",
          "reward": 25,
          "desc": "推动木版完成一张园林窗花印样"
        },
        {
          "key": "cloudveil_kunqu",
          "name": "水榭听昆曲",
          "icon": "🎶",
          "type": "experience",
          "reward": 30,
          "desc": "在水榭跟随水袖节拍完成一折昆曲身段"
        }
      ]
    }
  ]
};
