(function (root) {
  const ROAD_WIDTH = 2200;
  const SEGMENT_LENGTH = 200;
  const RUMBLE_LENGTH = 3;
  const CAMERA_HEIGHT = 1080;
  const FIELD_OF_VIEW = 100;
  const CAMERA_DEPTH = 1 / Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);
  const DRAW_DISTANCE = 145;
  const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;

  const PAINTS = [
    { id: 'cyan', name: '霓虹青', primary: '#00E5FF', dark: '#0284C7', accent: '#E0F2FE', price: 0 },
    { id: 'crimson', name: '烈焰红', primary: '#FF2E63', dark: '#9F1239', accent: '#FFE4E6', price: 0 },
    { id: 'silver_mw', name: '极品银蓝', primary: '#E2E8F0', dark: '#64748B', accent: '#2563EB', stripe: '#1D4ED8', price: 0 },
    { id: 'violet', name: '暗夜紫', primary: '#A855F7', dark: '#581C87', accent: '#F3E8FF', price: 600 },
    { id: 'gold', name: '熔岩金', primary: '#FBBF24', dark: '#B45309', accent: '#FEF3C7', price: 900 },
    { id: 'emerald', name: '毒液绿', primary: '#10B981', dark: '#065F46', accent: '#D1FAE5', price: 1200 },
    { id: 'stealth', name: '黑曜碳', primary: '#334155', dark: '#0F172A', accent: '#F43F5E', price: 1500 }
  ];

  const NEON_GLOWS = [
    { id: 'cyan', name: '极光青', color: '#22D3EE', price: 0 },
    { id: 'magenta', name: '赛博粉', color: '#F43F5E', price: 0 },
    { id: 'violet', name: '电光紫', color: '#A855F7', price: 400 },
    { id: 'lime', name: '疾风绿', color: '#4ADE80', price: 400 },
    { id: 'gold', name: '烈日金', color: '#FACC15', price: 600 },
    { id: 'white', name: '冰晶白', color: '#F8FAFC', price: 600 }
  ];

  const CARS = [
    {
      id: 'gt86',
      name: 'GT-86 幻影',
      tier: 'STREET',
      desc: '轻量化漂移入门神车，弯道响应丝滑',
      price: 0,
      defaultPaint: 'cyan',
      defaultNeon: 'cyan',
      bodyStyle: 'coupe',
      spoiler: 'low',
      taillight: 'twin',
      baseStats: {
        topSpeed: 288,
        accel: 76,
        nitro: 74,
        handling: 82
      }
    },
    {
      id: 'rx7',
      name: 'RX-7 转子烈焰',
      tier: 'TUNER',
      desc: '街头漂移之王，漂移集气速度极快',
      price: 2200,
      defaultPaint: 'crimson',
      defaultNeon: 'magenta',
      bodyStyle: 'tuner',
      spoiler: 'gt',
      taillight: 'bar',
      baseStats: {
        topSpeed: 306,
        accel: 83,
        nitro: 84,
        handling: 90
      }
    },
    {
      id: 'gtr35',
      name: 'GTR-35 暗夜战神',
      tier: 'SPORT',
      desc: '四驱暴力弹射，高架直道爆发惊人',
      price: 4800,
      defaultPaint: 'violet',
      defaultNeon: 'violet',
      bodyStyle: 'muscle',
      spoiler: 'wide',
      taillight: 'quad',
      baseStats: {
        topSpeed: 326,
        accel: 92,
        nitro: 86,
        handling: 86
      }
    },
    {
      id: 'm3gtr',
      name: 'M3 GTR 黑名单传奇',
      tier: 'LEGEND',
      desc: '银蓝涂装街头传说，警匪追击无往不利',
      price: 8500,
      defaultPaint: 'silver_mw',
      defaultNeon: 'cyan',
      bodyStyle: 'gt',
      spoiler: 'high_wing',
      taillight: 'blade',
      baseStats: {
        topSpeed: 344,
        accel: 94,
        nitro: 94,
        handling: 95
      }
    },
    {
      id: 'valkyrie',
      name: 'Valkyrie 幽灵超跑',
      tier: 'HYPER',
      desc: '碳纤维终极怪兽，氮气全开突破 400+',
      price: 14500,
      defaultPaint: 'gold',
      defaultNeon: 'gold',
      bodyStyle: 'hyper',
      spoiler: 'active',
      taillight: 'hyper_bar',
      baseStats: {
        topSpeed: 368,
        accel: 99,
        nitro: 100,
        handling: 97
      }
    }
  ];

  const UPGRADES = [
    { key: 'engine', name: '引擎', subtitle: '提升最高极速', maxLevel: 5, baseCost: 550, stepCost: 480, statGain: 8 },
    { key: 'turbo', name: '涡轮', subtitle: '增强起步与再加速', maxLevel: 5, baseCost: 500, stepCost: 440, statGain: 4 },
    { key: 'nitro', name: '氮气', subtitle: '提升氮气爆发与充能', maxLevel: 5, baseCost: 480, stepCost: 420, statGain: 5 },
    { key: 'handling', name: '底盘', subtitle: '增强过弯抓地与漂移稳定', maxLevel: 5, baseCost: 460, stepCost: 400, statGain: 4 }
  ];

  const TRACKS = [
    {
      id: 'neon_bay',
      name: '霓虹海湾',
      subtitle: '滨海合成波大道 · 霓虹棕榈',
      difficulty: 1,
      laps: 2,
      rivals: 5,
      trafficDensity: 0.48,
      policeEnabled: false,
      baseReward: 950,
      unlockStars: 0,
      theme: {
        skyTop: '#0B102E',
        skyMid: '#2D1B54',
        skyHorizon: '#FF4F8B',
        sunColor: '#FDE047',
        sunGlow: 'rgba(255, 79, 139, 0.45)',
        sunStyle: 'synthwave',
        mountainFar: '#1E1B4B',
        mountainNear: '#311042',
        cityColor: '#120C29',
        cityWindow: '#22D3EE',
        groundLight: '#151232',
        groundDark: '#100D26',
        roadLight: '#28273B',
        roadDark: '#232234',
        rumbleLight: '#FF2E63',
        rumbleDark: '#22D3EE',
        laneColor: 'rgba(224, 242, 254, 0.72)',
        fogColor: '#2D1B54',
        propSet: 'palm_neon',
        rain: false,
        wetRoad: false
      },
      layout: [
        { type: 'straight', len: 55 },
        { type: 'curve', enter: 15, hold: 35, leave: 15, curve: 2.3, hill: 18 },
        { type: 'straight', len: 30, hill: -12 },
        { type: 'curve', enter: 14, hold: 30, leave: 14, curve: -2.8, hill: 10 },
        { type: 'hill', enter: 18, hold: 24, leave: 18, hill: 34 },
        { type: 'curve', enter: 16, hold: 42, leave: 16, curve: 3.1, hill: -26 },
        { type: 'tunnel', len: 42, curve: -1.4 },
        { type: 'straight', len: 45, hill: 0 }
      ]
    },
    {
      id: 'midnight_express',
      name: '午夜高架',
      subtitle: '赛博市中心高架 · 霓虹隧道',
      difficulty: 2,
      laps: 2,
      rivals: 5,
      trafficDensity: 0.62,
      policeEnabled: true,
      policeHeatStart: 1,
      baseReward: 1350,
      unlockStars: 0,
      theme: {
        skyTop: '#040814',
        skyMid: '#0D1B38',
        skyHorizon: '#0EA5E9',
        sunColor: '#E0F2FE',
        sunGlow: 'rgba(56, 189, 248, 0.3)',
        sunStyle: 'moon',
        mountainFar: '#0B1328',
        mountainNear: '#0F1C3A',
        cityColor: '#070E20',
        cityWindow: '#38BDF8',
        groundLight: '#0B1324',
        groundDark: '#080E1B',
        roadLight: '#232B3A',
        roadDark: '#1E2533',
        rumbleLight: '#38BDF8',
        rumbleDark: '#F8FAFC',
        laneColor: 'rgba(125, 211, 252, 0.78)',
        fogColor: '#0D1B38',
        propSet: 'cyber_city',
        rain: false,
        wetRoad: false
      },
      layout: [
        { type: 'straight', len: 45 },
        { type: 'curve', enter: 12, hold: 26, leave: 12, curve: -3.2, hill: 14 },
        { type: 'tunnel', len: 48, curve: 1.8 },
        { type: 'curve', enter: 12, hold: 24, leave: 12, curve: 3.8, hill: -18 },
        { type: 'curve', enter: 10, hold: 22, leave: 10, curve: -3.6, hill: 22 },
        { type: 'straight', len: 36, hill: -18 },
        { type: 'tunnel', len: 38, curve: -2.2 },
        { type: 'curve', enter: 14, hold: 34, leave: 14, curve: 3.0, hill: 12 },
        { type: 'straight', len: 42 }
      ]
    },
    {
      id: 'sunset_touge',
      name: '秋名落日',
      subtitle: '黄金山道发卡弯 · 连续漂移',
      difficulty: 3,
      laps: 2,
      rivals: 5,
      trafficDensity: 0.44,
      policeEnabled: false,
      baseReward: 1800,
      unlockStars: 1,
      theme: {
        skyTop: '#23112B',
        skyMid: '#7C2D12',
        skyHorizon: '#FB923C',
        sunColor: '#FEF08A',
        sunGlow: 'rgba(251, 146, 60, 0.5)',
        sunStyle: 'sunset',
        mountainFar: '#431407',
        mountainNear: '#2E1018',
        cityColor: '#1E1117',
        cityWindow: '#FDBA74',
        groundLight: '#2A1C16',
        groundDark: '#211511',
        roadLight: '#312E38',
        roadDark: '#292630',
        rumbleLight: '#EF4444',
        rumbleDark: '#F8FAFC',
        laneColor: 'rgba(254, 240, 138, 0.78)',
        fogColor: '#7C2D12',
        propSet: 'touge_pine',
        rain: false,
        wetRoad: false
      },
      layout: [
        { type: 'straight', len: 40, hill: 20 },
        { type: 'curve', enter: 10, hold: 30, leave: 10, curve: 4.5, hill: 24 },
        { type: 'curve', enter: 10, hold: 32, leave: 10, curve: -4.8, hill: -20 },
        { type: 'hill', enter: 14, hold: 20, leave: 14, hill: 42 },
        { type: 'curve', enter: 10, hold: 28, leave: 10, curve: 5.0, hill: -32 },
        { type: 'curve', enter: 10, hold: 28, leave: 10, curve: -4.4, hill: -18 },
        { type: 'curve', enter: 12, hold: 36, leave: 12, curve: 3.9, hill: 16 },
        { type: 'straight', len: 44, hill: -12 }
      ]
    },
    {
      id: 'rainy_harbor',
      name: '暴雨码头',
      subtitle: '湿滑倒影港口 · 霓虹雨夜',
      difficulty: 4,
      laps: 2,
      rivals: 5,
      trafficDensity: 0.68,
      policeEnabled: true,
      policeHeatStart: 1,
      baseReward: 2300,
      unlockStars: 2,
      theme: {
        skyTop: '#030712',
        skyMid: '#0F172A',
        skyHorizon: '#14B8A6',
        sunColor: '#99F6E4',
        sunGlow: 'rgba(20, 184, 166, 0.25)',
        sunStyle: 'mist',
        mountainFar: '#0B1120',
        mountainNear: '#111827',
        cityColor: '#060C18',
        cityWindow: '#2DD4BF',
        groundLight: '#0B1622',
        groundDark: '#07101A',
        roadLight: '#1B2838',
        roadDark: '#162130',
        rumbleLight: '#2DD4BF',
        rumbleDark: '#F43F5E',
        laneColor: 'rgba(153, 246, 228, 0.72)',
        fogColor: '#0F172A',
        propSet: 'harbor_crane',
        rain: true,
        wetRoad: true
      },
      layout: [
        { type: 'straight', len: 42 },
        { type: 'curve', enter: 12, hold: 26, leave: 12, curve: -4.1, hill: 10 },
        { type: 'curve', enter: 10, hold: 24, leave: 10, curve: 4.3, hill: -14 },
        { type: 'tunnel', len: 44, curve: 2.0 },
        { type: 'curve', enter: 12, hold: 30, leave: 12, curve: -4.6, hill: 22 },
        { type: 'straight', len: 34, hill: -20 },
        { type: 'curve', enter: 10, hold: 32, leave: 10, curve: 4.7, hill: 12 },
        { type: 'curve', enter: 12, hold: 26, leave: 12, curve: -3.5, hill: -10 },
        { type: 'straight', len: 40 }
      ]
    },
    {
      id: 'red_canyon',
      name: '赤红峡谷',
      subtitle: '荒漠极速直道 · 盲坡飞跃',
      difficulty: 4,
      laps: 2,
      rivals: 5,
      trafficDensity: 0.65,
      policeEnabled: true,
      policeHeatStart: 2,
      baseReward: 2900,
      unlockStars: 4,
      theme: {
        skyTop: '#1C0D1B',
        skyMid: '#7F1D1D',
        skyHorizon: '#F59E0B',
        sunColor: '#FEF3C7',
        sunGlow: 'rgba(245, 158, 11, 0.5)',
        sunStyle: 'sunset',
        mountainFar: '#581C1C',
        mountainNear: '#3B1111',
        cityColor: '#2A0E0E',
        cityWindow: '#FCD34D',
        groundLight: '#4A1D15',
        groundDark: '#3B1610',
        roadLight: '#2E2628',
        roadDark: '#261F21',
        rumbleLight: '#F59E0B',
        rumbleDark: '#FFFBEB',
        laneColor: 'rgba(253, 224, 71, 0.82)',
        fogColor: '#7F1D1D',
        propSet: 'canyon_mesa',
        rain: false,
        wetRoad: false
      },
      layout: [
        { type: 'straight', len: 60 },
        { type: 'hill', enter: 16, hold: 22, leave: 16, hill: 48 },
        { type: 'curve', enter: 12, hold: 32, leave: 12, curve: 4.2, hill: -36 },
        { type: 'straight', len: 48, hill: 14 },
        { type: 'curve', enter: 10, hold: 30, leave: 10, curve: -4.9, hill: 28 },
        { type: 'hill', enter: 14, hold: 18, leave: 14, hill: -40 },
        { type: 'tunnel', len: 46, curve: -2.4 },
        { type: 'curve', enter: 12, hold: 34, leave: 12, curve: 4.4, hill: 16 },
        { type: 'straight', len: 50 }
      ]
    },
    {
      id: 'dawn_blacklist',
      name: '黎明黑名单',
      subtitle: '终极通缉对决 · 警匪围剿',
      difficulty: 5,
      laps: 3,
      rivals: 5,
      trafficDensity: 0.78,
      policeEnabled: true,
      policeHeatStart: 2,
      baseReward: 4200,
      unlockStars: 6,
      theme: {
        skyTop: '#09091A',
        skyMid: '#3B0764',
        skyHorizon: '#EC4899',
        sunColor: '#FDE68A',
        sunGlow: 'rgba(236, 72, 153, 0.5)',
        sunStyle: 'synthwave',
        mountainFar: '#270B44',
        mountainNear: '#1A0830',
        cityColor: '#0E061D',
        cityWindow: '#F472B6',
        groundLight: '#170B2A',
        groundDark: '#110720',
        roadLight: '#231D34',
        roadDark: '#1C172B',
        rumbleLight: '#F43F5E',
        rumbleDark: '#38BDF8',
        laneColor: 'rgba(244, 114, 182, 0.8)',
        fogColor: '#3B0764',
        propSet: 'cyber_city',
        rain: false,
        wetRoad: true
      },
      layout: [
        { type: 'straight', len: 45 },
        { type: 'curve', enter: 10, hold: 28, leave: 10, curve: 4.6, hill: 20 },
        { type: 'curve', enter: 10, hold: 28, leave: 10, curve: -5.2, hill: -24 },
        { type: 'tunnel', len: 45, curve: 2.6 },
        { type: 'hill', enter: 14, hold: 20, leave: 14, hill: 44 },
        { type: 'curve', enter: 10, hold: 34, leave: 10, curve: 5.3, hill: -34 },
        { type: 'straight', len: 38, hill: 14 },
        { type: 'curve', enter: 10, hold: 32, leave: 10, curve: -4.9, hill: -16 },
        { type: 'tunnel', len: 36, curve: -2.0 },
        { type: 'straight', len: 48 }
      ]
    }
  ];

  function getCarById(id) {
    for (let i = 0; i < CARS.length; i++) {
      if (CARS[i].id === id) return CARS[i];
    }
    return CARS[0];
  }

  function getPaintById(id) {
    for (let i = 0; i < PAINTS.length; i++) {
      if (PAINTS[i].id === id) return PAINTS[i];
    }
    return PAINTS[0];
  }

  function getNeonById(id) {
    for (let i = 0; i < NEON_GLOWS.length; i++) {
      if (NEON_GLOWS[i].id === id) return NEON_GLOWS[i];
    }
    return NEON_GLOWS[0];
  }

  function getTrackById(id) {
    for (let i = 0; i < TRACKS.length; i++) {
      if (TRACKS[i].id === id) return TRACKS[i];
    }
    return TRACKS[0];
  }

  function getUpgradeCost(upgDef, currentLevel) {
    return upgDef.baseCost + currentLevel * upgDef.stepCost;
  }

  function computeCarEffectiveStats(carId, upgradesMap) {
    const car = getCarById(carId);
    const u = (upgradesMap && upgradesMap[car.id]) || { engine: 0, turbo: 0, nitro: 0, handling: 0 };
    const topSpeedKmh = car.baseStats.topSpeed + (u.engine || 0) * 8;
    const accel = Math.min(125, car.baseStats.accel + (u.turbo || 0) * 4);
    const nitro = Math.min(130, car.baseStats.nitro + (u.nitro || 0) * 5);
    const handling = Math.min(125, car.baseStats.handling + (u.handling || 0) * 4);
    return {
      topSpeedKmh: topSpeedKmh,
      nitroSpeedKmh: Math.round(topSpeedKmh * (1.22 + (nitro - 70) * 0.0018)),
      accel: accel,
      nitro: nitro,
      handling: handling,
      levels: {
        engine: u.engine || 0,
        turbo: u.turbo || 0,
        nitro: u.nitro || 0,
        handling: u.handling || 0
      }
    };
  }

  const exported = {
    ROAD_WIDTH: ROAD_WIDTH,
    SEGMENT_LENGTH: SEGMENT_LENGTH,
    RUMBLE_LENGTH: RUMBLE_LENGTH,
    CAMERA_HEIGHT: CAMERA_HEIGHT,
    FIELD_OF_VIEW: FIELD_OF_VIEW,
    CAMERA_DEPTH: CAMERA_DEPTH,
    DRAW_DISTANCE: DRAW_DISTANCE,
    PLAYER_Z: PLAYER_Z,
    PAINTS: PAINTS,
    NEON_GLOWS: NEON_GLOWS,
    CARS: CARS,
    UPGRADES: UPGRADES,
    TRACKS: TRACKS,
    getCarById: getCarById,
    getPaintById: getPaintById,
    getNeonById: getNeonById,
    getTrackById: getTrackById,
    getUpgradeCost: getUpgradeCost,
    computeCarEffectiveStats: computeCarEffectiveStats
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Config = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
