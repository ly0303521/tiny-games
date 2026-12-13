(function (root) {
  const W = 390;
  const H = 844;

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r || 0, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.2;
      ctx.stroke();
    }
  }

  function drawPolygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  function projectPoint(p, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth, horizonY) {
    p.camera.x = (p.world.x || 0) - cameraX;
    p.camera.y = (p.world.y || 0) - cameraY;
    p.camera.z = (p.world.z || 0) - cameraZ;
    const z = Math.max(1, p.camera.z);
    p.screen.scale = cameraDepth / z;
    p.screen.x = width * 0.5 + p.screen.scale * p.camera.x * width * 0.5;
    p.screen.y = horizonY - p.screen.scale * p.camera.y * height * 0.5;
    p.screen.w = p.screen.scale * roadWidth * width * 0.5;
  }

  function formatTime(sec) {
    const s = Math.max(0, sec || 0);
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    const whole = Math.floor(rem);
    const tenths = Math.floor((rem - whole) * 10);
    return (mins > 0 ? mins + ':' + String(whole).padStart(2, '0') : String(whole).padStart(2, '0')) + '.' + tenths;
  }

  function drawSkyAndParallax(ctx, session, horizonY) {
    const theme = session.track.theme;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(0.6, theme.skyMid);
    skyGrad.addColorStop(1, theme.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizonY + 14);

    // Subtle stars
    ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    for (let i = 0; i < 24; i++) {
      const sx = (((i * 97 + 31) - session.bgSkyOffset * 180) % W + W) % W;
      const sy = 26 + ((i * 53) % Math.max(40, Math.floor(horizonY * 0.55)));
      const sz = (i % 3 === 0) ? 2 : 1.2;
      ctx.fillRect(sx, sy, sz, sz);
    }

    // Sun / Moon
    const sunX = W * 0.5 - ((session.bgSkyOffset * 90) % 120);
    const sunY = horizonY - 56;
    const sunR = theme.sunStyle === 'moon' ? 28 : 54;
    const glowGrad = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.4);
    glowGrad.addColorStop(0, theme.sunGlow || 'rgba(255, 79, 139, 0.45)');
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    const discGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    discGrad.addColorStop(0, theme.sunColor);
    discGrad.addColorStop(1, theme.skyHorizon);
    ctx.fillStyle = discGrad;
    ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

    if (theme.sunStyle === 'synthwave') {
      ctx.fillStyle = theme.skyMid;
      for (let s = 0; s < 5; s++) {
        const sy = sunY + 4 + s * 10;
        const sh = 2 + s * 1.1;
        ctx.fillRect(sunX - sunR, sy, sunR * 2, sh);
      }
    }
    ctx.restore();

    // Far mountains parallax
    const mShift = (((session.bgHillOffset * 260) % W) + W) % W;
    ctx.fillStyle = theme.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 8);
    for (let x = -40; x <= W + 60; x += 26) {
      const worldX = x + mShift;
      const mh = 28 + Math.sin(worldX * 0.017) * 20 + Math.cos(worldX * 0.039) * 14;
      ctx.lineTo(x, horizonY - mh);
    }
    ctx.lineTo(W, horizonY + 8);
    ctx.closePath();
    ctx.fill();

    // City skyline parallax
    const cShift = (((session.bgCityOffset * 380) % W) + W) % W;
    const bWidths = [24, 18, 32, 22, 28, 16, 36, 20, 26, 30, 19, 25, 34, 21];
    const bHeights = [46, 78, 56, 98, 62, 40, 110, 52, 84, 68, 44, 92, 60, 74];
    for (let pass = -1; pass <= 1; pass++) {
      let cx = pass * W - cShift;
      for (let i = 0; i < bWidths.length; i++) {
        const bw = bWidths[i];
        const bh = bHeights[i] * 0.72;
        if (cx + bw >= -10 && cx <= W + 10) {
          ctx.fillStyle = theme.cityColor;
          ctx.fillRect(cx, horizonY - bh, bw - 2, bh + 10);
          // Lit windows
          ctx.fillStyle = theme.cityWindow;
          ctx.globalAlpha = 0.45;
          for (let wy = horizonY - bh + 6; wy < horizonY - 6; wy += 9) {
            if (((i * 7 + Math.floor(wy)) % 3) !== 0) {
              ctx.fillRect(cx + 4, wy, bw - 10, 2.5);
            }
          }
          ctx.globalAlpha = 1;
        }
        cx += bw + 4;
      }
    }

    // Horizon neon mist strip
    const mist = ctx.createLinearGradient(0, horizonY - 18, 0, horizonY + 14);
    mist.addColorStop(0, 'rgba(0,0,0,0)');
    mist.addColorStop(0.6, theme.sunGlow || 'rgba(56, 189, 248, 0.28)');
    mist.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, horizonY - 18, W, 32);
  }

  function drawRoadsideProp(ctx, prop, x, y, roadW, scale, clipY) {
    const unit = Math.max(1, roadW * 0.14);
    if (unit < 1.2) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, clipY);
    ctx.clip();

    if (prop.type === 'palm') {
      const s = unit * (prop.scale || 1);
      const trunkH = s * 5.2;
      const trunkW = Math.max(1.5, s * 0.36);
      ctx.strokeStyle = '#1E1133';
      ctx.lineWidth = trunkW;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (prop.offset > 0 ? -s * 0.5 : s * 0.5), y - trunkH * 0.5, x, y - trunkH);
      ctx.stroke();

      // Palm fronds
      const topX = x;
      const topY = y - trunkH;
      ctx.strokeStyle = '#0F766E';
      ctx.lineWidth = Math.max(1.2, s * 0.24);
      const angles = [-2.5, -2.0, -1.3, -0.5, 0.2, -0.9];
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const fx = topX + Math.cos(a) * s * 2.5;
        const fy = topY + Math.sin(a) * s * 1.4 + s * 0.7;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(topX + Math.cos(a) * s * 1.3, topY + Math.sin(a) * s * 1.5, fx, fy);
        ctx.stroke();
      }
      // Neon rim highlight
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(topX, topY, Math.max(1, s * 0.22), 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.type === 'pine') {
      const s = unit * (prop.scale || 1);
      ctx.fillStyle = '#2B1810';
      ctx.fillRect(x - s * 0.22, y - s * 1.2, s * 0.44, s * 1.2);
      const tiers = 3;
      for (let t = 0; t < tiers; t++) {
        const ty = y - s * (1.0 + t * 1.35);
        const tw = s * (1.9 - t * 0.42);
        const th = s * 1.9;
        ctx.fillStyle = t % 2 === 0 ? '#14532D' : '#166534';
        ctx.beginPath();
        ctx.moveTo(x, ty - th);
        ctx.lineTo(x - tw, ty);
        ctx.lineTo(x + tw, ty);
        ctx.closePath();
        ctx.fill();
      }
    } else if (prop.type === 'lamp') {
      const h = unit * 5.0;
      const poleW = Math.max(1.4, unit * 0.22);
      const inward = prop.offset > 0 ? -1 : 1;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = poleW;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - h);
      ctx.lineTo(x + inward * unit * 1.4, y - h + unit * 0.2);
      ctx.stroke();

      const lx = x + inward * unit * 1.4;
      const ly = y - h + unit * 0.25;
      ctx.fillStyle = prop.accent || '#38BDF8';
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.5, unit * 0.32), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(3, unit * 0.9), 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.type === 'chevron') {
      const bw = Math.max(4, unit * 1.35);
      const bh = Math.max(4, unit * 1.5);
      const by = y - bh - unit * 0.4;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x - bw * 0.14, y - unit * 0.7, bw * 0.28, unit * 0.7);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x - bw * 0.5, by, bw, bh);
      ctx.strokeStyle = prop.accent || '#FACC15';
      ctx.lineWidth = Math.max(1.4, unit * 0.26);
      ctx.beginPath();
      const d = prop.dir || 1;
      ctx.moveTo(x - d * bw * 0.18, by + bh * 0.22);
      ctx.lineTo(x + d * bw * 0.24, by + bh * 0.5);
      ctx.lineTo(x - d * bw * 0.18, by + bh * 0.78);
      ctx.stroke();
    } else if (prop.type === 'billboard' || prop.type === 'torii_sign') {
      const bw = unit * 3.8;
      const bh = unit * 2.0;
      const poleH = unit * 2.1;
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - bw * 0.34, y - poleH, Math.max(1.5, unit * 0.25), poleH);
      ctx.fillRect(x + bw * 0.28, y - poleH, Math.max(1.5, unit * 0.25), poleH);

      const bx = x - bw * 0.5;
      const by = y - poleH - bh;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = prop.accent || '#22D3EE';
      ctx.lineWidth = Math.max(1.2, unit * 0.18);
      ctx.strokeRect(bx, by, bw, bh);
      if (bh > 11 && prop.label) {
        ctx.fillStyle = prop.accent || '#22D3EE';
        ctx.font = '900 ' + Math.max(7, Math.floor(bh * 0.46)) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(prop.label, x, by + bh * 0.52);
      }
    } else if (prop.type === 'tower') {
      const tw = unit * 3.4;
      const th = unit * 8.2 * (prop.height || 1.3);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x - tw * 0.5, y - th, tw, th);
      ctx.strokeStyle = prop.accent || '#22D3EE';
      ctx.lineWidth = Math.max(1, unit * 0.14);
      ctx.strokeRect(x - tw * 0.5, y - th, tw, th);
      if (tw > 12) {
        ctx.fillStyle = prop.accent || '#22D3EE';
        ctx.globalAlpha = 0.42;
        const rows = Math.min(8, Math.floor(th / (unit * 1.1)));
        for (let r = 0; r < rows; r++) {
          ctx.fillRect(x - tw * 0.35, y - th + unit * 0.6 + r * unit * 1.0, tw * 0.7, Math.max(1.5, unit * 0.28));
        }
        ctx.globalAlpha = 1;
      }
    } else if (prop.type === 'crane') {
      const h = unit * 8.5;
      const dir = prop.offset > 0 ? -1 : 1;
      ctx.strokeStyle = prop.accent || '#F43F5E';
      ctx.lineWidth = Math.max(1.5, unit * 0.3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - h);
      ctx.lineTo(x + dir * unit * 5.2, y - h * 0.92);
      ctx.stroke();
    } else if (prop.type === 'rock') {
      const s = unit * (prop.scale || 1);
      ctx.fillStyle = '#7C2D12';
      ctx.beginPath();
      ctx.moveTo(x - s * 2.2, y);
      ctx.lineTo(x - s * 1.4, y - s * 3.1);
      ctx.lineTo(x + s * 0.7, y - s * 3.6);
      ctx.lineTo(x + s * 2.4, y);
      ctx.closePath();
      ctx.fill();
    } else if (prop.type === 'cactus') {
      const s = unit * (prop.scale || 1);
      ctx.strokeStyle = '#15803D';
      ctx.lineWidth = Math.max(2, s * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - s * 3.4);
      ctx.moveTo(x, y - s * 1.8);
      ctx.lineTo(x - s * 0.9, y - s * 1.8);
      ctx.lineTo(x - s * 0.9, y - s * 2.7);
      ctx.moveTo(x, y - s * 2.2);
      ctx.lineTo(x + s * 0.85, y - s * 2.2);
      ctx.lineTo(x + s * 0.85, y - s * 3.0);
      ctx.stroke();
    } else if (prop.type === 'arch' || prop.type === 'neon_gantry') {
      const spanW = roadW * 2.24;
      const archH = unit * 5.6;
      const postW = Math.max(2, unit * 0.48);
      const leftX = x - spanW * 0.5;
      const rightX = x + spanW * 0.5;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(leftX - postW * 0.5, y - archH, postW, archH);
      ctx.fillRect(rightX - postW * 0.5, y - archH, postW, archH);

      const barH = Math.max(4, unit * 1.35);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(leftX - postW * 0.5, y - archH, spanW + postW, barH);
      ctx.strokeStyle = prop.accent || '#22D3EE';
      ctx.lineWidth = Math.max(1.5, unit * 0.22);
      ctx.strokeRect(leftX - postW * 0.5, y - archH, spanW + postW, barH);
      if (barH > 9 && prop.label) {
        ctx.fillStyle = prop.accent || '#FACC15';
        ctx.font = '900 ' + Math.max(8, Math.floor(barH * 0.58)) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(prop.label, x, y - archH + barH * 0.52);
      }
    } else if (prop.type === 'tunnel_ring') {
      const spanW = roadW * 2.25;
      const archH = unit * 5.5;
      ctx.strokeStyle = prop.accent || '#22D3EE';
      ctx.lineWidth = Math.max(1.5, unit * 0.26);
      ctx.beginPath();
      ctx.moveTo(x - spanW * 0.5, y);
      ctx.lineTo(x - spanW * 0.5, y - archH * 0.72);
      ctx.quadraticCurveTo(x, y - archH * 1.15, x + spanW * 0.5, y - archH * 0.72);
      ctx.lineTo(x + spanW * 0.5, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawWorldVehicle(ctx, v, x, y, roadW, clipY, sirenPhase) {
    const carW = roadW * (v.width || 0.36);
    if (carW < 5) return;
    const isTruck = v.kind === 'truck';
    const isVan = v.kind === 'van';
    const carH = carW * (isTruck ? 0.92 : isVan ? 0.76 : 0.58);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, clipY);
    ctx.clip();

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x, y - carH * 0.05, carW * 0.56, Math.max(2, carH * 0.14), 0, 0, Math.PI * 2);
    ctx.fill();

    // Police volumetric siren glow
    if (v.isPolice) {
      const redOn = Math.sin(sirenPhase + (v.sirenOffset || 0)) > 0;
      ctx.fillStyle = redOn ? 'rgba(244, 63, 94, 0.34)' : 'rgba(56, 189, 248, 0.34)';
      ctx.beginPath();
      ctx.arc(x + (redOn ? -carW * 0.18 : carW * 0.18), y - carH * 0.92, carW * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tires
    ctx.fillStyle = '#090D16';
    const tireW = carW * 0.18;
    const tireH = carH * 0.28;
    ctx.fillRect(x - carW * 0.48, y - tireH, tireW, tireH);
    ctx.fillRect(x + carW * 0.3, y - tireH, tireW, tireH);

    // Lower Body
    const bodyPrimary = v.isPolice ? '#0F172A' : (v.palette ? v.palette.primary : v.color || '#94A3B8');
    const bodyTop = v.isPolice ? '#F8FAFC' : (v.palette ? v.palette.dark : '#334155');
    fillRoundRect(ctx, x - carW * 0.5, y - carH * 0.68, carW, carH * 0.52, Math.max(2, carW * 0.08), bodyPrimary);

    // Upper Cabin
    const cabW = carW * (isTruck ? 0.94 : 0.72);
    const cabH = carH * (isTruck ? 0.58 : 0.38);
    fillRoundRect(ctx, x - cabW * 0.5, y - carH * 0.62 - cabH * 0.85, cabW, cabH, Math.max(2, carW * 0.08), bodyTop);

    // Rear Windshield
    if (!isTruck) {
      fillRoundRect(ctx, x - cabW * 0.4, y - carH * 0.62 - cabH * 0.68, cabW * 0.8, cabH * 0.55, Math.max(1.5, carW * 0.05), '#0B1324');
    }

    // Police lightbar
    if (v.isPolice) {
      const redOn = Math.sin(sirenPhase + (v.sirenOffset || 0)) > 0;
      const barY = y - carH * 0.62 - cabH * 0.96;
      ctx.fillStyle = redOn ? '#FF1744' : '#7F1D1D';
      ctx.fillRect(x - cabW * 0.32, barY, cabW * 0.3, Math.max(2.5, carH * 0.12));
      ctx.fillStyle = redOn ? '#1E3A8A' : '#00E5FF';
      ctx.fillRect(x + cabW * 0.02, barY, cabW * 0.3, Math.max(2.5, carH * 0.12));
      if (carW > 28) {
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 ' + Math.max(7, Math.floor(carW * 0.14)) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('POLICE', x, y - carH * 0.35);
      }
    }

    // Tail lights
    ctx.fillStyle = v.isRival ? '#FF2E63' : '#EF4444';
    const tlW = carW * 0.22;
    const tlH = Math.max(2, carH * 0.13);
    ctx.fillRect(x - carW * 0.44, y - carH * 0.48, tlW, tlH);
    ctx.fillRect(x + carW * 0.22, y - carH * 0.48, tlW, tlH);

    // Rival spoiler & name tag
    if (v.isRival) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x - carW * 0.48, y - carH * 0.72, carW * 0.96, Math.max(2, carH * 0.09));
      if (v.nitroTimer > 0) {
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        ctx.arc(x - carW * 0.22, y - carH * 0.18, carW * 0.12, 0, Math.PI * 2);
        ctx.arc(x + carW * 0.22, y - carH * 0.18, carW * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      if (carW > 20 && v.name) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        const pillW = Math.max(36, carW * 0.78);
        fillRoundRect(ctx, x - pillW * 0.5, y - carH - 18, pillW, 14, 5, 'rgba(15, 23, 42, 0.8)', v.palette.primary, 1);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(v.name, x, y - carH - 11);
      }
    }

    ctx.restore();
  }

  function drawSupercarModel(ctx, cx, cy, scale, opts) {
    const car = opts.car;
    const paint = opts.paint;
    const neon = opts.neon;
    const tilt = opts.tilt || 0;
    const driftAngle = opts.driftAngle || 0;
    const nitro = !!opts.nitro;
    const driftBoost = !!opts.driftBoost;
    const braking = !!opts.braking;
    const speedBounce = opts.speedBounce || 0;
    const time = opts.time || 0;

    ctx.save();
    ctx.translate(cx, cy + speedBounce);
    ctx.scale(scale, scale);
    ctx.rotate(tilt * 0.08 + driftAngle * 0.14);

    const yawShift = driftAngle * 14 + tilt * 6;

    // Neon Underglow puddle on asphalt
    const ugGrad = ctx.createRadialGradient(0, 18, 8, 0, 18, 78);
    ugGrad.addColorStop(0, neon.color);
    ugGrad.addColorStop(0.5, neon.color + '55');
    ugGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ugGrad;
    ctx.beginPath();
    ctx.ellipse(0, 20, 76, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ground contact shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
    ctx.beginPath();
    ctx.ellipse(0, 19, 60, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wide Rear Racing Slicks
    ctx.fillStyle = '#090D16';
    fillRoundRect(ctx, -56, 0, 20, 24, 5, '#090D16', '#1E293B', 1);
    fillRoundRect(ctx, 36, 0, 20, 24, 5, '#090D16', '#1E293B', 1);

    // Tire tread highlight
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-52, 4, 4, 16);
    ctx.fillRect(48, 4, 4, 16);

    // Rear Diffuser
    fillRoundRect(ctx, -40, 2, 80, 16, 4, '#0F172A', '#334155', 1);
    ctx.fillStyle = '#1E293B';
    for (let f = -22; f <= 22; f += 11) {
      ctx.fillRect(f - 1.5, 5, 3, 12);
    }

    // Dual/Quad Exhaust Pipes
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(-25, 11, 5.2, 0, Math.PI * 2);
    ctx.arc(25, 11, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(-25, 11, 3.3, 0, Math.PI * 2);
    ctx.arc(25, 11, 3.3, 0, Math.PI * 2);
    ctx.fill();

    // Nitro / Afterburner Flame Cones!
    if (nitro || driftBoost) {
      const flick = 0.8 + Math.sin(time * 55) * 0.25;
      const flameLen = (nitro ? 42 : 24) * flick;
      const outerColor = nitro ? '#22D3EE' : '#F59E0B';
      const innerColor = nitro ? '#F8FAFC' : '#FEF08A';
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * 25;
        ctx.fillStyle = outerColor;
        ctx.beginPath();
        ctx.moveTo(ex - 7, 11);
        ctx.lineTo(ex + 7, 11);
        ctx.lineTo(ex + driftAngle * 8, 12 + flameLen);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = innerColor;
        ctx.beginPath();
        ctx.moveTo(ex - 3.5, 11);
        ctx.lineTo(ex + 3.5, 11);
        ctx.lineTo(ex + driftAngle * 5, 12 + flameLen * 0.62);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Main Lower Widebody Chassis
    const bodyGrad = ctx.createLinearGradient(0, -32, 0, 12);
    bodyGrad.addColorStop(0, paint.accent || paint.primary);
    bodyGrad.addColorStop(0.28, paint.primary);
    bodyGrad.addColorStop(1, paint.dark);

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-58, 6);
    ctx.lineTo(-55, -14);
    ctx.quadraticCurveTo(-48, -28, -36 + yawShift * 0.3, -30);
    ctx.lineTo(36 + yawShift * 0.3, -30);
    ctx.quadraticCurveTo(48, -28, 55, -14);
    ctx.lineTo(58, 6);
    ctx.quadraticCurveTo(46, 10, 38, 8);
    ctx.lineTo(-38, 8);
    ctx.quadraticCurveTo(-46, 10, -58, 6);
    ctx.closePath();
    ctx.fill();

    // Side fender sculpt shadow lines
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-52, -12);
    ctx.lineTo(52, -12);
    ctx.stroke();

    // Iconic Most Wanted Racing Stripes (if silver_mw or hyper)
    if (paint.stripe) {
      ctx.fillStyle = paint.stripe;
      ctx.fillRect(-13 + yawShift * 0.2, -30, 9, 36);
      ctx.fillRect(4 + yawShift * 0.2, -30, 9, 36);
    }

    // Greenhouse Cabin & Roof (shifted slightly by yawShift for pseudo-3D turn perspective!)
    const cabShift = yawShift * 0.45;
    const roofGrad = ctx.createLinearGradient(0, -52, 0, -24);
    roofGrad.addColorStop(0, paint.primary);
    roofGrad.addColorStop(1, paint.dark);
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(-36 + cabShift * 0.5, -24);
    ctx.lineTo(-26 + cabShift, -46);
    ctx.quadraticCurveTo(cabShift, -50, 26 + cabShift, -46);
    ctx.lineTo(36 + cabShift * 0.5, -24);
    ctx.closePath();
    ctx.fill();

    // Rear Glass Window with sky reflection
    const glassGrad = ctx.createLinearGradient(0, -44, 0, -25);
    glassGrad.addColorStop(0, '#1E293B');
    glassGrad.addColorStop(0.5, '#0F172A');
    glassGrad.addColorStop(1, '#020617');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(-29 + cabShift * 0.6, -26);
    ctx.lineTo(-22 + cabShift * 0.95, -42);
    ctx.lineTo(22 + cabShift * 0.95, -42);
    ctx.lineTo(29 + cabShift * 0.6, -26);
    ctx.closePath();
    ctx.fill();

    // Specular highlight across glass
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-16 + cabShift * 0.9, -40);
    ctx.lineTo(-6 + cabShift * 0.7, -28);
    ctx.stroke();

    // License Plate ("NFS-88" / Car tier badge)
    fillRoundRect(ctx, -14, -5, 28, 10, 2, '#0B1120', '#64748B', 0.8);
    ctx.fillStyle = '#38BDF8';
    ctx.font = '800 6.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEON', 0, 0.5);

    // Signature LED Tail Lights!
    const tlGlow = braking ? '#FF003C' : '#FF2E63';
    const tlCore = braking ? '#FFFFFF' : '#FDA4AF';
    const tlStyle = car.taillight || 'twin';

    // Soft glow halo behind tail lights
    ctx.fillStyle = braking ? 'rgba(255, 0, 60, 0.45)' : 'rgba(255, 46, 99, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-36, -8, 18, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(36, -8, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (tlStyle === 'bar' || tlStyle === 'hyper_bar') {
      fillRoundRect(ctx, -48, -12, 96, 6.5, 3, tlGlow);
      fillRoundRect(ctx, -44, -10.5, 88, 2.5, 1.5, tlCore);
    } else if (tlStyle === 'quad') {
      const xs = [-44, -31, 31, 44];
      for (let i = 0; i < xs.length; i++) {
        ctx.fillStyle = tlGlow;
        ctx.beginPath();
        ctx.arc(xs[i], -9, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = tlCore;
        ctx.beginPath();
        ctx.arc(xs[i], -9, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      fillRoundRect(ctx, -49, -13, 24, 8, 3, tlGlow);
      fillRoundRect(ctx, 25, -13, 24, 8, 3, tlGlow);
      fillRoundRect(ctx, -46, -11, 18, 3, 1.5, tlCore);
      fillRoundRect(ctx, 28, -11, 18, 3, 1.5, tlCore);
    }

    // Rear Spoiler / GT Wing
    const sp = car.spoiler || 'low';
    if (sp === 'high_wing' || sp === 'gt' || sp === 'active') {
      const wingY = sp === 'high_wing' ? -38 : -34;
      const wingW = sp === 'high_wing' ? 112 : 104;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-30 + cabShift * 0.25, wingY + 4, 4, 15);
      ctx.fillRect(26 + cabShift * 0.25, wingY + 4, 4, 15);
      fillRoundRect(ctx, -wingW * 0.5 + cabShift * 0.25, wingY, wingW, 6.5, 3, '#0F172A', paint.primary, 1.2);
      // Endplates
      ctx.fillStyle = paint.primary;
      ctx.fillRect(-wingW * 0.5 - 2 + cabShift * 0.25, wingY - 2, 4, 11);
      ctx.fillRect(wingW * 0.5 - 2 + cabShift * 0.25, wingY - 2, 4, 11);
    } else {
      fillRoundRect(ctx, -46 + cabShift * 0.2, -26, 92, 5, 2.5, paint.dark, paint.accent, 0.8);
    }

    ctx.restore();
  }

  function drawRoadAndWorld(ctx, session, config, trackApi) {
    const track = session.track;
    const segments = track.segments;
    const segCount = segments.length;
    const segLen = track.segmentLength;
    const baseSegment = trackApi.findSegment(track, session.position);
    const basePercent = (session.position % segLen) / segLen;
    const playerSegment = trackApi.findSegment(track, session.position + config.PLAYER_Z);
    const playerPercent = ((session.position + config.PLAYER_Z) % segLen) / segLen;
    const playerY =
      playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

    const cameraDepth = 1 / Math.tan(((session.fovDynamic / 2) * Math.PI) / 180);
    const horizonY = 308 - Math.max(-35, Math.min(35, (playerSegment.p2.world.y - playerSegment.p1.world.y) * 0.08));

    const shakeX = session.shake > 0.2 ? (Math.sin(session.time * 95) * session.shake * 0.6) : 0;
    const shakeY = session.shake > 0.2 ? (Math.cos(session.time * 82) * session.shake * 0.5) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawSkyAndParallax(ctx, session, horizonY);

    // Fill lower horizon ground base
    ctx.fillStyle = track.theme.groundDark;
    ctx.fillRect(0, horizonY, W, H - horizonY + 20);

    // Pass 1: Project segments front-to-back & compute clipping horizon
    const drawDist = Math.min(config.DRAW_DISTANCE, segCount - 2);
    let maxy = H;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);

    const visibleSegs = [];
    for (let n = 0; n < drawDist; n++) {
      const seg = segments[(baseSegment.index + n) % segCount];
      const looped = seg.index < baseSegment.index;
      const camZ = session.position - (looped ? track.totalLength : 0);
      const camX = session.playerX * config.ROAD_WIDTH;
      const camY = playerY + config.CAMERA_HEIGHT;

      projectPoint(seg.p1, camX - x, camY, camZ, cameraDepth, W, H, config.ROAD_WIDTH, horizonY);
      projectPoint(seg.p2, camX - x - dx, camY, camZ, cameraDepth, W, H, config.ROAD_WIDTH, horizonY);

      x += dx;
      dx += seg.curve;
      seg.clip = maxy;

      if (
        seg.p1.camera.z <= cameraDepth ||
        seg.p2.screen.y >= seg.p1.screen.y ||
        seg.p2.screen.y >= maxy
      ) {
        continue;
      }

      visibleSegs.push(seg);
      maxy = seg.p2.screen.y;
    }

    // Bucket dynamic entities (traffic, rivals, police) into segment index map for proper Z-ordering & hill clipping!
    const segEntities = {};
    function bucketVehicle(v, isRival, isPolice) {
      const idx = Math.floor(v.z / segLen) % segCount;
      if (!segEntities[idx]) segEntities[idx] = [];
      segEntities[idx].push({
        entity: v,
        isRival: isRival,
        isPolice: isPolice,
        pct: (v.z % segLen) / segLen
      });
    }
    for (let i = 0; i < session.traffic.length; i++) bucketVehicle(session.traffic[i], false, false);
    for (let i = 0; i < session.rivals.length; i++) bucketVehicle(session.rivals[i], true, false);
    for (let i = 0; i < session.police.length; i++) bucketVehicle(session.police[i], false, true);

    // Pass 2: Draw road, curbs, tunnels, props & vehicles back-to-front!
    const wetRoad = !!track.theme.wetRoad;
    for (let n = visibleSegs.length - 1; n >= 0; n--) {
      const seg = visibleSegs[n];
      const p1 = seg.p1.screen;
      const p2 = seg.p2.screen;
      const r1 = p1.w * 0.14;
      const r2 = p2.w * 0.14;

      // Ground band
      ctx.fillStyle = seg.tunnel ? '#050814' : seg.color.ground;
      ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);

      // Tunnel walls/ceiling band
      if (seg.tunnel) {
        const wallH1 = p1.w * 0.85;
        const wallH2 = p2.w * 0.85;
        drawPolygon(ctx, p1.x - p1.w * 1.15, p1.y, p1.x - p1.w * 1.15, p1.y - wallH1, p2.x - p2.w * 1.15, p2.y - wallH2, p2.x - p2.w * 1.15, p2.y, '#0B1120');
        drawPolygon(ctx, p1.x + p1.w * 1.15, p1.y, p1.x + p1.w * 1.15, p1.y - wallH1, p2.x + p2.w * 1.15, p2.y - wallH2, p2.x + p2.w * 1.15, p2.y, '#0B1120');
        drawPolygon(ctx, p1.x - p1.w * 1.15, p1.y - wallH1, p1.x + p1.w * 1.15, p1.y - wallH1, p2.x + p2.w * 1.15, p2.y - wallH2, p2.x - p2.w * 1.15, p2.y - wallH2, '#060B17');
      }

      // Rumble strips (curbs)
      drawPolygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, seg.color.rumble);
      drawPolygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, seg.color.rumble);

      // Main Asphalt Road
      let roadColor = seg.color.road;
      if (seg.finish) roadColor = seg.index % 2 === 0 ? '#F8FAFC' : '#0F172A';
      else if (seg.checkpoint) roadColor = '#FACC15';
      drawPolygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, roadColor);

      // Wet-road neon sheen reflection
      if (wetRoad && !seg.finish && !seg.checkpoint) {
        drawPolygon(
          ctx,
          p1.x - p1.w * 0.45,
          p1.y,
          p1.x + p1.w * 0.45,
          p1.y,
          p2.x + p2.w * 0.45,
          p2.y,
          p2.x - p2.w * 0.45,
          p2.y,
          'rgba(45, 212, 191, 0.08)'
        );
      }

      // 3-lane dashed dividers
      if (seg.color.lane && !seg.finish && !seg.checkpoint) {
        const lw1 = Math.max(1, p1.w * 0.025);
        const lw2 = Math.max(0.8, p2.w * 0.025);
        for (let lane = -1; lane <= 1; lane += 2) {
          const lx1 = p1.x + lane * p1.w * 0.34;
          const lx2 = p2.x + lane * p2.w * 0.34;
          drawPolygon(ctx, lx1 - lw1, p1.y, lx1 + lw1, p1.y, lx2 + lw2, p2.y, lx2 - lw2, p2.y, seg.color.lane);
        }
      }

      // Roadside Props on this segment
      for (let p = 0; p < seg.props.length; p++) {
        const prop = seg.props[p];
        const px = p1.x + prop.offset * p1.w;
        drawRoadsideProp(ctx, prop, px, p1.y, p1.w, p1.scale, seg.clip);
      }

      // Vehicles on this segment
      const ents = segEntities[seg.index];
      if (ents) {
        for (let e = 0; e < ents.length; e++) {
          const item = ents[e];
          const v = item.entity;
          const t = item.pct;
          const vxCenter = p1.x + (p2.x - p1.x) * t;
          const vy = p1.y + (p2.y - p1.y) * t;
          const vw = p1.w + (p2.w - p1.w) * t;
          const vx = vxCenter + v.x * vw;
          drawWorldVehicle(
            ctx,
            {
              kind: v.kind,
              width: v.width || 0.36,
              color: v.color,
              palette: v.palette,
              name: v.name,
              nitroTimer: v.nitroTimer,
              isRival: item.isRival,
              isPolice: item.isPolice,
              sirenOffset: v.sirenOffset
            },
            vx,
            vy,
            vw,
            seg.clip,
            session.sirenPhase
          );
        }
      }
    }

    // Slipstream wind ribbons when drafting behind a rival
    if (session.slipstreamAmount > 0.05 && session.mode !== 'demo') {
      ctx.strokeStyle = 'rgba(224, 242, 254, ' + (session.slipstreamAmount * 0.45).toFixed(2) + ')';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const phase = ((session.time * 4.5 + i * 0.37) % 1);
        const side = i % 2 === 0 ? -1 : 1;
        const sx = W * 0.5 + side * (28 + phase * 65);
        const sy = 520 + phase * 180;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + side * 12, sy + 42);
        ctx.stroke();
      }
    }

    // Particles behind/around player car (smoke, sparks, nitro embers)
    for (let i = 0; i < session.particles.length; i++) {
      const pt = session.particles[i];
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'smoke' ? (1.8 - alpha * 0.8) : alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Hero Player Supercar!
    const invulnBlink = session.invulnTimer > 0 && Math.floor(session.invulnTimer * 18) % 2 === 0;
    if (!invulnBlink) {
      const playerDrawX = W * 0.5 + session.steerSmooth * 18;
      const playerDrawY = session.mode === 'demo' ? 688 : 636;
      const bounce = session.kmh > 30 ? Math.sin(session.time * 28) * Math.min(2.2, session.kmh / 180) : 0;
      drawSupercarModel(ctx, playerDrawX, playerDrawY, session.mode === 'demo' ? 1.18 : 1.08, {
        car: session.car,
        paint: session.paint,
        neon: session.neon,
        tilt: session.visualTilt,
        driftAngle: session.driftAngle,
        nitro: session.nitroActive,
        driftBoost: session.driftBoostTimer > 0,
        braking: session.drifting,
        speedBounce: bounce,
        time: session.time
      });
    }

    // Rain streaks
    if (session.rainDrops.length > 0) {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < session.rainDrops.length; i++) {
        const rd = session.rainDrops[i];
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - 3, rd.y + rd.len);
      }
      ctx.stroke();
    }

    // Radial Speed Lines at High Speed / Nitro
    if (session.mode !== 'demo' && (session.nitroActive || session.kmh > 265)) {
      const intensity = session.nitroActive ? 0.58 : Math.min(0.32, (session.kmh - 265) / 140);
      ctx.strokeStyle = session.nitroActive ? 'rgba(56, 189, 248, ' + intensity.toFixed(2) + ')' : 'rgba(248, 250, 252, ' + intensity.toFixed(2) + ')';
      ctx.lineWidth = session.nitroActive ? 2.2 : 1.3;
      const lineCount = session.nitroActive ? 18 : 10;
      for (let i = 0; i < lineCount; i++) {
        const angle = (i / lineCount) * Math.PI * 2 + session.time * 2.4;
        const r1 = 155 + ((i * 29 + session.time * 420) % 70);
        const r2 = r1 + (session.nitroActive ? 95 : 55);
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + Math.cos(angle) * r1, H * 0.45 + Math.sin(angle) * r1);
        ctx.lineTo(W * 0.5 + Math.cos(angle) * r2, H * 0.45 + Math.sin(angle) * r2);
        ctx.stroke();
      }
    }

    // Police siren edge warning glow
    if (session.policeWarning && session.mode !== 'demo') {
      const red = Math.sin(session.sirenPhase) > 0;
      const edgeGrad = ctx.createLinearGradient(0, 0, W, 0);
      edgeGrad.addColorStop(0, red ? 'rgba(244, 63, 94, 0.28)' : 'rgba(56, 189, 248, 0.28)');
      edgeGrad.addColorStop(0.25, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(0.75, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(1, red ? 'rgba(56, 189, 248, 0.28)' : 'rgba(244, 63, 94, 0.28)');
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, W, H);
    }

    // Hit / Checkpoint full-screen flashes
    if (session.hitFlash > 0.02) {
      ctx.fillStyle = 'rgba(244, 63, 94, ' + (session.hitFlash * 0.35).toFixed(2) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (session.checkpointFlash > 0.02) {
      ctx.fillStyle = 'rgba(250, 204, 21, ' + (session.checkpointFlash * 0.22).toFixed(2) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  function drawHud(ctx, appState, hitAreas, safeTop) {
    const s = appState.session;
    const topY = Math.max(16, safeTop);

    // Top-Left Info Panel (Rank / Heat / Score)
    fillRoundRect(ctx, 14, topY, 128, 52, 14, 'rgba(7, 11, 24, 0.78)', 'rgba(56, 189, 248, 0.42)', 1.2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (s.mode === 'race') {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 10px sans-serif';
      ctx.fillText('名次 POSITION', 24, topY + 15);
      ctx.fillStyle = s.rank === 1 ? '#FACC15' : '#38BDF8';
      ctx.font = '900 22px sans-serif';
      ctx.fillText('#' + s.rank, 24, topY + 37);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('/ ' + s.totalRacers, 56, topY + 38);
      // Lap badge inside right edge
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '800 11px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('L' + Math.min(s.lap, s.totalLaps) + '/' + s.totalLaps, 134, topY + 38);
    } else if (s.mode === 'pursuit') {
      ctx.fillStyle = '#FB7185';
      ctx.font = '800 10px sans-serif';
      ctx.fillText('通缉 HEAT Lv.' + Math.max(1, s.heatLevel), 24, topY + 15);
      ctx.fillStyle = '#FACC15';
      ctx.font = '900 18px sans-serif';
      ctx.fillText('¥' + Math.floor(s.bounty), 24, topY + 37);
    } else {
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 10px sans-serif';
      ctx.fillText('今日积分 SCORE', 24, topY + 15);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '900 19px sans-serif';
      ctx.fillText(String(Math.floor(s.score)), 24, topY + 37);
    }

    // Top-Center Progress or Countdown Timer
    fillRoundRect(ctx, 150, topY, 126, 52, 14, 'rgba(7, 11, 24, 0.78)', 'rgba(148, 163, 184, 0.28)', 1.2);
    ctx.textAlign = 'center';
    if (s.mode === 'race') {
      const totalRaceDist = s.track.totalLength * s.totalLaps;
      const pct = Math.min(1, Math.max(0, s.totalDist / Math.max(1, totalRaceDist)));
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 10px sans-serif';
      ctx.fillText('赛程 ' + Math.round(pct * 100) + '%  ·  ' + formatTime(s.time), 213, topY + 16);
      fillRoundRect(ctx, 162, topY + 29, 102, 9, 4.5, 'rgba(30, 41, 59, 0.9)');
      if (pct > 0.01) {
        fillRoundRect(ctx, 162, topY + 29, Math.max(8, 102 * pct), 9, 4.5, '#22D3EE');
      }
    } else {
      const urgent = s.timeLeft <= 8;
      ctx.fillStyle = urgent ? '#F43F5E' : '#94A3B8';
      ctx.font = '800 10px sans-serif';
      ctx.fillText(s.mode === 'pursuit' ? '突破倒计时' : '剩余时间', 213, topY + 15);
      ctx.fillStyle = urgent ? '#FF2E63' : '#F8FAFC';
      ctx.font = '900 22px sans-serif';
      ctx.fillText(formatTime(s.timeLeft), 213, topY + 37);
    }

    // Top-Right Audio + Pause
    const soundBtn = { id: 'hud_sound', x: 286, y: topY, w: 42, h: 42 };
    const pauseBtn = { id: 'hud_pause', x: 334, y: topY, w: 42, h: 42 };
    hitAreas.push(soundBtn, pauseBtn);

    fillRoundRect(ctx, soundBtn.x, soundBtn.y, soundBtn.w, soundBtn.h, 12, 'rgba(7, 11, 24, 0.78)', 'rgba(148, 163, 184, 0.35)', 1.2);
    ctx.fillStyle = appState.soundEnabled ? '#38BDF8' : '#64748B';
    ctx.font = '800 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(appState.soundEnabled ? '🔊' : '🔇', soundBtn.x + 21, soundBtn.y + 22);

    fillRoundRect(ctx, pauseBtn.x, pauseBtn.y, pauseBtn.w, pauseBtn.h, 12, 'rgba(7, 11, 24, 0.78)', 'rgba(148, 163, 184, 0.35)', 1.2);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(pauseBtn.x + 14, pauseBtn.y + 13, 4.5, 16);
    ctx.fillRect(pauseBtn.x + 23.5, pauseBtn.y + 13, 4.5, 16);

    // Police Bust Warning Bar
    if (s.bustProgress > 2) {
      const barY = topY + 62;
      fillRoundRect(ctx, 75, barY, 240, 24, 12, 'rgba(127, 29, 29, 0.85)', '#F43F5E', 1.5);
      fillRoundRect(ctx, 78, barY + 3, (234 * s.bustProgress) / 100, 18, 9, '#FF1744');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ 警车围堵中！加速冲出 ' + Math.round(s.bustProgress) + '%', 195, barY + 13);
    }

    // Active Combo / Drift Chain Banner
    let badgeY = topY + 94;
    if (s.combo > 1) {
      fillRoundRect(ctx, 140, badgeY, 110, 26, 13, 'rgba(15, 23, 42, 0.82)', '#22D3EE', 1.4);
      ctx.fillStyle = '#22D3EE';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COMBO x' + s.combo, 195, badgeY + 13.5);
      badgeY += 32;
    }

    if (s.drifting && s.driftChainScore > 30) {
      fillRoundRect(ctx, 116, badgeY, 158, 30, 15, 'rgba(120, 53, 15, 0.85)', '#FACC15', 1.5);
      ctx.fillStyle = '#FEF08A';
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRIFT +' + Math.round(s.driftChainScore), 195, badgeY + 15.5);
    }

    // Floating Action Popups (Near Miss, Takedown, Drift Boost)
    for (let i = 0; i < s.popups.length; i++) {
      const pop = s.popups[i];
      const alpha = Math.min(1, pop.life * 1.4);
      const py = 235 + i * 38 + pop.yOffset;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.font = '900 20px sans-serif';
      ctx.fillStyle = '#020617';
      ctx.fillText(pop.text, 197, py + 2);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 195, py);
      if (pop.subtext) {
        ctx.font = '800 12px sans-serif';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(pop.subtext, 195, py + 18);
      }
      ctx.restore();
    }

    // Countdown Overlay (3 - 2 - 1)
    if (s.phase === 'countdown') {
      const num = Math.max(1, Math.ceil(s.countdown));
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 104px sans-serif';
      ctx.fillStyle = num === 1 ? '#22D3EE' : num === 2 ? '#FACC15' : '#F43F5E';
      ctx.fillText(String(num), W * 0.5, H * 0.39);
      ctx.font = '800 15px sans-serif';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText('左右滑动 / 按住屏幕两侧转向 · 漂移集气 · 氮气爆发', W * 0.5, H * 0.48);
      ctx.restore();
    }

    // Subtle steering hint in first 4 seconds
    if (s.phase === 'racing' && s.time < 4.5) {
      const hintAlpha = Math.max(0, 1 - s.time / 4.5) * 0.85;
      ctx.save();
      ctx.globalAlpha = hintAlpha;
      fillRoundRect(ctx, 82, 545, 226, 28, 14, 'rgba(7, 11, 24, 0.72)', 'rgba(56, 189, 248, 0.4)', 1);
      ctx.fillStyle = '#E0F2FE';
      ctx.font = '700 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('◀ 拖动屏幕或点击左右转向 ▶', 195, 559);
      ctx.restore();
    }

    // ===== BOTTOM COCKPIT CLUSTER & TOUCH CONTROLS =====
    // Digital Speedometer + RPM Arc + NOS Bar (Center Bottom)
    const dialX = 195;
    const dialY = 768;
    const dialR = 56;
    fillRoundRect(ctx, 130, 706, 130, 118, 22, 'rgba(7, 11, 24, 0.84)', s.nitroActive ? '#22D3EE' : 'rgba(148, 163, 184, 0.3)', 1.5);

    // RPM Arc
    const startA = Math.PI * 0.82;
    const endA = Math.PI * 2.18;
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(dialX, dialY - 12, dialR - 14, startA, endA);
    ctx.stroke();

    const rpmEnd = startA + (endA - startA) * Math.min(1, Math.max(0.05, s.rpm));
    ctx.strokeStyle = s.nitroActive ? '#22D3EE' : s.rpm > 0.85 ? '#F43F5E' : s.rpm > 0.65 ? '#FACC15' : '#38BDF8';
    ctx.beginPath();
    ctx.arc(dialX, dialY - 12, dialR - 14, startA, rpmEnd);
    ctx.stroke();

    // Speed Digits & Gear
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = s.nitroActive ? '#22D3EE' : '#F8FAFC';
    ctx.font = '900 30px sans-serif';
    ctx.fillText(String(Math.round(s.kmh)), dialX, dialY - 12);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '800 9.5px sans-serif';
    ctx.fillText('KM/H   G' + s.gear, dialX, dialY + 12);

    // NOS Bar inside cockpit
    const nosX = 144;
    const nosY = 796;
    const nosW = 102;
    fillRoundRect(ctx, nosX, nosY, nosW, 13, 6.5, '#0F172A', 'rgba(56, 189, 248, 0.35)', 1);
    const fillW = Math.max(0, (nosW - 4) * (s.nos / 100));
    if (fillW > 2) {
      const nosGrad = ctx.createLinearGradient(nosX, nosY, nosX + nosW, nosY);
      nosGrad.addColorStop(0, '#0EA5E9');
      nosGrad.addColorStop(0.55, '#22D3EE');
      nosGrad.addColorStop(1, '#A855F7');
      fillRoundRect(ctx, nosX + 2, nosY + 2, fillW, 9, 4.5, nosGrad);
    }
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 8.5px sans-serif';
    ctx.fillText('NOS ' + Math.round(s.nos) + '%', dialX, nosY + 7);

    // Left Control Pedal: DRIFT (漂移)
    const driftBtn = { id: 'ctrl_drift', x: 14, y: 716, w: 106, h: 102 };
    hitAreas.push(driftBtn);
    const driftOn = appState.input.drift || s.drifting;
    fillRoundRect(
      ctx,
      driftBtn.x,
      driftBtn.y,
      driftBtn.w,
      driftBtn.h,
      22,
      driftOn ? 'rgba(245, 158, 11, 0.42)' : 'rgba(15, 23, 42, 0.72)',
      driftOn ? '#FACC15' : 'rgba(250, 204, 21, 0.5)',
      driftOn ? 2.4 : 1.5
    );
    ctx.fillStyle = driftOn ? '#FEF08A' : '#FACC15';
    ctx.font = '900 20px sans-serif';
    ctx.fillText('漂移', driftBtn.x + 53, driftBtn.y + 42);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '800 11px sans-serif';
    ctx.fillText('DRIFT · 集气', driftBtn.x + 53, driftBtn.y + 68);

    // Right Control Pedal: NITRO / NOS (氮气)
    const nitroBtn = { id: 'ctrl_nitro', x: 270, y: 716, w: 106, h: 102 };
    hitAreas.push(nitroBtn);
    const nitroReady = s.nos >= 12;
    const nitroOn = s.nitroActive || appState.input.nitro;
    fillRoundRect(
      ctx,
      nitroBtn.x,
      nitroBtn.y,
      nitroBtn.w,
      nitroBtn.h,
      22,
      nitroOn ? 'rgba(6, 182, 212, 0.5)' : nitroReady ? 'rgba(14, 116, 144, 0.42)' : 'rgba(15, 23, 42, 0.65)',
      nitroOn ? '#FFFFFF' : nitroReady ? '#22D3EE' : 'rgba(100, 116, 139, 0.4)',
      nitroOn ? 2.4 : 1.5
    );
    ctx.fillStyle = nitroReady ? '#E0F2FE' : '#64748B';
    ctx.font = '900 20px sans-serif';
    ctx.fillText('氮气', nitroBtn.x + 53, nitroBtn.y + 42);
    ctx.fillStyle = nitroReady ? '#22D3EE' : '#64748B';
    ctx.font = '800 11px sans-serif';
    ctx.fillText(nitroReady ? 'NOS · 冲刺' : '集气中...', nitroBtn.x + 53, nitroBtn.y + 68);
  }

  function drawHomeScreen(ctx, appState, hitAreas, safeTop, config, engine) {
    const profile = appState.profile;
    const car = config.getCarById(profile.selectedCar);
    const topY = Math.max(18, safeTop);

    // Subtle dark gradient veil so UI pops over live animated night highway
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(4, 7, 20, 0.72)');
    veil.addColorStop(0.42, 'rgba(4, 7, 20, 0.28)');
    veil.addColorStop(0.7, 'rgba(4, 7, 20, 0.76)');
    veil.addColorStop(1, 'rgba(4, 7, 20, 0.94)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);

    // Top Status Strip (Cash, Stars, Sound)
    fillRoundRect(ctx, 16, topY, 128, 36, 18, 'rgba(15, 23, 42, 0.82)', 'rgba(250, 204, 21, 0.55)', 1.2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 14px sans-serif';
    ctx.fillText('💰 ' + profile.cash, 28, topY + 18.5);

    const totalStars = engine.getTotalStars(profile);
    fillRoundRect(ctx, 152, topY, 82, 36, 18, 'rgba(15, 23, 42, 0.82)', 'rgba(56, 189, 248, 0.45)', 1.2);
    ctx.fillStyle = '#38BDF8';
    ctx.font = '900 14px sans-serif';
    ctx.fillText('★ ' + totalStars + '/18', 164, topY + 18.5);

    const soundBtn = { id: 'toggle_sound', x: 334, y: topY, w: 40, h: 36 };
    hitAreas.push(soundBtn);
    fillRoundRect(ctx, soundBtn.x, soundBtn.y, soundBtn.w, soundBtn.h, 12, 'rgba(15, 23, 42, 0.82)', 'rgba(148, 163, 184, 0.35)', 1.2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 16px sans-serif';
    ctx.fillText(appState.soundEnabled ? '🔊' : '🔇', soundBtn.x + 20, soundBtn.y + 19);

    // Bold NFS Title Block
    const titleY = topY + 78;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 44px sans-serif';
    ctx.fillStyle = 'rgba(255, 46, 99, 0.7)';
    ctx.fillText('极速霓虹', W * 0.5 + 3, titleY + 3);
    const tGrad = ctx.createLinearGradient(0, titleY - 30, 0, titleY + 16);
    tGrad.addColorStop(0, '#FFFFFF');
    tGrad.addColorStop(0.55, '#38BDF8');
    tGrad.addColorStop(1, '#F43F5E');
    ctx.fillStyle = tGrad;
    ctx.fillText('极速霓虹', W * 0.5, titleY);

    ctx.font = '900 12px sans-serif';
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText('NEON RUSH  ·  街头狂飙  ·  警匪通缉', W * 0.5, titleY + 30);

    // Current Car Pill
    fillRoundRect(ctx, 88, titleY + 46, 214, 28, 14, 'rgba(15, 23, 42, 0.78)', 'rgba(34, 211, 238, 0.5)', 1.1);
    ctx.fillStyle = '#22D3EE';
    ctx.font = '800 12px sans-serif';
    ctx.fillText('当前座驾：' + car.name, W * 0.5, titleY + 60.5);
    ctx.restore();

    // 3 Mode Cards
    const startY = 434;
    const cardH = 82;
    const gap = 12;

    const modes = [
      {
        id: 'mode_race',
        title: '🏁 街头竞速 · 生涯赛道',
        sub: '6条主题霓虹赛道 · 5名对手 · 漂移氮气冲线',
        badge: '主线',
        gradA: '#0284C7',
        gradB: '#1E1B4B',
        border: '#38BDF8'
      },
      {
        id: 'mode_pursuit',
        title: '🚨 极速通缉 · 警匪追击',
        sub: 'Heat Lv.1→5 警车围堵 · 氮气击毁警车赚赏金',
        badge: profile.bestPursuitBounty > 0 ? '最高 ¥' + profile.bestPursuitBounty : '刺激',
        gradA: '#BE123C',
        gradB: '#2A0A1E',
        border: '#FB7185'
      },
      {
        id: 'mode_daily',
        title: '🔥 每日狂飙 · 全服同图',
        sub: '每日唯一赛道 · 60秒极限漂移擦车冲分',
        badge: '今日赛',
        gradA: '#B45309',
        gradB: '#271206',
        border: '#FACC15'
      }
    ];

    for (let i = 0; i < modes.length; i++) {
      const m = modes[i];
      const cy = startY + i * (cardH + gap);
      const box = { id: m.id, x: 20, y: cy, w: W - 40, h: cardH };
      hitAreas.push(box);

      const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
      g.addColorStop(0, m.gradA);
      g.addColorStop(1, m.gradB);
      fillRoundRect(ctx, box.x, box.y, box.w, box.h, 18, g, m.border, 1.6);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(m.title, box.x + 18, box.y + 30);

      ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
      ctx.font = '600 12px sans-serif';
      ctx.fillText(m.sub, box.x + 18, box.y + 56);

      // Right Badge
      fillRoundRect(ctx, box.x + box.w - 86, box.y + 16, 72, 24, 12, 'rgba(2, 6, 23, 0.5)', m.border, 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 11px sans-serif';
      ctx.fillText(m.badge, box.x + box.w - 50, box.y + 28.5);
    }

    // Bottom Dock: Garage & Quick Race
    const dockY = 732;
    const garageBtn = { id: 'open_garage', x: 20, y: dockY, w: 170, h: 62 };
    const quickBtn = { id: 'quick_start', x: 200, y: dockY, w: 170, h: 62 };
    hitAreas.push(garageBtn, quickBtn);

    fillRoundRect(ctx, garageBtn.x, garageBtn.y, garageBtn.w, garageBtn.h, 16, 'rgba(15, 23, 42, 0.9)', '#A855F7', 1.6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F3E8FF';
    ctx.font = '900 16px sans-serif';
    ctx.fillText('🔧 车库改装', garageBtn.x + 85, garageBtn.y + 25);
    ctx.fillStyle = '#C084FC';
    ctx.font = '700 11px sans-serif';
    ctx.fillText('5台超跑 · 涂装升级', garageBtn.x + 85, garageBtn.y + 45);

    const qGrad = ctx.createLinearGradient(quickBtn.x, quickBtn.y, quickBtn.x + quickBtn.w, quickBtn.y);
    qGrad.addColorStop(0, '#06B6D4');
    qGrad.addColorStop(1, '#2563EB');
    fillRoundRect(ctx, quickBtn.x, quickBtn.y, quickBtn.w, quickBtn.h, 16, qGrad, '#7DD3FC', 1.6);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 17px sans-serif';
    ctx.fillText('⚡ 立即发车', quickBtn.x + 85, quickBtn.y + 25);
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '700 11px sans-serif';
    ctx.fillText('一键进入当前赛道', quickBtn.x + 85, quickBtn.y + 45);
  }

  function drawTracksScreen(ctx, appState, hitAreas, safeTop, config, engine) {
    const profile = appState.profile;
    const totalStars = engine.getTotalStars(profile);
    const topY = Math.max(16, safeTop);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#080D1F');
    bg.addColorStop(1, '#04060E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Header
    const backBtn = { id: 'go_home', x: 16, y: topY, w: 68, h: 36 };
    hitAreas.push(backBtn);
    fillRoundRect(ctx, backBtn.x, backBtn.y, backBtn.w, backBtn.h, 12, 'rgba(30, 41, 59, 0.85)', 'rgba(148, 163, 184, 0.35)', 1.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 13px sans-serif';
    ctx.fillText('← 返回', backBtn.x + 34, backBtn.y + 18.5);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 20px sans-serif';
    ctx.fillText('选择街头赛道', W * 0.5, topY + 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 13px sans-serif';
    ctx.fillText('★ ' + totalStars + '/18', W - 18, topY + 18);

    // 6 Track Cards
    const startY = topY + 52;
    const cardH = 104;
    const gap = 11;
    for (let i = 0; i < config.TRACKS.length; i++) {
      const t = config.TRACKS[i];
      const cy = startY + i * (cardH + gap);
      const unlocked = totalStars >= t.unlockStars;
      const earned = profile.trackStars[t.id] || 0;
      const bestTime = profile.trackBestTimes[t.id];

      const box = { id: 'select_track', trackId: t.id, unlocked: unlocked, x: 16, y: cy, w: W - 32, h: cardH };
      hitAreas.push(box);

      fillRoundRect(
        ctx,
        box.x,
        box.y,
        box.w,
        box.h,
        16,
        unlocked ? 'rgba(15, 23, 42, 0.92)' : 'rgba(15, 23, 42, 0.52)',
        unlocked ? t.theme.rumbleLight : 'rgba(71, 85, 105, 0.45)',
        1.4
      );

      // Left theme color accent stripe
      const stripeGrad = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
      stripeGrad.addColorStop(0, t.theme.skyHorizon);
      stripeGrad.addColorStop(1, t.theme.rumbleLight);
      fillRoundRect(ctx, box.x + 4, box.y + 6, 8, box.h - 12, 4, stripeGrad);

      ctx.textAlign = 'left';
      ctx.fillStyle = unlocked ? '#F8FAFC' : '#64748B';
      ctx.font = '900 17px sans-serif';
      ctx.fillText((i + 1) + '. ' + t.name, box.x + 22, box.y + 26);

      ctx.fillStyle = unlocked ? '#94A3B8' : '#475569';
      ctx.font = '600 11.5px sans-serif';
      ctx.fillText(t.subtitle, box.x + 22, box.y + 49);

      // Meta tags
      ctx.fillStyle = '#38BDF8';
      ctx.font = '700 11px sans-serif';
      const metaText =
        t.laps + '圈  ·  赏金 ¥' + t.baseReward + (t.policeEnabled ? '  ·  🚨警车' : '') + (bestTime ? '  ·  最快 ' + formatTime(bestTime) : '');
      ctx.fillText(metaText, box.x + 22, box.y + 76);

      // Right side: Stars or Lock + Go button
      ctx.textAlign = 'right';
      if (unlocked) {
        let starStr = '';
        for (let st = 1; st <= 3; st++) starStr += st <= earned ? '★' : '☆';
        ctx.fillStyle = '#FACC15';
        ctx.font = '900 16px sans-serif';
        ctx.fillText(starStr, box.x + box.w - 16, box.y + 28);

        fillRoundRect(ctx, box.x + box.w - 78, box.y + 52, 64, 34, 10, t.theme.rumbleLight);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 13px sans-serif';
        ctx.fillText('发车', box.x + box.w - 46, box.y + 69.5);
      } else {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '800 12px sans-serif';
        ctx.fillText('🔒 需 ★' + t.unlockStars, box.x + box.w - 16, box.y + 52);
      }
    }
  }

  function drawGarageScreen(ctx, appState, hitAreas, safeTop, config) {
    const profile = appState.profile;
    const carIdx = appState.garageCarIndex || 0;
    const car = config.CARS[carIdx] || config.CARS[0];
    const owned = profile.ownedCars.indexOf(car.id) !== -1;
    const isSelected = profile.selectedCar === car.id;
    const stats = config.computeCarEffectiveStats(car.id, profile.upgrades);
    const paint = config.getPaintById((profile.carPaints && profile.carPaints[car.id]) || car.defaultPaint);
    const neon = config.getNeonById((profile.carNeons && profile.carNeons[car.id]) || car.defaultNeon);
    const topY = Math.max(16, safeTop);

    // Garage Cyber Showroom Background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0A0F24');
    bg.addColorStop(0.45, '#131B36');
    bg.addColorStop(1, '#050814');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Header
    const backBtn = { id: 'go_home', x: 16, y: topY, w: 68, h: 36 };
    hitAreas.push(backBtn);
    fillRoundRect(ctx, backBtn.x, backBtn.y, backBtn.w, backBtn.h, 12, 'rgba(30, 41, 59, 0.85)', 'rgba(148, 163, 184, 0.35)', 1.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 13px sans-serif';
    ctx.fillText('← 返回', backBtn.x + 34, backBtn.y + 18.5);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 19px sans-serif';
    ctx.fillText('街头改装车库', W * 0.5, topY + 18);

    // Cash Pill + Rewarded Ad Bonus
    fillRoundRect(ctx, W - 122, topY, 106, 36, 18, 'rgba(15, 23, 42, 0.9)', 'rgba(250, 204, 21, 0.55)', 1.2);
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 14px sans-serif';
    ctx.fillText('💰 ' + profile.cash, W - 69, topY + 18.5);

    // Turntable Spotlight Stage
    const stageY = topY + 144;
    const spot = ctx.createRadialGradient(W * 0.5, stageY - 12, 16, W * 0.5, stageY - 12, 165);
    spot.addColorStop(0, neon.color + '44');
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, topY + 46, W, 165);

    // Neon turntable ring
    ctx.strokeStyle = neon.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(W * 0.5, stageY + 28, 126, 26, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Render Car Model Live on Stage
    const sway = Math.sin(appState.time * 1.4) * 0.28;
    drawSupercarModel(ctx, W * 0.5, stageY, 1.5, {
      car: car,
      paint: paint,
      neon: neon,
      tilt: sway,
      driftAngle: sway * 0.45,
      nitro: appState.time % 4 < 0.7,
      braking: false,
      speedBounce: Math.sin(appState.time * 2.5) * 1.2,
      time: appState.time
    });

    // Prev / Next Car Buttons
    const prevBtn = { id: 'garage_prev', x: 14, y: stageY - 26, w: 42, h: 48 };
    const nextBtn = { id: 'garage_next', x: W - 56, y: stageY - 26, w: 42, h: 48 };
    hitAreas.push(prevBtn, nextBtn);
    fillRoundRect(ctx, prevBtn.x, prevBtn.y, prevBtn.w, prevBtn.h, 12, 'rgba(15, 23, 42, 0.78)', 'rgba(148, 163, 184, 0.4)', 1.2);
    fillRoundRect(ctx, nextBtn.x, nextBtn.y, nextBtn.w, nextBtn.h, 12, 'rgba(15, 23, 42, 0.78)', 'rgba(148, 163, 184, 0.4)', 1.2);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('‹', prevBtn.x + 21, prevBtn.y + 24);
    ctx.fillText('›', nextBtn.x + 21, nextBtn.y + 24);

    // Car Name & Tier + Buy/Select CTA
    const infoY = stageY + 62;
    ctx.textAlign = 'left';
    fillRoundRect(ctx, 18, infoY - 11, 58, 22, 11, 'rgba(56, 189, 248, 0.2)', '#38BDF8', 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '900 9.5px sans-serif';
    ctx.fillText(car.tier, 47, infoY + 0.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 17px sans-serif';
    ctx.fillText(car.name, 84, infoY + 1);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 11.5px sans-serif';
    ctx.fillText(car.desc, 18, infoY + 25);

    // Car Action Button (Select / Selected / Buy)
    const carActBtn = { id: 'garage_car_action', carId: car.id, x: W - 116, y: infoY - 12, w: 98, h: 36 };
    hitAreas.push(carActBtn);
    const actBg = isSelected ? '#10B981' : owned ? '#0EA5E9' : profile.cash >= car.price ? '#F59E0B' : '#334155';
    fillRoundRect(ctx, carActBtn.x, carActBtn.y, carActBtn.w, carActBtn.h, 12, actBg);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 12.5px sans-serif';
    ctx.fillText(isSelected ? '✓ 已出战' : owned ? '选择出战' : '💰 ' + car.price, carActBtn.x + 49, carActBtn.y + 18.5);

    // 4 Stat Bars
    const statsY = infoY + 46;
    const statItems = [
      { label: '极速', val: stats.topSpeedKmh + ' km/h', pct: Math.min(1, (stats.topSpeedKmh - 220) / 195), col: '#38BDF8' },
      { label: '加速', val: String(stats.accel), pct: Math.min(1, stats.accel / 120), col: '#F43F5E' },
      { label: '氮气', val: String(stats.nitro), pct: Math.min(1, stats.nitro / 125), col: '#A855F7' },
      { label: '操控', val: String(stats.handling), pct: Math.min(1, stats.handling / 120), col: '#10B981' }
    ];
    for (let i = 0; i < statItems.length; i++) {
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const sx = 18 + colIdx * 182;
      const sy = statsY + rowIdx * 34;
      const st = statItems[i];
      ctx.textAlign = 'left';
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 11px sans-serif';
      ctx.fillText(st.label, sx, sy + 7);
      ctx.textAlign = 'right';
      ctx.fillStyle = st.col;
      ctx.font = '900 11px sans-serif';
      ctx.fillText(st.val, sx + 170, sy + 7);
      fillRoundRect(ctx, sx, sy + 16, 170, 8, 4, '#1E293B');
      fillRoundRect(ctx, sx, sy + 16, Math.max(10, 170 * st.pct), 8, 4, st.col);
    }

    // Tabs: 性能改装 vs 外观涂装
    const tabY = statsY + 76;
    const tabUpg = { id: 'garage_tab', tab: 'upgrades', x: 18, y: tabY, w: 172, h: 36 };
    const tabStyle = { id: 'garage_tab', tab: 'style', x: 200, y: tabY, w: 172, h: 36 };
    hitAreas.push(tabUpg, tabStyle);
    const activeTab = appState.garageTab || 'upgrades';

    fillRoundRect(ctx, tabUpg.x, tabUpg.y, tabUpg.w, tabUpg.h, 12, activeTab === 'upgrades' ? '#0EA5E9' : 'rgba(30, 41, 59, 0.85)');
    fillRoundRect(ctx, tabStyle.x, tabStyle.y, tabStyle.w, tabStyle.h, 12, activeTab === 'style' ? '#A855F7' : 'rgba(30, 41, 59, 0.85)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 13px sans-serif';
    ctx.fillText('⚙ 性能改装', tabUpg.x + 86, tabUpg.y + 18.5);
    ctx.fillText('🎨 车漆与霓虹灯', tabStyle.x + 86, tabStyle.y + 18.5);

    const panelY = tabY + 46;
    if (activeTab === 'upgrades') {
      for (let i = 0; i < config.UPGRADES.length; i++) {
        const upg = config.UPGRADES[i];
        const lv = stats.levels[upg.key] || 0;
        const cost = config.getUpgradeCost(upg, lv);
        const maxed = lv >= upg.maxLevel;
        const uy = panelY + i * 58;

        fillRoundRect(ctx, 18, uy, W - 36, 50, 14, 'rgba(15, 23, 42, 0.9)', 'rgba(148, 163, 184, 0.25)', 1);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '900 14px sans-serif';
        ctx.fillText(upg.name + '  Lv.' + lv + '/' + upg.maxLevel, 32, uy + 18);
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 11px sans-serif';
        ctx.fillText(upg.subtitle, 32, uy + 36);

        // Level pips
        for (let p = 0; p < upg.maxLevel; p++) {
          fillRoundRect(ctx, 164 + p * 18, uy + 19, 13, 12, 3, p < lv ? '#22D3EE' : '#1E293B');
        }

        const buyBtn = { id: 'buy_upgrade', carId: car.id, key: upg.key, x: W - 110, y: uy + 8, w: 84, h: 34 };
        hitAreas.push(buyBtn);
        const canBuy = owned && !maxed && profile.cash >= cost;
        fillRoundRect(ctx, buyBtn.x, buyBtn.y, buyBtn.w, buyBtn.h, 10, maxed ? '#10B981' : canBuy ? '#0EA5E9' : '#334155');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 12px sans-serif';
        ctx.fillText(maxed ? 'MAX' : owned ? '¥' + cost : '未解锁', buyBtn.x + 42, buyBtn.y + 17.5);
      }
    } else {
      // Paints & Neon Underglow swatches
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '800 13px sans-serif';
      ctx.fillText('车身涂装 (点击试色/购买)', 20, panelY + 12);

      for (let i = 0; i < config.PAINTS.length; i++) {
        const pt = config.PAINTS[i];
        const col = i % 4;
        const row = Math.floor(i / 4);
        const px = 18 + col * 90;
        const py = panelY + 26 + row * 48;
        const active = paint.id === pt.id;
        const isOwned = profile.ownedPaints.indexOf(pt.id) !== -1;
        const btn = { id: 'pick_paint', carId: car.id, paintId: pt.id, x: px, y: py, w: 82, h: 40 };
        hitAreas.push(btn);

        fillRoundRect(ctx, px, py, 82, 40, 11, 'rgba(15, 23, 42, 0.92)', active ? '#FFFFFF' : 'rgba(148, 163, 184, 0.25)', active ? 2 : 1);
        ctx.fillStyle = pt.primary;
        ctx.beginPath();
        ctx.arc(px + 18, py + 20, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 10.5px sans-serif';
        ctx.fillText(pt.name, px + 31, py + 14);
        ctx.fillStyle = isOwned ? '#4ADE80' : '#FACC15';
        ctx.font = '700 9.5px sans-serif';
        ctx.fillText(active ? '使用中' : isOwned ? '已拥有' : '¥' + pt.price, px + 31, py + 29);
      }

      const nyTitle = panelY + 134;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '800 13px sans-serif';
      ctx.fillText('底盘霓虹灯 (UNDERGLOW)', 20, nyTitle);

      for (let i = 0; i < config.NEON_GLOWS.length; i++) {
        const ng = config.NEON_GLOWS[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const nx = 18 + col * 120;
        const ny = nyTitle + 16 + row * 44;
        const active = neon.id === ng.id;
        const isOwned = profile.ownedNeons.indexOf(ng.id) !== -1;
        const btn = { id: 'pick_neon', carId: car.id, neonId: ng.id, x: nx, y: ny, w: 112, h: 36 };
        hitAreas.push(btn);

        fillRoundRect(ctx, nx, ny, 112, 36, 11, 'rgba(15, 23, 42, 0.92)', active ? ng.color : 'rgba(148, 163, 184, 0.25)', active ? 2 : 1);
        ctx.fillStyle = ng.color;
        ctx.beginPath();
        ctx.arc(nx + 18, ny + 18, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 11px sans-serif';
        ctx.fillText(ng.name, nx + 32, ny + 13);
        ctx.fillStyle = isOwned ? '#4ADE80' : '#FACC15';
        ctx.font = '700 9.5px sans-serif';
        ctx.fillText(active ? '已装配' : isOwned ? '已拥有' : '¥' + ng.price, nx + 32, ny + 26);
      }
    }

    // Bottom Ad Bonus + Go Race Button
    const adBtn = { id: 'ad_free_cash', x: 18, y: 774, w: 174, h: 48 };
    const raceBtn = { id: 'quick_start', x: 202, y: 774, w: 170, h: 48 };
    hitAreas.push(adBtn, raceBtn);

    fillRoundRect(ctx, adBtn.x, adBtn.y, adBtn.w, adBtn.h, 14, 'rgba(180, 83, 9, 0.85)', '#FACC15', 1.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FEF08A';
    ctx.font = '900 13px sans-serif';
    ctx.fillText('🎬 免费领 +1500 金币', adBtn.x + 87, adBtn.y + 24.5);

    fillRoundRect(ctx, raceBtn.x, raceBtn.y, raceBtn.w, raceBtn.h, 14, '#0EA5E9', '#7DD3FC', 1.4);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 15px sans-serif';
    ctx.fillText('⚡ 驾驶上路', raceBtn.x + 85, raceBtn.y + 24.5);
  }

  function drawPauseModal(ctx, hitAreas) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, W, H);

    fillRoundRect(ctx, 45, 250, 300, 316, 24, '#0F172A', '#38BDF8', 1.6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 24px sans-serif';
    ctx.fillText('比赛暂停', W * 0.5, 294);

    const btns = [
      { id: 'resume_race', label: '▶ 继续飙车', bg: '#0EA5E9' },
      { id: 'restart_race', label: '↻ 重新开始', bg: '#334155' },
      { id: 'open_garage', label: '🔧 前往车库改装', bg: '#7E22CE' },
      { id: 'go_home', label: '🏠 返回大厅', bg: '#1E293B' }
    ];
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      const box = { id: b.id, x: 74, y: 334 + i * 54, w: 242, h: 44 };
      hitAreas.push(box);
      fillRoundRect(ctx, box.x, box.y, box.w, box.h, 13, b.bg);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 15px sans-serif';
      ctx.fillText(b.label, W * 0.5, box.y + 22.5);
    }
  }

  function drawResultModal(ctx, appState, hitAreas) {
    const res = appState.session && appState.session.result;
    if (!res) return;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.fillRect(0, 0, W, H);

    const isBusted = res.reason === 'busted';
    const borderCol = isBusted ? '#F43F5E' : res.stars >= 3 || res.mode !== 'race' ? '#FACC15' : '#38BDF8';
    fillRoundRect(ctx, 24, 132, W - 48, 586, 24, '#0B1224', borderCol, 1.8);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isBusted ? '#FB7185' : '#38BDF8';
    ctx.font = '800 13px sans-serif';
    ctx.fillText(res.trackName, W * 0.5, 166);

    ctx.fillStyle = isBusted ? '#FF2E63' : '#FFFFFF';
    ctx.font = '900 32px sans-serif';
    const headline = isBusted
      ? '🚔 已被警方拦截'
      : res.mode === 'race'
      ? (res.rank === 1 ? '🏆 冠军冲线!' : '🏁 第 ' + res.rank + ' 名完赛')
      : res.mode === 'pursuit'
      ? '🔥 成功甩开追捕!'
      : '⚡ 每日狂飙结算';
    ctx.fillText(headline, W * 0.5, 206);

    if (res.mode === 'race') {
      let stars = '';
      for (let i = 1; i <= 3; i++) stars += i <= res.stars ? '★ ' : '☆ ';
      ctx.fillStyle = '#FACC15';
      ctx.font = '900 28px sans-serif';
      ctx.fillText(stars.trim(), W * 0.5, 248);
    } else {
      ctx.fillStyle = '#FACC15';
      ctx.font = '900 24px sans-serif';
      ctx.fillText(res.mode === 'pursuit' ? '通缉赏金 ¥' + res.bounty : '最终积分 ' + res.score, W * 0.5, 248);
    }

    // Stat Summary Grid
    const rows = [
      ['最高极速', res.topSpeedKmh + ' km/h'],
      ['完赛用时', formatTime(res.time)],
      ['漂移总分', String(res.driftScore)],
      ['极限擦车', res.nearMissCount + ' 次'],
      ['击毁警车', res.takedownCount + ' 台'],
      ['本局金币赏金', '+¥' + res.cashEarned + (res.doubledByAd ? ' (2x已翻倍!)' : '')]
    ];
    fillRoundRect(ctx, 42, 276, W - 84, 212, 16, 'rgba(15, 23, 42, 0.92)', 'rgba(148, 163, 184, 0.2)', 1);
    for (let i = 0; i < rows.length; i++) {
      const ry = 298 + i * 33;
      ctx.textAlign = 'left';
      ctx.fillStyle = i === rows.length - 1 ? '#FACC15' : '#94A3B8';
      ctx.font = (i === rows.length - 1 ? '900 ' : '700 ') + '13.5px sans-serif';
      ctx.fillText(rows[i][0], 58, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = i === rows.length - 1 ? '#FACC15' : '#F8FAFC';
      ctx.font = '900 14.5px sans-serif';
      ctx.fillText(rows[i][1], W - 58, ry);
    }

    // Action Buttons
    let btnY = 504;
    if (!res.doubledByAd) {
      const dblBtn = { id: 'ad_double_cash', x: 42, y: btnY, w: W - 84, h: 46 };
      hitAreas.push(dblBtn);
      fillRoundRect(ctx, dblBtn.x, dblBtn.y, dblBtn.w, dblBtn.h, 14, '#B45309', '#FACC15', 1.4);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FEF08A';
      ctx.font = '900 14.5px sans-serif';
      ctx.fillText('🎬 观看视频 · 赏金双倍 (+¥' + res.cashEarned + ')', W * 0.5, dblBtn.y + 23.5);
      btnY += 56;
    }

    const retryBtn = { id: 'restart_race', x: 42, y: btnY, w: 148, h: 48 };
    const shareBtn = { id: 'share_result', x: 200, y: btnY, w: 148, h: 48 };
    hitAreas.push(retryBtn, shareBtn);

    fillRoundRect(ctx, retryBtn.x, retryBtn.y, retryBtn.w, retryBtn.h, 14, '#0EA5E9');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 15px sans-serif';
    ctx.fillText('↻ 再飙一局', retryBtn.x + 74, retryBtn.y + 24.5);

    fillRoundRect(ctx, shareBtn.x, shareBtn.y, shareBtn.w, shareBtn.h, 14, '#10B981');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('📤 炫耀战绩', shareBtn.x + 74, shareBtn.y + 24.5);

    const gBtn = { id: 'open_garage', x: 42, y: btnY + 58, w: 148, h: 44 };
    const hBtn = { id: 'go_home', x: 200, y: btnY + 58, w: 148, h: 44 };
    hitAreas.push(gBtn, hBtn);

    fillRoundRect(ctx, gBtn.x, gBtn.y, gBtn.w, gBtn.h, 13, '#6D28D9');
    ctx.fillStyle = '#F3E8FF';
    ctx.font = '800 13.5px sans-serif';
    ctx.fillText('🔧 改装强化', gBtn.x + 74, gBtn.y + 22.5);

    fillRoundRect(ctx, hBtn.x, hBtn.y, hBtn.w, hBtn.h, 13, '#1E293B');
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText('🏠 返回大厅', hBtn.x + 74, hBtn.y + 22.5);
  }

  function drawToast(ctx, toast) {
    if (!toast || toast.life <= 0) return;
    const alpha = Math.min(1, toast.life * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    fillRoundRect(ctx, 50, 128, W - 100, 38, 19, 'rgba(15, 23, 42, 0.94)', '#38BDF8', 1.4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 13px sans-serif';
    ctx.fillText(toast.text, W * 0.5, 147.5);
    ctx.restore();
  }

  function render(ctx, appState, deps) {
    const hitAreas = [];
    const safeTop = deps.platform.getSafeTop ? deps.platform.getSafeTop() : 24;

    if (appState.screen === 'home') {
      drawRoadAndWorld(ctx, appState.demoSession, deps.config, deps.trackApi);
      drawHomeScreen(ctx, appState, hitAreas, safeTop, deps.config, deps.engine);
    } else if (appState.screen === 'tracks') {
      drawTracksScreen(ctx, appState, hitAreas, safeTop, deps.config, deps.engine);
    } else if (appState.screen === 'garage') {
      drawGarageScreen(ctx, appState, hitAreas, safeTop, deps.config);
    } else if (appState.screen === 'race' || appState.screen === 'paused' || appState.screen === 'result') {
      drawRoadAndWorld(ctx, appState.session, deps.config, deps.trackApi);
      if (appState.screen === 'race') {
        drawHud(ctx, appState, hitAreas, safeTop);
      } else if (appState.screen === 'paused') {
        drawHud(ctx, appState, [], safeTop);
        drawPauseModal(ctx, hitAreas);
      } else if (appState.screen === 'result') {
        drawResultModal(ctx, appState, hitAreas);
      }
    }

    drawToast(ctx, appState.toast);
    return hitAreas;
  }

  const exported = {
    DESIGN_W: W,
    DESIGN_H: H,
    render: render
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
