(function (root) {
  function hashString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = (typeof seed === 'number' ? seed : hashString(seed)) >>> 0;
    if (a === 0) a = 0x9e3779b9;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    const r = rng || Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function randInt(min, max, rng) {
    const r = rng || Math.random;
    return min + Math.floor(r() * (max - min + 1));
  }

  function pick(arr, rng) {
    if (!arr || !arr.length) return undefined;
    const r = rng || Math.random;
    return arr[Math.floor(r() * arr.length)];
  }

  function getDateKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  const exported = {
    hashString: hashString,
    createRng: createRng,
    shuffle: shuffle,
    randInt: randInt,
    pick: pick,
    getDateKey: getDateKey
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.PRNG = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
