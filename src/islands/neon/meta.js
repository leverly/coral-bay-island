/* ================================================================== */
/*  霓虹环礁 NEON ATOLL —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "neon",
  "name": "霓虹环礁",
  "en": "NEON ATOLL",
  "theme": "科幻未来",
  "tagline": "悬浮光轨、反重力塔与磁浮环道的未来之城",
  "description": "一座建在环礁上的未来城市：全息中继站、零重力实验塔与环绕全岛的磁浮高架。戴上头盔，在光轨上刷新纪录。",
  "color": "#18d6e8",
  "accent": "#ff4fd8",
  "deep": "#0a2338",
  "icon": "🏎",
  "map": {
    "x": 0.82,
    "y": 0.71
  },
  "highlights": [
    "磁浮环道",
    "反重力塔",
    "全息中继站",
    "星港大厅"
  ],
  "sport": {
    "key": "maglev",
    "name": "磁浮环道",
    "icon": "🏎",
    "cost": 80,
    "kind": "maglev"
  },
  "zones": [
    {
      "id": "starport",
      "name": "星港大厅",
      "short": "星港",
      "icon": "🛸",
      "hint": "全息阵列与自动导览机器人",
      "projects": [
        {
          "key": "neon_starport",
          "name": "全息导览",
          "icon": "🛸",
          "type": "experience",
          "reward": 20,
          "desc": "唤醒星港 AI，查看环礁实时数据"
        }
      ]
    },
    {
      "id": "plaza",
      "name": "全息中继站",
      "short": "中继站",
      "icon": "🌐",
      "hint": "悬浮投影与光影广场",
      "projects": [
        {
          "key": "neon_holo",
          "name": "光影共振",
          "icon": "🌐",
          "type": "experience",
          "reward": 25,
          "desc": "站在中继站中央，让光环随你律动"
        }
      ]
    },
    {
      "id": "tower",
      "name": "反重力塔",
      "short": "重力塔",
      "icon": "🛰",
      "hint": "零重力实验塔与观景环",
      "projects": [
        {
          "key": "neon_tower",
          "name": "零重力舱",
          "icon": "🛰",
          "type": "experience",
          "reward": 25,
          "desc": "进入反重力舱，漂浮着俯瞰未来城"
        }
      ]
    },
    {
      "id": "loop",
      "name": "磁浮环道",
      "short": "磁浮环道",
      "icon": "🏎",
      "hint": "环绕未来城的发光高架环线",
      "projects": [
        {
          "key": "maglev",
          "name": "磁浮环道",
          "icon": "🏎",
          "type": "sport",
          "cost": 80,
          "desc": "420 m 磁浮竞速：A/D 走线，W/Shift 推进，S 制动散热"
        }
      ]
    }
  ]
};
