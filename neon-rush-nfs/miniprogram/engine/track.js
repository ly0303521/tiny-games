(function (root) {
  function easeIn(a, b, pct) {
    return a + (b - a) * pct * pct;
  }

  function easeOut(a, b, pct) {
    return a + (b - a) * (1 - Math.pow(1 - pct, 2));
  }

  function easeInOut(a, b, pct) {
    return a + (b - a) * (-Math.cos(pct * Math.PI) / 2 + 0.5);
  }

  function buildTrack(trackDef, config, prng, seed) {
    const segLen = config.SEGMENT_LENGTH;
    const rumbleLen = config.RUMBLE_LENGTH;
    const rng = prng.createRng(seed || trackDef.id);
    const segments = [];
    const theme = trackDef.theme;

    function lastY() {
      return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
    }

    function addSegment(curve, y, flags) {
      const n = segments.length;
      const isDark = Math.floor(n / rumbleLen) % 2 === 1;
      const seg = {
        index: n,
        p1: { world: { x: 0, y: lastY(), z: n * segLen }, camera: {}, screen: {} },
        p2: { world: { x: 0, y: y, z: (n + 1) * segLen }, camera: {}, screen: {} },
        curve: curve,
        tunnel: !!(flags && flags.tunnel),
        checkpoint: false,
        finish: false,
        color: {
          road: isDark ? theme.roadDark : theme.roadLight,
          ground: isDark ? theme.groundDark : theme.groundLight,
          rumble: isDark ? theme.rumbleDark : theme.rumbleLight,
          lane: isDark ? '' : theme.laneColor
        },
        props: []
      };
      segments.push(seg);
    }

    function addRoad(enter, hold, leave, curve, hillY, flags) {
      const startY = lastY();
      const endY = startY + hillY * segLen;
      const total = enter + hold + leave;
      for (let n = 0; n < enter; n++) {
        addSegment(
          easeIn(0, curve, n / Math.max(1, enter)),
          easeInOut(startY, endY, n / Math.max(1, total)),
          flags
        );
      }
      for (let n = 0; n < hold; n++) {
        addSegment(
          curve,
          easeInOut(startY, endY, (enter + n) / Math.max(1, total)),
          flags
        );
      }
      for (let n = 0; n < leave; n++) {
        addSegment(
          easeInOut(curve, 0, n / Math.max(1, leave)),
          easeInOut(startY, endY, (enter + hold + n) / Math.max(1, total)),
          flags
        );
      }
    }

    const layout = trackDef.layout || [];
    const scaleLen = trackDef.lengthScale || 2.2;
    for (let i = 0; i < layout.length; i++) {
      const part = layout[i];
      if (part.type === 'straight') {
        const l = Math.round((part.len || 40) * scaleLen);
        addRoad(14, Math.max(8, l - 28), 14, 0, part.hill || 0, {});
      } else if (part.type === 'curve') {
        addRoad(
          Math.round((part.enter || 12) * scaleLen),
          Math.round((part.hold || 26) * scaleLen),
          Math.round((part.leave || 12) * scaleLen),
          part.curve || 2.5,
          part.hill || 0,
          {}
        );
      } else if (part.type === 'hill') {
        addRoad(
          Math.round((part.enter || 14) * scaleLen),
          Math.round((part.hold || 20) * scaleLen),
          Math.round((part.leave || 14) * scaleLen),
          part.curve || 0,
          part.hill || 32,
          {}
        );
      } else if (part.type === 'tunnel') {
        const l = Math.round((part.len || 42) * scaleLen);
        addRoad(12, Math.max(10, l - 24), 12, part.curve || 0, 0, { tunnel: true });
      }
    }

    // Smoothly return elevation to 0 at loop closure so lap wrapping never pops vertically
    const endElevation = lastY();
    if (Math.abs(endElevation) > 1) {
      const fixSegs = 28;
      const startFix = lastY();
      for (let i = 0; i < fixSegs; i++) {
        const pct = (i + 1) / fixSegs;
        addSegment(0, easeInOut(startFix, 0, pct), {});
      }
    }

    // Mark start/finish line and checkpoints
    const totalSegs = segments.length;
    for (let i = 0; i < 4 && i < totalSegs; i++) {
      segments[i].finish = true;
    }
    const cp1 = Math.floor(totalSegs * 0.34);
    const cp2 = Math.floor(totalSegs * 0.68);
    if (segments[cp1]) segments[cp1].checkpoint = true;
    if (segments[cp2]) segments[cp2].checkpoint = true;

    // Populate roadside props (palm trees, skyscrapers, neon arches, lamps, billboards, etc.)
    const propSet = theme.propSet || 'palm_neon';
    const billboardLabels = ['NITRO', 'DRIFT', 'TURBO', 'APEX', 'NEON', 'RUSH', 'GT-R', 'NOS'];

    for (let n = 0; n < totalSegs; n++) {
      const seg = segments[n];
      if (n === 2) {
        seg.props.push({ type: 'arch', offset: 0, label: 'START / FINISH', accent: '#22D3EE' });
        continue;
      }
      if (n === cp1 || n === cp2) {
        seg.props.push({ type: 'arch', offset: 0, label: 'CHECKPOINT', accent: '#FACC15' });
        continue;
      }
      if (seg.tunnel) {
        if (n % 7 === 0) {
          seg.props.push({ type: 'tunnel_ring', offset: 0, accent: theme.rumbleLight });
        }
        continue;
      }

      // Street lamps or neon pillars every 8 segments
      if (n % 8 === 0) {
        if (propSet === 'palm_neon') {
          seg.props.push({ type: 'palm', offset: -1.42 - rng() * 0.3, scale: 0.95 + rng() * 0.25 });
          seg.props.push({ type: 'palm', offset: 1.42 + rng() * 0.3, scale: 0.95 + rng() * 0.25 });
        } else if (propSet === 'cyber_city') {
          seg.props.push({ type: 'lamp', offset: -1.26, accent: theme.rumbleLight });
          seg.props.push({ type: 'lamp', offset: 1.26, accent: theme.rumbleLight });
        } else if (propSet === 'touge_pine') {
          seg.props.push({ type: 'pine', offset: -1.4 - rng() * 0.35, scale: 0.9 + rng() * 0.3 });
          seg.props.push({ type: 'pine', offset: 1.4 + rng() * 0.35, scale: 0.9 + rng() * 0.3 });
        } else if (propSet === 'harbor_crane') {
          seg.props.push({ type: 'lamp', offset: -1.28, accent: '#2DD4BF' });
          seg.props.push({ type: 'lamp', offset: 1.28, accent: '#F43F5E' });
        } else if (propSet === 'canyon_mesa') {
          seg.props.push({ type: 'rock', offset: -1.55 - rng() * 0.4, scale: 0.9 + rng() * 0.45 });
          seg.props.push({ type: 'rock', offset: 1.55 + rng() * 0.4, scale: 0.9 + rng() * 0.45 });
        }
      }

      // Curve warning chevrons on sharp corners! (Huge NFS readability aid!)
      if (Math.abs(seg.curve) >= 3.2 && n % 5 === 0) {
        const outside = seg.curve > 0 ? -1.16 : 1.16;
        seg.props.push({
          type: 'chevron',
          offset: outside,
          dir: seg.curve > 0 ? 1 : -1,
          accent: '#FACC15'
        });
      }

      // Larger landmark props every 18 segments
      if (n % 18 === 4) {
        const side = rng() > 0.5 ? 1 : -1;
        if (propSet === 'cyber_city' || propSet === 'palm_neon') {
          seg.props.push({
            type: 'tower',
            offset: side * (2.05 + rng() * 0.6),
            height: 1.2 + rng() * 0.9,
            accent: rng() > 0.5 ? theme.rumbleLight : theme.rumbleDark
          });
        } else if (propSet === 'harbor_crane') {
          seg.props.push({
            type: 'crane',
            offset: side * (1.9 + rng() * 0.4),
            accent: '#F43F5E'
          });
        } else if (propSet === 'touge_pine') {
          seg.props.push({
            type: 'torii_sign',
            offset: side * 1.45,
            label: billboardLabels[Math.floor(rng() * billboardLabels.length)],
            accent: '#FB923C'
          });
        } else if (propSet === 'canyon_mesa') {
          seg.props.push({
            type: 'cactus',
            offset: side * (1.42 + rng() * 0.45),
            scale: 0.9 + rng() * 0.35
          });
        }
      }

      // Neon billboards & highway gantries
      if (n % 34 === 14) {
        const side = (n / 34) % 2 === 0 ? -1.48 : 1.48;
        seg.props.push({
          type: 'billboard',
          offset: side,
          label: billboardLabels[Math.floor(rng() * billboardLabels.length)],
          accent: rng() > 0.5 ? '#22D3EE' : '#F43F5E'
        });
      }

      if (n % 58 === 28 && propSet === 'cyber_city') {
        seg.props.push({ type: 'neon_gantry', offset: 0, accent: '#38BDF8' });
      }
    }

    return {
      id: trackDef.id,
      name: trackDef.name,
      subtitle: trackDef.subtitle,
      def: trackDef,
      theme: theme,
      segments: segments,
      segmentLength: segLen,
      totalLength: totalSegs * segLen
    };
  }

  function buildDailyTrack(config, prng, dateObj) {
    const seed = prng.getDailySeed(dateObj);
    const rng = prng.createRng(seed);
    const baseTracks = config.TRACKS;
    const themeDonor = baseTracks[Math.floor(rng() * baseTracks.length)];
    const layout = [{ type: 'straight', len: 44 }];
    const blocks = 8;
    for (let i = 0; i < blocks; i++) {
      const r = rng();
      if (r < 0.55) {
        const dir = rng() > 0.5 ? 1 : -1;
        const mag = 2.4 + rng() * 2.8;
        const hill = (rng() - 0.5) * 44;
        layout.push({
          type: 'curve',
          enter: 10 + Math.floor(rng() * 5),
          hold: 22 + Math.floor(rng() * 14),
          leave: 10 + Math.floor(rng() * 5),
          curve: Number((dir * mag).toFixed(2)),
          hill: Math.round(hill)
        });
      } else if (r < 0.78) {
        layout.push({
          type: 'tunnel',
          len: 36 + Math.floor(rng() * 14),
          curve: Number(((rng() - 0.5) * 3.6).toFixed(2))
        });
      } else {
        layout.push({
          type: 'hill',
          enter: 14,
          hold: 18,
          leave: 14,
          hill: Math.round((rng() > 0.5 ? 1 : -1) * (24 + rng() * 22))
        });
      }
    }
    layout.push({ type: 'straight', len: 44 });

    const todayKey = prng.getTodayKey(dateObj);
    const dailyDef = {
      id: 'daily_' + todayKey,
      name: '每日狂飙 · ' + todayKey.slice(5),
      subtitle: '全服同图计时漂移赛 · 60秒极限冲刺',
      difficulty: 3,
      laps: 99,
      rivals: 4,
      trafficDensity: 0.6,
      policeEnabled: true,
      policeHeatStart: 1,
      baseReward: 1800,
      unlockStars: 0,
      theme: themeDonor.theme,
      layout: layout
    };
    return buildTrack(dailyDef, config, prng, seed);
  }

  function findSegment(track, z) {
    const len = track.segments.length;
    const raw = Math.floor(z / track.segmentLength);
    const idx = ((raw % len) + len) % len;
    return track.segments[idx];
  }

  const exported = {
    buildTrack: buildTrack,
    buildDailyTrack: buildDailyTrack,
    findSegment: findSegment
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Track = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
