(function (root) {
  /**
   * 9 distinct commuter archetypes with genuine spatial synergies:
   * - commuter: Normal office worker, loves grabbing empty seats!
   * - slim:     Tiny nimble intern, slips into tight cracks.
   * - backpack: Huge bag; tap OR slam/swipe to pop & shrink with combo!
   * - phone:    Sticky door-blocker; tap OR ram with heavy commuter to wake!
   * - coffee:   Fragile iced Americano; safe boarding = huge bonus, spill = blast!
   * - grandma:  Heavy bowling-ball shopping cart; blasts through crowds & grabs seats!
   * - lover:    Pink-heart commuter; collide 2 lovers inside car -> 💕 hug & shrink 35% +2s!
   * - garlic:   Eating garlic chive bun! Inside car emits aroma wave compressing crowd to walls!
   * - alighting: Inside car yelling "我要下车!", must be cleared out the door!
   */
  const PASSENGER_TYPES = {
    commuter: {
      label: '普通社畜',
      radius: 22,
      mass: 1.0,
      friction: 0.89,
      canSeat: true,
      color: '#38bdf8',
      hair: '#1e293b',
      lines: ['往里走走！', '全勤奖保佑', '快抢座！', '冲冲冲！']
    },
    slim: {
      label: '实习瘦子',
      radius: 16,
      mass: 0.72,
      friction: 0.91,
      canSeat: true,
      color: '#34d399',
      hair: '#334155',
      lines: ['缝里我能钻！', '缩骨功！', '带我一个']
    },
    backpack: {
      label: '双肩包侠',
      radius: 22,
      mass: 1.2,
      friction: 0.87,
      hasBackpack: true,
      canSeat: true,
      color: '#fb923c',
      hair: '#0f172a',
      lines: ['包里是电脑！', '别撞我包', '收包收包！']
    },
    phone: {
      label: '低头门神',
      radius: 23,
      mass: 1.55,
      friction: 0.62,
      isPhoneZombie: true,
      canSeat: true,
      color: '#a78bfa',
      hair: '#1e1b4b',
      lines: ['刷完这局...', '别撞我！', '让一下让一下']
    },
    coffee: {
      label: '冰美式侠',
      radius: 21,
      mass: 0.95,
      friction: 0.89,
      hasCoffee: true,
      canSeat: true,
      color: '#f472b6',
      hair: '#3f2305',
      lines: ['冰美式别撒！', '刚买的拿铁', '轻点轻点！']
    },
    grandma: {
      label: '买菜大妈',
      radius: 27,
      mass: 3.1,
      friction: 0.82,
      hasCart: true,
      canSeat: true,
      color: '#facc15',
      hair: '#cbd5e1',
      lines: ['让开让开！', '大妈冲锋！', '新鲜排骨！']
    },
    lover: {
      label: '贴贴搭子',
      radius: 21,
      mass: 0.9,
      friction: 0.9,
      isLover: true,
      canSeat: false,
      color: '#fb7185',
      hair: '#4c0519',
      lines: ['抱紧我！', '挤在一起就不占地方', '贴贴！']
    },
    garlic: {
      label: '韭菜包哥',
      radius: 22,
      mass: 1.35,
      friction: 0.88,
      isGarlic: true,
      canSeat: false,
      color: '#84cc16',
      hair: '#1a2e05',
      lines: ['刚出锅韭菜包！', '真香啊！', '大家咋都闪开了？']
    },
    alighting: {
      label: '下车乘客',
      radius: 22,
      mass: 1.05,
      friction: 0.91,
      wantsExit: true,
      canSeat: false,
      color: '#ef4444',
      hair: '#1f2937',
      lines: ['借过！下车！', '让我出去！！', '这站我下！']
    }
  };

  /**
   * 8 Roguelike Perks offered (pick 1 of 3) after each successful departure!
   */
  const PERKS = [
    {
      id: 'white_glove',
      icon: '🧤',
      name: '新宿白手套',
      tag: '推手强化',
      color: '#38bdf8',
      desc: '滑屏推手范围 +45%，推力 +55%，划过直接连环拍瘪双肩包！'
    },
    {
      id: 'turbo_launch',
      icon: '🏹',
      name: '弹射全勤靴',
      tag: '弹弓撞击',
      color: '#f97316',
      desc: '向后拉弹射速度 +40%，撞击人群自动弹开挡路门神！'
    },
    {
      id: 'megaphone',
      icon: '📣',
      name: '站台大喇叭',
      tag: '开局控场',
      color: '#a855f7',
      desc: '每站进站自动收起一半双肩包，并震醒车厢里所有低头族！'
    },
    {
      id: 'folding_stool',
      icon: '💺',
      name: '折叠小马扎',
      tag: '空间扩容',
      color: '#22c55e',
      desc: '车厢左右新增 2 个黄金抢座点，坐下体积瞬间减半！'
    },
    {
      id: 'garlic_drop',
      icon: '🧄',
      name: '自带韭菜包',
      tag: '战术压缩',
      color: '#84cc16',
      desc: '每站额外赠送 1 位韭菜包哥，扔进车厢用蒜味把全车人逼向墙角！'
    },
    {
      id: 'coffee_lid',
      icon: '☕',
      name: '防泼加固盖',
      tag: '高分护杯',
      color: '#f472b6',
      desc: '冰美式耐压翻倍几乎不撒，且每保住 1 杯结算奖励 +250 分！'
    },
    {
      id: 'wait_driver',
      icon: '⏱',
      name: '司机等我3秒',
      tag: '极限保命',
      color: '#eab308',
      desc: '每站倒计时 +5 秒，关门瞬间车厢自带强力内吸拉回边缘人！'
    },
    {
      id: 'fever_boost',
      icon: '🔥',
      name: '早高峰肾上腺',
      tag: '狂热连击',
      color: '#ef4444',
      desc: 'FEVER 狂热槽充能速度 +65%，且狂热期间全员超级软体压缩！'
    }
  ];

  /**
   * 8-Station continuous Rush Hour Roguelike Campaign (07:50 -> 09:00 Clock-in!)
   * Passengers from earlier stations STAY on the train, while some alight at each stop!
   */
  const CAMPAIGN_STATIONS = [
    {
      id: 1,
      city: '北京',
      station: '通州北苑',
      line: '八通线',
      lineColor: '#e11d48',
      timeStr: '07:50',
      subtitle: '起点热身 · 试试向后拉【弹射撞人】& 抢左右空座！',
      tip: '💡 向后拉弹射进车厢 · 撞到左右绿框直接【抢座省空间】！',
      duration: 28,
      targetIn: 7,
      targetOut: 0,
      preload: ['commuter', 'commuter', 'slim', 'backpack'],
      queue: ['commuter', 'grandma', 'backpack', 'commuter', 'lover', 'lover', 'slim', 'commuter']
    },
    {
      id: 2,
      city: '北京',
      station: '四惠东',
      line: '1号线',
      lineColor: '#dc2626',
      timeStr: '08:02',
      subtitle: '首次换乘 · 把红圈【下车乘客】先弹出去！',
      tip: '💡 两位💕贴贴搭子撞一起会拥抱缩水 +2秒！',
      duration: 30,
      targetIn: 7,
      targetOut: 2,
      preload: ['commuter', 'phone', 'backpack', 'slim'],
      queue: ['lover', 'lover', 'coffee', 'backpack', 'commuter', 'slim', 'commuter', 'backpack']
    },
    {
      id: 3,
      city: '上海',
      station: '世纪大道',
      line: '2号线',
      lineColor: '#16a34a',
      timeStr: '08:14',
      subtitle: '魔都早高峰 · 韭菜包哥登场，蒜味极限压缩！',
      tip: '💡 把🧄韭菜包哥弹进人群中央，所有人自动往墙角缩！',
      duration: 31,
      targetIn: 8,
      targetOut: 2,
      preload: ['phone', 'commuter', 'backpack', 'coffee'],
      queue: ['garlic', 'coffee', 'backpack', 'phone', 'commuter', 'lover', 'lover', 'slim', 'commuter']
    },
    {
      id: 4,
      city: '上海',
      station: '人民广场',
      line: '1/2/8号线',
      lineColor: '#ef4444',
      timeStr: '08:25',
      subtitle: '超大换乘枢纽 · 大妈保龄球撞开低头门神！',
      tip: '💡 用买菜大妈蓄力撞飞堵门低头族，顺手触发连击收包！',
      duration: 32,
      targetIn: 8,
      targetOut: 3,
      preload: ['phone', 'phone', 'backpack', 'commuter'],
      queue: ['grandma', 'backpack', 'coffee', 'lover', 'lover', 'garlic', 'slim', 'commuter', 'backpack']
    },
    {
      id: 5,
      city: '北京',
      station: '西二旗',
      line: '13号线',
      lineColor: '#f59e0b',
      timeStr: '08:36',
      subtitle: '全员双肩包码农潮 · 划屏连击拍包爽感拉满！',
      tip: '💡 空地快速划屏当推手，一键连环拍瘪所有双肩包攒 FEVER！',
      duration: 33,
      targetIn: 9,
      targetOut: 3,
      preload: ['backpack', 'backpack', 'phone', 'backpack'],
      queue: ['backpack', 'backpack', 'garlic', 'backpack', 'coffee', 'lover', 'lover', 'backpack', 'slim', 'slim']
    },
    {
      id: 6,
      city: '广州',
      station: '体育西路',
      line: '3号线',
      lineColor: '#f97316',
      timeStr: '08:44',
      subtitle: '地狱西路！海量下车与上车疯狂对冲！',
      tip: '💡 迅速疏导 4 名红圈下车乘客，每放走 1 人 +1.5 秒！',
      duration: 35,
      targetIn: 9,
      targetOut: 4,
      preload: ['grandma', 'phone', 'backpack', 'commuter'],
      queue: ['grandma', 'coffee', 'lover', 'lover', 'garlic', 'backpack', 'phone', 'slim', 'commuter', 'slim']
    },
    {
      id: 7,
      city: '深圳',
      station: '五和 · 车公庙',
      line: '5/10号线',
      lineColor: '#8b5cf6',
      timeStr: '08:52',
      subtitle: '双脚离地模式 · 冰美式与双肩包的终极炼狱！',
      tip: '💡 攒满 🔥FEVER 狂热槽，一掌把整堆人按进黄线内！',
      duration: 36,
      targetIn: 10,
      targetOut: 4,
      preload: ['backpack', 'phone', 'grandma', 'coffee'],
      queue: ['garlic', 'grandma', 'backpack', 'coffee', 'lover', 'lover', 'backpack', 'coffee', 'slim', 'slim', 'commuter']
    },
    {
      id: 8,
      city: '终点',
      station: '公司打卡站',
      line: '09:00 死线',
      lineColor: '#06b6d4',
      timeStr: '08:58',
      subtitle: '最后一站！把所有打工人带到公司保住全勤奖！',
      tip: '💡 全力冲刺！触发 FEVER + 贴贴 + 韭菜包，完美通关！',
      duration: 38,
      targetIn: 11,
      targetOut: 4,
      preload: ['backpack', 'phone', 'grandma', 'backpack'],
      queue: ['grandma', 'garlic', 'lover', 'lover', 'coffee', 'backpack', 'backpack', 'lover', 'lover', 'slim', 'slim', 'commuter']
    }
  ];

  function createEndlessStation(roundIndex) {
    const base = CAMPAIGN_STATIONS[roundIndex % CAMPAIGN_STATIONS.length];
    const pool = ['commuter', 'backpack', 'phone', 'coffee', 'slim', 'grandma', 'lover', 'garlic'];
    const targetOut = Math.min(5, 2 + Math.floor(roundIndex / 2));
    const targetIn = 9 + Math.min(5, Math.floor(roundIndex / 2));
    const queue = ['lover', 'lover'];
    if (roundIndex % 2 === 0) queue.push('garlic');
    while (queue.length < targetIn + 2) {
      queue.push(pool[(roundIndex * 5 + queue.length * 3) % pool.length]);
    }
    return {
      id: 100 + roundIndex,
      endless: true,
      round: roundIndex + 1,
      city: base.city,
      station: base.station + '·加开',
      line: base.line,
      lineColor: base.lineColor,
      timeStr: '08:' + (20 + ((roundIndex * 7) % 39)),
      subtitle: '无尽早高峰 · 第 ' + (roundIndex + 1) + ' 站连续狂飙',
      tip: '💡 连击攒 FEVER · 善用抢座、贴贴与韭菜包极限塞车！',
      duration: Math.max(28, 36 - Math.floor(roundIndex / 3)),
      targetIn: targetIn,
      targetOut: targetOut,
      preload: ['backpack', 'phone', 'commuter', 'grandma'],
      queue: queue
    };
  }

  function rollThreePerks(ownedPerks) {
    const pool = PERKS.slice();
    // Shuffle Fisher-Yates
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    // Prefer perks with lower stack count first
    pool.sort(function (a, b) {
      return ((ownedPerks && ownedPerks[a.id]) || 0) - ((ownedPerks && ownedPerks[b.id]) || 0);
    });
    return pool.slice(0, 3);
  }

  const exported = {
    PASSENGER_TYPES: PASSENGER_TYPES,
    PERKS: PERKS,
    LEVELS: CAMPAIGN_STATIONS,
    CAMPAIGN_STATIONS: CAMPAIGN_STATIONS,
    createEndlessStation: createEndlessStation,
    rollThreePerks: rollThreePerks
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.MetroGame = root.MetroGame || {};
    root.MetroGame.Levels = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
