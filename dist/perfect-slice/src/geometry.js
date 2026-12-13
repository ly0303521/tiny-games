(function (root) {
  const EPS = 1e-9;

  function toPoint(p) {
    if (Array.isArray(p)) return { x: Number(p[0]), y: Number(p[1]) };
    return { x: Number(p.x), y: Number(p.y) };
  }

  function cross(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }

  function distSq(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  function dist(a, b) {
    return Math.sqrt(distSq(a, b));
  }

  function signedArea(poly) {
    const n = poly.length;
    if (n < 3) return 0;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      sum += a.x * b.y - b.x * a.y;
    }
    return sum * 0.5;
  }

  function polygonArea(poly) {
    return Math.abs(signedArea(poly));
  }

  function polygonCentroid(poly) {
    const n = poly.length;
    if (n === 0) return { x: 0, y: 0 };
    if (n < 3) {
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < n; i++) {
        sx += poly[i].x;
        sy += poly[i].y;
      }
      return { x: sx / n, y: sy / n };
    }
    let twiceArea = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const f = a.x * b.y - b.x * a.y;
      twiceArea += f;
      cx += (a.x + b.x) * f;
      cy += (a.y + b.y) * f;
    }
    if (Math.abs(twiceArea) < 1e-9) {
      let ax = 0;
      let ay = 0;
      for (let i = 0; i < n; i++) {
        ax += poly[i].x;
        ay += poly[i].y;
      }
      return { x: ax / n, y: ay / n };
    }
    const factor = 1 / (3 * twiceArea);
    return { x: cx * factor, y: cy * factor };
  }

  function cleanPolygon(rawPoly) {
    const pts = [];
    for (let i = 0; i < rawPoly.length; i++) {
      const p = toPoint(rawPoly[i]);
      if (pts.length === 0 || distSq(pts[pts.length - 1], p) > 1e-10) {
        pts.push(p);
      }
    }
    if (pts.length > 1 && distSq(pts[0], pts[pts.length - 1]) <= 1e-10) {
      pts.pop();
    }
    if (pts.length <= 3) return pts;

    // Remove strictly collinear intermediate vertices
    let changed = true;
    let cur = pts;
    while (changed && cur.length > 3) {
      changed = false;
      const next = [];
      const n = cur.length;
      for (let i = 0; i < n; i++) {
        const prev = cur[(i - 1 + n) % n];
        const curr = cur[i];
        const nxt = cur[(i + 1) % n];
        const c = Math.abs(cross(prev, curr, nxt));
        const dot = (curr.x - prev.x) * (nxt.x - curr.x) + (curr.y - prev.y) * (nxt.y - curr.y);
        if (c < 1e-7 && dot > 0) {
          changed = true;
        } else {
          next.push(curr);
        }
      }
      cur = next;
    }
    return cur;
  }

  function ensurePositiveOrientation(rawPoly) {
    const pts = cleanPolygon(rawPoly);
    if (pts.length < 3) return pts;
    if (signedArea(pts) < 0) {
      pts.reverse();
    }
    return pts;
  }

  function pointInTriangle(p, a, b, c) {
    // Assumes triangle (a, b, c) has positive cross(a, b, c) > 0
    const c1 = cross(a, b, p);
    const c2 = cross(b, c, p);
    const c3 = cross(c, a, p);
    return c1 >= -1e-7 && c2 >= -1e-7 && c3 >= -1e-7;
  }

  /**
   * Clean Ear-Clipping Triangulation for arbitrary simple polygons (convex & concave).
   * Returns an array of triangles: [[p0, p1, p2], ...]
   */
  function triangulate(rawPoly) {
    const pts = ensurePositiveOrientation(rawPoly);
    const n = pts.length;
    if (n < 3) return [];
    if (n === 3) return [[pts[0], pts[1], pts[2]]];

    const indices = [];
    for (let i = 0; i < n; i++) indices.push(i);

    const tris = [];
    let guard = 0;
    const maxGuard = n * n + 20;

    while (indices.length > 3 && guard < maxGuard) {
      guard++;
      const m = indices.length;
      let bestEarPos = -1;
      let bestScore = -1;

      for (let i = 0; i < m; i++) {
        const iPrev = indices[(i - 1 + m) % m];
        const iCurr = indices[i];
        const iNext = indices[(i + 1) % m];
        const a = pts[iPrev];
        const b = pts[iCurr];
        const c = pts[iNext];

        const cr = cross(a, b, c);
        if (cr <= 1e-7) continue; // Reflex or collinear vertex

        let containsOther = false;
        for (let j = 0; j < m; j++) {
          const iTest = indices[j];
          if (iTest === iPrev || iTest === iCurr || iTest === iNext) continue;
          const p = pts[iTest];
          // Ignore coincident duplicates
          if (distSq(p, a) < 1e-10 || distSq(p, b) < 1e-10 || distSq(p, c) < 1e-10) continue;
          if (pointInTriangle(p, a, b, c)) {
            containsOther = true;
            break;
          }
        }

        if (!containsOther) {
          // Prefer well-shaped (non-sliver) ears using area / perimeter^2 heuristic
          const perim = dist(a, b) + dist(b, c) + dist(c, a);
          const score = perim > 1e-9 ? cr / (perim * perim) : cr;
          if (score > bestScore) {
            bestScore = score;
            bestEarPos = i;
          }
        }
      }

      if (bestEarPos === -1) {
        // Fallback: pick the most convex vertex available (handles nearly collinear degeneracies)
        let fallbackPos = 0;
        let maxCr = -Infinity;
        for (let i = 0; i < m; i++) {
          const a = pts[indices[(i - 1 + m) % m]];
          const b = pts[indices[i]];
          const c = pts[indices[(i + 1) % m]];
          const cr = cross(a, b, c);
          if (cr > maxCr) {
            maxCr = cr;
            fallbackPos = i;
          }
        }
        bestEarPos = fallbackPos;
      }

      const pPrev = pts[indices[(bestEarPos - 1 + m) % m]];
      const pCurr = pts[indices[bestEarPos]];
      const pNext = pts[indices[(bestEarPos + 1) % m]];
      if (Math.abs(cross(pPrev, pCurr, pNext)) > 1e-8) {
        tris.push([pPrev, pCurr, pNext]);
      }
      indices.splice(bestEarPos, 1);
    }

    if (indices.length === 3) {
      const a = pts[indices[0]];
      const b = pts[indices[1]];
      const c = pts[indices[2]];
      if (Math.abs(cross(a, b, c)) > 1e-8) {
        tris.push([a, b, c]);
      }
    }

    return tris;
  }

  /**
   * Exact Sutherland-Hodgman clipping of a convex polygon against half-plane:
   *   sign * ((p.x - x1) * nx + (p.y - y1) * ny) >= 0
   */
  function clipConvexByHalfPlane(poly, x1, y1, nx, ny, sign) {
    const n = poly.length;
    if (n < 3) return null;

    function sideVal(p) {
      const d = ((p.x - x1) * nx + (p.y - y1) * ny) * sign;
      return Math.abs(d) < EPS ? 0 : d;
    }

    function intersect(a, b, vA, vB) {
      const denom = vA - vB;
      const t = Math.abs(denom) < 1e-15 ? 0.5 : vA / denom;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t
      };
    }

    const rawOut = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const vA = sideVal(a);
      const vB = sideVal(b);

      if (vA >= 0 && vB >= 0) {
        rawOut.push(b);
      } else if (vA >= 0 && vB < 0) {
        if (vA > 0) {
          rawOut.push(intersect(a, b, vA, vB));
        }
      } else if (vA < 0 && vB >= 0) {
        if (vB > 0) {
          rawOut.push(intersect(a, b, vA, vB));
          rawOut.push(b);
        } else {
          // vB === 0: intersection is B itself
          rawOut.push(b);
        }
      }
    }

    // Deduplicate adjacent identical vertices
    const out = [];
    for (let i = 0; i < rawOut.length; i++) {
      const p = rawOut[i];
      if (out.length === 0 || distSq(out[out.length - 1], p) > 1e-10) {
        out.push(p);
      }
    }
    if (out.length > 1 && distSq(out[0], out[out.length - 1]) <= 1e-10) {
      out.pop();
    }

    if (out.length < 3) return null;
    if (polygonArea(out) < 1e-7) return null;
    return out;
  }

  function signedDistToLine(pt, line) {
    const dx = line.x2 - line.x1;
    const dy = line.y2 - line.y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-9) return 0;
    const nx = -dy / len;
    const ny = dx / len;
    return (pt.x - line.x1) * nx + (pt.y - line.y1) * ny;
  }

  /**
   * Slice an arbitrary polygon (convex or concave) with line (x1, y1) -> (x2, y2).
   * Uses exact Sutherland-Hodgman clipping on every triangulated sub-triangle.
   */
  function slicePolygon(poly, tris, line) {
    const dx = line.x2 - line.x1;
    const dy = line.y2 - line.y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) {
      return { valid: false, reason: 'short', areaA: 0, areaB: 0, totalArea: 0, pctA: 0, pctB: 0 };
    }

    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const triangles = tris && tris.length ? tris : triangulate(poly);

    const piecesA = [];
    const piecesB = [];
    let areaA = 0;
    let areaB = 0;
    let sumCxA = 0;
    let sumCyA = 0;
    let sumCxB = 0;
    let sumCyB = 0;
    const seamIntervals = [];

    for (let i = 0; i < triangles.length; i++) {
      const tri = triangles[i];

      const partA = clipConvexByHalfPlane(tri, line.x1, line.y1, nx, ny, 1);
      if (partA) {
        const a = polygonArea(partA);
        const c = polygonCentroid(partA);
        piecesA.push(partA);
        areaA += a;
        sumCxA += c.x * a;
        sumCyA += c.y * a;

        // Collect edges lying along the cut line for crisp seam rendering & sparks
        for (let k = 0; k < partA.length; k++) {
          const p0 = partA[k];
          const p1 = partA[(k + 1) % partA.length];
          const d0 = Math.abs((p0.x - line.x1) * nx + (p0.y - line.y1) * ny);
          const d1 = Math.abs((p1.x - line.x1) * nx + (p1.y - line.y1) * ny);
          if (d0 < 1e-3 && d1 < 1e-3) {
            const t0 = (p0.x - line.x1) * ux + (p0.y - line.y1) * uy;
            const t1 = (p1.x - line.x1) * ux + (p1.y - line.y1) * uy;
            if (Math.abs(t1 - t0) > 1e-3) {
              seamIntervals.push(t0 < t1 ? [t0, t1] : [t1, t0]);
            }
          }
        }
      }

      const partB = clipConvexByHalfPlane(tri, line.x1, line.y1, nx, ny, -1);
      if (partB) {
        const b = polygonArea(partB);
        const c = polygonCentroid(partB);
        piecesB.push(partB);
        areaB += b;
        sumCxB += c.x * b;
        sumCyB += c.y * b;
      }
    }

    // Merge touching/overlapping seam intervals
    const seamSegments = [];
    if (seamIntervals.length > 0) {
      seamIntervals.sort(function (a, b) {
        return a[0] - b[0];
      });
      const merged = [seamIntervals[0]];
      for (let i = 1; i < seamIntervals.length; i++) {
        const cur = merged[merged.length - 1];
        const nxt = seamIntervals[i];
        if (nxt[0] <= cur[1] + 0.5) {
          if (nxt[1] > cur[1]) cur[1] = nxt[1];
        } else {
          merged.push([nxt[0], nxt[1]]);
        }
      }
      for (let i = 0; i < merged.length; i++) {
        const tStart = merged[i][0];
        const tEnd = merged[i][1];
        seamSegments.push({
          x1: line.x1 + ux * tStart,
          y1: line.y1 + uy * tStart,
          x2: line.x1 + ux * tEnd,
          y2: line.y1 + uy * tEnd
        });
      }
    }

    const totalArea = areaA + areaB;
    const pctA = totalArea > 1e-9 ? (areaA / totalArea) * 100 : 0;
    const pctB = totalArea > 1e-9 ? (areaB / totalArea) * 100 : 0;
    const valid = pctA >= 1.0 && pctB >= 1.0 && piecesA.length > 0 && piecesB.length > 0;
    const error = Math.abs(pctA - 50);
    const diff = Math.abs(pctA - pctB);

    const centroidA =
      areaA > 1e-9
        ? { x: sumCxA / areaA, y: sumCyA / areaA }
        : polygonCentroid(poly);
    const centroidB =
      areaB > 1e-9
        ? { x: sumCxB / areaB, y: sumCyB / areaB }
        : polygonCentroid(poly);

    return {
      valid: valid,
      reason: valid ? 'ok' : 'missed',
      piecesA: piecesA,
      piecesB: piecesB,
      areaA: areaA,
      areaB: areaB,
      totalArea: totalArea,
      pctA: pctA,
      pctB: pctB,
      error: error,
      diff: diff,
      centroidA: centroidA,
      centroidB: centroidB,
      normal: { x: nx, y: ny },
      tangent: { x: ux, y: uy },
      line: { x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 },
      seamSegments: seamSegments
    };
  }

  function checkRedDotsSeparated(dots, line) {
    if (!dots || dots.length < 2) {
      return { separated: true, d0: 0, d1: 0 };
    }
    const d0 = signedDistToLine(dots[0], line);
    const d1 = signedDistToLine(dots[1], line);
    // Require strictly opposite sides and not slicing right through a dot center
    const separated = d0 * d1 < 0 && Math.abs(d0) >= 2.0 && Math.abs(d1) >= 2.0;
    return {
      separated: separated,
      d0: d0,
      d1: d1,
      side0: d0 >= 0 ? 'A' : 'B',
      side1: d1 >= 0 ? 'A' : 'B'
    };
  }

  function pointInPolygon(pt, poly) {
    let inside = false;
    const n = poly.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      const intersect =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-15) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointToSegmentDist(pt, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-12) return dist(pt, a);
    let t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    return Math.sqrt((pt.x - px) * (pt.x - px) + (pt.y - py) * (pt.y - py));
  }

  function minDistToBoundary(pt, poly) {
    let best = Infinity;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const d = pointToSegmentDist(pt, poly[i], poly[(i + 1) % n]);
      if (d < best) best = d;
    }
    return best;
  }

  function getBoundingBox(poly) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      minX: minX,
      minY: minY,
      maxX: maxX,
      maxY: maxY,
      width: maxX - minX,
      height: maxY - minY,
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5
    };
  }

  function fitPolygonToBox(rawPoly, rawDots, box, rotationDeg) {
    const rad = ((rotationDeg || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    function rotatePt(p) {
      const pt = toPoint(p);
      return {
        x: pt.x * cos - pt.y * sin,
        y: pt.x * sin + pt.y * cos
      };
    }

    const rotated = [];
    for (let i = 0; i < rawPoly.length; i++) {
      rotated.push(rotatePt(rawPoly[i]));
    }

    const bb = getBoundingBox(rotated);
    const scaleX = box.width / Math.max(1e-6, bb.width);
    const scaleY = box.height / Math.max(1e-6, bb.height);
    const scale = Math.min(scaleX, scaleY);

    const targetCx = box.x + box.width * 0.5;
    const targetCy = box.y + box.height * 0.5;

    function mapPt(rp) {
      return {
        x: targetCx + (rp.x - bb.cx) * scale,
        y: targetCy + (rp.y - bb.cy) * scale
      };
    }

    const mappedPoly = ensurePositiveOrientation(rotated.map(mapPt));
    const mappedDots = [];
    if (rawDots && rawDots.length) {
      for (let i = 0; i < rawDots.length; i++) {
        mappedDots.push(mapPt(rotatePt(rawDots[i])));
      }
    }

    const triangles = triangulate(mappedPoly);
    const totalArea = polygonArea(mappedPoly);
    const centroid = polygonCentroid(mappedPoly);
    const finalBox = getBoundingBox(mappedPoly);

    return {
      poly: mappedPoly,
      triangles: triangles,
      dots: mappedDots,
      totalArea: totalArea,
      centroid: centroid,
      bounds: finalBox
    };
  }

  /**
   * Binary-search exact 50/50 cut line at a given angle (radians).
   * Useful for automated verification and guaranteeing solvability.
   */
  function findExactHalfCut(poly, tris, angleRad) {
    const ux = Math.cos(angleRad);
    const uy = Math.sin(angleRad);
    const nx = -uy;
    const ny = ux;
    let minD = Infinity;
    let maxD = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const d = poly[i].x * nx + poly[i].y * ny;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }

    const bb = getBoundingBox(poly);
    const span = Math.max(bb.width, bb.height) + 120;
    const centerT = bb.cx * ux + bb.cy * uy;

    let lo = minD;
    let hi = maxD;
    let bestLine = null;
    let bestRes = null;

    for (let iter = 0; iter < 36; iter++) {
      const mid = (lo + hi) * 0.5;
      const px = nx * mid + ux * centerT;
      const py = ny * mid + uy * centerT;
      const line = {
        x1: px - ux * span,
        y1: py - uy * span,
        x2: px + ux * span,
        y2: py + uy * span
      };
      const res = slicePolygon(poly, tris, line);
      bestLine = line;
      bestRes = res;
      if (res.pctA > 50) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return { line: bestLine, result: bestRes };
  }

  const exported = {
    signedArea: signedArea,
    polygonArea: polygonArea,
    polygonCentroid: polygonCentroid,
    cleanPolygon: cleanPolygon,
    ensurePositiveOrientation: ensurePositiveOrientation,
    triangulate: triangulate,
    clipConvexByHalfPlane: clipConvexByHalfPlane,
    signedDistToLine: signedDistToLine,
    slicePolygon: slicePolygon,
    checkRedDotsSeparated: checkRedDotsSeparated,
    pointInPolygon: pointInPolygon,
    minDistToBoundary: minDistToBoundary,
    getBoundingBox: getBoundingBox,
    fitPolygonToBox: fitPolygonToBox,
    findExactHalfCut: findExactHalfCut
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PerfectSlice = root.PerfectSlice || {};
    root.PerfectSlice.Geometry = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
