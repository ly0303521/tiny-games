(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.HueSortZen.PRNG;

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function signedCbrt(x) {
    return x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3);
  }

  function srgbChannelToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function linearChannelToSrgb(c) {
    const v = clamp01(c);
    return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  }

  function hexToRgb(hex) {
    const clean = String(hex).replace(/^#/, '');
    const num = parseInt(clean, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function rgbToHex(r, g, b) {
    const rr = Math.max(0, Math.min(255, Math.round(r)));
    const gg = Math.max(0, Math.min(255, Math.round(g)));
    const bb = Math.max(0, Math.min(255, Math.round(b)));
    return (
      '#' +
      ((1 << 24) + (rr << 16) + (gg << 8) + bb)
        .toString(16)
        .slice(1)
        .toUpperCase()
    );
  }

  // Exact Björn Ottosson OKLab conversion: sRGB [0..255] -> { L, a, b }
  function srgbToOklab(r, g, b) {
    let rr = r;
    let gg = g;
    let bb = b;
    if (typeof r === 'string') {
      const parsed = hexToRgb(r);
      rr = parsed.r;
      gg = parsed.g;
      bb = parsed.b;
    } else if (r && typeof r === 'object') {
      if (typeof r.L === 'number' && typeof r.a === 'number' && typeof r.b === 'number') {
        return { L: r.L, a: r.a, b: r.b };
      }
      rr = r.r;
      gg = r.g;
      bb = r.b;
    }

    const lr = srgbChannelToLinear(clamp01(rr / 255));
    const lg = srgbChannelToLinear(clamp01(gg / 255));
    const lb = srgbChannelToLinear(clamp01(bb / 255));

    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    const l_ = signedCbrt(l);
    const m_ = signedCbrt(m);
    const s_ = signedCbrt(s);

    return {
      L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
      a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
      b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    };
  }

  // Exact Björn Ottosson OKLab -> clamped sRGB [0..255]
  function oklabToSrgb(L, a, b) {
    let LL = L;
    let aa = a;
    let bb = b;
    if (L && typeof L === 'object') {
      LL = L.L;
      aa = L.a;
      bb = L.b;
    }

    const l_ = LL + 0.3963377774 * aa + 0.2158037573 * bb;
    const m_ = LL - 0.1055613458 * aa - 0.0638541728 * bb;
    const s_ = LL - 0.0894841775 * aa - 1.2914855480 * bb;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    const r = Math.max(0, Math.min(255, Math.round(linearChannelToSrgb(lr) * 255)));
    const g = Math.max(0, Math.min(255, Math.round(linearChannelToSrgb(lg) * 255)));
    const bl = Math.max(0, Math.min(255, Math.round(linearChannelToSrgb(lb) * 255)));
    const hex = rgbToHex(r, g, bl);

    return {
      r: r,
      g: g,
      b: bl,
      hex: hex,
      css: hex
    };
  }

  function isLinearInGamut(lr, lg, lb) {
    return lr >= 0 && lr <= 1 && lg >= 0 && lg <= 1 && lb >= 0 && lb <= 1;
  }

  // Convert OKLCH (L in [0..1], C >= 0, hDeg in [0..360)) to in-gamut sRGB
  function oklchToSafeSrgb(L, C, hDeg) {
    const rad = (hDeg * Math.PI) / 180;
    const cosH = Math.cos(rad);
    const sinH = Math.sin(rad);

    // Binary search maximum chroma that stays inside sRGB gamut
    let lo = 0;
    let hi = Math.max(0, C);
    for (let iter = 0; iter < 12; iter++) {
      const mid = iter === 0 ? hi : (lo + hi) * 0.5;
      const a = mid * cosH;
      const b = mid * sinH;
      const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
      const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
      const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
      const l = l_ * l_ * l_;
      const m = m_ * m_ * m_;
      const s = s_ * s_ * s_;
      const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
      const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
      const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
      if (isLinearInGamut(lr, lg, lb)) {
        lo = mid;
        if (iter === 0) break;
      } else {
        hi = mid;
      }
    }
    return oklabToSrgb(L, lo * cosH, lo * sinH);
  }

  function oklabDistance(lab1, lab2) {
    const dL = lab1.L - lab2.L;
    const da = lab1.a - lab2.a;
    const db = lab1.b - lab2.b;
    return Math.sqrt(dL * dL + da * da + db * db);
  }

  function relativeLuminance(r, g, b) {
    const lr = srgbChannelToLinear(clamp01(r / 255));
    const lg = srgbChannelToLinear(clamp01(g / 255));
    const lb = srgbChannelToLinear(clamp01(b / 255));
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  }

  // Perceptually smooth bilinear interpolation in OKLab space
  function bilinearOklab(cTL, cTR, cBL, cBR, u, v) {
    const uu = clamp01(u);
    const vv = clamp01(v);
    const tl = srgbToOklab(cTL);
    const tr = srgbToOklab(cTR);
    const bl = srgbToOklab(cBL);
    const br = srgbToOklab(cBR);

    const topL = tl.L + (tr.L - tl.L) * uu;
    const topA = tl.a + (tr.a - tl.a) * uu;
    const topB = tl.b + (tr.b - tl.b) * uu;

    const botL = bl.L + (br.L - bl.L) * uu;
    const botA = bl.a + (br.a - bl.a) * uu;
    const botB = bl.b + (br.b - bl.b) * uu;

    const lab = {
      L: topL + (botL - topL) * vv,
      a: topA + (botA - topA) * vv,
      b: topB + (botB - topB) * vv
    };

    const srgb = oklabToSrgb(lab);
    return {
      r: srgb.r,
      g: srgb.g,
      b: srgb.b,
      hex: srgb.hex,
      css: srgb.css,
      lab: lab,
      luminance: relativeLuminance(srgb.r, srgb.g, srgb.b)
    };
  }

  // 18 Curated Museum-Grade 4-Corner Palettes
  const CURATED_PALETTES = [
    {
      id: 'kyoto_sunset',
      name: '京都日落',
      en: 'Kyoto Sunset',
      corners: ['#FFD09B', '#E95D51', '#8E4479', '#2C2F63']
    },
    {
      id: 'morandi_mist',
      name: '莫兰迪晨雾',
      en: 'Morandi Mist',
      corners: ['#DFB4AE', '#EAE0CE', '#94B2A5', '#5C728C']
    },
    {
      id: 'arctic_aurora',
      name: '北极极光',
      en: 'Arctic Aurora',
      corners: ['#8DF5BD', '#24C7D9', '#1D5B79', '#6C3FB5']
    },
    {
      id: 'mediterranean_summer',
      name: '地中海夏风',
      en: 'Mediterranean Summer',
      corners: ['#F8E1A6', '#46CBC2', '#2B7BE9', '#1B3778']
    },
    {
      id: 'matcha_sakura',
      name: '抹茶樱花',
      en: 'Matcha & Sakura',
      corners: ['#F9C0CB', '#F7EED6', '#83B565', '#325E3F']
    },
    {
      id: 'amber_latte',
      name: '琥珀拿铁',
      en: 'Amber Latte',
      corners: ['#F8ECDA', '#E7A65B', '#B55E34', '#46241B']
    },
    {
      id: 'deep_sea_coral',
      name: '深海珊瑚',
      en: 'Deep Sea Coral',
      corners: ['#FF7B85', '#FFB469', '#2694A6', '#123A58']
    },
    {
      id: 'lavender_fields',
      name: '薰衣草田',
      en: 'Lavender Fields',
      corners: ['#EAD6F7', '#F7C4D8', '#7C50BA', '#37489A']
    },
    {
      id: 'molten_gold',
      name: '落日熔金',
      en: 'Molten Gold',
      corners: ['#FFEA9C', '#FF9C33', '#D4442A', '#5B1A38']
    },
    {
      id: 'celadon_rain',
      name: '青瓷烟雨',
      en: 'Celadon Rain',
      corners: ['#E8F1EC', '#8BCFC3', '#3D7B85', '#2B4059']
    },
    {
      id: 'cyber_peach',
      name: '赛博桃紫',
      en: 'Cyber Peach',
      corners: ['#FFB184', '#FF4A8C', '#983AE8', '#272276']
    },
    {
      id: 'forest_moss',
      name: '森林苔藓',
      en: 'Forest Moss',
      corners: ['#DCE987', '#6CB863', '#237A57', '#143B39']
    },
    {
      id: 'tropical_mango',
      name: '热带芒果',
      en: 'Tropical Mango',
      corners: ['#FFF07A', '#FF8E2B', '#E83C6B', '#761E5E']
    },
    {
      id: 'glacier_blues',
      name: '冰川蓝调',
      en: 'Glacier Blues',
      corners: ['#ECF7FF', '#89C8F8', '#2E72CA', '#16295E']
    },
    {
      id: 'vintage_film',
      name: '复古胶片',
      en: 'Vintage Film',
      corners: ['#F0E2BE', '#D97652', '#688052', '#2C5663']
    },
    {
      id: 'neon_violet',
      name: '霓虹紫夜',
      en: 'Neon Violet',
      corners: ['#CBA5FF', '#E842B4', '#582AC4', '#1A164C']
    },
    {
      id: 'rose_sea_salt',
      name: '玫瑰海盐',
      en: 'Rose Sea Salt',
      corners: ['#F5C4CB', '#EDE7DD', '#82A6C2', '#524066']
    },
    {
      id: 'yuzu_soda',
      name: '青柚苏打',
      en: 'Yuzu Soda',
      corners: ['#F8F288', '#74E0B3', '#20B0C9', '#1D529E']
    }
  ];

  const POETIC_PREFIX = [
    '晴岚', '星渚', '浮光', '雾屿', '暮云', '汐月', '翠微', '绯樱',
    '霜林', '流霞', '松烟', '海盐', '琉璃', '琥珀', '苍穹', '初雪'
  ];
  const POETIC_SUFFIX = [
    '晨曲', '秘境', '余晖', '微风', '慢板', '诗笺', '画卷', '映象',
    '幻境', '轻纱', '梦境', '序章', '叠影', '长河', '留白', '回响'
  ];

  // Procedural harmonious OKLCH 4-corner palette generator for endless levels
  function generateProceduralPalette(rng, difficulty) {
    const diff = Math.max(0, Math.min(1, difficulty || 0.35));
    // Higher difficulty => tighter hue arcs and closer lightness range (yet always distinguishable!)
    const hueSpanX = 52 + (1 - diff) * 58 + rng() * 24;
    const hueSpanY = 46 + (1 - diff) * 52 + rng() * 22;
    const dirX = rng() < 0.5 ? 1 : -1;
    const dirY = rng() < 0.5 ? 1 : -1;

    const baseH = rng() * 360;
    const hTL = (baseH + 360) % 360;
    const hTR = (baseH + dirX * hueSpanX + 720) % 360;
    const hBL = (baseH + dirY * hueSpanY + 720) % 360;
    const hBR = (baseH + dirX * hueSpanX * 0.72 + dirY * hueSpanY * 0.72 + 720) % 360;

    // Gentle diagonal luminance gradient keeps gradient luminous and never muddy
    const lHi = 0.84 - diff * 0.05 + (rng() - 0.5) * 0.04;
    const lMidA = 0.67 + (rng() - 0.5) * 0.06;
    const lMidB = 0.61 + (rng() - 0.5) * 0.06;
    const lLo = 0.36 + diff * 0.08 + (rng() - 0.5) * 0.04;

    const cBase = 0.11 + (1 - diff) * 0.055 + rng() * 0.035;
    const tl = oklchToSafeSrgb(lHi, cBase * 0.85, hTL);
    const tr = oklchToSafeSrgb(lMidA, cBase * 1.05, hTR);
    const bl = oklchToSafeSrgb(lMidB, cBase * 1.0, hBL);
    const br = oklchToSafeSrgb(lLo, cBase * 0.95, hBR);

    const pIdx = Math.floor(rng() * POETIC_PREFIX.length);
    const sIdx = Math.floor(rng() * POETIC_SUFFIX.length);
    return {
      id: 'proc_' + Math.floor(rng() * 1e9),
      name: POETIC_PREFIX[pIdx] + POETIC_SUFFIX[sIdx],
      en: 'Procedural Harmony',
      corners: [tl.hex, tr.hex, bl.hex, br.hex]
    };
  }

  const ANCHOR_LABELS = {
    corners: '四角锚点',
    borders_lr: '左右锚边',
    cross: '十字星锚',
    diagonals: '对角锚线',
    frame: '画框锚边'
  };

  function generateAnchorMask(rows, cols, pattern) {
    const total = rows * cols;
    const mask = new Array(total).fill(false);

    function setAnchor(r, c) {
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        mask[r * cols + c] = true;
      }
    }

    if (pattern === 'borders_lr' && cols >= 4) {
      for (let r = 0; r < rows; r++) {
        setAnchor(r, 0);
        setAnchor(r, cols - 1);
      }
    } else if (pattern === 'cross') {
      const oddR = rows % 2 === 1;
      const oddC = cols % 2 === 1;
      if (oddR && oddC) {
        const mr = (rows - 1) / 2;
        const mc = (cols - 1) / 2;
        for (let c = 0; c < cols; c++) setAnchor(mr, c);
        for (let r = 0; r < rows; r++) setAnchor(r, mc);
      } else if (oddR) {
        const mr = (rows - 1) / 2;
        for (let c = 0; c < cols; c++) setAnchor(mr, c);
        setAnchor(0, 0);
        setAnchor(0, cols - 1);
        setAnchor(rows - 1, 0);
        setAnchor(rows - 1, cols - 1);
      } else if (oddC) {
        const mc = (cols - 1) / 2;
        for (let r = 0; r < rows; r++) setAnchor(r, mc);
        setAnchor(0, 0);
        setAnchor(0, cols - 1);
        setAnchor(rows - 1, 0);
        setAnchor(rows - 1, cols - 1);
      } else {
        // Both even (e.g. 6x6): 4 corners + symmetric center 2x2 anchor core
        setAnchor(0, 0);
        setAnchor(0, cols - 1);
        setAnchor(rows - 1, 0);
        setAnchor(rows - 1, cols - 1);
        const r1 = rows / 2 - 1;
        const c1 = cols / 2 - 1;
        setAnchor(r1, c1);
        setAnchor(r1, c1 + 1);
        setAnchor(r1 + 1, c1);
        setAnchor(r1 + 1, c1 + 1);
      }
    } else if (pattern === 'diagonals') {
      for (let r = 0; r < rows; r++) {
        const c1 = Math.round((r * (cols - 1)) / Math.max(1, rows - 1));
        const c2 = cols - 1 - c1;
        setAnchor(r, c1);
        setAnchor(r, c2);
      }
      setAnchor(0, 0);
      setAnchor(0, cols - 1);
      setAnchor(rows - 1, 0);
      setAnchor(rows - 1, cols - 1);
    } else if (pattern === 'frame' && rows >= 4 && cols >= 4) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
            setAnchor(r, c);
          }
        }
      }
    } else {
      // Default: 'corners'
      setAnchor(0, 0);
      setAnchor(0, cols - 1);
      setAnchor(rows - 1, 0);
      setAnchor(rows - 1, cols - 1);
    }

    return mask;
  }

  // Exact minimum swaps via permutation cycle decomposition:
  // minSwaps = N - totalCycles = movableCount - movableCycles
  function computeMinSwaps(grid) {
    const n = grid.length;
    const visited = new Uint8Array(n);
    let cycles = 0;
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      cycles++;
      let cur = i;
      while (!visited[cur]) {
        visited[cur] = 1;
        cur = grid[cur];
      }
    }
    return n - cycles;
  }

  function isSolved(grid) {
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] !== i) return false;
    }
    return true;
  }

  function countCorrectTiles(grid, anchors) {
    let correct = 0;
    let movable = 0;
    for (let i = 0; i < grid.length; i++) {
      if (anchors && anchors[i]) continue;
      movable++;
      if (grid[i] === i) correct++;
    }
    return { correct: correct, movable: movable };
  }

  function buildTilesFromPalette(rows, cols, palette, anchors) {
    const tiles = [];
    const cTL = srgbToOklab(palette.corners[0]);
    const cTR = srgbToOklab(palette.corners[1]);
    const cBL = srgbToOklab(palette.corners[2]);
    const cBR = srgbToOklab(palette.corners[3]);

    for (let r = 0; r < rows; r++) {
      const v = rows > 1 ? r / (rows - 1) : 0;
      for (let c = 0; c < cols; c++) {
        const u = cols > 1 ? c / (cols - 1) : 0;
        const idx = r * cols + c;
        const col = bilinearOklab(cTL, cTR, cBL, cBR, u, v);
        tiles.push({
          id: idx,
          homeIdx: idx,
          homeR: r,
          homeC: c,
          r: col.r,
          g: col.g,
          b: col.b,
          hex: col.hex,
          css: col.css,
          lab: col.lab,
          luminance: col.luminance,
          isLight: col.lab.L > 0.65,
          anchor: Boolean(anchors && anchors[idx])
        });
      }
    }
    return tiles;
  }

  function shuffleMovableGrid(rows, cols, anchors, rng) {
    const n = rows * cols;
    const movable = [];
    for (let i = 0; i < n; i++) {
      if (!anchors[i]) movable.push(i);
    }

    let bestGrid = null;
    let bestDisplaced = -1;
    const minNeededDisplaced = Math.max(2, Math.ceil(movable.length * 0.72));
    const minNeededSwaps = Math.max(2, Math.floor(movable.length * 0.55));

    for (let attempt = 0; attempt < 24; attempt++) {
      const grid = new Array(n);
      for (let i = 0; i < n; i++) grid[i] = i;

      const perm = movable.slice();
      PRNG.shuffle(perm, rng);

      let displaced = 0;
      for (let k = 0; k < movable.length; k++) {
        const slot = movable[k];
        grid[slot] = perm[k];
        if (perm[k] !== slot) displaced++;
      }

      const swaps = computeMinSwaps(grid);
      if (displaced >= minNeededDisplaced && swaps >= minNeededSwaps) {
        return { grid: grid, minSwaps: swaps, movableCount: movable.length };
      }

      if (displaced > bestDisplaced) {
        bestDisplaced = displaced;
        bestGrid = grid;
      }
    }

    // Guarantee non-solved even in tiny edge cases by cycling movable slots by 1
    if (!bestGrid || isSolved(bestGrid)) {
      const grid = new Array(n);
      for (let i = 0; i < n; i++) grid[i] = i;
      for (let k = 0; k < movable.length; k++) {
        grid[movable[k]] = movable[(k + 1) % movable.length];
      }
      bestGrid = grid;
    }

    return {
      grid: bestGrid,
      minSwaps: computeMinSwaps(bestGrid),
      movableCount: movable.length
    };
  }

  function getCampaignSpec(level) {
    const lv = Math.max(1, Math.floor(level || 1));
    if (lv === 1) return { cols: 4, rows: 4, pattern: 'borders_lr', difficulty: 0.1 };
    if (lv === 2) return { cols: 4, rows: 5, pattern: 'corners', difficulty: 0.18 };
    if (lv === 3) return { cols: 5, rows: 5, pattern: 'cross', difficulty: 0.25 };
    if (lv === 4) return { cols: 5, rows: 6, pattern: 'diagonals', difficulty: 0.32 };
    if (lv === 5) return { cols: 6, rows: 6, pattern: 'corners', difficulty: 0.4 };
    if (lv === 6) return { cols: 6, rows: 6, pattern: 'frame', difficulty: 0.45 };
    if (lv === 7) return { cols: 6, rows: 7, pattern: 'borders_lr', difficulty: 0.52 };
    if (lv === 8) return { cols: 7, rows: 7, pattern: 'cross', difficulty: 0.6 };
    if (lv === 9) return { cols: 7, rows: 7, pattern: 'diagonals', difficulty: 0.66 };
    if (lv === 10) return { cols: 7, rows: 8, pattern: 'frame', difficulty: 0.72 };

    const patterns = ['corners', 'diagonals', 'cross', 'borders_lr', 'frame'];
    const grids = [
      [6, 7],
      [7, 7],
      [7, 8],
      [7, 8]
    ];
    const g = grids[(lv - 11) % grids.length];
    return {
      cols: g[0],
      rows: g[1],
      pattern: patterns[(lv - 11) % patterns.length],
      difficulty: Math.min(0.88, 0.55 + (lv - 10) * 0.025)
    };
  }

  function generateLevel(options) {
    const opts = options || {};
    const isDaily = Boolean(opts.isDaily);
    const level = opts.level || 1;
    const dateKey = opts.dateKey || PRNG.getDateKey();

    let rows;
    let cols;
    let pattern;
    let palette;
    let seed;

    if (isDaily) {
      seed = 'hue-daily-' + dateKey;
      const rng = PRNG.createRng(seed);
      const dayNum = PRNG.getDayNumber(dateKey);
      rows = 6;
      cols = 6;
      const dailyPatterns = ['corners', 'diagonals', 'cross', 'frame'];
      pattern = dailyPatterns[(dayNum - 1) % dailyPatterns.length];

      // Alternate between curated masterpieces and refined daily procedural palettes
      if (dayNum % 3 !== 0) {
        palette = CURATED_PALETTES[(dayNum - 1) % CURATED_PALETTES.length];
      } else {
        palette = generateProceduralPalette(rng, 0.46);
      }

      const anchors = generateAnchorMask(rows, cols, pattern);
      const tiles = buildTilesFromPalette(rows, cols, palette, anchors);
      const shuffled = shuffleMovableGrid(rows, cols, anchors, rng);

      return {
        isDaily: true,
        dateKey: dateKey,
        dayNumber: dayNum,
        level: dayNum,
        seed: seed,
        rows: rows,
        cols: cols,
        anchorPattern: pattern,
        anchorLabel: ANCHOR_LABELS[pattern] || '固定锚点',
        palette: palette,
        anchors: anchors,
        tiles: tiles,
        initialGrid: shuffled.grid,
        minSwaps: shuffled.minSwaps,
        parMoves: shuffled.minSwaps,
        movableCount: shuffled.movableCount
      };
    }

    const spec = getCampaignSpec(level);
    rows = opts.rows || spec.rows;
    cols = opts.cols || spec.cols;
    pattern = opts.pattern || spec.pattern;
    seed = opts.seed || 'hue-campaign-lv-' + level;
    const rng = PRNG.createRng(seed);

    if (opts.palette) {
      palette = opts.palette;
    } else if (level <= CURATED_PALETTES.length) {
      palette = CURATED_PALETTES[level - 1];
    } else {
      palette = generateProceduralPalette(rng, spec.difficulty);
    }

    const anchors = generateAnchorMask(rows, cols, pattern);
    const tiles = buildTilesFromPalette(rows, cols, palette, anchors);
    const shuffled = shuffleMovableGrid(rows, cols, anchors, rng);

    return {
      isDaily: false,
      level: level,
      seed: seed,
      rows: rows,
      cols: cols,
      anchorPattern: pattern,
      anchorLabel: ANCHOR_LABELS[pattern] || '固定锚点',
      palette: palette,
      anchors: anchors,
      tiles: tiles,
      initialGrid: shuffled.grid,
      minSwaps: shuffled.minSwaps,
      parMoves: shuffled.minSwaps,
      movableCount: shuffled.movableCount
    };
  }

  // Pick 1 misplaced unlocked tile (preferring largest displacement) and return its exact swap to true home
  function getAutoPlaceMove(puzzle, grid, locked) {
    const cols = puzzle.cols;
    let best = null;
    let bestScore = -1;

    for (let slot = 0; slot < grid.length; slot++) {
      if (locked && locked[slot]) continue;
      const tileId = grid[slot];
      if (tileId === slot) continue;
      // Only pick if destination slot is also unlocked (always true unless corrupted)
      if (locked && locked[tileId]) continue;

      const r1 = Math.floor(slot / cols);
      const c1 = slot % cols;
      const r2 = Math.floor(tileId / cols);
      const c2 = tileId % cols;
      const dist = Math.abs(r1 - r2) + Math.abs(c1 - c2);
      if (dist > bestScore) {
        bestScore = dist;
        best = {
          tileId: tileId,
          fromSlot: slot,
          toSlot: tileId
        };
      }
    }
    return best;
  }

  // Viral Color Perception Rank & Percentile
  function evaluateColorRank(moves, minSwaps, elapsedSec) {
    const safeMin = Math.max(1, minSwaps || 1);
    const ratio = moves / safeMin;
    const sec = Math.max(1, elapsedSec || 1);

    let tier;
    let title;
    let icon;
    let badge;
    let accentColor;
    let softBg;
    let percentile;

    if (ratio <= 1.15) {
      tier = 'monet';
      icon = '🎨';
      title = '莫奈级绝对色觉';
      badge = '🎨 莫奈级绝对色觉';
      accentColor = '#B45309';
      softBg = '#FEF3C7';
      const bonus = sec < 45 ? 3 : sec < 90 ? 1 : 0;
      percentile = Math.min(99, Math.max(92, Math.round(97 - (ratio - 1) * 32 + bonus)));
    } else if (ratio <= 1.45) {
      tier = 'designer';
      icon = '✨';
      title = '首席视觉设计师';
      badge = '✨ 首席视觉设计师';
      accentColor = '#6D28D9';
      softBg = '#F3E8FF';
      percentile = Math.min(91, Math.max(78, Math.round(91 - (ratio - 1.15) * 42)));
    } else if (ratio <= 1.85) {
      tier = 'master';
      icon = '👀';
      title = '精准辨色大师';
      badge = '👀 精准辨色大师';
      accentColor = '#0F766E';
      softBg = '#CCFBF1';
      percentile = Math.min(77, Math.max(60, Math.round(77 - (ratio - 1.45) * 40)));
    } else {
      tier = 'explorer';
      icon = '🌈';
      title = '色彩探索者';
      badge = '🌈 色彩探索者';
      accentColor = '#1D4ED8';
      softBg = '#DBEAFE';
      percentile = Math.min(59, Math.max(42, Math.round(59 - Math.min(17, (ratio - 1.85) * 14))));
    }

    return {
      tier: tier,
      icon: icon,
      title: title,
      badge: badge,
      ratio: Number(ratio.toFixed(2)),
      percentile: percentile,
      accentColor: accentColor,
      softBg: softBg
    };
  }

  // Canonical color-square emoji anchors mapped in OKLab for authentic spoiler-free palette bars
  const EMOJI_SWATCHES = [
    { emoji: '🟥', lab: srgbToOklab('#E53935') },
    { emoji: '🟧', lab: srgbToOklab('#FB8C00') },
    { emoji: '🟨', lab: srgbToOklab('#FDD835') },
    { emoji: '🟩', lab: srgbToOklab('#43A047') },
    { emoji: '🟦', lab: srgbToOklab('#1E88E5') },
    { emoji: '🟪', lab: srgbToOklab('#8E24AA') },
    { emoji: '🟫', lab: srgbToOklab('#6D4C41') },
    { emoji: '⬜', lab: srgbToOklab('#EDEAE2') },
    { emoji: '⬛', lab: srgbToOklab('#262426') }
  ];

  function colorToEmojiSquare(lab) {
    let bestEmoji = '🟦';
    let bestDist = Infinity;
    for (let i = 0; i < EMOJI_SWATCHES.length; i++) {
      const d = oklabDistance(lab, EMOJI_SWATCHES[i].lab);
      if (d < bestDist) {
        bestDist = d;
        bestEmoji = EMOJI_SWATCHES[i].emoji;
      }
    }
    return bestEmoji;
  }

  function buildEmojiColorBar(palette, count) {
    const steps = count || 6;
    const cTL = srgbToOklab(palette.corners[0]);
    const cTR = srgbToOklab(palette.corners[1]);
    const cBL = srgbToOklab(palette.corners[2]);
    const cBR = srgbToOklab(palette.corners[3]);
    let bar = '';
    for (let i = 0; i < steps; i++) {
      const t = steps > 1 ? i / (steps - 1) : 0;
      const sample = bilinearOklab(cTL, cTR, cBL, cBR, t, t);
      bar += colorToEmojiSquare(sample.lab);
    }
    return bar;
  }

  function formatDuration(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function buildShareText(puzzle, moves, elapsedSec, rankInfo) {
    const rank = rankInfo || evaluateColorRank(moves, puzzle.minSwaps, elapsedSec);
    const colorBar = buildEmojiColorBar(puzzle.palette, 6);
    const header = puzzle.isDaily
      ? '🌈 极简色感 #今日挑战 | ' +
        moves +
        '步还原 | 评级：' +
        rank.badge +
        ' · 击败 ' +
        rank.percentile +
        '% 好友'
      : '🌈 极简色感 · 第 ' +
        puzzle.level +
        ' 关「' +
        puzzle.palette.name +
        '」| ' +
        moves +
        '步还原 | 评级：' +
        rank.badge +
        ' · 击败 ' +
        rank.percentile +
        '% 好友';

    return [
      header,
      colorBar,
      '主题「' +
        puzzle.palette.name +
        '」' +
        puzzle.cols +
        '×' +
        puzzle.rows +
        ' · 最佳理论 ' +
        puzzle.minSwaps +
        ' 步 · 用时 ' +
        formatDuration(elapsedSec),
      '你能几步还原今天的色彩渐变？'
    ].join('\n');
  }

  const exported = {
    CURATED_PALETTES: CURATED_PALETTES,
    ANCHOR_LABELS: ANCHOR_LABELS,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    srgbToOklab: srgbToOklab,
    oklabToSrgb: oklabToSrgb,
    oklchToSafeSrgb: oklchToSafeSrgb,
    oklabDistance: oklabDistance,
    relativeLuminance: relativeLuminance,
    bilinearOklab: bilinearOklab,
    generateProceduralPalette: generateProceduralPalette,
    generateAnchorMask: generateAnchorMask,
    computeMinSwaps: computeMinSwaps,
    isSolved: isSolved,
    countCorrectTiles: countCorrectTiles,
    getCampaignSpec: getCampaignSpec,
    generateLevel: generateLevel,
    getAutoPlaceMove: getAutoPlaceMove,
    evaluateColorRank: evaluateColorRank,
    buildEmojiColorBar: buildEmojiColorBar,
    buildShareText: buildShareText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.HueSortZen = root.HueSortZen || {};
    root.HueSortZen.HueEngine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
