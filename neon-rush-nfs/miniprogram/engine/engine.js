(function (root) {
  const KMH_TO_WORLD = 28;
  const RIVAL_NAMES = ['RAZOR', 'BLADE', 'KIRA', 'VEX', 'NOVA'];
  const RIVAL_COLORS = [
    { primary: '#F43F5E', dark: '#881337', accent: '#FDA4AF' },
    { primary: '#A855F7', dark: '#581C87', accent: '#E9D5FF' },
    { primary: '#FACC15', dark: '#A16207', accent: '#FEF08A' },
    { primary: '#10B981', dark: '#065F46', accent: '#A7F3D0' },
    { primary: '#FB923C', dark: '#9A3412', accent: '#FED7AA' }
  ];
  const TRAFFIC_TYPES = [
    { kind: 'sedan', width: 0.34, speedMin: 108, speedMax: 148, colors: ['#94A3B8', '#60A5FA', '#E2E8F0', '#F87171', '#34D399'] },
    { kind: 'sport', width: 0.35, speedMin: 138, speedMax: 180, colors: ['#FBBF24', '#38BDF8', '#FB7185', '#C084FC'] },
    { kind: 'van', width: 0.38, speedMin: 95, speedMax: 132, colors: ['#CBD5E1', '#FDE68A', '#7DD3FC'] },
    { kind: 'truck', width: 0.44, speedMin: 82, speedMax: 112, colors: ['#64748B', '#475569', '#0EA5E9'] }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrapZ(z, total) {
    let r = z % total;
    if (r < 0) r += total;
    return r;
  }

  function createDefaultProfile() {
    return {
      cash: 1200,
      selectedCar: 'gt86',
      ownedCars: ['gt86'],
      upgrades: {
        gt86: { engine: 0, turbo: 0, nitro: 0, handling: 0 }
      },
      carPaints: {
        gt86: 'cyan'
      },
      carNeons: {
        gt86: 'cyan'
      },
      ownedPaints: ['cyan', 'crimson', 'silver_mw'],
      ownedNeons: ['cyan', 'magenta'],
      trackStars: {},
      trackBestTimes: {},
      bestPursuitBounty: 0,
      bestPursuitTakedowns: 0,
      dailyBest: {}
    };
  }

  function normalizeProfile(saved) {
    const def = createDefaultProfile();
    if (!saved || typeof saved !== 'object') return def;
    const p = Object.assign({}, def, saved);
    if (!Array.isArray(p.ownedCars) || p.ownedCars.indexOf('gt86') === -1) {
      p.ownedCars = ['gt86'];
    }
    if (!p.upgrades || typeof p.upgrades !== 'object') p.upgrades = def.upgrades;
    if (!p.carPaints || typeof p.carPaints !== 'object') p.carPaints = def.carPaints;
    if (!p.carNeons || typeof p.carNeons !== 'object') p.carNeons = def.carNeons;
    if (!Array.isArray(p.ownedPaints)) p.ownedPaints = def.ownedPaints.slice();
    if (!Array.isArray(p.ownedNeons)) p.ownedNeons = def.ownedNeons.slice();
    if (!p.trackStars || typeof p.trackStars !== 'object') p.trackStars = {};
    if (!p.trackBestTimes || typeof p.trackBestTimes !== 'object') p.trackBestTimes = {};
    if (!p.dailyBest || typeof p.dailyBest !== 'object') p.dailyBest = {};
    p.cash = Math.max(0, Math.floor(Number(p.cash) || 0));
    return p;
  }

  function getTotalStars(profile) {
    let total = 0;
    const map = (profile && profile.trackStars) || {};
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
      total += Number(map[keys[i]]) || 0;
    }
    return total;
  }

  function createRaceSession(opts) {
    const config = opts.config;
    const trackApi = opts.trackApi;
    const prng = opts.prng;
    const mode = opts.mode || 'race'; // 'race' | 'pursuit' | 'daily' | 'demo'
    const profile = normalizeProfile(opts.profile);
    const car = config.getCarById(profile.selectedCar);
    const stats = config.computeCarEffectiveStats(car.id, profile.upgrades);
    const paint = config.getPaintById((profile.carPaints && profile.carPaints[car.id]) || car.defaultPaint);
    const neon = config.getNeonById((profile.carNeons && profile.carNeons[car.id]) || car.defaultNeon);

    let track;
    let seed;
    if (mode === 'daily') {
      seed = prng.getDailySeed(opts.dateObj);
      track = trackApi.buildDailyTrack(config, prng, opts.dateObj);
    } else if (mode === 'pursuit') {
      const tDef = config.getTrackById(opts.trackId || 'midnight_express');
      seed = Date.now() ^ 0x51a7;
      track = trackApi.buildTrack(tDef, config, prng, 'pursuit_' + tDef.id);
    } else {
      const tDef = config.getTrackById(opts.trackId || 'neon_bay');
      seed = prng.hashString(tDef.id + '_' + mode);
      track = trackApi.buildTrack(tDef, config, prng, seed);
    }

    const rng = prng.createRng(seed + 1337);
    const totalLaps = mode === 'race' ? track.def.laps || 2 : 999;

    // Spawn Traffic
    const traffic = [];
    const density = mode === 'demo' ? 0.35 : track.def.trafficDensity || 0.55;
    const trafficCount = Math.max(12, Math.floor((track.segments.length / 26) * density));
    const lanes = [-0.66, 0, 0.66];
    for (let i = 0; i < trafficCount; i++) {
      const tType = TRAFFIC_TYPES[Math.floor(rng() * TRAFFIC_TYPES.length)];
      const laneIdx = Math.floor(rng() * lanes.length);
      const baseZ = ((i + 1.4) / (trafficCount + 1)) * track.totalLength;
      const spdKmh = tType.speedMin + rng() * (tType.speedMax - tType.speedMin);
      traffic.push({
        id: 'tf_' + i,
        kind: tType.kind,
        width: tType.width,
        color: tType.colors[Math.floor(rng() * tType.colors.length)],
        x: lanes[laneIdx] + (rng() - 0.5) * 0.08,
        targetX: lanes[laneIdx],
        z: wrapZ(baseZ + 5200, track.totalLength),
        speed: spdKmh * KMH_TO_WORLD,
        nearMissed: false,
        nearMissCooldown: 0,
        laneTimer: 1.5 + rng() * 4
      });
    }

    // Spawn Rivals
    const rivals = [];
    const rivalCount = mode === 'race' ? track.def.rivals || 5 : mode === 'daily' ? 3 : 0;
    const diffScale = 0.84 + (track.def.difficulty - 1) * 0.048;
    for (let i = 0; i < rivalCount; i++) {
      const rankFactor = 1 - i * 0.035;
      const baseTop = (252 + track.def.difficulty * 15) * rankFactor * diffScale;
      rivals.push({
        id: 'rv_' + i,
        name: RIVAL_NAMES[i % RIVAL_NAMES.length],
        palette: RIVAL_COLORS[i % RIVAL_COLORS.length],
        x: (i % 2 === 0 ? -0.45 : 0.45),
        targetX: (i % 2 === 0 ? -0.45 : 0.45),
        z: 1800 + i * 1650,
        totalDist: 1800 + i * 1650,
        speed: 0,
        baseTopSpeed: baseTop * KMH_TO_WORLD,
        laneTimer: 1 + rng() * 2.5,
        nitroTimer: 0,
        finished: false,
        finishTime: 0
      });
    }

    // Rain particles for Rainy Harbor
    const rainDrops = [];
    if (track.theme.rain) {
      for (let i = 0; i < 64; i++) {
        rainDrops.push({
          x: rng() * 390,
          y: rng() * 844,
          len: 14 + rng() * 18,
          spd: 620 + rng() * 320
        });
      }
    }

    const policeEnabled = mode === 'pursuit' || (mode === 'race' && !!track.def.policeEnabled) || mode === 'daily';
    const initialHeat = mode === 'pursuit' ? 1.2 : policeEnabled ? (track.def.policeHeatStart || 0.4) : 0;

    const state = {
      mode: mode,
      track: track,
      car: car,
      stats: stats,
      paint: paint,
      neon: neon,
      rng: rng,
      phase: mode === 'demo' ? 'racing' : 'countdown', // 'countdown' | 'racing' | 'finished' | 'busted'
      countdown: mode === 'demo' ? 0 : 2.7,
      lastCountdownInt: 3,
      time: 0,
      timeLeft: mode === 'daily' ? 60 : mode === 'pursuit' ? 32 : 0,

      // Player Kinematics
      position: 0, // wrapped track Z
      totalDist: 0,
      lap: 1,
      totalLaps: totalLaps,
      playerX: 0, // -1..1 road width (beyond +/-1 is offroad)
      speed: mode === 'demo' ? 230 * KMH_TO_WORLD : 0,
      kmh: mode === 'demo' ? 230 : 0,
      gear: 1,
      rpm: 0.2,
      steerSmooth: 0,
      visualTilt: 0,

      // Drift mechanics
      drifting: false,
      driftDir: 0,
      driftAngle: 0,
      driftDuration: 0,
      driftChainScore: 0,
      driftBoostTimer: 0,
      totalDriftScore: 0,

      // Nitro / NOS
      nos: 60, // 0..100
      nitroActive: false,
      nitroBurstTimer: 0,
      fovDynamic: config.FIELD_OF_VIEW,

      // Slipstream
      slipstream: false,
      slipstreamAmount: 0,

      // Combos & Scoring
      score: 0,
      bounty: 0,
      combo: 1,
      comboTimer: 0,
      nearMissCount: 0,
      takedownCount: 0,
      topSpeedReached: 0,
      crashCount: 0,
      invulnTimer: 0,
      hitFlash: 0,
      shake: 0,
      bgSkyOffset: 0,
      bgCityOffset: 0,
      bgHillOffset: 0,

      // Race Rank
      rank: rivalCount + 1,
      totalRacers: rivalCount + 1,

      // Police & Heat
      policeEnabled: policeEnabled,
      heat: initialHeat, // 0..5
      heatLevel: Math.max(0, Math.floor(initialHeat)),
      police: [],
      policeSpawnTimer: mode === 'pursuit' ? 2.5 : 8.5,
      bustProgress: 0, // 0..100
      sirenPhase: 0,
      policeWarning: false,

      // Entities & FX
      traffic: traffic,
      rivals: rivals,
      particles: [],
      popups: [],
      rainDrops: rainDrops,
      lastCheckpointIdx: -1,
      checkpointFlash: 0,
      events: [],
      result: null
    };

    return state;
  }

  function pushPopup(s, text, color, subtext) {
    s.popups.push({
      text: text,
      subtext: subtext || '',
      color: color || '#22D3EE',
      life: 1.35,
      maxLife: 1.35,
      yOffset: 0
    });
    if (s.popups.length > 5) s.popups.shift();
  }

  function spawnParticle(s, kind, x, y, vx, vy, color, size, life) {
    if (s.particles.length >= 90) return;
    s.particles.push({
      kind: kind,
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      color: color,
      size: size,
      life: life,
      maxLife: life
    });
  }

  function triggerNitroTap(s) {
    if (s.phase !== 'racing') return false;
    if (s.nos >= 12) {
      s.nitroBurstTimer = Math.max(s.nitroBurstTimer, 1.15);
      return true;
    }
    return false;
  }

  function spawnPoliceCar(s, ahead) {
    if (s.police.length >= (s.mode === 'pursuit' ? 3 : 1)) return;
    const rng = s.rng;
    const offsetZ = ahead ? 21000 : -2200;
    const lane = rng() > 0.5 ? 0.55 : -0.55;
    s.police.push({
      id: 'cop_' + Math.floor(rng() * 100000),
      x: lane,
      targetX: lane,
      z: wrapZ(s.position + offsetZ, s.track.totalLength),
      relZ: offsetZ,
      speed: Math.max(s.speed * 0.92, 180 * KMH_TO_WORLD),
      role: ahead ? 'roadblock' : 'chaser',
      hp: 100,
      wrecked: false,
      wreckTimer: 0,
      spinVel: 0,
      ramCooldown: 0,
      sirenOffset: rng() * Math.PI * 2
    });
    s.events.push({ type: 'police_spawn' });
    pushPopup(s, '警车介入 PURSUIT!', '#F43F5E', 'HEAT Lv.' + Math.max(1, Math.floor(s.heat)));
  }

  function computeGearAndRpm(kmh, topKmh, nitroActive) {
    const ratio = clamp(kmh / Math.max(180, topKmh), 0, 1.35);
    const thresholds = [0, 0.19, 0.37, 0.56, 0.74, 0.91, 1.5];
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (ratio >= thresholds[g - 1]) gear = g;
    }
    const low = thresholds[gear - 1];
    const high = thresholds[gear];
    const segPct = clamp((ratio - low) / Math.max(0.05, high - low), 0, 1);
    const rpm = clamp(0.28 + segPct * 0.68 + (nitroActive ? 0.08 : 0), 0.16, 1.0);
    return { gear: gear, rpm: rpm };
  }

  function finalizeSession(s, config, reason) {
    if (s.phase === 'finished' || s.phase === 'busted') return;
    s.phase = reason === 'busted' ? 'busted' : 'finished';
    s.nitroActive = false;
    s.drifting = false;

    const baseReward = s.track.def.baseReward || 1000;
    let rankBonus = 0;
    let stars = 0;
    if (s.mode === 'race') {
      if (s.rank === 1) {
        rankBonus = baseReward;
        stars = 3;
      } else if (s.rank === 2) {
        rankBonus = Math.round(baseReward * 0.72);
        stars = 2;
      } else if (s.rank === 3) {
        rankBonus = Math.round(baseReward * 0.5);
        stars = 1;
      } else {
        rankBonus = Math.round(baseReward * 0.25);
        stars = 0;
      }
    } else if (s.mode === 'pursuit') {
      rankBonus = Math.round(s.bounty * 0.22);
      if (reason === 'busted') rankBonus = Math.round(rankBonus * 0.45);
    } else if (s.mode === 'daily') {
      rankBonus = Math.round(400 + s.score * 0.08);
    }

    const driftCash = Math.round(s.totalDriftScore * 0.05);
    const nearMissCash = s.nearMissCount * 45;
    const takedownCash = s.takedownCount * 220;
    const totalCash = Math.max(120, rankBonus + driftCash + nearMissCash + takedownCash);

    s.result = {
      reason: reason,
      mode: s.mode,
      trackId: s.track.id,
      trackName: s.track.name,
      rank: s.rank,
      totalRacers: s.totalRacers,
      stars: stars,
      time: s.time,
      score: Math.round(s.score),
      bounty: Math.round(s.bounty),
      driftScore: Math.round(s.totalDriftScore),
      nearMissCount: s.nearMissCount,
      takedownCount: s.takedownCount,
      topSpeedKmh: Math.round(s.topSpeedReached),
      heatLevel: s.heatLevel,
      cashEarned: totalCash,
      breakdown: {
        rankBonus: rankBonus,
        driftCash: driftCash,
        nearMissCash: nearMissCash,
        takedownCash: takedownCash
      },
      doubledByAd: false
    };

    s.events.push({
      type: reason === 'busted' ? 'busted' : 'finish',
      rank: s.rank,
      stars: stars
    });
  }

  function step(s, dt, input, config, trackApi) {
    s.events.length = 0;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    s.sirenPhase += safeDt * 9;

    // Update rain
    if (s.rainDrops.length > 0) {
      for (let i = 0; i < s.rainDrops.length; i++) {
        const rd = s.rainDrops[i];
        rd.y += rd.spd * safeDt;
        rd.x -= rd.spd * 0.16 * safeDt;
        if (rd.y > 860) {
          rd.y = -20;
          rd.x = s.rng() * 440;
        }
        if (rd.x < -20) rd.x += 430;
      }
    }

    // Update particles & popups even during finish/countdown
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.life -= safeDt;
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      if (pt.life <= 0) s.particles.splice(i, 1);
    }
    for (let i = s.popups.length - 1; i >= 0; i--) {
      const pop = s.popups[i];
      pop.life -= safeDt;
      pop.yOffset -= 26 * safeDt;
      if (pop.life <= 0) s.popups.splice(i, 1);
    }

    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - safeDt * 2.8);
    if (s.checkpointFlash > 0) s.checkpointFlash = Math.max(0, s.checkpointFlash - safeDt * 2.1);
    if (s.shake > 0) s.shake = Math.max(0, s.shake - safeDt * 24);
    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - safeDt);

    // Demo attract mode (live highway showcase in Title screen)
    if (s.mode === 'demo') {
      const seg = trackApi.findSegment(s.track, s.position + config.PLAYER_Z);
      s.speed = 235 * KMH_TO_WORLD;
      s.kmh = 235;
      s.position = wrapZ(s.position + s.speed * safeDt, s.track.totalLength);
      s.playerX += (Math.sin(s.time * 0.9) * 0.35 - s.playerX) * safeDt * 2.2;
      s.steerSmooth = -seg.curve * 0.08;
      s.visualTilt = s.steerSmooth * 0.4;
      s.time += safeDt;
      s.bgSkyOffset += seg.curve * 0.001 * (s.speed / (300 * KMH_TO_WORLD));
      s.bgHillOffset += seg.curve * 0.002 * (s.speed / (300 * KMH_TO_WORLD));
      s.bgCityOffset += seg.curve * 0.0038 * (s.speed / (300 * KMH_TO_WORLD));
      for (let i = 0; i < s.traffic.length; i++) {
        const tf = s.traffic[i];
        tf.z = wrapZ(tf.z + tf.speed * safeDt, s.track.totalLength);
      }
      return s;
    }

    // Countdown Phase
    if (s.phase === 'countdown') {
      s.countdown -= safeDt;
      const curInt = Math.ceil(s.countdown);
      if (curInt < s.lastCountdownInt && curInt >= 0) {
        s.lastCountdownInt = curInt;
        s.events.push({ type: 'countdown', value: curInt });
      }
      // Engine revving during countdown
      s.rpm = 0.35 + Math.abs(Math.sin(s.countdown * 5)) * 0.35;
      if (s.countdown <= 0) {
        s.phase = 'racing';
        s.events.push({ type: 'countdown', value: 0 });
        pushPopup(s, 'GO! 极速狂飙', '#22D3EE', s.track.name);
      }
      return s;
    }

    // Coasting down after finish/busted
    if (s.phase === 'finished' || s.phase === 'busted') {
      s.speed = Math.max(0, s.speed - 2800 * safeDt);
      s.kmh = s.speed / KMH_TO_WORLD;
      s.position = wrapZ(s.position + s.speed * safeDt, s.track.totalLength);
      s.rpm = Math.max(0.15, s.rpm - safeDt * 0.6);
      return s;
    }

    // ===== ACTIVE RACING PHASE =====
    s.time += safeDt;
    if (s.mode === 'daily' || s.mode === 'pursuit') {
      s.timeLeft -= safeDt;
      if (s.timeLeft <= 0) {
        s.timeLeft = 0;
        finalizeSession(s, config, s.mode === 'pursuit' ? 'escaped_timeout' : 'time_up');
        return s;
      }
    }

    const steerRaw = clamp((input && input.steer) || 0, -1, 1);
    const driftPressed = !!(input && input.drift);
    const nitroPressed = !!(input && input.nitro);
    const brakePressed = !!(input && input.brake);

    const playerSeg = trackApi.findSegment(s.track, s.position + config.PLAYER_Z);
    const maxNormalSpeed = s.stats.topSpeedKmh * KMH_TO_WORLD;
    const maxNitroSpeed = s.stats.nitroSpeedKmh * KMH_TO_WORLD;
    const handlingFactor = 0.85 + (s.stats.handling - 70) * 0.008;
    const accelFactor = 0.85 + (s.stats.accel - 70) * 0.011;
    const nitroStatFactor = 0.85 + (s.stats.nitro - 70) * 0.01;

    // Nitro activation
    if (s.nitroBurstTimer > 0) s.nitroBurstTimer = Math.max(0, s.nitroBurstTimer - safeDt);
    const wantNitro = nitroPressed || s.nitroBurstTimer > 0;
    if (wantNitro && s.nos > 1.5 && !brakePressed) {
      if (!s.nitroActive) {
        s.events.push({ type: 'nitro_start' });
      }
      s.nitroActive = true;
      const drainRate = 29 / nitroStatFactor;
      s.nos = Math.max(0, s.nos - drainRate * safeDt);
      if (s.nos <= 0.5) {
        s.nitroActive = false;
        s.nitroBurstTimer = 0;
      }
    } else {
      s.nitroActive = false;
      s.nos = Math.min(100, s.nos + 2.4 * nitroStatFactor * safeDt);
    }

    // Drift state machine
    const canDrift = s.kmh > 115 && (Math.abs(steerRaw) > 0.18 || Math.abs(playerSeg.curve) > 1.5);
    if (driftPressed && canDrift) {
      if (!s.drifting) {
        s.drifting = true;
        s.driftDir = Math.abs(steerRaw) > 0.15 ? (steerRaw > 0 ? 1 : -1) : (playerSeg.curve >= 0 ? 1 : -1);
        s.driftDuration = 0;
        s.driftChainScore = 0;
      } else if (Math.abs(steerRaw) > 0.32 && (steerRaw > 0 ? 1 : -1) !== s.driftDir && s.driftDuration < 0.25) {
        s.driftDir = steerRaw > 0 ? 1 : -1;
      }
      s.driftDuration += safeDt;
      const targetAngle = s.driftDir * (0.52 + Math.min(0.45, Math.abs(steerRaw) * 0.45 + Math.abs(playerSeg.curve) * 0.06));
      s.driftAngle += (targetAngle - s.driftAngle) * Math.min(1, safeDt * 9);

      // Drift charges NOS & builds Drift Score!
      const curveBonus = 1 + Math.min(1.4, Math.abs(playerSeg.curve) * 0.24);
      const driftPts = (180 + s.kmh * 1.1) * curveBonus * safeDt;
      s.driftChainScore += driftPts;
      s.totalDriftScore += driftPts;
      s.score += driftPts * s.combo;
      s.bounty += driftPts * 0.65;
      s.nos = Math.min(100, s.nos + 23 * nitroStatFactor * curveBonus * safeDt);

      // Drift sparks & smoke
      if (s.rng() < 0.85) {
        spawnParticle(
          s,
          'spark',
          195 + (s.rng() - 0.5) * 58,
          642 + (s.rng() - 0.5) * 10,
          -s.driftDir * (90 + s.rng() * 140),
          35 + s.rng() * 75,
          s.rng() > 0.35 ? '#FBBF24' : '#FB923C',
          2.2 + s.rng() * 2.2,
          0.26 + s.rng() * 0.18
        );
      }
      if (s.rng() < 0.6) {
        spawnParticle(
          s,
          'smoke',
          195 + (s.rng() - 0.5) * 52,
          645,
          -s.driftDir * (35 + s.rng() * 45),
          -20 + s.rng() * 35,
          'rgba(226, 232, 240, 0.42)',
          8 + s.rng() * 10,
          0.42 + s.rng() * 0.22
        );
      }
    } else {
      if (s.drifting) {
        // Released drift cleanly -> reward Drift Exit Boost!
        if (s.driftDuration >= 0.65 && s.driftChainScore >= 240) {
          s.driftBoostTimer = 0.85;
          s.comboTimer = 4.2;
          const bonus = Math.round(s.driftChainScore * 0.5);
          s.score += bonus;
          s.events.push({ type: 'drift_boost' });
          pushPopup(s, '完美漂移 +' + Math.round(s.driftChainScore), '#FACC15', '出弯弹射 BOOST!');
        }
        s.drifting = false;
        s.driftDuration = 0;
        s.driftChainScore = 0;
      }
      s.driftAngle += (0 - s.driftAngle) * Math.min(1, safeDt * 11);
    }

    if (s.driftBoostTimer > 0) {
      s.driftBoostTimer = Math.max(0, s.driftBoostTimer - safeDt);
    }

    // Acceleration & top speed
    const offRoad = Math.abs(s.playerX) > 1.03;
    const boostActive = s.nitroActive || s.driftBoostTimer > 0;
    const targetTop = s.nitroActive
      ? maxNitroSpeed
      : s.driftBoostTimer > 0
      ? maxNormalSpeed * 1.12
      : s.slipstream
      ? maxNormalSpeed * 1.08
      : maxNormalSpeed;

    const baseAccel = 3650 * accelFactor;
    if (brakePressed) {
      s.speed = Math.max(0, s.speed - 7600 * safeDt);
    } else if (s.nitroActive) {
      s.speed += baseAccel * 2.25 * safeDt;
    } else if (s.driftBoostTimer > 0) {
      s.speed += baseAccel * 1.55 * safeDt;
    } else if (s.drifting) {
      // Slight scrub while drifting, still fast and exhilarating
      const driftCap = maxNormalSpeed * 0.93;
      if (s.speed < driftCap) s.speed += baseAccel * 0.72 * safeDt;
      else s.speed -= 950 * safeDt;
    } else {
      const speedCurve = clamp(1 - (s.speed / targetTop) * 0.62, 0.25, 1.15);
      s.speed += baseAccel * speedCurve * safeDt;
    }

    // Off-road drag (gentler during Nitro so you can cut corners aggressively!)
    if (offRoad) {
      const offCap = s.nitroActive ? maxNormalSpeed * 0.86 : maxNormalSpeed * 0.56;
      if (s.speed > offCap) {
        s.speed -= 4200 * safeDt;
      }
      s.shake = Math.max(s.shake, 2.2);
    }

    // Natural drag above targetTop
    if (s.speed > targetTop) {
      s.speed = Math.max(targetTop, s.speed - 3600 * safeDt);
    }
    s.speed = clamp(s.speed, 0, maxNitroSpeed * 1.06);
    s.kmh = s.speed / KMH_TO_WORLD;
    if (s.kmh > s.topSpeedReached) s.topSpeedReached = s.kmh;

    // Gear & RPM
    const gr = computeGearAndRpm(s.kmh, s.stats.topSpeedKmh, s.nitroActive);
    if (gr.gear > s.gear && s.kmh > 70) {
      s.events.push({ type: 'gear_shift', gear: gr.gear });
    }
    s.gear = gr.gear;
    s.rpm = gr.rpm;

    // Dynamic FOV & Nitro exhaust flames
    const targetFov = s.nitroActive ? 114 : s.driftBoostTimer > 0 ? 107 : 100 + clamp((s.kmh - 180) / 220, 0, 1) * 5;
    s.fovDynamic += (targetFov - s.fovDynamic) * Math.min(1, safeDt * 7);

    if (boostActive) {
      s.shake = Math.max(s.shake, s.nitroActive ? 2.6 : 1.2);
      for (let ex = -1; ex <= 1; ex += 2) {
        spawnParticle(
          s,
          'nitro',
          195 + ex * 22 + s.driftAngle * 14,
          652,
          (s.rng() - 0.5) * 28,
          120 + s.rng() * 110,
          s.nitroActive ? (s.rng() > 0.35 ? '#22D3EE' : '#A855F7') : '#FACC15',
          5 + s.rng() * 4,
          0.16 + s.rng() * 0.1
        );
      }
    }

    // Lateral steering & centrifugal force
    s.steerSmooth += (steerRaw - s.steerSmooth) * Math.min(1, safeDt * 13);
    const speedPct = clamp(s.speed / maxNormalSpeed, 0, 1.35);
    const steerPower = (s.drifting ? 2.25 : 1.72) * handlingFactor * clamp(0.32 + speedPct * 0.85, 0.3, 1.25);
    const driftBias = s.drifting ? s.driftDir * 0.42 : 0;
    const wetSlip = s.track.theme.wetRoad ? 1.12 : 1.0;
    const centrifugalCoeff = (s.drifting ? 0.16 : 0.28) * wetSlip / Math.max(0.75, handlingFactor);
    const centrifugal = playerSeg.curve * speedPct * speedPct * centrifugalCoeff;

    s.playerX += (s.steerSmooth * steerPower + driftBias - centrifugal) * safeDt;
    s.playerX = clamp(s.playerX, -1.55, 1.55);
    s.visualTilt += (s.steerSmooth * 0.55 + s.driftAngle * 0.9 - s.visualTilt) * Math.min(1, safeDt * 10);

    // Advance road position
    const prevPos = s.position;
    const dz = s.speed * safeDt;
    s.position = wrapZ(s.position + dz, s.track.totalLength);
    s.totalDist += dz;

    // Parallax sky/city scrolling
    s.bgSkyOffset += playerSeg.curve * 0.0009 * speedPct;
    s.bgHillOffset += playerSeg.curve * 0.0021 * speedPct;
    s.bgCityOffset += playerSeg.curve * 0.0042 * speedPct;

    // Distance & speed scoring
    s.score += (s.kmh * 0.18) * safeDt;
    if (s.policeEnabled && s.kmh > 210) {
      s.bounty += s.kmh * 0.25 * (1 + s.heatLevel * 0.35) * safeDt;
      s.heat = Math.min(5, s.heat + safeDt * (s.mode === 'pursuit' ? 0.055 : 0.025));
      s.heatLevel = Math.max(1, Math.min(5, Math.floor(s.heat)));
    }

    // Combo decay
    if (s.comboTimer > 0) {
      s.comboTimer -= safeDt;
      if (s.comboTimer <= 0) {
        s.combo = 1;
      }
    }

    // Checkpoints & Lap completion
    const curSegIdx = playerSeg.index;
    if (playerSeg.checkpoint && s.lastCheckpointIdx !== curSegIdx) {
      s.lastCheckpointIdx = curSegIdx;
      s.checkpointFlash = 1.0;
      s.events.push({ type: 'checkpoint' });
      if (s.mode === 'pursuit') {
        s.timeLeft = Math.min(45, s.timeLeft + 15);
        s.bustProgress = Math.max(0, s.bustProgress - 28);
        s.bounty += 600 * Math.max(1, s.heatLevel);
        pushPopup(s, '检查点 +15秒!', '#FACC15', '赏金 +' + 600 * Math.max(1, s.heatLevel));
      } else if (s.mode === 'daily') {
        s.score += 1200;
        s.nos = Math.min(100, s.nos + 25);
        pushPopup(s, 'CHECKPOINT +1200', '#FACC15', '+25% 氮气');
      } else {
        s.nos = Math.min(100, s.nos + 18);
        pushPopup(s, 'CHECKPOINT!', '#FACC15', '+18% 氮气');
      }
    } else if (!playerSeg.checkpoint) {
      s.lastCheckpointIdx = -1;
    }

    if (prevPos > s.track.totalLength * 0.85 && s.position < s.track.totalLength * 0.15) {
      s.lap += 1;
      if (s.mode === 'race') {
        if (s.lap > s.totalLaps) {
          finalizeSession(s, config, 'completed');
          return s;
        }
        s.events.push({ type: 'checkpoint' });
        pushPopup(s, s.lap === s.totalLaps ? 'FINAL LAP 最后一圈!' : 'LAP ' + s.lap + '/' + s.totalLaps, '#22D3EE', '全力冲刺!');
      } else if (s.mode === 'pursuit') {
        s.timeLeft = Math.min(45, s.timeLeft + 16);
        s.bounty += 1000 * Math.max(1, s.heatLevel);
        pushPopup(s, '突破封锁 +16秒!', '#22D3EE', 'HEAT Lv.' + s.heatLevel);
      }
    }

    // ===== UPDATE TRAFFIC + NEAR MISS + COLLISIONS =====
    const playerWorldZ = wrapZ(s.position + config.PLAYER_Z, s.track.totalLength);
    for (let i = 0; i < s.traffic.length; i++) {
      const tf = s.traffic[i];
      tf.z = wrapZ(tf.z + tf.speed * safeDt, s.track.totalLength);
      if (tf.nearMissCooldown > 0) tf.nearMissCooldown -= safeDt;
      tf.laneTimer -= safeDt;
      if (tf.laneTimer <= 0) {
        tf.laneTimer = 3 + s.rng() * 5;
        const laneChoices = [-0.66, 0, 0.66];
        tf.targetX = laneChoices[Math.floor(s.rng() * laneChoices.length)];
      }
      tf.x += (tf.targetX - tf.x) * Math.min(1, safeDt * 1.8);

      // Relative Z from player car
      let dzRel = tf.z - playerWorldZ;
      if (dzRel < -s.track.totalLength * 0.5) dzRel += s.track.totalLength;
      if (dzRel > s.track.totalLength * 0.5) dzRel -= s.track.totalLength;

      const latDist = Math.abs(s.playerX - tf.x);
      const hitWidth = (tf.width + 0.34) * 0.5;

      // Collision check
      if (Math.abs(dzRel) < 235 && latDist < hitWidth && s.invulnTimer <= 0) {
        const pushDir = s.playerX >= tf.x ? 1 : -1;
        s.playerX = clamp(s.playerX + pushDir * 0.24, -1.45, 1.45);
        if (s.nitroActive) {
          // Nitro bash knocks civilian aside with minor slowdown
          s.speed *= 0.86;
          tf.targetX = clamp(tf.x - pushDir * 0.65, -0.95, 0.95);
          s.shake = 7;
          s.events.push({ type: 'crash', heavy: false });
          pushPopup(s, '氮气撞飞!', '#38BDF8', '');
        } else {
          s.speed = Math.max(tf.speed * 0.65, s.speed * 0.56);
          s.crashCount += 1;
          s.combo = 1;
          s.comboTimer = 0;
          s.hitFlash = 0.85;
          s.shake = 12;
          s.events.push({ type: 'crash', heavy: true });
        }
        s.invulnTimer = 0.85;
        for (let k = 0; k < 14; k++) {
          spawnParticle(
            s,
            'spark',
            195 + pushDir * -18,
            610,
            (s.rng() - 0.5) * 260,
            -80 - s.rng() * 140,
            k % 2 === 0 ? '#FACC15' : '#F43F5E',
            3 + s.rng() * 2.5,
            0.35 + s.rng() * 0.2
          );
        }
      } else if (
        dzRel < 0 &&
        dzRel > -420 &&
        latDist >= hitWidth &&
        latDist < hitWidth + 0.34 &&
        tf.nearMissCooldown <= 0 &&
        s.kmh > 155
      ) {
        // NEAR MISS!
        tf.nearMissCooldown = 2.4;
        s.nearMissCount += 1;
        s.combo = Math.min(8, s.combo + 1);
        s.comboTimer = 4.2;
        const pts = 260 * s.combo;
        s.score += pts;
        s.bounty += 220 * s.combo;
        s.nos = Math.min(100, s.nos + 15 * nitroStatFactor);
        if (s.policeEnabled) s.heat = Math.min(5, s.heat + 0.14);
        s.events.push({ type: 'near_miss', combo: s.combo });
        pushPopup(s, '极限擦车 x' + s.combo + '!', '#22D3EE', '+' + pts + '  +NOS');
      }
    }

    // ===== UPDATE RIVALS + SLIPSTREAM + RANK =====
    let aheadRivals = 0;
    let inSlipstream = false;
    for (let i = 0; i < s.rivals.length; i++) {
      const rv = s.rivals[i];
      // Rubber-banding keeps races tense & exhilarating
      const distGap = s.totalDist - rv.totalDist; // >0 means player is ahead
      let targetSpd = rv.baseTopSpeed;
      if (distGap > 5500) targetSpd *= 1.15;
      else if (distGap > 2200) targetSpd *= 1.07;
      else if (distGap < -7500) targetSpd *= 0.87;
      else if (distGap < -3500) targetSpd *= 0.94;

      if (rv.nitroTimer > 0) {
        rv.nitroTimer -= safeDt;
        targetSpd *= 1.1;
      } else if (distGap > 3000 && s.rng() < 0.008) {
        rv.nitroTimer = 1.6;
      }

      const rvAccel = 3400;
      if (rv.speed < targetSpd) rv.speed = Math.min(targetSpd, rv.speed + rvAccel * safeDt);
      else rv.speed = Math.max(targetSpd, rv.speed - 2400 * safeDt);

      rv.totalDist += rv.speed * safeDt;
      rv.z = wrapZ(rv.totalDist, s.track.totalLength);

      // Avoid traffic & weave smoothly
      rv.laneTimer -= safeDt;
      if (rv.laneTimer <= 0) {
        rv.laneTimer = 1.6 + s.rng() * 2.8;
        rv.targetX = (s.rng() - 0.5) * 1.35;
      }
      rv.x += (rv.targetX - rv.x) * Math.min(1, safeDt * 2.2);

      if (rv.totalDist > s.totalDist) aheadRivals += 1;

      // Relative Z & Slipstream / bump
      const dzRival = rv.totalDist - (s.totalDist + config.PLAYER_Z);
      const latRival = Math.abs(s.playerX - rv.x);
      if (dzRival > 400 && dzRival < 4200 && latRival < 0.36 && s.kmh > 150) {
        inSlipstream = true;
      }
      if (Math.abs(dzRival) < 220 && latRival < 0.34 && s.invulnTimer <= 0) {
        const push = s.playerX >= rv.x ? 1 : -1;
        s.playerX = clamp(s.playerX + push * 0.18, -1.45, 1.45);
        rv.targetX = clamp(rv.x - push * 0.35, -0.85, 0.85);
        s.speed *= 0.9;
        s.shake = 6;
        s.invulnTimer = 0.55;
        s.events.push({ type: 'crash', heavy: false });
      }
    }
    s.rank = aheadRivals + 1;
    s.slipstream = inSlipstream;
    if (inSlipstream) {
      s.slipstreamAmount = Math.min(1, s.slipstreamAmount + safeDt * 1.4);
      s.nos = Math.min(100, s.nos + 11 * nitroStatFactor * safeDt);
    } else {
      s.slipstreamAmount = Math.max(0, s.slipstreamAmount - safeDt * 2.0);
    }

    // ===== UPDATE POLICE PURSUIT & TAKEDOWNS =====
    s.policeWarning = false;
    if (s.policeEnabled) {
      s.heatLevel = Math.max(1, Math.min(5, Math.floor(s.heat)));
      s.policeSpawnTimer -= safeDt;
      const desiredCops = s.mode === 'pursuit' ? Math.min(3, 1 + Math.floor(s.heatLevel / 2)) : s.heat >= 1.1 ? 1 : 0;
      if (s.policeSpawnTimer <= 0 && s.police.length < desiredCops) {
        spawnPoliceCar(s, s.rng() < 0.35);
        s.policeSpawnTimer = s.mode === 'pursuit' ? 6.5 : 14;
      }

      let pinningPlayer = false;
      for (let i = s.police.length - 1; i >= 0; i--) {
        const cop = s.police[i];
        if (cop.wrecked) {
          cop.wreckTimer -= safeDt;
          cop.x += cop.spinVel * safeDt;
          cop.speed = Math.max(0, cop.speed - 5200 * safeDt);
          cop.relZ += (cop.speed - s.speed) * safeDt;
          cop.z = wrapZ(s.position + config.PLAYER_Z + cop.relZ, s.track.totalLength);
          if (cop.wreckTimer <= 0) s.police.splice(i, 1);
          continue;
        }

        if (cop.ramCooldown > 0) cop.ramCooldown -= safeDt;
        const copMax = (275 + s.heatLevel * 20) * KMH_TO_WORLD;
        const desiredRelZ = cop.role === 'roadblock' ? 450 : 120;
        if (cop.relZ > desiredRelZ + 600) {
          cop.speed += (s.speed * 0.88 - cop.speed) * Math.min(1, safeDt * 3);
        } else if (cop.relZ < desiredRelZ - 400) {
          const catchup = Math.min(copMax, s.speed * 1.14 + 900);
          cop.speed += (catchup - cop.speed) * Math.min(1, safeDt * 3.5);
        } else {
          cop.speed += (s.speed * 1.02 - cop.speed) * Math.min(1, safeDt * 4.2);
        }

        cop.relZ += (cop.speed - s.speed) * safeDt;
        cop.z = wrapZ(s.position + config.PLAYER_Z + cop.relZ, s.track.totalLength);

        // Steer to flank / ram player
        if (Math.abs(cop.relZ) < 2800) {
          s.policeWarning = true;
          const flankX = s.playerX + (cop.x >= s.playerX ? 0.34 : -0.34);
          cop.targetX = clamp(flankX, -0.92, 0.92);
        }
        cop.x += (cop.targetX - cop.x) * Math.min(1, safeDt * 3.0);

        // Interaction with player
        const latCop = Math.abs(s.playerX - cop.x);
        if (Math.abs(cop.relZ) < 290 && latCop < 0.42) {
          const playerAggressive = s.nitroActive || s.driftBoostTimer > 0 || (Math.abs(s.steerSmooth) > 0.55 && s.kmh > 220);
          if (playerAggressive) {
            // PLAYER TAKEDOWNS POLICE!
            cop.wrecked = true;
            cop.wreckTimer = 1.4;
            cop.spinVel = cop.x >= s.playerX ? 2.6 : -2.6;
            s.takedownCount += 1;
            const bountyGain = 1500 + s.heatLevel * 400;
            s.bounty += bountyGain;
            s.score += bountyGain;
            s.nos = Math.min(100, s.nos + 32);
            s.heat = Math.min(5, s.heat + 0.45);
            s.bustProgress = Math.max(0, s.bustProgress - 35);
            s.shake = 14;
            s.events.push({ type: 'takedown' });
            pushPopup(s, '击毁警车 TAKEDOWN!', '#F43F5E', '+' + bountyGain + ' 赏金  +32% NOS');
            for (let k = 0; k < 22; k++) {
              spawnParticle(
                s,
                'spark',
                195 + (cop.x - s.playerX) * 80,
                605,
                (s.rng() - 0.5) * 340,
                -110 - s.rng() * 180,
                k % 3 === 0 ? '#38BDF8' : k % 3 === 1 ? '#F43F5E' : '#FACC15',
                3.5 + s.rng() * 3,
                0.45 + s.rng() * 0.25
              );
            }
          } else if (cop.ramCooldown <= 0) {
            // Police rams player!
            cop.ramCooldown = 0.85;
            const pushDir = s.playerX >= cop.x ? 1 : -1;
            s.playerX = clamp(s.playerX + pushDir * 0.22, -1.45, 1.45);
            s.speed *= 0.84;
            s.shake = 9;
            s.hitFlash = 0.55;
            s.bustProgress = Math.min(100, s.bustProgress + 16);
            s.events.push({ type: 'crash', heavy: false });
          }
        }

        if (Math.abs(cop.relZ) < 620 && latCop < 0.72 && s.kmh < 115) {
          pinningPlayer = true;
        }

        // Escaped far ahead -> remove interceptor & reward escape
        if (cop.relZ < -5500 || cop.relZ > 26000) {
          s.police.splice(i, 1);
          s.policeSpawnTimer = Math.max(s.policeSpawnTimer, 5.0);
        }
      }

      if (pinningPlayer && s.mode === 'pursuit') {
        s.bustProgress = Math.min(100, s.bustProgress + 34 * safeDt);
        if (s.bustProgress >= 100) {
          finalizeSession(s, config, 'busted');
          return s;
        }
      } else {
        s.bustProgress = Math.max(0, s.bustProgress - 14 * safeDt);
      }
    }

    return s;
  }

  function applyResultToProfile(profile, result, config, prng) {
    const p = normalizeProfile(profile);
    if (!result) return p;
    p.cash += result.cashEarned;

    if (result.mode === 'race') {
      const prevStars = p.trackStars[result.trackId] || 0;
      if (result.stars > prevStars) p.trackStars[result.trackId] = result.stars;
      const prevTime = p.trackBestTimes[result.trackId];
      if (result.rank <= 3 && (!prevTime || result.time < prevTime)) {
        p.trackBestTimes[result.trackId] = Number(result.time.toFixed(2));
      }
    } else if (result.mode === 'pursuit') {
      if (result.bounty > p.bestPursuitBounty) p.bestPursuitBounty = result.bounty;
      if (result.takedownCount > p.bestPursuitTakedowns) p.bestPursuitTakedowns = result.takedownCount;
    } else if (result.mode === 'daily') {
      const key = prng.getTodayKey();
      const prev = p.dailyBest[key] || 0;
      if (result.score > prev) p.dailyBest[key] = result.score;
    }
    return p;
  }

  function buyOrSelectCar(profile, carId, config) {
    const p = normalizeProfile(profile);
    const car = config.getCarById(carId);
    if (p.ownedCars.indexOf(car.id) !== -1) {
      p.selectedCar = car.id;
      return { ok: true, action: 'selected', profile: p };
    }
    if (p.cash < car.price) {
      return { ok: false, reason: '金币不足，再跑两圈赚赏金！', profile: p };
    }
    p.cash -= car.price;
    p.ownedCars.push(car.id);
    p.selectedCar = car.id;
    if (!p.upgrades[car.id]) {
      p.upgrades[car.id] = { engine: 0, turbo: 0, nitro: 0, handling: 0 };
    }
    if (!p.carPaints[car.id]) p.carPaints[car.id] = car.defaultPaint;
    if (!p.carNeons[car.id]) p.carNeons[car.id] = car.defaultNeon;
    return { ok: true, action: 'bought', profile: p };
  }

  function buyUpgrade(profile, carId, upgradeKey, config) {
    const p = normalizeProfile(profile);
    if (p.ownedCars.indexOf(carId) === -1) {
      return { ok: false, reason: '请先购买该车辆', profile: p };
    }
    let upgDef = null;
    for (let i = 0; i < config.UPGRADES.length; i++) {
      if (config.UPGRADES[i].key === upgradeKey) upgDef = config.UPGRADES[i];
    }
    if (!upgDef) return { ok: false, reason: '未知改装项', profile: p };
    if (!p.upgrades[carId]) p.upgrades[carId] = { engine: 0, turbo: 0, nitro: 0, handling: 0 };
    const curLv = p.upgrades[carId][upgradeKey] || 0;
    if (curLv >= upgDef.maxLevel) {
      return { ok: false, reason: '已满级 MAX', profile: p };
    }
    const cost = config.getUpgradeCost(upgDef, curLv);
    if (p.cash < cost) {
      return { ok: false, reason: '金币不足 (需 ' + cost + ')', profile: p };
    }
    p.cash -= cost;
    p.upgrades[carId][upgradeKey] = curLv + 1;
    return { ok: true, level: curLv + 1, cost: cost, profile: p };
  }

  function selectOrBuyPaint(profile, carId, paintId, config) {
    const p = normalizeProfile(profile);
    const paint = config.getPaintById(paintId);
    if (p.ownedPaints.indexOf(paint.id) === -1) {
      if (p.cash < paint.price) {
        return { ok: false, reason: '金币不足 (需 ' + paint.price + ')', profile: p };
      }
      p.cash -= paint.price;
      p.ownedPaints.push(paint.id);
    }
    p.carPaints[carId] = paint.id;
    return { ok: true, profile: p };
  }

  function selectOrBuyNeon(profile, carId, neonId, config) {
    const p = normalizeProfile(profile);
    const neon = config.getNeonById(neonId);
    if (p.ownedNeons.indexOf(neon.id) === -1) {
      if (p.cash < neon.price) {
        return { ok: false, reason: '金币不足 (需 ' + neon.price + ')', profile: p };
      }
      p.cash -= neon.price;
      p.ownedNeons.push(neon.id);
    }
    p.carNeons[carId] = neon.id;
    return { ok: true, profile: p };
  }

  const exported = {
    KMH_TO_WORLD: KMH_TO_WORLD,
    createDefaultProfile: createDefaultProfile,
    normalizeProfile: normalizeProfile,
    getTotalStars: getTotalStars,
    createRaceSession: createRaceSession,
    triggerNitroTap: triggerNitroTap,
    step: step,
    finalizeSession: finalizeSession,
    applyResultToProfile: applyResultToProfile,
    buyOrSelectCar: buyOrSelectCar,
    buyUpgrade: buyUpgrade,
    selectOrBuyPaint: selectOrBuyPaint,
    selectOrBuyNeon: selectOrBuyNeon
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Engine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
