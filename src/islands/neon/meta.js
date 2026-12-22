/* ================================================================== */
/*  霓虹环礁 NEON ATOLL —— 岛屿注册元数据（区域 / 项目 / 极限运动 / 价位）  */
/* ================================================================== */

export const META = {
  "id": "neon",
  "name": "霓虹环礁",
  "en": "NEON ATOLL",
  "theme": "科幻未来",
  "voyage": "neon_launch",
  "tagline": "驾磁浮列车跨海压弯，到星港点燃轨道火箭。",
  "description": "引潮航路的终点已建成星港。潮汐为跨海磁轨蓄能，西岸升空的火箭把新一代航标送入轨道。",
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
    "云门飞行",
    "轨道发射"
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
      "id": "aerospace", "name": "环礁航天港", "short": "航天港", "icon": "🚀",
      "hint": "东翼试飞场与西岸发射台",
      "projects": [
        {
          "key": "neon_wing", "name": "云门飞行", "icon": "🛩️", "type": "experience",
          "reward": 40, "desc": "左右压杆让翼艇穿过六道光环，漏过的光环可在下一圈补飞",
          "controls": "horizontal", "landmark": "东翼试飞场", "x": 36, "z": 0, "radius": 3
        },
        {
          "key": "neon_launch", "name": "轨道发射", "icon": "🚀", "type": "experience",
          "reward": 35, "desc": "指针进入绿色区时按互动，完成三次校准后追踪火箭升空",
          "controls": "act", "landmark": "西岸发射台", "x": -36, "z": 0, "radius": 3
        }
      ]
    },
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
        },
        {
          "key": "neon_crane",
          "name": "货运机械臂",
          "icon": "🏗️",
          "type": "experience",
          "reward": 25,
          "desc": "提前收杆，等吊具摆稳再抓取和卸货",
          "x": -13.3, "z": -10, "radius": 2.6,
          "controls": "horizontalAct",
          "landmark": "西北货运泊位"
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
        },
        {
          "key": "neon_probe",
          "name": "潟湖探测站",
          "icon": "🤿",
          "type": "experience",
          "reward": 25,
          "desc": "抵消浮力，在信标旁低速扫描，上浮回收潜航器",
          "x": -13.3, "z": 10, "radius": 2.6,
          "controls": "verticalAct",
          "landmark": "西南探测栈桥"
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
          "desc": "每圈 420 m，两圈命中至少三条加速带，制动可散热"
        }
      ]
    }
  ]
};
