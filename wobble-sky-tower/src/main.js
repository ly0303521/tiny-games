// Main game state machine, controls, props, scoring, sky balloons, checkpoints, and UI binding

import { TowerDemo } from './demo.js?v=d7950c0dadfb';
import { sound } from './audio.js?v=0fe60063b55d';
import {
  SHAPES,
  MATERIALS,
  createBlockSpec,
  getBaseScoreForSpec,
  drawSpecPreview
} from './blocks.js?v=673960c0483a';
import {
  TowerPhysics,
  WORLD_WIDTH,
  GROUND_Y,
  BASE_TOP_Y,
  PIXELS_PER_METER
} from './physics.js?v=6d45bcd27242';
import { GameRenderer } from './renderer.js?v=735009ffb623';

const STORAGE_KEY = 'wobble_sky_tower_best_v1';
const CHECKPOINT_STEP_METERS = 12;

class WobbleSkyTowerGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new GameRenderer(this.canvas);
    this.physics = new TowerPhysics({
      onImpact: (body, pt, intensity) => this.handleImpact(body, pt, intensity),
      onGlueWeld: (glueBody, targetBody, pt) => this.handleGlueWeld(glueBody, targetBody, pt)
    });

    this.dom = this.bindDom();
    this.best = this.loadBest();
    this.updateTitleBest();

    // Game state
    this.phase = 'TITLE'; // TITLE | AIMING | FALLING | GAMEOVER
    this.score = 0;
    this.hearts = 3;
    this.maxHearts = 3;
    this.placedCount = 0;
    this.combo = 0;
    this.maxSizeMult = 1.0;
    this.nextCheckpointMeters = CHECKPOINT_STEP_METERS;

    this.props = { reroll: 3, glue: 2, slab: 2, undo: 2 };
    this.undoStack = [];

    this.currentSpec = null;
    this.nextSpec = null;
    this.fallingBody = null;
    this.settleTimer = 0;
    this.fallElapsed = 0;

    // Crane / Aiming state
    this.aimX = WORLD_WIDTH / 2;
    this.targetAimX = WORLD_WIDTH / 2;
    this.craneY = BASE_TOP_Y - 220;

    // Camera state
    this.cameraY = 0;
    this.targetCameraY = 0;
    this.cameraZoom = 1;
    this.targetCameraZoom = 1;
    this.overviewMode = false;
    this.shake = 0;

    // Dynamic world extras
    this.skyBalloons = [];
    this.particles = [];
    this.floatingTexts = [];
    this.windForce = 0;
    this.windTimer = 0;
    this.metrics = this.physics.getTowerMetrics();

    // Pointer dragging state
    this.dragging = false;
    this.dragStartX = 0;
    this.dragOriginAimX = WORLD_WIDTH / 2;
    this.pendingRefillProp = null;

    this.bindEvents();
    this.handleResize();
    this.syncCameraImmediate();

    // Fixed-timestep loop
    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    requestAnimationFrame((t) => this.loop(t));
  }

  bindDom() {
    return {
      hud: document.getElementById('hud'),
      dock: document.getElementById('control-dock'),
      titleOverlay: document.getElementById('title-overlay'),
      gameoverOverlay: document.getElementById('gameover-overlay'),
      rerollModal: document.getElementById('reroll-modal'),
      rerollOptions: document.getElementById('reroll-options'),
      refillModal: document.getElementById('refill-modal'),
      refillEmoji: document.getElementById('refill-emoji'),
      refillTitle: document.getElementById('refill-title'),
      refillDesc: document.getElementById('refill-desc'),
      refillProgressWrap: document.getElementById('refill-progress-wrap'),
      refillProgressBar: document.getElementById('refill-progress-bar'),
      btnRefillWatch: document.getElementById('btn-refill-watch'),
      btnRefillCancel: document.getElementById('btn-refill-cancel'),
      toast: document.getElementById('toast-banner'),
      hudScore: document.getElementById('hud-score'),
      hudHeight: document.getElementById('hud-height'),
      hudHeightMult: document.getElementById('hud-height-mult'),
      hudSizeLabel: document.getElementById('hud-size-label'),
      hudSizeMult: document.getElementById('hud-size-mult'),
      hudHearts: document.getElementById('hud-hearts'),
      nextCanvas: document.getElementById('next-preview-canvas'),
      nextMatBadge: document.getElementById('next-mat-badge'),
      activeBlockBar: document.getElementById('active-block-bar'),
      activeBlockName: document.getElementById('active-block-name'),
      activeBlockBonus: document.getElementById('active-block-bonus'),
      activeGlueTag: document.getElementById('active-glue-tag'),
      windPill: document.getElementById('wind-pill'),
      windIcon: document.getElementById('wind-icon'),
      windText: document.getElementById('wind-text'),
      btnStart: document.getElementById('btn-start'),
      btnRestart: document.getElementById('btn-restart'),
      btnSavePostcard: document.getElementById('btn-save-postcard'),
      btnOverview: document.getElementById('btn-overview'),
      btnMute: document.getElementById('btn-mute'),
      btnRotLeft: document.getElementById('btn-rotate-left'),
      btnRotRight: document.getElementById('btn-rotate-right'),
      btnDrop: document.getElementById('btn-drop'),
      btnRerollCancel: document.getElementById('btn-reroll-cancel'),
      titleBestScore: document.getElementById('title-best-score'),
      titleBestHeight: document.getElementById('title-best-height'),
      goScore: document.getElementById('go-score'),
      goHeight: document.getElementById('go-height'),
      goBlocks: document.getElementById('go-blocks'),
      goWidth: document.getElementById('go-width'),
      goTitleBadge: document.getElementById('go-title-badge'),
      goNewRecord: document.getElementById('go-new-record'),
      postcardCanvas: document.getElementById('postcard-canvas'),
      propBtns: {
        reroll: document.getElementById('prop-reroll'),
        glue: document.getElementById('prop-glue'),
        slab: document.getElementById('prop-slab'),
        undo: document.getElementById('prop-undo')
      },
      propCounts: {
        reroll: document.getElementById('count-reroll'),
        glue: document.getElementById('count-glue'),
        slab: document.getElementById('count-slab'),
        undo: document.getElementById('count-undo')
      }
    };
  }

  loadBest() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { score: 0, height: 0 };
  }

  saveBest(score, height) {
    let isNew = false;
    if (score > this.best.score) {
      this.best.score = score;
      isNew = true;
    }
    if (height > this.best.height) {
      this.best.height = Number(height.toFixed(1));
      isNew = true;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.best));
    } catch {}
    this.updateTitleBest();
    return isNew;
  }

  updateTitleBest() {
    this.dom.titleBestScore.textContent = this.best.score.toLocaleString();
    this.dom.titleBestHeight.textContent = `${this.best.height.toFixed(1)}m`;
  }

  bindEvents() {
    window.addEventListener('resize', () => this.handleResize());

    document.getElementById('btn-demo').addEventListener('click', () => {
      this.dom.titleOverlay.classList.add('hidden');
      this.demo = new TowerDemo();
    });
    document.getElementById('demo-back').addEventListener('click', () => {
      this.demo.overlay.classList.add('hidden');
      this.demo = null;
      this.dom.titleOverlay.classList.remove('hidden');
    });
    document.getElementById('demo-replay').addEventListener('click', () => {
      this.demo.replay();
      document.getElementById('demo-pause').textContent = '暂停';
    });
    document.getElementById('demo-pause').addEventListener('click', (event) => {
      this.demo.paused = !this.demo.paused;
      event.currentTarget.textContent = this.demo.paused ? '继续' : '暂停';
    });
    document.getElementById('demo-start').addEventListener('click', () => this.startGame());
    this.dom.btnStart.addEventListener('click', () => this.startGame());
    this.dom.btnRestart.addEventListener('click', () => this.startGame());

    this.dom.btnRotLeft.addEventListener('click', () => this.rotateCurrent(-Math.PI / 2));
    this.dom.btnRotRight.addEventListener('click', () => this.rotateCurrent(Math.PI / 2));
    this.dom.btnDrop.addEventListener('click', () => this.dropCurrentBlock());

    this.dom.btnOverview.addEventListener('click', () => this.toggleOverview());
    this.dom.btnMute.addEventListener('click', () => {
      const muted = sound.toggleMute();
      this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    // Props
    Object.entries(this.dom.propBtns).forEach(([key, btn]) => {
      btn.addEventListener('click', () => this.triggerProp(key));
    });

    this.dom.btnRerollCancel.addEventListener('click', () => {
      this.dom.rerollModal.classList.add('hidden');
    });

    this.dom.btnRefillCancel.addEventListener('click', () => {
      this.dom.refillModal.classList.add('hidden');
      this.pendingRefillProp = null;
    });

    this.dom.btnRefillWatch.addEventListener('click', () => this.runSimulatedAdRefill());

    this.dom.btnSavePostcard.addEventListener('click', () => this.downloadPostcard());

    // Pointer aiming on canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'AIMING' || this.overviewMode) return;
      this.canvas.setPointerCapture(e.pointerId);
      this.dragging = true;
      this.dragStartX = e.clientX;
      this.dragOriginAimX = this.targetAimX;
      // Also allow tapping directly to move gently toward tap X
      const rect = this.canvas.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * WORLD_WIDTH;
      this.targetAimX = this.clampAimX(relX);
      this.dragOriginAimX = this.targetAimX;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.phase !== 'AIMING' || this.overviewMode) return;
      const rect = this.canvas.getBoundingClientRect();
      const dxWorld = ((e.clientX - this.dragStartX) / rect.width) * WORLD_WIDTH;
      this.targetAimX = this.clampAimX(this.dragOriginAimX + dxWorld);
    });

    const endDrag = () => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    // Keyboard shortcuts for smooth desktop testing
    window.addEventListener('keydown', (e) => {
      if (this.demo || (this.phase === 'TITLE' && e.target.tagName === 'BUTTON')) return;
      if (this.phase === 'TITLE' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        this.startGame();
        return;
      }
      if (this.phase !== 'AIMING') return;
      if (!this.dom.rerollModal.classList.contains('hidden')) return;
      if (!this.dom.refillModal.classList.contains('hidden')) return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.targetAimX = this.clampAimX(this.targetAimX - 18);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.targetAimX = this.clampAimX(this.targetAimX + 18);
      } else if (e.code === 'KeyQ') {
        this.rotateCurrent(-Math.PI / 2);
      } else if (e.code === 'KeyR' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.rotateCurrent(Math.PI / 2);
      } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
        e.preventDefault();
        this.dropCurrentBlock();
      } else if (e.key === '1') {
        this.triggerProp('reroll');
      } else if (e.key === '2') {
        this.triggerProp('glue');
      } else if (e.key === '3') {
        this.triggerProp('slab');
      } else if (e.key === '4') {
        this.triggerProp('undo');
      }
    });
  }

  clampAimX(x) {
    return Math.max(54, Math.min(WORLD_WIDTH - 54, x));
  }

  handleResize() {
    const wrap = document.getElementById('stage-wrap');
    const rect = wrap.getBoundingClientRect();
    this.renderer.resize(rect.width, rect.height);
    this.updateCameraTargets();
  }

  startGame() {
    if (this.demo) {
      this.demo.overlay.classList.add('hidden');
      this.demo = null;
    }
    sound.ensureContext();
    sound.propUse();

    this.physics.reset();
    this.phase = 'AIMING';
    this.score = 0;
    this.hearts = this.maxHearts;
    this.placedCount = 0;
    this.combo = 0;
    this.maxSizeMult = 1.0;
    this.nextCheckpointMeters = CHECKPOINT_STEP_METERS;
    this.props = { reroll: 3, glue: 2, slab: 2, undo: 2 };
    this.undoStack = [];
    this.fallingBody = null;
    this.settleTimer = 0;
    this.fallElapsed = 0;
    this.overviewMode = false;
    this.particles = [];
    this.floatingTexts = [];
    this.windForce = 0;
    this.physics.windForce = 0;
    this.skyBalloons = [];

    this.metrics = this.physics.getTowerMetrics();
    this.aimX = WORLD_WIDTH / 2;
    this.targetAimX = WORLD_WIDTH / 2;

    // Friendly opening pieces: start with a sturdy plank or brick
    this.currentSpec = createBlockSpec(0, 0, { shapeId: 'plank', materialId: 'wood' });
    this.nextSpec = createBlockSpec(1, 0, { excludeShape: 'plank' });

    this.spawnBalloonsAhead();

    // Update UI visibility
    this.dom.titleOverlay.classList.add('hidden');
    this.dom.gameoverOverlay.classList.add('hidden');
    this.dom.rerollModal.classList.add('hidden');
    this.dom.refillModal.classList.add('hidden');
    this.dom.hud.classList.remove('hidden');
    this.dom.dock.classList.remove('hidden');
    this.dom.activeBlockBar.classList.remove('hidden');
    this.dom.btnOverview.classList.remove('active');

    this.updateHud();
    this.handleResize();
    this.syncCameraImmediate();
    this.showToast('✨ 左右拖动对准，点击放下开始造塔！');
  }

  rotateCurrent(deltaRad) {
    if (this.phase !== 'AIMING' || !this.currentSpec || this.overviewMode) return;
    this.currentSpec.angle = (this.currentSpec.angle || 0) + deltaRad;
    sound.rotate();
  }

  dropCurrentBlock() {
    if (this.phase !== 'AIMING' || !this.currentSpec) return;
    if (this.overviewMode) {
      this.toggleOverview();
      return;
    }

    // Save undo snapshot right before dropping!
    this.undoStack.push({
      physics: this.physics.serialize(),
      score: this.score,
      hearts: this.hearts,
      placedCount: this.placedCount,
      combo: this.combo,
      nextCheckpointMeters: this.nextCheckpointMeters,
      currentSpec: { ...this.currentSpec },
      nextSpec: { ...this.nextSpec },
      skyBalloons: this.skyBalloons.map((b) => ({ ...b }))
    });
    if (this.undoStack.length > 10) this.undoStack.shift();

    this.physics.wakeAll();
    this.fallingBody = this.physics.spawnFallingBlock(this.currentSpec, this.aimX, this.craneY);
    this.phase = 'FALLING';
    this.settleTimer = 0;
    this.fallElapsed = 0;
    sound.drop();
    this.updateHud();
  }

  // ==================== PROPS ====================
  triggerProp(propKey) {
    if (this.phase === 'TITLE' || this.phase === 'GAMEOVER') return;

    if (propKey === 'undo') {
      if (this.undoStack.length === 0) {
        this.showToast('还没有可以撤回的步骤哦');
        return;
      }
      if (this.props.undo <= 0) {
        this.openRefillModal('undo');
        return;
      }
      this.props.undo--;
      const snap = this.undoStack.pop();
      this.physics.restore(snap.physics);
      this.score = snap.score;
      this.hearts = snap.hearts;
      this.placedCount = snap.placedCount;
      this.combo = snap.combo;
      this.nextCheckpointMeters = snap.nextCheckpointMeters;
      this.currentSpec = { ...snap.currentSpec };
      this.nextSpec = { ...snap.nextSpec };
      this.skyBalloons = snap.skyBalloons.map((b) => ({ ...b }));
      this.fallingBody = null;
      this.phase = 'AIMING';
      this.metrics = this.physics.getTowerMetrics();
      sound.undo();
      this.showToast('⏪ 时光倒流！已回到上一步');
      this.updateHud();
      return;
    }

    // Other props require AIMING phase
    if (this.phase !== 'AIMING' || !this.currentSpec) {
      this.showToast('请等当前积木落稳后再用道具');
      return;
    }

    if (this.props[propKey] <= 0) {
      this.openRefillModal(propKey);
      return;
    }

    if (propKey === 'reroll') {
      this.openRerollModal();
    } else if (propKey === 'glue') {
      if (this.currentSpec.isGlued) {
        this.showToast('这块积木已经涂满超级胶水啦！');
        return;
      }
      this.props.glue--;
      this.currentSpec.isGlued = true;
      sound.propUse();
      this.spawnBurst(this.aimX, this.craneY, '#ffbe2e', 14);
      this.showToast('🍯 已涂超级胶水！落地接触瞬间焊死');
      this.updateHud();
    } else if (propKey === 'slab') {
      if (this.currentSpec.shapeId === 'wide_slab') {
        this.showToast('已经是万能大平板啦！');
        return;
      }
      this.props.slab--;
      this.currentSpec = {
        shapeId: 'wide_slab',
        materialId: 'wood',
        paletteIndex: 0,
        angle: 0,
        isGlued: this.currentSpec.isGlued
      };
      sound.propUse();
      this.spawnBurst(this.aimX, this.craneY, '#7bd9b0', 14);
      this.showToast('🧱 变身万能大平板！铺平塔顶神器');
      this.updateHud();
    }
  }

  openRerollModal() {
    const choices = [];
    const usedShapes = new Set([this.currentSpec.shapeId]);
    for (let i = 0; i < 3; i++) {
      // Guarantee at least one stable beam/brick choice so reroll always feels awesome!
      let spec;
      if (i === 0) {
        const friendly = ['plank', 'brick', 'trapezoid', 'arch'].filter((s) => !usedShapes.has(s));
        const pick = friendly[Math.floor(Math.random() * friendly.length)] || 'plank';
        spec = createBlockSpec(this.placedCount, this.metrics.heightMeters, { shapeId: pick });
      } else {
        spec = createBlockSpec(this.placedCount, this.metrics.heightMeters, {
          excludeShape: this.currentSpec.shapeId
        });
      }
      usedShapes.add(spec.shapeId);
      choices.push(spec);
    }

    this.dom.rerollOptions.innerHTML = '';
    choices.forEach((spec) => {
      const btn = document.createElement('button');
      btn.className = 'reroll-choice';
      const cv = document.createElement('canvas');
      cv.width = 76;
      cv.height = 60;
      const nameEl = document.createElement('span');
      nameEl.className = 'reroll-choice-name';
      nameEl.textContent = SHAPES[spec.shapeId].name;
      const metaEl = document.createElement('span');
      metaEl.className = 'reroll-choice-meta';
      const mat = MATERIALS[spec.materialId];
      metaEl.textContent = `${mat.icon} ${mat.name} +${getBaseScoreForSpec(spec)}`;
      metaEl.style.background = mat.badgeBg;
      metaEl.style.color = mat.badgeColor;

      btn.append(cv, nameEl, metaEl);
      drawSpecPreview(cv, spec);

      btn.addEventListener('click', () => {
        this.props.reroll--;
        this.currentSpec = { ...spec, isGlued: this.currentSpec.isGlued };
        this.dom.rerollModal.classList.add('hidden');
        sound.propUse();
        this.spawnBurst(this.aimX, this.craneY, '#a5c8f6', 14);
        this.showToast(`🎲 已切换为 ${mat.name}·${SHAPES[spec.shapeId].name}`);
        this.updateHud();
      });

      this.dom.rerollOptions.appendChild(btn);
    });

    this.dom.rerollModal.classList.remove('hidden');
  }

  openRefillModal(propKey) {
    const info = {
      reroll: { emoji: '🎲', name: '重选积木' },
      glue: { emoji: '🍯', name: '超级胶水' },
      slab: { emoji: '🧱', name: '万能大平板' },
      undo: { emoji: '⏪', name: '时光倒流' }
    }[propKey];
    this.pendingRefillProp = propKey;
    this.dom.refillEmoji.textContent = info.emoji;
    this.dom.refillTitle.textContent = `「${info.name}」用完啦`;
    this.dom.refillDesc.textContent = '模拟微信小游戏激励广告（1.2秒），免费领取 +2 个道具！';
    this.dom.refillProgressWrap.classList.add('hidden');
    this.dom.refillProgressBar.style.width = '0%';
    this.dom.btnRefillWatch.disabled = false;
    this.dom.btnRefillWatch.textContent = '🎬 模拟领道具 (+2)';
    this.dom.refillModal.classList.remove('hidden');
  }

  runSimulatedAdRefill() {
    if (!this.pendingRefillProp) return;
    this.dom.btnRefillWatch.disabled = true;
    this.dom.btnRefillWatch.textContent = '正在领取奖励...';
    this.dom.refillProgressWrap.classList.remove('hidden');

    const start = performance.now();
    const duration = 1200;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      this.dom.refillProgressBar.style.width = `${Math.round(p * 100)}%`;
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        const key = this.pendingRefillProp;
        this.props[key] += 2;
        this.pendingRefillProp = null;
        this.dom.refillModal.classList.add('hidden');
        sound.milestone();
        this.showToast('🎁 领取成功！道具 +2');
        this.updateHud();
      }
    };
    requestAnimationFrame(tick);
  }

  toggleOverview() {
    if (this.phase === 'TITLE' || this.phase === 'GAMEOVER') return;
    this.overviewMode = !this.overviewMode;
    this.dom.btnOverview.classList.toggle('active', this.overviewMode);
    this.updateCameraTargets();
  }

  // ==================== PHYSICS CALLBACKS & SCORING ====================
  handleImpact(body, contact, intensity) {
    sound.impact(body.blockMeta?.materialId || 'wood', intensity);
    if (intensity > 0.22) {
      this.spawnBurst(contact.x, contact.y, '#fff6e3', Math.round(4 + intensity * 6), 'circle', 3.5);
      if (intensity > 0.65) {
        this.shake = Math.max(this.shake, intensity * 5.5);
      }
    }
  }

  handleGlueWeld(glueBody, targetBody, pt) {
    sound.glueStick();
    this.spawnBurst(pt.x, pt.y, '#ffbe2e', 16, 'circle', 4.5);
    this.addFloatingText('🍯 焊牢啦!', pt.x, pt.y - 20, '#d97706', 15);
  }

  getHeightMultiplier(heightMeters) {
    return Number((1 + Math.floor(heightMeters / 10) * 0.25).toFixed(2));
  }

  getSizeMultiplier(spanPx) {
    // Rewards wide, grand architectures!
    if (spanPx >= 260) return { mult: 1.8, label: '宏伟巨构' };
    if (spanPx >= 210) return { mult: 1.5, label: '宽广气派' };
    if (spanPx >= 155) return { mult: 1.25, label: '稳重宽厚' };
    return { mult: 1.0, label: '紧凑' };
  }

  spawnBalloonsAhead() {
    const topAlt = this.metrics.heightMeters;
    const minNeededY = BASE_TOP_Y - (topAlt + 18) * PIXELS_PER_METER;
    const highestExisting = this.skyBalloons.reduce((minY, b) => Math.min(minY, b.y), BASE_TOP_Y - 120);
    let nextY = highestExisting - 150;
    const colors = [
      { color: '#ff7d96', stroke: '#d64b68' },
      { color: '#5cc8ff', stroke: '#2c8fc7' },
      { color: '#ffb84d', stroke: '#cf7d15' },
      { color: '#5cd6a9', stroke: '#299b72' }
    ];

    while (nextY > minNeededY - 180) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const offsetX = side * (78 + Math.random() * 68); // Entices widening/cantilevering!
      const c = colors[Math.floor(Math.random() * colors.length)];
      const rewardProp = Math.random() < 0.38;
      this.skyBalloons.push({
        id: `bal_${Date.now()}_${Math.random()}`,
        x: Math.max(52, Math.min(WORLD_WIDTH - 52, WORLD_WIDTH / 2 + offsetX)),
        y: nextY,
        radius: 20,
        bonus: rewardProp ? 120 : 180,
        rewardProp,
        color: c.color,
        stroke: c.stroke,
        phase: Math.random() * Math.PI * 2
      });
      nextY -= 165 + Math.random() * 65;
    }
  }

  checkBalloonCollisions() {
    for (let i = this.skyBalloons.length - 1; i >= 0; i--) {
      const bal = this.skyBalloons[i];
      let popped = false;
      for (const body of this.physics.blocks) {
        if (!body.blockMeta) continue;
        const dx = body.position.x - bal.x;
        const dy = body.position.y - bal.y;
        const approxR = Math.max(
          (body.bounds.max.x - body.bounds.min.x) * 0.45,
          (body.bounds.max.y - body.bounds.min.y) * 0.45
        );
        if (Math.hypot(dx, dy) < bal.radius + approxR) {
          popped = true;
          break;
        }
      }
      if (popped) {
        this.skyBalloons.splice(i, 1);
        sound.balloonPop();
        this.score += bal.bonus;
        this.spawnBurst(bal.x, bal.y, bal.color, 20, 'rect', 6);

        if (bal.rewardProp) {
          const keys = ['reroll', 'glue', 'slab', 'undo'];
          const pick = keys[Math.floor(Math.random() * keys.length)];
          const names = { reroll: '重选', glue: '胶水', slab: '大平板', undo: '撤回' };
          this.props[pick]++;
          this.addFloatingText(`🎁 +1 ${names[pick]}!`, bal.x, bal.y - 12, '#e65b3d', 16);
          this.showToast(`🎈 戳破气球！获得「${names[pick]}」道具 +1`);
        } else {
          this.addFloatingText(`🎈 +${bal.bonus}`, bal.x, bal.y - 12, '#ff6b4a', 18);
        }
        this.updateHud();
      }
    }
  }

  checkFallenBlocks() {
    const fell = [];
    const fallLimitY = GROUND_Y + 90;
    for (const body of this.physics.blocks) {
      if (body.isStatic) continue;
      if (body.position.y > fallLimitY || body.position.x < -120 || body.position.x > WORLD_WIDTH + 120) {
        fell.push(body);
      }
    }

    if (fell.length === 0) return;

    let activeFell = false;
    for (const b of fell) {
      if (b === this.fallingBody) activeFell = true;
      this.physics.removeBlock(b);
    }

    this.combo = 0;
    this.hearts = Math.max(0, this.hearts - fell.length);
    this.shake = Math.max(this.shake, 10);
    sound.heartLost();
    this.addFloatingText(`💔 -${fell.length}`, WORLD_WIDTH / 2, this.cameraY + 210, '#e53935', 22);

    this.metrics = this.physics.getTowerMetrics();
    this.updateHud();

    if (this.hearts <= 0) {
      this.triggerGameOver();
      return;
    }

    if (activeFell) {
      this.fallingBody = null;
      this.advanceToNextBlock();
    }
  }

  onBlockSettled(body) {
    body.blockMeta.isSettled = true;
    this.placedCount++;
    this.combo++;

    // Recalculate metrics after settling
    this.metrics = this.physics.getTowerMetrics();
    const hMult = this.getHeightMultiplier(this.metrics.heightMeters);
    const sizeInfo = this.getSizeMultiplier(this.metrics.spanPx);
    if (sizeInfo.mult > this.maxSizeMult) this.maxSizeMult = sizeInfo.mult;

    // Flatness precision bonus
    const modAngle = Math.abs(body.angle % (Math.PI / 2));
    const flatDelta = Math.min(modAngle, Math.PI / 2 - modAngle);
    const isPerfect = flatDelta < 0.055;
    const comboBonus = this.combo >= 3 ? Math.round(15 * (this.combo - 2)) : 0;

    const gained = Math.round(body.blockMeta.baseScore * hMult * sizeInfo.mult) + (isPerfect ? 25 : 0) + comboBonus;
    this.score += gained;

    sound.settle(this.combo);
    this.spawnBurst(body.position.x, body.position.y, '#ffb72c', 14, 'star', 7);
    this.addFloatingText(
      `+${gained}`,
      body.position.x,
      body.bounds.min.y - 12,
      body.blockMeta.materialId === 'gold' ? '#c97a00' : '#ff6b4a',
      20
    );

    if (isPerfect && this.placedCount > 1) {
      this.addFloatingText('✨ 稳稳落定!', body.position.x, body.bounds.min.y - 34, '#24a87e', 13);
    }

    // Check Foundation Solidification Checkpoint!
    if (this.metrics.heightMeters >= this.nextCheckpointMeters) {
      const cutoffY = BASE_TOP_Y - (this.nextCheckpointMeters - 4.5) * PIXELS_PER_METER;
      const locked = this.physics.solidifyBelow(cutoffY);
      const cpBonus = this.nextCheckpointMeters * 20;
      this.score += cpBonus;
      sound.milestone();
      this.spawnBurst(WORLD_WIDTH / 2, this.metrics.highestY, '#ffd761', 26, 'rect', 6);
      this.showToast(
        locked > 0
          ? `🏆 突破 ${this.nextCheckpointMeters}m！底层 ${locked} 块镀金固化 +${cpBonus}分`
          : `🏆 突破 ${this.nextCheckpointMeters}m 里程碑！+${cpBonus}分`
      );
      // Reward a free reroll at every second checkpoint!
      if (this.nextCheckpointMeters % (CHECKPOINT_STEP_METERS * 2) === 0) {
        this.props.reroll++;
      }
      this.nextCheckpointMeters += CHECKPOINT_STEP_METERS;
    }

    this.spawnBalloonsAhead();
    this.updateWind();
    this.fallingBody = null;
    this.advanceToNextBlock();
  }

  advanceToNextBlock() {
    this.currentSpec = this.nextSpec;
    this.nextSpec = createBlockSpec(this.placedCount + 1, this.metrics.heightMeters, {
      excludeShape: this.currentSpec.shapeId
    });
    this.phase = 'AIMING';
    this.updateCameraTargets();
    this.updateHud();
  }

  updateWind() {
    // Gentle breeze starts above 18m for extra fun
    if (this.metrics.heightMeters < 18) {
      this.windForce = 0;
      this.physics.windForce = 0;
      this.dom.windPill.classList.add('hidden');
      return;
    }
    const dir = Math.random() < 0.5 ? -1 : 1;
    const strength = Math.min(0.00028, 0.00009 + (this.metrics.heightMeters - 18) * 0.0000045);
    const active = Math.random() < 0.65;
    this.windForce = active ? dir * strength : 0;
    this.physics.windForce = this.windForce;

    if (active) {
      this.dom.windPill.classList.remove('hidden');
      this.dom.windIcon.textContent = dir > 0 ? '🌬️→' : '←🌬️';
      this.dom.windText.textContent = strength > 0.00018 ? '高空清风' : '微风拂面';
    } else {
      this.dom.windPill.classList.add('hidden');
    }
  }

  triggerGameOver() {
    this.phase = 'GAMEOVER';
    this.fallingBody = null;
    this.overviewMode = false;
    sound.gameOver();

    const finalHeight = this.metrics.heightMeters;
    const isNewRecord = this.saveBest(this.score, finalHeight);

    this.dom.hud.classList.add('hidden');
    this.dom.dock.classList.add('hidden');
    this.dom.activeBlockBar.classList.add('hidden');
    this.dom.windPill.classList.add('hidden');
    this.dom.rerollModal.classList.add('hidden');
    this.dom.refillModal.classList.add('hidden');

    this.dom.goScore.textContent = this.score.toLocaleString();
    this.dom.goHeight.textContent = `${finalHeight.toFixed(1)}m`;
    this.dom.goBlocks.textContent = `${this.metrics.settledCount}块`;
    this.dom.goWidth.textContent = `×${this.maxSizeMult.toFixed(2)}`;
    this.dom.goTitleBadge.textContent = this.computeRankTitle(finalHeight, this.maxSizeMult, this.metrics.settledCount);
    this.dom.goNewRecord.classList.toggle('hidden', !isNewRecord);

    // Draw panoramic tower postcard
    this.renderer.renderPostcard(this.dom.postcardCanvas, {
      physics: this.physics,
      metrics: this.metrics
    });

    this.dom.gameoverOverlay.classList.remove('hidden');
    this.handleResize();
  }

  computeRankTitle(height, sizeMult, count) {
    if (height >= 55) return '🌌 巴别塔总设计师';
    if (height >= 36 && sizeMult >= 1.5) return '🏰 天空城建筑大师';
    if (height >= 32) return '☁️ 穿云造塔宗师';
    if (sizeMult >= 1.5) return '🏛️ 稳如泰山奠基王';
    if (height >= 18) return '⚖️ 牛顿的头号对手';
    if (count >= 6) return '🪵 治愈系叠叠达人';
    return '🌱 初出茅庐搭积木手';
  }

  downloadPostcard() {
    const link = document.createElement('a');
    link.download = `wobble-sky-tower-${Math.round(this.score)}.png`;
    link.href = this.dom.postcardCanvas.toDataURL('image/png');
    link.click();
    this.showToast('📸 明信片已保存！');
  }

  // ==================== CAMERA & HUD ====================
  updateCameraTargets() {
    const vh = this.renderer.viewH;
    this.craneY = Math.min(BASE_TOP_Y - 210, this.metrics.highestY - 175);

    if (this.overviewMode) {
      const topY = Math.min(BASE_TOP_Y - 220, this.metrics.highestY - 80);
      const bottomY = GROUND_Y + 40;
      const neededH = bottomY - topY;
      this.targetCameraZoom = Math.max(0.32, Math.min(1, (vh - 40) / neededH));
      const midY = (topY + bottomY) / 2;
      this.targetCameraY = midY - vh / 2;
    } else {
      this.targetCameraZoom = 1;
      // Keep crane cleanly below top HUD (~145px down from top) and show tower below
      const desiredTop = this.craneY - 158;
      const maxCamY = GROUND_Y + 65 - vh;
      this.targetCameraY = Math.min(maxCamY, desiredTop);
    }
  }

  syncCameraImmediate() {
    this.updateCameraTargets();
    this.cameraY = this.targetCameraY;
    this.cameraZoom = this.targetCameraZoom;
  }

  updateHud() {
    const h = this.metrics.heightMeters;
    const hMult = this.getHeightMultiplier(h);
    const sizeInfo = this.getSizeMultiplier(this.metrics.spanPx);

    this.dom.hudScore.textContent = this.score.toLocaleString();
    this.dom.hudHeight.textContent = `${h.toFixed(1)}m`;
    this.dom.hudHeightMult.textContent = `×${hMult}`;
    this.dom.hudSizeLabel.textContent = sizeInfo.label;
    this.dom.hudSizeMult.textContent = `×${sizeInfo.mult}`;

    // Hearts
    let heartsHtml = '';
    for (let i = 0; i < this.maxHearts; i++) {
      heartsHtml += `<span class="${i < this.hearts ? '' : 'heart-lost'}">❤️</span>`;
    }
    this.dom.hudHearts.innerHTML = heartsHtml;

    // Next block preview
    if (this.nextSpec) {
      drawSpecPreview(this.dom.nextCanvas, this.nextSpec);
      const mat = MATERIALS[this.nextSpec.materialId];
      this.dom.nextMatBadge.textContent = `${mat.icon} ${mat.name}`;
      this.dom.nextMatBadge.style.background = mat.badgeBg;
      this.dom.nextMatBadge.style.color = mat.badgeColor;
    }

    // Active block info bar
    if (this.currentSpec) {
      const mat = MATERIALS[this.currentSpec.materialId];
      const shp = SHAPES[this.currentSpec.shapeId];
      this.dom.activeBlockName.textContent = `${mat.icon} ${mat.name} · ${shp.name}`;
      this.dom.activeBlockBonus.textContent = `基础 +${getBaseScoreForSpec(this.currentSpec)}`;
      this.dom.activeGlueTag.classList.toggle('hidden', !this.currentSpec.isGlued);
    }

    // Action buttons enabled state
    const canAct = this.phase === 'AIMING' && !this.overviewMode;
    this.dom.btnRotLeft.disabled = !canAct;
    this.dom.btnRotRight.disabled = !canAct;
    this.dom.btnDrop.disabled = !canAct;

    // Prop counts & styling
    Object.entries(this.props).forEach(([key, count]) => {
      const btn = this.dom.propBtns[key];
      const badge = this.dom.propCounts[key];
      badge.textContent = count > 0 ? count : '+';
      btn.classList.toggle('empty', count <= 0);
      btn.classList.toggle('armed', key === 'glue' && Boolean(this.currentSpec?.isGlued));
    });
  }

  showToast(msg) {
    this.dom.toast.textContent = msg;
    this.dom.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.dom.toast.classList.add('hidden');
    }, 2400);
  }

  spawnBurst(x, y, color, count = 12, shape = 'circle', size = 4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 145;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        color,
        shape,
        size: size * (0.65 + Math.random() * 0.7),
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 8,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8
      });
    }
  }

  addFloatingText(text, x, y, color = '#ff6b4a', size = 18) {
    this.floatingTexts.push({
      text,
      x,
      y,
      color,
      size,
      life: 1.05,
      maxLife: 1.05
    });
  }

  // ==================== MAIN LOOP ====================
  update(dtSec) {
    // Smooth aiming & camera follow
    this.aimX += (this.targetAimX - this.aimX) * Math.min(1, dtSec * 16);
    this.updateCameraTargets();
    this.cameraY += (this.targetCameraY - this.cameraY) * Math.min(1, dtSec * 6.5);
    this.cameraZoom += (this.targetCameraZoom - this.cameraZoom) * Math.min(1, dtSec * 7.5);
    this.shake = Math.max(0, this.shake - dtSec * 28);

    // Update particles & floating texts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 290 * dtSec;
      p.rot += p.vrot * dtSec;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dtSec;
      ft.y -= 36 * dtSec;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.phase === 'TITLE' || this.phase === 'GAMEOVER') return;

    // Step physics at fixed 60fps
    this.physics.step(1000 / 60);
    this.checkBalloonCollisions();
    this.checkFallenBlocks();
    if (this.phase === 'GAMEOVER') return;

    // Live metrics refresh
    this.metrics = this.physics.getTowerMetrics();

    if (this.phase === 'FALLING' && this.fallingBody) {
      this.fallElapsed += dtSec;
      const body = this.fallingBody;
      const spd = Math.hypot(body.velocity.x, body.velocity.y);
      const ang = Math.abs(body.angularVelocity);
      const { maxSpeed, maxAng } = this.physics.getMaxMotion(body);

      // Consider settled when the dropped block and tower are calm (or welded cleanly!)
      const calm =
        (spd < 0.32 && ang < 0.028 && maxSpeed < 0.65 && maxAng < 0.045) ||
        (body.blockMeta.isWelded && this.fallElapsed > 0.45 && spd < 0.45) ||
        (this.fallElapsed > 3.6 && spd < 1.1);

      if (this.fallElapsed > 0.25 && calm) {
        this.settleTimer += dtSec;
        if (this.settleTimer >= 0.65) {
          this.onBlockSettled(body);
        }
      } else {
        this.settleTimer = Math.max(0, this.settleTimer - dtSec * 1.5);
      }
    }
  }

  loop(now) {
    const dtMs = Math.min(50, now - this.lastFrameTime);
    this.lastFrameTime = now;
    this.accumulator += dtMs;

    const FIXED = 1000 / 60;
    while (this.accumulator >= FIXED) {
      if (this.demo) this.demo.update();
      else this.update(FIXED / 1000);
      this.accumulator -= FIXED;
    }

    if (this.demo) this.demo.render(this.renderer);
    else this.renderer.render(
      {
        phase: this.phase,
        physics: this.physics,
        metrics: this.metrics,
        currentSpec: this.currentSpec,
        fallingBody: this.fallingBody,
        aimX: this.aimX,
        craneY: this.craneY,
        cameraY: this.cameraY,
        cameraZoom: this.cameraZoom,
        overviewMode: this.overviewMode,
        shake: this.shake,
        windForce: this.windForce,
        nextCheckpointMeters: this.nextCheckpointMeters,
        bestHeightMeters: this.best.height,
        skyBalloons: this.skyBalloons,
        particles: this.particles,
        floatingTexts: this.floatingTexts
      },
      now / 1000
    );

    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__towerGame = new WobbleSkyTowerGame();
});
