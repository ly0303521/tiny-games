// Vector artwork shared by the WeChat and browser canvases.
(function (root) {
  const ink = '#193963';
  const white = '#ffffff';
  const tau = Math.PI * 2;
  const fonts = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

  function gradient(ctx, top, bottom, a, b) {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }

  function paint(ctx, fill, stroke, width) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width || 2;
      ctx.stroke();
    }
  }

  function box(ctx, x, y, w, h, r, fill, stroke, width) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    paint(ctx, fill, stroke, width);
  }

  function oval(ctx, x, y, w, h, fill, stroke, width) {
    ctx.beginPath();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    ctx.arc(0, 0, 1, 0, tau);
    ctx.restore();
    paint(ctx, fill, stroke, width);
  }

  // Each segment is an endpoint, a quadratic or a cubic Bézier.
  function path(ctx, points, fill, stroke, width) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (p.length === 2) ctx.lineTo(p[0], p[1]);
      else if (p.length === 4) ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]);
      else ctx.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
    }
    if (fill) ctx.closePath();
    paint(ctx, fill, stroke, width);
  }

  function label(ctx, text, x, y, size, color, weight, align, maxWidth) {
    ctx.fillStyle = color || ink;
    ctx.font = (weight || 800) + ' ' + size + 'px ' + fonts;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    if (maxWidth) ctx.fillText(text, x, y, maxWidth);
    else ctx.fillText(text, x, y);
  }

  function star(ctx, x, y, r, angle, color, outline) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = angle + (i * Math.PI) / 5;
      const d = r * (i % 2 ? 0.56 : 1);
      pts.push([x + Math.sin(a) * d, y - Math.cos(a) * d]);
    }
    path(ctx, pts, color, outline, r * 0.18);
  }

  function twinkle(ctx, x, y, r, color) {
    path(
      ctx,
      [
        [x, y - r],
        [x + r * 0.14, y, x + r * 0.8, y],
        [x, y + r * 0.16, x, y + r],
        [x - r * 0.14, y, x - r * 0.8, y],
        [x, y - r * 0.16, x, y - r]
      ],
      color
    );
  }

  function cloud(ctx, x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    path(
      ctx,
      [
        [-76, 0],
        [-88, -5, -78, -28, -55, -26],
        [-51, -62, -6, -66, 6, -36],
        [20, -47, 39, -40, 43, -22],
        [69, -30, 91, -3, 71, 0]
      ],
      color
    );
    ctx.restore();
  }

  function sky(ctx, view, horizon, time) {
    const x = view.x,
      y = view.y;
    const bottom = y + view.h;
    const g = gradient(ctx, y, bottom, '#359dfa', '#b9ecff');
    g.addColorStop(0.37, '#70d9ff');
    g.addColorStop(0.72, '#cfF5ff');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, view.w, view.h);

    // Sunbeams behind the pilot, fading towards the edge of the sky.
    const rays = gradient(ctx, y, horizon, 'rgba(255,255,255,.02)', 'rgba(255,255,255,.19)');
    for (let i = -5; i <= 5; i++) {
      path(
        ctx,
        [
          [195, horizon],
          [158 + i * 117, y],
          [212 + i * 117, y]
        ],
        rays
      );
    }
    const drift = 12 * Math.sin(time * 0.45);
    cloud(ctx, 8 + drift, y + 96, 0.73, 'rgba(255,255,255,0.31)');
    cloud(ctx, 380 + drift, y + 153, 0.9, 'rgba(255,255,255,0.36)');
    cloud(ctx, 304 - drift, y + 53, 0.35, 'rgba(255,255,255,0.33)');
    cloud(ctx, 86 - drift, horizon - 112, 0.49, 'rgba(255,255,255,0.44)');

    // Layered cloud banks. Extend the banks into the margins of wider screens.
    for (let layer = 0; layer < 3; layer++) {
      const base = horizon + layer * 34;
      const color = ['#a4ebff', '#d5f7ff', white][layer];
      ctx.fillStyle = color;
      ctx.fillRect(x, base, view.w, Math.max(0, bottom - base));
      for (let i = Math.floor(x / 58) - 1; i <= Math.ceil((x + view.w) / 58); i++) {
        const cx = i * 58 + (layer % 2) * 29;
        const lift = Math.min(1, Math.abs(cx - 195) / 175);
        const r = 38 + 18 * (1 + Math.cos(i * 3 + layer * 2)) + lift * 58;
        oval(ctx, cx, base + 15, r * 0.83, r, color);
      }
    }
    const haze = gradient(ctx, horizon + 58, bottom, 'rgba(255,255,255,0.00)', '#a3dfff');
    ctx.fillStyle = haze;
    ctx.fillRect(x, horizon + 58, view.w, bottom - horizon - 58);
    for (let i = Math.floor(x / 100); i <= Math.ceil((x + view.w) / 100); i++) {
      oval(ctx, i * 100, bottom + 28, 86, 60 + 26 * Math.cos(i * 1.6), 'rgba(255,255,255,0.50)');
    }
  }

  function title(ctx, y, scale) {
    ctx.save();
    ctx.translate(195, y);
    ctx.scale(scale, scale);
    ctx.font = '900 73px ' + fonts;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    // Draw each outline pass across the whole word so the characters interlock.
    const letters = '箭箭脱困';
    const outline = '#174587';
    const fills = [gradient(ctx, -32, 29, white, '#def8ff'), gradient(ctx, -32, 29, '#fff472', '#ffbe25')];
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < letters.length; i++) {
        ctx.save();
        ctx.translate((i - 1.5) * 71, [3, -4, -5, 2][i]);
        ctx.rotate([-0.12, -0.045, 0.03, 0.11][i]);
        ctx.lineWidth = [16, 15, 11, 0.4][pass];
        ctx.strokeStyle = [outline, outline, outline, fills[i >> 1]][pass];
        ctx.strokeText(letters[i], 0, [6, 3, 0, 0][pass]);
        if (pass === 3) {
          ctx.fillStyle = fills[i >> 1];
          ctx.fillText(letters[i], 0, 0);
        }
        ctx.restore();
      }
    }
    // Flight wings on the small English wordmark.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      path(
        ctx,
        [
          [79, 48],
          [120, 44],
          [118, 52, 106, 53],
          [103, 60, 90, 60],
          [80, 60]
        ],
        white,
        outline,
        3
      );
      path(
        ctx,
        [
          [89, 54],
          [106, 53]
        ],
        null,
        outline,
        2
      );
      ctx.restore();
    }
    box(ctx, -88, 40, 176, 26, 13, outline);
    label(ctx, 'A R R O W   E S C A P E   P O P', 0, 53, 11, white, 900);
    ctx.restore();
  }

  function kitten(ctx, time, sad) {
    // Flying scarf and ears
    const flutter = Math.sin(time * 5) * 4;
    path(
      ctx,
      [
        [-27, 25],
        [-60, 11, -60, 36 + flutter, -91, 17 + flutter],
        [-83, 35],
        [-96, 41],
        [-62, 57 + flutter, -55, 28, -25, 43]
      ],
      '#ff5961',
      ink,
      3
    );
    path(
      ctx,
      [
        [-77, 36 + flutter],
        [-63, 38, -48, 23, -35, 31]
      ],
      null,
      '#ffb084',
      3
    );
    const face = [
      [-45, -9],
      [-49, -29, -48, -50, -42, -54],
      [-37, -57, -20, -45, -14, -39],
      [1, -43, 14, -40, 20, -38],
      [29, -46, 42, -52, 45, -48],
      [49, -44, 47, -20, 46, -9],
      [60, 23, 32, 36, 3, 36],
      [-35, 36, -60, 25, -45, -9]
    ];
    path(ctx, face, gradient(ctx, -5, 35, '#fffdf5', '#ffe3bc'), ink, 3.6);
    path(
      ctx,
      [
        [-41, -26],
        [-42, -41, -39, -46],
        [-30, -41, -25, -34]
      ],
      '#ff9e99'
    );
    path(
      ctx,
      [
        [29, -32],
        [36, -39, 41, -41],
        [42, -33, 41, -23]
      ],
      '#ff9e99'
    );
    // Leather goggles with brass rims and reflected sky
    ctx.save();
    ctx.rotate(-0.07);
    box(ctx, -50, -28, 100, 12, 5, '#c67443', ink, 3);
    for (const x of [-20, 20]) {
      oval(ctx, x, -30, 19, 16, '#ffb139', ink, 3);
      oval(ctx, x, -31, 14, 11, gradient(ctx, -42, -19, '#2478ce', '#7ef5ff'), ink, 2.5);
      path(
        ctx,
        [
          [x - 9, -31],
          [x - 5, -37, x + 1, -37]
        ],
        null,
        white,
        3.5
      );
      oval(ctx, x + 6, -36, 1.8, 1.8, white);
    }
    ctx.restore();
    for (const s of [-1, 1]) {
      const x = 6 + s * 19;
      oval(ctx, 6 + s * 31, 12, 7.8, 4.6, '#ffafa0');
      if (sad || time % 4.8 > 4.63) {
        path(
          ctx,
          [
            [x - 5, 4],
            [x, 4 + (sad ? s * 3 : -6)],
            [x + 5, 4]
          ],
          null,
          ink,
          3
        );
      } else {
        oval(ctx, x, 3, 5.1, 7.2, ink);
        oval(ctx, x - 1, 0, 1.9, 2.3, white);
      }
      for (const dy of [0, 7])
        path(
          ctx,
          [
            [s * 43, 9 + dy],
            [s * 55, 6 + dy * 1.9]
          ],
          null,
          ink,
          2.4
        );
    }
    if (!sad)
      path(
        ctx,
        [
          [0, 12],
          [2, 27, 12, 25, 13, 12]
        ],
        '#f57876',
        ink,
        2
      );
    path(
      ctx,
      [
        [-4, 10],
        [2, 17, 6, 10],
        [10, 16, 16, 10]
      ],
      null,
      ink,
      2.4
    );
    path(
      ctx,
      [
        [3, 7],
        [9, 7],
        [6, 10]
      ],
      ink,
      ink,
      1.8
    );
    box(ctx, -37, 30, 76, 16, 8, '#fd4b58', ink, 3);
    path(
      ctx,
      [
        [-25, 35],
        [3, 39, 26, 35]
      ],
      null,
      '#ff9973',
      3
    );
  }

  function pilot(ctx, x, y, scale, time, sad) {
    ctx.save();
    ctx.translate(x, y + 4 * Math.sin(time * 2.4));
    ctx.scale(scale, scale);
    ctx.rotate(-0.11 + 0.025 * Math.sin(time * 2.4));
    // Tailplane, far wing and wheel
    path(
      ctx,
      [
        [-85, 56],
        [-107, 13, -99, 10],
        [-85, 3, -68, 23, -55, 45]
      ],
      '#fd5860',
      ink,
      3.5
    );
    path(
      ctx,
      [
        [-94, 21],
        [-81, 17]
      ],
      null,
      '#ffdc5a',
      6
    );
    path(
      ctx,
      [
        [24, 51],
        [62, 19, 94, 27, 78, 46],
        [52, 59]
      ],
      '#ffb828',
      ink,
      3
    );
    path(
      ctx,
      [
        [29, 73],
        [22, 91]
      ],
      null,
      ink,
      7
    );
    oval(ctx, 22, 91, 11, 11, '#465874', ink, 3);
    oval(ctx, 22, 91, 4.5, 4.5, '#b0dbf8');
    kitten(ctx, time, sad);
    // Fuselage, go-faster stripe and glossy nose
    const shell = [
      [-94, 44],
      [-60, 39, -31, 43, -5, 42],
      [31, 41, 54, 29, 68, 40],
      [81, 55, 71, 78, 61, 82],
      [2, 109, -75, 69, -94, 55],
      [-99, 52, -99, 46, -94, 44]
    ];
    path(ctx, shell, gradient(ctx, 40, 89, '#ff8157', '#f52f4a'), ink, 3.6);
    path(
      ctx,
      [
        [-85, 52],
        [-25, 65, 27, 52, 64, 49],
        [61, 61],
        [-20, 75, -63, 61, -85, 52]
      ],
      '#ffdc43'
    );
    path(
      ctx,
      [
        [48, 39],
        [64, 30, 73, 39, 75, 46],
        [84, 68, 70, 87, 49, 86],
        [62, 67, 48, 39]
      ],
      gradient(ctx, 37, 88, '#fff5dc', '#bfdeef'),
      ink,
      3.2
    );
    path(
      ctx,
      [
        [62, 45],
        [66, 52, 66, 56]
      ],
      null,
      white,
      4
    );
    star(ctx, 27, 62, 13, 0.21, white, '#eb4e31');
    // Near wing
    path(
      ctx,
      [
        [-4, 66],
        [10, 67, 14, 75, 6, 81],
        [-25, 98, -59, 94, -74, 89],
        [-81, 86, -78, 78, -69, 77]
      ],
      gradient(ctx, 66, 94, '#fff16a', '#ffa71e'),
      ink,
      3.4
    );
    path(
      ctx,
      [
        [-65, 82],
        [-22, 75]
      ],
      null,
      '#fffbc5',
      4
    );
    // Paws on the cockpit rim
    for (const px of [-30, 27]) {
      oval(ctx, px, 42, 11, 8.5, '#fff8e8', ink, 2.8);
      path(
        ctx,
        [
          [px - 3, 46],
          [px - 3, 49]
        ],
        null,
        '#db9968',
        1.8
      );
      path(
        ctx,
        [
          [px + 3, 46],
          [px + 3, 49]
        ],
        null,
        '#db9968',
        1.8
      );
    }
    // Spinning propeller
    ctx.translate(81, 61);
    ctx.rotate(-0.1);
    oval(ctx, 0, 0, 13, 51, 'rgba(255,255,255,0.30)');
    const spin = time * 18;
    for (const s of [-1, 1]) {
      const u = Math.sin(spin) * 9 * s,
        v = Math.cos(spin) * 41 * s;
      path(
        ctx,
        [
          [0, 0],
          [u, v]
        ],
        null,
        ink,
        10
      );
      path(
        ctx,
        [
          [0, 0],
          [u, v]
        ],
        null,
        '#5188bc',
        5.5
      );
      path(
        ctx,
        [
          [u * 0.81, v * 0.81],
          [u, v]
        ],
        null,
        '#ffdd44',
        5.5
      );
    }
    oval(ctx, 2, 0, 11, 10, '#ffb324', ink, 3);
    oval(ctx, 4, -3, 4, 2.5, '#fff3ac');
    ctx.restore();
  }

  // All icons use a 32 × 32 coordinate space and a common outline.
  function icon(ctx, name, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(size / 32, size / 32);
    const c = color || ink;
    const yellow = '#ffcd36';
    function line(points, w, stroke) {
      path(ctx, points, null, stroke || c, w || 3);
    }
    switch (name) {
      case 'back':
        line(
          [
            [0, -10],
            [-11, 0],
            [0, 10]
          ],
          4
        );
        line(
          [
            [-9, 0],
            [12, 0]
          ],
          4
        );
        break;
      case 'sound':
      case 'muted':
        path(
          ctx,
          [
            [-13, -5],
            [-8, -5],
            [0, -12],
            [0, 12],
            [-8, 5],
            [-13, 5]
          ],
          c,
          c,
          2.5
        );
        if (name === 'sound') {
          line([
            [5, -5],
            [10, 0, 5, 5]
          ]);
          line([
            [9, -10],
            [19, 0, 9, 10]
          ]);
        } else {
          line([
            [6, -4],
            [14, 4]
          ]);
          line([
            [6, 4],
            [14, -4]
          ]);
        }
        break;
      case 'help':
        line(
          [
            [-7, -6],
            [-6, -15, 8, -14, 7, -6],
            [7, -1, 0, -2, 0, 4]
          ],
          4.5
        );
        oval(ctx, 0, 11, 2.7, 2.7, c);
        break;
      case 'play':
        path(
          ctx,
          [
            [-8, -11],
            [11, 0],
            [-8, 11]
          ],
          c,
          c,
          5
        );
        break;
      case 'calendar':
        box(ctx, -13, -11, 26, 25, 5, white, c, 2.5);
        box(ctx, -12, -10, 24, 8, 3, '#ff5961');
        for (const x of [-6, 6])
          line(
            [
              [x, -14],
              [x, -8]
            ],
            3
          );
        star(ctx, 0, 5.5, 6, 0, yellow, '#ec8216');
        break;
      case 'heart':
      case 'empty':
        path(
          ctx,
          [
            [0, 13],
            [-27, -3, -9, -20, 0, -9],
            [10, -20, 26, -3, 0, 13]
          ],
          name === 'heart' ? gradient(ctx, -13, 12, '#ff8997', '#ff345f') : '#d1e8fc',
          c,
          2.2
        );
        line(
          [
            [-9, -4],
            [-9, -7, -6, -7]
          ],
          2.6,
          white
        );
        break;
      case 'clock':
        oval(ctx, 0, 1, 12, 12, white, c, 2.8);
        line([
          [0, -6],
          [0, 1],
          [5, 4]
        ]);
        break;
      case 'leaf':
        path(
          ctx,
          [
            [-7, 8],
            [-19, -12, 4, -6, 12, -14],
            [15, 4, 6, 16, -7, 8]
          ],
          '#58de88',
          c,
          2.3
        );
        line(
          [
            [-12, 14],
            [4, -2]
          ],
          2.3
        );
        line(
          [
            [-4, 6],
            [-4, 1]
          ],
          2
        );
        break;
      case 'ice':
        for (let i = 0; i < 6; i++) {
          ctx.rotate(tau / 6);
          line(
            [
              [0, 0],
              [0, -13]
            ],
            4.3,
            c
          );
          line(
            [
              [-4, -10],
              [0, -6],
              [4, -10]
            ],
            3.7,
            c
          );
        }
        for (let i = 0; i < 6; i++) {
          ctx.rotate(tau / 6);
          line(
            [
              [0, 0],
              [0, -13]
            ],
            2,
            '#7af4ff'
          );
          line(
            [
              [-4, -10],
              [0, -6],
              [4, -10]
            ],
            1.6,
            '#7af4ff'
          );
        }
        break;
      case 'lock':
        box(ctx, -7, -14, 14, 18, 7, null, c, 5);
        box(ctx, -7, -14, 14, 18, 7, null, '#e5f1ff', 2);
        box(ctx, -12, -4, 24, 18, 4, color ? white : '#cc94ff', c, 2.5);
        oval(ctx, 0, 3, 3.2, 3.2, c);
        line(
          [
            [0, 4],
            [0, 9]
          ],
          3
        );
        break;
      case 'key':
        ctx.rotate(-0.78);
        oval(ctx, 0, -7, 8, 8, null, c, 5);
        line(
          [
            [0, 1],
            [0, 15]
          ],
          5
        );
        line(
          [
            [0, 12],
            [6, 12]
          ],
          4
        );
        break;
      case 'crown':
        path(
          ctx,
          [
            [-11, 10],
            [-14, -8],
            [-6, 0],
            [0, -12],
            [6, 0],
            [14, -8],
            [11, 10]
          ],
          yellow,
          c,
          2.3
        );
        box(ctx, -11, 8, 22, 5, 2, '#ffa029', c, 2);
        oval(ctx, 0, 2, 2.6, 3.3, '#ff5570');
        for (const x of [-14, 0, 14]) oval(ctx, x, x ? -8 : -12, 2.1, 2.1, yellow, c, 1.5);
        break;
      case 'hint':
        path(
          ctx,
          [
            [-5, 8],
            [-5, 4, -11, 4, -11, -4],
            [-11, -18, 11, -18, 11, -4],
            [11, 4, 5, 4, 5, 8]
          ],
          yellow,
          c,
          2.4
        );
        box(ctx, -5.5, 7, 11, 6, 3, '#8ba9db', c, 2);
        line(
          [
            [-6, -5],
            [-6, -9, -2, -9]
          ],
          2.8,
          white
        );
        line(
          [
            [-3, 0],
            [0, 3],
            [3, 0]
          ],
          2
        );
        break;
      case 'hammer':
        ctx.rotate(0.7);
        box(ctx, -3.5, -3, 7, 20, 3, '#ffbe4a', c, 2.4);
        box(ctx, -13, -12, 26, 13, 3, '#fa6579', c, 2.4);
        box(ctx, -7, -13, 14, 15, 2, '#ff975d', c, 2);
        line(
          [
            [-4, -9],
            [2, -9]
          ],
          2,
          white
        );
        break;
      case 'shuffle':
        for (const s of [-1, 1]) {
          const pts = [
            [-13, s * 8],
            [-3, s * 8, 3, -s * 8, 11, -s * 8]
          ];
          line(pts, 7);
          line(pts, 3.2, '#ca94ff');
          path(
            ctx,
            [
              [8, -s * 13],
              [15, -s * 8],
              [8, -s * 3]
            ],
            '#ca94ff',
            c,
            2
          );
        }
        break;
      case 'restart':
        ctx.beginPath();
        ctx.arc(0, 1, 10, -2.48, 2.7);
        paint(ctx, null, c, 7);
        paint(ctx, null, '#63dfff', 3);
        path(
          ctx,
          [
            [-13, -4],
            [-10, -14],
            [-3, -5]
          ],
          '#63dfff',
          c,
          2.3
        );
        break;
      case 'bolt':
        path(
          ctx,
          [
            [2, -15],
            [-12, 2],
            [-2, 2],
            [-5, 15],
            [12, -4],
            [2, -4]
          ],
          yellow,
          c,
          2.4
        );
        break;
    }
    ctx.restore();
  }

  const art = { ink, box, oval, label, path, gradient, star, twinkle, sky, title, pilot, icon };
  if (typeof module !== 'undefined' && module.exports) module.exports = art;
  else {
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.Art = art;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
