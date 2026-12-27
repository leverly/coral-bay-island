/* ================================================================== */
/*  云阙古洲 CLOUDVEIL HERITAGE —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "cloudveil",
  "name": "云阙古洲",
  "en": "CLOUDVEIL HERITAGE",
  "theme": "人文古迹",
  "voyage": "cloudveil_skiff",
  "tagline": "摇橹穿过暮色里的三座桥，入夜在灯河边放飞孔明灯。",
  "description": "灯河东口的两座望楼曾为船队报潮。每逢暮钟响起，两市人家就把写着归期的莲灯放进水里。",
  "color": "#d9824b",
  "accent": "#e9c46a",
  "deep": "#3a2a2a",
  "icon": "🏮",
  "map": {
    "x": 0.25,
    "y": 0.23
  },
  "highlights": [
    "灯河摇橹",
    "放飞孔明灯",
    "校场射艺",
    "云峡走钢丝"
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
          "key": "cloudveil_skylantern",
          "name": "放飞孔明灯",
          "icon": "🏮",
          "type": "experience",
          "reward": 25,
          "desc": "点亮纸灯，松手放飞，看满城灯火升入星空",
          "x": -8.8,
          "z": 33.6,
          "radius": 2.6,
          "controls": "act",
          "landmark": "灯河南岸 · 中桥西侧"
        },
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
          "x": -24,
          "z": 38,
          "radius": 2.75,
          "controls": "verticalAct",
          "landmark": "南市陶坊"
        },
        {
          "key": "cloudveil_shadow",
          "name": "水岸皮影戏台",
          "icon": "🎭",
          "type": "experience",
          "reward": 25,
          "desc": "在水岸灯幕前操纵影偶，演一折月下舞扇",
          "x": -28,
          "z": 14.4,
          "radius": 2.75,
          "controls": "horizontalAct",
          "landmark": "北市戏台"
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
          "controls": "tea", "x": 50, "z": -5, "landmark": "东岭茶亭",
          "name": "云雾品茶",
          "icon": "🍵",
          "type": "experience",
          "reward": 20,
          "desc": "观察水位，提前收壶，斟到七分满"
        }
      ]
    },
    {
      "id": "pagoda",
      "name": "云阙阁",
      "short": "云阙阁",
      "icon": "🏯",
      "hint": "七层古阁与晨钟暮鼓",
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
      "hint": "双峰之间的六十四米高线",
      "projects": [
        {
          "key": "highline",
          "name": "云峡走钢丝",
          "icon": "🌉",
          "type": "sport",
          "cost": 45,
          "desc": "走过 64 米高空扁带，峡谷中央注意横风，轻推修正重心"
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
          "desc": "走过荷池石桥，在三扇花窗前停步取景",
          "x": -46,
          "z": 7,
          "radius": 2.75,
          "controls": "act",
          "landmark": "西园水院"
        },
        {
          "key": "cloudveil_stone",
          "name": "太湖石叠景",
          "icon": "🪨",
          "type": "experience",
          "reward": 25,
          "desc": "转动湖石，找到月洞门里的双峰剪影",
          "x": -62,
          "z": -4,
          "radius": 2.75,
          "controls": "horizontalAct",
          "landmark": "西园月洞门"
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
          "desc": "往返推刷，揭纸钤印，带走一幅青山古塔",
          "x": -52,
          "z": 14.2,
          "radius": 2.75,
          "controls": "verticalAct",
          "landmark": "北市西段"
        },
        {
          "key": "cloudveil_kunqu",
          "name": "水榭听昆曲",
          "icon": "🎶",
          "type": "experience",
          "reward": 30,
          "desc": "跟随左右亮起的宫灯，让水袖随曲起舞",
          "x": 18,
          "z": 14.4,
          "radius": 2.75,
          "controls": "horizontal",
          "landmark": "北市东段"
        }
      ]
    },
    {
      "id": "skiff",
      "name": "灯河西埠",
      "short": "灯河",
      "icon": "🛶",
      "hint": "摇橹穿过三座拱桥，沿途至少拾取三盏莲灯",
      "projects": [
        {
          "key": "cloudveil_skiff",
          "name": "灯河摇橹",
          "icon": "🛶",
          "type": "experience",
          "reward": 35,
          "desc": "摇橹穿过三座拱桥，沿途至少拾取三盏莲灯",
          "x": -51,
          "z": 33.5,
          "radius": 2.75,
          "controls": "steerSpeedAct",
          "landmark": "南岸西埠"
        }
      ]
    },
    {
      "id": "kite",
      "name": "南滩风场",
      "short": "南滩",
      "icon": "🪁",
      "hint": "收放丝线，操纵燕子风筝飞过三道风圈",
      "projects": [
        {
          "key": "cloudveil_kite",
          "name": "南滩放纸鸢",
          "icon": "🪁",
          "type": "experience",
          "reward": 30,
          "desc": "收放丝线，操纵燕子风筝飞过三道风圈",
          "x": 18,
          "z": 60,
          "radius": 2.75,
          "controls": "kite",
          "landmark": "南滩草场"
        }
      ]
    },
    {
      "id": "archery",
      "name": "东岭校场",
      "short": "东岭",
      "icon": "🏹",
      "hint": "拉开长弓，对准亮起的三面箭靶依次放箭",
      "projects": [
        {
          "key": "cloudveil_archery",
          "name": "校场射艺",
          "icon": "🏹",
          "type": "experience",
          "reward": 35,
          "desc": "拉开长弓，对准亮起的三面箭靶依次放箭",
          "x": 42,
          "z": -44,
          "radius": 2.75,
          "controls": "horizontalAct",
          "landmark": "东岭北坡"
        }
      ]
    },
    {
      "id": "stars",
      "name": "西峰观星台",
      "short": "西峰",
      "icon": "✨",
      "hint": "在金针掠过星位时依次锁定三重铜环，点亮北斗",
      "projects": [
        {
          "key": "cloudveil_stars",
          "name": "浑仪观星",
          "icon": "✨",
          "type": "experience",
          "reward": 30,
          "desc": "在金针掠过星位时依次锁定三重铜环，点亮北斗",
          "x": -39,
          "z": -45,
          "radius": 2.75,
          "controls": "act",
          "landmark": "西峰观星台"
        }
      ]
    }
  ]
};
