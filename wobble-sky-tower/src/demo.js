import { TowerPhysics, WORLD_WIDTH, BASE_TOP_Y } from './physics.js?v=6d45bcd27242';

const steps = [
  ['plank', 5, -103, '左右拖动，让木梁对准底座'],
  ['brick', 3, 80, '旋转积木，让宽的一面朝下'],
  ['square', 1, -56, '对准下方积木的中心']
];

export class TowerDemo {
  constructor() {
    this.physics = new TowerPhysics();
    this.frame = 0;
    this.paused = false;
    this.caption = document.getElementById('demo-action');
    this.progress = document.getElementById('demo-progress');
    this.overlay = document.getElementById('demo-overlay');
    this.overlay.classList.remove('hidden');
    document.getElementById('demo-pause').textContent = '暂停';
    this.update();
  }

  replay() {
    this.frame = 0;
    this.paused = false;
    this.update();
  }

  update() {
    if (this.paused) return;
    const step = Math.floor(this.frame / 210);
    const tick = this.frame % 210;
    if (!this.frame) this.physics.reset();
    const [shapeId, paletteIndex, offset, message] = steps[step];
    if (!tick) {
      this.craneY = this.physics.getTowerMetrics().highestY - 164;
      this.currentSpec = { shapeId, materialId: 'wood', paletteIndex, angle: 0 };
      this.fallingBody = null;
      this.caption.textContent = message;
    }
    const progress = Math.min(1, tick / 76);
    const ease = 0.5 + 0.5 * Math.cos(progress * Math.PI);
    this.aimX = WORLD_WIDTH / 2 + offset * ease;
    if (this.currentSpec && step === 1) this.currentSpec.angle = (-Math.PI * ease) / 2;
    if (tick === 80) this.caption.textContent = '点「放下积木」，等它落稳';
    if (tick === 106) {
      this.fallingBody = this.physics.spawnFallingBlock(this.currentSpec, this.aimX, this.craneY);
      this.currentSpec = null;
    }
    this.physics.step(1000 / 60);
    if (tick === 162) {
      this.fallingBody.blockMeta.isSettled = true;
      this.fallingBody = null;
      this.caption.textContent = step === 2 ? '叠得越高，得分倍率越高' : '绿点靠近中心，塔就更稳';
    }
    this.progress.style.transform = 'scaleX(' + this.frame / (210 * steps.length) + ')';
    this.frame = (this.frame + 1) % (210 * steps.length);
  }

  render(renderer) {
    const h = renderer.viewH;
    renderer.render(
      {
        isDemo: true,
        physics: this.physics,
        metrics: this.physics.getTowerMetrics(),
        cameraY: BASE_TOP_Y - 137 - h * 0.5,
        cameraZoom: Math.min(1.16, h / 750),
        phase: this.currentSpec ? 'AIMING' : 'FALLING',
        currentSpec: this.currentSpec,
        fallingBody: this.fallingBody,
        aimX: this.aimX,
        craneY: this.craneY,
        windForce: 0,
        skyBalloons: [],
        particles: [],
        floatingTexts: [],
        nextCheckpointMeters: 12,
        bestHeightMeters: 0
      },
      this.frame / 60
    );
  }
}
