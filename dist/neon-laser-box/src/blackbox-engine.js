(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.NeonLaserBox.PRNG;

  const COLOR_HIT = '#FB7185';
  const COLOR_REFLECT = '#FBBF24';

  // High-contrast vivid neon pair palette (distinct from Crimson H and Amber R)
  const PAIR_COLORS = [
    '#38BDF8', // Cyan
    '#34D399', // Mint
    '#A78BFA', // Violet
    '#F472B6', // Neon Pink
    '#2DD4BF', // Teal
    '#A3E635', // Acid Lime
    '#60A5FA', // Sky Blue
    '#E879F9', // Fuchsia
    '#FB923C', // Tangerine
    '#22D3EE', // Electric Aqua
    '#818CF8', // Indigo Glow
    '#4ADE80'  // Neon Green
  ];

  function cellKey(r, c) {
    return r + ',' + c;
  }

  function inBounds(r, c, size) {
    return r >= 0 && r < size && c >= 0 && c < size;
  }

  function getPortInfo(size, portId) {
    if (!portId || portId.length < 2) return null;
    const side = portId.charAt(0);
    const index = parseInt(portId.slice(1), 10);
    if (isNaN(index) || index < 0 || index >= size) return null;

    if (side === 'T') {
      return { id: portId, side: 'T', index: index, startR: -1, startC: index, dr: 1, dc: 0, edgeX: index + 0.5, edgeY: 0 };
    }
    if (side === 'B') {
      return { id: portId, side: 'B', index: index, startR: size, startC: index, dr: -1, dc: 0, edgeX: index + 0.5, edgeY: size };
    }
    if (side === 'L') {
      return { id: portId, side: 'L', index: index, startR: index, startC: -1, dr: 0, dc: 1, edgeX: 0, edgeY: index + 0.5 };
    }
    if (side === 'R') {
      return { id: portId, side: 'R', index: index, startR: index, startC: size, dr: 0, dc: -1, edgeX: size, edgeY: index + 0.5 };
    }
    return null;
  }

  function getExitPortId(size, r, c) {
    if (r < 0) return 'T' + c;
    if (r >= size) return 'B' + c;
    if (c < 0) return 'L' + r;
    if (c >= size) return 'R' + r;
    return null;
  }

  function getAllPortIds(size) {
    const ids = [];
    for (let i = 0; i < size; i++) ids.push('T' + i);
    for (let i = 0; i < size; i++) ids.push('R' + i);
    for (let i = 0; i < size; i++) ids.push('B' + i);
    for (let i = 0; i < size; i++) ids.push('L' + i);
    return ids;
  }

  function normalizeAtomMap(atomsOrMap) {
    if (!atomsOrMap) return {};
    if (Array.isArray(atomsOrMap)) {
      const map = {};
      for (let i = 0; i < atomsOrMap.length; i++) {
        const a = atomsOrMap[i];
        map[cellKey(a.r, a.c)] = true;
      }
      return map;
    }
    return atomsOrMap;
  }

  // Exact classic Black Box ray physics
  function traceRay(size, atomsOrMap, portId) {
    const port = getPortInfo(size, portId);
    if (!port) return null;

    const atomMap = normalizeAtomMap(atomsOrMap);
    function hasAtom(r, c) {
      return inBounds(r, c, size) && Boolean(atomMap[cellKey(r, c)]);
    }

    let r = port.startR;
    let c = port.startC;
    let dr = port.dr;
    let dc = port.dc;

    const path = [{ x: port.edgeX, y: port.edgeY }];

    // Left / right perpendicular vectors in screen coordinates (r down, c right)
    function leftVec(vdr, vdc) {
      return { dr: -vdc, dc: vdr };
    }
    function rightVec(vdr, vdc) {
      return { dr: vdc, dc: -vdr };
    }

    // Step 0: Boundary Entry Rule
    // 1) Direct hit in entry cell takes priority over reflection -> 'H'
    // 2) Atom diagonally adjacent to entry cell -> immediate Edge Reflection 'R'
    const entryR = r + dr;
    const entryC = c + dc;
    const lv0 = leftVec(dr, dc);
    const rv0 = rightVec(dr, dc);

    if (hasAtom(entryR, entryC)) {
      path.push({ x: entryC + 0.5, y: entryR + 0.5 });
      return {
        outcome: 'H',
        entryPort: portId,
        exitPort: null,
        hitAtom: { r: entryR, c: entryC },
        isEdgeReflection: false,
        path: path
      };
    }

    const edgeLeft = hasAtom(entryR + lv0.dr, entryC + lv0.dc);
    const edgeRight = hasAtom(entryR + rv0.dr, entryC + rv0.dc);
    if (edgeLeft || edgeRight) {
      // Short visual bounce cue right at the rim
      path.push({ x: port.edgeX + dc * 0.28, y: port.edgeY + dr * 0.28 });
      path.push({ x: port.edgeX, y: port.edgeY });
      return {
        outcome: 'R',
        entryPort: portId,
        exitPort: portId,
        hitAtom: null,
        isEdgeReflection: true,
        path: path
      };
    }

    // Enter chamber
    r = entryR;
    c = entryC;
    path.push({ x: c + 0.5, y: r + 0.5 });

    const visited = {};
    const maxSteps = size * size * 8 + 32;

    for (let step = 0; step < maxSteps; step++) {
      const stateKey = r + ',' + c + ',' + dr + ',' + dc;
      if (visited[stateKey]) {
        return {
          outcome: 'R',
          entryPort: portId,
          exitPort: portId,
          hitAtom: null,
          isEdgeReflection: false,
          path: path
        };
      }
      visited[stateKey] = true;

      const nr = r + dr;
      const nc = c + dc;

      // Direct Hit ahead
      if (hasAtom(nr, nc)) {
        path.push({ x: nc + 0.5, y: nr + 0.5 });
        return {
          outcome: 'H',
          entryPort: portId,
          exitPort: null,
          hitAtom: { r: nr, c: nc },
          isEdgeReflection: false,
          path: path
        };
      }

      // Exit chamber
      if (!inBounds(nr, nc, size)) {
        const exitId = getExitPortId(size, nr, nc);
        const exitInfo = getPortInfo(size, exitId);
        if (exitInfo) {
          path.push({ x: exitInfo.edgeX, y: exitInfo.edgeY });
        }
        if (exitId === portId) {
          return {
            outcome: 'R',
            entryPort: portId,
            exitPort: portId,
            hitAtom: null,
            isEdgeReflection: false,
            path: path
          };
        }
        return {
          outcome: 'EXIT',
          entryPort: portId,
          exitPort: exitId,
          hitAtom: null,
          isEdgeReflection: false,
          path: path
        };
      }

      // Check ahead-left and ahead-right diagonals before stepping into (nr, nc)
      const lv = leftVec(dr, dc);
      const rv = rightVec(dr, dc);
      const hasL = hasAtom(nr + lv.dr, nc + lv.dc);
      const hasR = hasAtom(nr + rv.dr, nc + rv.dc);

      if (hasL && hasR) {
        // Double diagonal -> 180-degree reversal
        dr = -dr;
        dc = -dc;
      } else if (hasL) {
        // Diagonal ahead-left only -> deflect 90 degrees right
        dr = rv.dr;
        dc = rv.dc;
      } else if (hasR) {
        // Diagonal ahead-right only -> deflect 90 degrees left
        dr = lv.dr;
        dc = lv.dc;
      } else {
        // Clear -> step into (nr, nc)
        r = nr;
        c = nc;
        path.push({ x: c + 0.5, y: r + 0.5 });
      }
    }

    return {
      outcome: 'R',
      entryPort: portId,
      exitPort: portId,
      hitAtom: null,
      isEdgeReflection: false,
      path: path
    };
  }

  function createSession(options) {
    const opts = options || {};
    const isDaily = Boolean(opts.isDaily);
    const dateKey = opts.dateKey || PRNG.getDateKey();
    const size = opts.size || (isDaily ? 8 : 6);
    const atomCount = opts.atomCount || (size === 6 ? 3 : 4);
    const seed =
      opts.seed !== undefined
        ? opts.seed
        : isDaily
          ? 'neon-blackbox-daily-' + dateKey
          : 'neon-blackbox-' + size + '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);

    const rng = PRNG.createRng(seed);

    let atoms = [];
    if (Array.isArray(opts.fixedAtoms)) {
      atoms = opts.fixedAtoms.map(function (a) {
        return { r: a.r, c: a.c };
      });
    } else {
      const allCells = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          allCells.push({ r: r, c: c });
        }
      }
      PRNG.shuffle(allCells, rng);
      atoms = allCells.slice(0, atomCount);
    }

    const atomMap = normalizeAtomMap(atoms);
    const marks = [];
    for (let r = 0; r < size; r++) {
      marks.push(new Array(size).fill(0));
    }

    return {
      size: size,
      atomCount: atoms.length,
      isDaily: isDaily,
      dateKey: dateKey,
      seed: seed,
      atoms: atoms,
      atomMap: atomMap,
      marks: marks, // 0 = empty, 1 = guessed atom, 2 = safe 'x'
      portResults: {},
      probes: [],
      probeCount: 0,
      nextPairNum: 1,
      revealed: false,
      result: null
    };
  }

  function fireLaser(session, portId) {
    if (session.revealed) {
      return { alreadyRevealed: true, probe: null };
    }
    if (session.portResults[portId]) {
      return { alreadyFired: true, existing: session.portResults[portId], probe: null };
    }

    const traced = traceRay(session.size, session.atomMap, portId);
    if (!traced) return { invalid: true, probe: null };

    session.probeCount++;
    const probeIndex = session.probes.length;
    let color = COLOR_HIT;
    let pairNum = null;

    if (traced.outcome === 'H') {
      color = COLOR_HIT;
      session.portResults[portId] = {
        portId: portId,
        outcome: 'H',
        label: 'H',
        color: color,
        partnerPort: null,
        probeIndex: probeIndex
      };
    } else if (traced.outcome === 'R') {
      color = COLOR_REFLECT;
      session.portResults[portId] = {
        portId: portId,
        outcome: 'R',
        label: 'R',
        color: color,
        partnerPort: portId,
        probeIndex: probeIndex
      };
    } else {
      pairNum = session.nextPairNum++;
      color = PAIR_COLORS[(pairNum - 1) % PAIR_COLORS.length];
      session.portResults[portId] = {
        portId: portId,
        outcome: 'EXIT',
        label: String(pairNum),
        pairNum: pairNum,
        color: color,
        partnerPort: traced.exitPort,
        probeIndex: probeIndex
      };
      session.portResults[traced.exitPort] = {
        portId: traced.exitPort,
        outcome: 'EXIT',
        label: String(pairNum),
        pairNum: pairNum,
        color: color,
        partnerPort: portId,
        probeIndex: probeIndex
      };
    }

    const probe = {
      index: probeIndex,
      entryPort: traced.entryPort,
      exitPort: traced.exitPort,
      outcome: traced.outcome,
      pairNum: pairNum,
      color: color,
      isEdgeReflection: traced.isEdgeReflection,
      hitAtom: traced.hitAtom,
      path: traced.path
    };
    session.probes.push(probe);

    return { alreadyFired: false, probe: probe };
  }

  function getPlacedAtomCount(session) {
    let count = 0;
    for (let r = 0; r < session.size; r++) {
      for (let c = 0; c < session.size; c++) {
        if (session.marks[r][c] === 1) count++;
      }
    }
    return count;
  }

  function toggleCell(session, r, c, mode) {
    if (session.revealed || !inBounds(r, c, session.size)) {
      return { changed: false, newState: 0, placedCount: getPlacedAtomCount(session) };
    }

    const cur = session.marks[r][c];
    const placed = getPlacedAtomCount(session);
    const m = mode || 'cycle';
    let next = cur;
    let atLimit = false;

    if (m === 'rightclick' || m === 'mark') {
      // Directly mark or unmark safe empty 'x'
      next = cur === 2 ? 0 : 2;
    } else {
      // Intuitive cycle: empty -> atom (if slots left, else safe 'x') -> safe 'x' -> empty
      if (cur === 0) {
        if (placed < session.atomCount) {
          next = 1;
        } else {
          next = 2;
          atLimit = true;
        }
      } else if (cur === 1) {
        next = 2;
      } else {
        next = 0;
      }
    }

    session.marks[r][c] = next;
    return {
      changed: next !== cur,
      prevState: cur,
      newState: next,
      placedCount: getPlacedAtomCount(session),
      atLimit: atLimit
    };
  }

  function clearMarks(session) {
    if (session.revealed) return false;
    for (let r = 0; r < session.size; r++) {
      for (let c = 0; c < session.size; c++) {
        session.marks[r][c] = 0;
      }
    }
    return true;
  }

  function applyAtomHint(session) {
    if (session.revealed) return { applied: false };
    let target = null;
    for (let i = 0; i < session.atoms.length; i++) {
      const a = session.atoms[i];
      if (session.marks[a.r][a.c] !== 1) {
        target = a;
        break;
      }
    }
    if (!target) return { applied: false, reason: 'all_placed' };

    // If already at atom limit, clear one wrong guess first
    if (getPlacedAtomCount(session) >= session.atomCount) {
      let cleared = false;
      for (let r = 0; r < session.size && !cleared; r++) {
        for (let c = 0; c < session.size && !cleared; c++) {
          if (session.marks[r][c] === 1 && !session.atomMap[cellKey(r, c)]) {
            session.marks[r][c] = 0;
            cleared = true;
          }
        }
      }
    }

    session.marks[target.r][target.c] = 1;
    return {
      applied: true,
      r: target.r,
      c: target.c,
      placedCount: getPlacedAtomCount(session)
    };
  }

  function computeRank(size, atomCount, hitsCount, falseCount, probeCount) {
    const perfect = hitsCount === atomCount && falseCount === 0;
    const eliteProbeLimit = size <= 6 ? 8 : 11;
    const seniorProbeLimit = size <= 6 ? 12 : 16;

    if (perfect && probeCount <= eliteProbeLimit) {
      return {
        id: 'physicist',
        title: '🧠 量子物理学家',
        subtitle: '极简探测 · 洞穿暗盒法则',
        color: '#38BDF8',
        stars: 3
      };
    }
    if (perfect || (hitsCount >= atomCount - 1 && probeCount <= seniorProbeLimit)) {
      return {
        id: 'researcher',
        title: '🔬 资深研究员',
        subtitle: perfect ? '全部命中 · 推理严谨精准' : '近乎完美 · 差一点全破译',
        color: '#34D399',
        stars: perfect ? 3 : 2
      };
    }
    return {
      id: 'detective',
      title: '💡 逻辑侦探',
      subtitle: '结合光路回放，下局更准！',
      color: '#FBBF24',
      stars: hitsCount > 0 ? 1 : 0
    };
  }

  function buildShareCard(session, result) {
    const header = session.isDaily
      ? '⚛️ 暗盒激光 · 今日暗盒 (' + session.dateKey + ')'
      : '⚛️ 暗盒激光 · ' + session.size + '×' + session.size + ' 暗盒探秘';

    const hitMap = {};
    const missMap = {};
    const wrongMap = {};
    for (let i = 0; i < result.hits.length; i++) hitMap[cellKey(result.hits[i].r, result.hits[i].c)] = true;
    for (let i = 0; i < result.missed.length; i++) missMap[cellKey(result.missed[i].r, result.missed[i].c)] = true;
    for (let i = 0; i < result.falseGuesses.length; i++) wrongMap[cellKey(result.falseGuesses[i].r, result.falseGuesses[i].c)] = true;

    const lines = [
      header,
      result.rank.title + ' | 命中 ' + result.hits.length + '/' + session.atomCount + ' | 探测 ' + session.probeCount + ' 次'
    ];
    for (let r = 0; r < session.size; r++) {
      let rowStr = '';
      for (let c = 0; c < session.size; c++) {
        const k = cellKey(r, c);
        if (hitMap[k]) rowStr += '🟦';
        else if (missMap[k]) rowStr += '🟥';
        else if (wrongMap[k]) rowStr += '🟨';
        else rowStr += '⬛';
      }
      lines.push(rowStr);
    }
    lines.push('来挑战《暗盒激光 · 霓虹光路》！');
    return lines.join('\n');
  }

  function verifyReveal(session) {
    const hits = [];
    const missed = [];
    const falseGuesses = [];

    for (let i = 0; i < session.atoms.length; i++) {
      const a = session.atoms[i];
      if (session.marks[a.r][a.c] === 1) {
        hits.push({ r: a.r, c: a.c });
      } else {
        missed.push({ r: a.r, c: a.c });
      }
    }

    for (let r = 0; r < session.size; r++) {
      for (let c = 0; c < session.size; c++) {
        if (session.marks[r][c] === 1 && !session.atomMap[cellKey(r, c)]) {
          falseGuesses.push({ r: r, c: c });
        }
      }
    }

    const perfect = hits.length === session.atomCount && falseGuesses.length === 0;
    const penaltyScore = session.probeCount + missed.length * 5;
    const rank = computeRank(session.size, session.atomCount, hits.length, falseGuesses.length, session.probeCount);

    const result = {
      hits: hits,
      missed: missed,
      falseGuesses: falseGuesses,
      perfect: perfect,
      probeCount: session.probeCount,
      penaltyScore: penaltyScore,
      rank: rank,
      shareText: ''
    };
    result.shareText = buildShareCard(session, result);

    session.revealed = true;
    session.result = result;
    return result;
  }

  const exported = {
    COLOR_HIT: COLOR_HIT,
    COLOR_REFLECT: COLOR_REFLECT,
    PAIR_COLORS: PAIR_COLORS,
    getPortInfo: getPortInfo,
    getExitPortId: getExitPortId,
    getAllPortIds: getAllPortIds,
    traceRay: traceRay,
    createSession: createSession,
    fireLaser: fireLaser,
    getPlacedAtomCount: getPlacedAtomCount,
    toggleCell: toggleCell,
    clearMarks: clearMarks,
    applyAtomHint: applyAtomHint,
    verifyReveal: verifyReveal
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.BlackBoxEngine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
