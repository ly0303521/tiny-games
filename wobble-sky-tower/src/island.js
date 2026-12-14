// The title illustration uses a 420-unit canvas, like the play field.
const ink = '#344968';

function oval(ctx, x, y, w, h, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function polygon(ctx, points, color, stroke, weight = 3) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
}

function box(ctx, x, y, w, h, r, color, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function balloon(ctx, x, y, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  polygon(
    ctx,
    [
      [-10, 7],
      [-7, 29],
      [7, 29],
      [10, 7]
    ],
    '#FFFCDA',
    ink,
    2
  );
  box(ctx, -8, 24, 16, 12, 3, '#FDB674', ink);
  oval(ctx, 0, -10, 24, 27, color);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = ink;
  ctx.stroke();
  oval(ctx, 0, -10, 12, 26, '#FFF9D9');
  oval(ctx, -13, -23, 3, 5, '#FFFFFF');
  ctx.restore();
}

function puff(ctx, x, y, r) {
  oval(ctx, x, y, r, r, '#D6EDFA');
  oval(ctx, x, y - 6, r, r - 2, '#FFFFF6');
}

export function drawPeaks(ctx, w, h) {
  ctx.save();
  ctx.translate(0, h);
  for (const [x, y, s] of [
    [-12, -160, 1],
    [90, -115, 0.8],
    [284, -110, 0.8],
    [385, -185, 1],
    [453, -130, 1]
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    polygon(
      ctx,
      [
        [0, 0],
        [-155, 240],
        [155, 240]
      ],
      '#94CDE0'
    );
    polygon(
      ctx,
      [
        [0, 0],
        [24, 240],
        [155, 240]
      ],
      '#7EBAD7'
    );
    polygon(
      ctx,
      [
        [0, 0],
        [-42, 65],
        [-9, 48],
        [3, 67],
        [15, 49],
        [42, 65]
      ],
      '#FCFFFF'
    );
    ctx.restore();
  }
  for (let x = -22; x < w + 50; x += 48) puff(ctx, x, -18, 36 + 14 * Math.cos(x));
  ctx.restore();
}

function tree(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  box(ctx, -3, -23, 6, 23, 2, '#A17253');
  polygon(
    ctx,
    [
      [-13, -11],
      [0, -55],
      [13, -11]
    ],
    '#40A58F',
    '#336571',
    2
  );
  polygon(
    ctx,
    [
      [-10, -23],
      [0, -57],
      [10, -23]
    ],
    '#7FDEA0',
    '#336571',
    2
  );
  ctx.restore();
}

function toy(ctx, x, y, w, h, colors, mood, t) {
  ctx.save();
  ctx.translate(x, y);
  box(ctx, -w / 2, -h, w, h, 10, colors[1], ink);
  box(ctx, -w / 2 + 1.6, -h + 1.6, w - 3.2, h - 9, 8, colors[0]);
  box(ctx, -w / 2 + 8, -h + 6, w / 3, 4, 2, 'rgba(255,255,255,.62)');
  ctx.translate(0, -h / 2);
  for (const dir of [-1, 1]) {
    oval(ctx, dir * 22, 4, 6, 3, 'rgba(241,86,79,.45)');
    const blink = (t + mood * 0.68) % 3.75 < 0.13;
    if (mood === 1) {
      ctx.beginPath();
      ctx.arc(dir * 14, -1, 4, Math.PI, Math.PI * 2);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      oval(ctx, dir * 13, -2, 3.2, blink ? 1 : 4.5, ink);
      if (!blink) oval(ctx, dir * 13 - 1, -3, 1.1, 1.1, '#FFFFFF');
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawIsland(ctx, t) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  polygon(
    ctx,
    [
      [-114, 0],
      [-83, 45],
      [-49, 51],
      [-22, 77],
      [9, 73],
      [41, 47],
      [71, 43],
      [113, 0]
    ],
    '#BB7962',
    ink
  );
  polygon(
    ctx,
    [
      [-79, 9],
      [-52, 42],
      [-24, 55],
      [-10, 35],
      [35, 43],
      [74, 9]
    ],
    '#ECA679'
  );
  polygon(
    ctx,
    [
      [85, 45],
      [104, 41],
      [94, 60]
    ],
    '#C78F6A',
    ink,
    2
  );
  polygon(
    ctx,
    [
      [-73, 71],
      [-56, 76],
      [-65, 87]
    ],
    '#DD9B70',
    ink,
    2
  );
  tree(ctx, -93, -6, 1.2);
  tree(ctx, 88, -3, 1.45);
  tree(ctx, 108, -1, 0.8);
  box(ctx, -121, -14, 242, 35, 16, '#48B885', ink);
  box(ctx, -119, -12, 238, 21, 11, '#A0E76F');
  for (const x of [-92, -80, 73, 102]) {
    oval(ctx, x, -13, 5, 5, '#FFFCEE');
    oval(ctx, x, -13, 2.4, 2.4, '#FFA948');
  }
  oval(ctx, 0, -9, 80, 6, '#6DB86A');
  toy(ctx, 0, -10, 151, 45, ['#FFBB4E', '#EC873D'], 0, t);
  ctx.translate(0, -55);
  ctx.rotate(-0.034 + 0.02 * Math.sin(t * 2.7));
  toy(ctx, -9, 0, 95, 58, ['#84DCF2', '#41A8DA'], 1, t);
  ctx.translate(-9, -58);
  ctx.rotate(0.115 + 0.05 * Math.sin(t * 2.7 + 1));
  toy(ctx, 10, 0, 131, 39, ['#FF9285', '#E4645F'], 2, t);
  ctx.translate(10, -39);
  ctx.rotate(-0.22 + 0.045 * Math.cos(t * 2.7));
  toy(ctx, 2, 0, 71, 61, ['#9FE8BB', '#4ABDA2'], 3, t);
  box(ctx, -1, -135, 4, 41, 2, ink);
  polygon(
    ctx,
    [
      [2, -135],
      [34, -129 + 4 * Math.sin(t * 4)],
      [2, -117]
    ],
    '#FE7156',
    ink,
    2.5
  );
  polygon(
    ctx,
    [
      [-45, -59],
      [1, -103],
      [47, -59]
    ],
    '#FFD35F',
    ink
  );
  oval(ctx, 2, -76, 7, 7, '#FFF4C7');
  ctx.stroke();
  ctx.restore();
}

export function drawTitleScene(ctx, w, h, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#68CCF9');
  sky.addColorStop(0.56, '#BAEDFD');
  sky.addColorStop(1, '#FFF5D4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.translate(w / 2, h * 0.44);
  ctx.rotate(t * 0.018);
  for (let i = 0; i < 16; i++) {
    polygon(
      ctx,
      [
        [0, 0],
        [-49, 520],
        [49, 520]
      ],
      '#FFFFFF'
    );
    ctx.rotate(Math.PI / 8);
  }
  ctx.restore();

  drawPeaks(ctx, w, h * 0.86);
  for (let i = 0; i < 3; i++) {
    const x = [14, 380, 25][i] + 12 * Math.sin(t * 0.5 + i);
    const y = h * [0.24, 0.35, 0.53][i];
    for (const dx of [-41, -14, 12, 35]) puff(ctx, x + dx, y + 9 * Math.sin(dx), 24 + (dx % 13));
  }
  balloon(ctx, 52 + Math.sin(t) * 6, h * 0.35 + 9 * Math.sin(t * 1.4), 0.83, '#FF815F');
  balloon(ctx, 364, h * 0.475 + 8 * Math.cos(t * 1.5), 0.63, '#A58CFF');
  ctx.save();
  ctx.translate(w / 2, h * 0.547 + Math.sin(t * 1.7) * 5);
  const s = Math.min(1.19, h / 915);
  ctx.scale(s, s);
  drawIsland(ctx, t);
  for (let i = 0; i < 7; i++) {
    const x = i % 2 ? 103 + 7 * i : -92 - 11 * i;
    const y = -215 + 43 * i;
    const r = 6 + 3 * Math.sin(t * 3 + i * 8);
    polygon(
      ctx,
      [
        [x, y - r],
        [x + 2, y - 2],
        [x + r, y],
        [x + 2, y + 2],
        [x, y + r],
        [x - 2, y + 2],
        [x - r, y],
        [x - 2, y - 2]
      ],
      '#FFFEF0'
    );
  }
  ctx.restore();
  ctx.fillStyle = '#FFFFF6';
  ctx.fillRect(0, h * 0.86, w, h * 0.14 + 1);
  for (let i = -1; i < 10; i++) puff(ctx, i * 52, h * 0.85, 52 + 14 * Math.sin(i * 2 + t * 0.5));
  ctx.fillStyle = '#FFFFF6';
  ctx.fillRect(0, h * 0.85, w, h * 0.15 + 1);
}
