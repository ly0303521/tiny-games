(function (root) {
  'use strict';

  var WORLD_HALF = 280; // 560m x 560m 3D combat theater

  var TEAMS = {
    blue: {
      id: 'blue',
      name: '蓝军 · 铁穹装甲',
      shortName: '蓝军',
      color: '#38BDF8',
      rgb: [0.22, 0.74, 0.97],
      accentRgb: [0.18, 0.56, 0.88]
    },
    red: {
      id: 'red',
      name: '红军 · 炎龙突击',
      shortName: '红军',
      color: '#F43F5E',
      rgb: [0.96, 0.25, 0.37],
      accentRgb: [0.86, 0.22, 0.24]
    }
  };

  var VEHICLES = {
    tank_mbt: {
      id: 'tank_mbt',
      category: 'tank',
      categoryLabel: '重装坦克',
      name: '99A 主战坦克',
      english: 'ZTZ-99A MBT',
      role: '重甲攻坚 · 120mm主炮 + 车顶防空机枪',
      maxHp: 540,
      armor: 1.0,
      radius: 4.1,
      height: 3.1,
      maxSpeed: 21,
      reverseSpeed: 12,
      accel: 26,
      turnRate: 1.65,
      turretTurnRate: 2.35,
      minPitch: -0.16,
      maxPitch: 0.72,
      bodyColor: [0.36, 0.41, 0.30],
      camoColor: [0.24, 0.28, 0.21],
      stats: { firepower: 96, armor: 95, speed: 58, antiAir: 68 },
      primary: {
        id: 'cannon_120',
        name: '120mm 穿甲高爆炮',
        type: 'shell',
        damage: 185,
        splashRadius: 11.5,
        speed: 195,
        gravity: 15,
        cooldown: 2.25,
        recoil: 1.0,
        range: 340,
        muzzleOffset: 5.2
      },
      secondary: {
        id: 'aa_mg',
        name: '12.7mm 高射机枪',
        type: 'bullet',
        damage: 20,
        splashRadius: 1.2,
        speed: 280,
        gravity: 3,
        cooldown: 0.11,
        spread: 0.016,
        range: 270,
        heatPerShot: 0.055,
        muzzleOffset: 3.2
      },
      countermeasure: {
        id: 'smoke_aps',
        name: '反应装甲烟幕',
        cooldown: 11.0,
        duration: 4.5,
        damageReduction: 0.45
      }
    },

    tank_aa: {
      id: 'tank_aa',
      category: 'tank',
      categoryLabel: '防空坦克',
      name: '猎豹双管防空车',
      english: 'GEPARD SPAAG',
      role: '制空克星 · 双联35mm近炸防空炮 + 防空导弹',
      maxHp: 420,
      armor: 0.85,
      radius: 3.9,
      height: 3.3,
      maxSpeed: 26,
      reverseSpeed: 15,
      accel: 32,
      turnRate: 2.05,
      turretTurnRate: 3.8,
      minPitch: -0.14,
      maxPitch: 1.38, // Can aim almost straight up at helicopters!
      bodyColor: [0.38, 0.42, 0.36],
      camoColor: [0.26, 0.29, 0.26],
      stats: { firepower: 78, armor: 72, speed: 74, antiAir: 99 },
      primary: {
        id: 'flak_35',
        name: '双联 35mm 防空机炮',
        type: 'flak',
        damage: 34,
        splashRadius: 5.0,
        proximityRadius: 5.5,
        speed: 310,
        gravity: 4,
        cooldown: 0.14,
        spread: 0.014,
        recoil: 0.35,
        range: 310,
        muzzleOffset: 4.4
      },
      secondary: {
        id: 'sam_missile',
        name: '红旗近程防空导弹',
        type: 'missile',
        damage: 145,
        splashRadius: 9.0,
        speed: 138,
        turnRate: 3.4,
        cooldown: 5.0,
        lockRange: 275,
        lockTime: 1.15,
        range: 320,
        muzzleOffset: 3.0
      },
      countermeasure: {
        id: 'smoke_aps',
        name: '雷达烟幕防护',
        cooldown: 10.0,
        duration: 4.0,
        damageReduction: 0.40
      }
    },

    heli_wz10: {
      id: 'heli_wz10',
      category: 'heli',
      categoryLabel: '武装直升机',
      name: '武直-10 霹雳火',
      english: 'Z-10 ATTACK HELI',
      role: '高速突袭 · 30mm链炮 + 精确反坦克导弹 + 热诱弹',
      maxHp: 330,
      armor: 0.72,
      radius: 4.6,
      height: 3.6,
      maxSpeed: 48,
      strafeSpeed: 32,
      climbSpeed: 22,
      accel: 34,
      turnRate: 2.3,
      minAltitude: 4.5,
      maxAltitude: 88,
      bodyColor: [0.22, 0.25, 0.24],
      camoColor: [0.15, 0.18, 0.17],
      stats: { firepower: 88, armor: 58, speed: 95, antiAir: 84 },
      primary: {
        id: 'atgm_missile',
        name: '蓝箭-7 制导导弹',
        type: 'missile',
        damage: 160,
        splashRadius: 10.5,
        speed: 135,
        turnRate: 3.1,
        cooldown: 3.4,
        lockRange: 280,
        lockTime: 1.25,
        range: 330,
        muzzleOffset: 3.8
      },
      secondary: {
        id: 'chain_30',
        name: '30mm 机鼻链炮',
        type: 'bullet',
        damage: 26,
        splashRadius: 2.2,
        speed: 290,
        gravity: 3.5,
        cooldown: 0.10,
        spread: 0.018,
        range: 285,
        heatPerShot: 0.048,
        muzzleOffset: 4.6
      },
      countermeasure: {
        id: 'ir_flares',
        name: '红外干扰热诱弹',
        cooldown: 8.5,
        duration: 3.2,
        flareCount: 6
      }
    },

    heli_apache: {
      id: 'heli_apache',
      category: 'heli',
      categoryLabel: '重型武装直升机',
      name: 'AH-64 阿帕奇',
      english: 'AH-64D LONGOBOW',
      role: '重火洗地 · 九头蛇火箭齐射 + 长弓机炮 + 热诱弹',
      maxHp: 385,
      armor: 0.80,
      radius: 4.9,
      height: 3.8,
      maxSpeed: 43,
      strafeSpeed: 28,
      climbSpeed: 20,
      accel: 29,
      turnRate: 2.05,
      minAltitude: 4.5,
      maxAltitude: 86,
      bodyColor: [0.29, 0.32, 0.26],
      camoColor: [0.20, 0.22, 0.18],
      stats: { firepower: 95, armor: 68, speed: 84, antiAir: 78 },
      primary: {
        id: 'hydra_salvo',
        name: '70mm 九头蛇火箭弹',
        type: 'rocket',
        damage: 88,
        splashRadius: 9.5,
        speed: 165,
        gravity: 4.5,
        cooldown: 0.42,
        burstSize: 2,
        spread: 0.025,
        range: 310,
        muzzleOffset: 3.6
      },
      secondary: {
        id: 'chain_30_heavy',
        name: 'M230 30mm 链炮',
        type: 'bullet',
        damage: 30,
        splashRadius: 2.6,
        speed: 285,
        gravity: 3.5,
        cooldown: 0.12,
        spread: 0.015,
        range: 280,
        heatPerShot: 0.052,
        muzzleOffset: 4.8
      },
      countermeasure: {
        id: 'ir_flares',
        name: '红外干扰热诱弹',
        cooldown: 9.0,
        duration: 3.4,
        flareCount: 8
      }
    }
  };

  var VEHICLE_LIST = ['tank_mbt', 'tank_aa', 'heli_wz10', 'heli_apache'];

  var MAPS = {
    canyon: {
      id: 'canyon',
      name: '红砂基地 · 落日峡谷',
      desc: '落日余晖、砂岩峡谷、空军跑道与绿洲河道，适合陆空协同伏击',
      seed: 202612,
      waterLevel: -2.2,
      sunDir: [-0.62, 0.44, -0.65],
      sunColor: [1.18, 0.92, 0.70],
      skyTop: [0.11, 0.24, 0.46],
      skyHorizon: [0.89, 0.57, 0.36],
      fogColor: [0.76, 0.56, 0.42],
      fogDensity: 0.0022,
      ambientSky: [0.44, 0.48, 0.58],
      ambientGround: [0.36, 0.28, 0.20],
      waterColor: [0.10, 0.28, 0.34],
      sandColor: [0.68, 0.56, 0.40],
      rockColor: [0.46, 0.36, 0.29],
      grassColor: [0.35, 0.42, 0.25],
      roadColor: [0.27, 0.28, 0.30]
    },
    harbor: {
      id: 'harbor',
      name: '钢铁港口 · 黎明突袭',
      desc: '黎明海雾、军港码头、集装箱区与跨海雷达高地，立体攻防激战',
      seed: 889417,
      waterLevel: -0.6,
      sunDir: [0.58, 0.50, -0.64],
      sunColor: [1.12, 0.98, 0.85],
      skyTop: [0.10, 0.22, 0.42],
      skyHorizon: [0.68, 0.78, 0.88],
      fogColor: [0.58, 0.67, 0.76],
      fogDensity: 0.0020,
      ambientSky: [0.48, 0.56, 0.68],
      ambientGround: [0.26, 0.28, 0.30],
      waterColor: [0.08, 0.22, 0.34],
      sandColor: [0.48, 0.50, 0.47],
      rockColor: [0.34, 0.37, 0.40],
      grassColor: [0.28, 0.39, 0.28],
      roadColor: [0.24, 0.26, 0.29]
    },
    citadel: {
      id: 'citadel',
      name: '废土要塞 · 沙暴前线',
      desc: '中央雷达山顶要塞与多层战地建筑群，装甲巷战与低空掠袭交锋',
      seed: 551903,
      waterLevel: -6.0,
      sunDir: [-0.45, 0.68, 0.58],
      sunColor: [1.08, 0.95, 0.78],
      skyTop: [0.22, 0.28, 0.36],
      skyHorizon: [0.78, 0.68, 0.54],
      fogColor: [0.68, 0.60, 0.49],
      fogDensity: 0.0025,
      ambientSky: [0.50, 0.48, 0.45],
      ambientGround: [0.34, 0.30, 0.25],
      waterColor: [0.15, 0.25, 0.28],
      sandColor: [0.58, 0.50, 0.39],
      rockColor: [0.40, 0.36, 0.32],
      grassColor: [0.36, 0.38, 0.29],
      roadColor: [0.28, 0.28, 0.29]
    }
  };

  var MAP_LIST = ['canyon', 'harbor', 'citadel'];

  var MATCH_CONFIG = {
    durationSeconds: 180,
    scoreLimitTeam: 25,
    scoreLimitFFA: 15,
    respawnSeconds: 3.5,
    maxPlayersPerRoom: 12,
    defaultBotCount: 7, // 7 bots + 1 player = 4v4 intense battle!
    netSyncHz: 20
  };

  var BOT_NAMES = [
    '幽灵猎手', '苍穹鹰眼', '铁拳装甲', '雷霆战狼',
    '赤焰风暴', '黑曜先锋', '天穹突击', '寒霜铁骑',
    '沙漠狂鲨', '长弓中队', '铁甲战神', '夜枭零号'
  ];

  var exported = {
    WORLD_HALF: WORLD_HALF,
    TEAMS: TEAMS,
    VEHICLES: VEHICLES,
    VEHICLE_LIST: VEHICLE_LIST,
    MAPS: MAPS,
    MAP_LIST: MAP_LIST,
    MATCH_CONFIG: MATCH_CONFIG,
    BOT_NAMES: BOT_NAMES
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Config = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
