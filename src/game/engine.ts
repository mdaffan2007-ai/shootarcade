import {ArcadeAudio} from './sound';
import {
  Difficulty,
  Enemy,
  EnemyType,
  FloatingScore,
  GameState,
  HudSnapshot,
  InputState,
  Particle,
  Player,
  PowerUp,
  PowerUpType,
  Projectile,
  Star,
} from './types';

export const CANVAS_WIDTH = 720;
export const CANVAS_HEIGHT = 600;
const HIGH_SCORE_STORAGE_KEY = 'starward_arcade_high_score';

interface DifficultyTuning {
  startingLives: number;
  enemyFireRateMultiplier: number;
  enemySpeedMultiplier: number;
  diveChanceMultiplier: number;
  scoreMultiplier: number;
}

const DIFFICULTY_TUNING: Record<Difficulty, DifficultyTuning> = {
  CASUAL: {
    startingLives: 4,
    enemyFireRateMultiplier: 0.72,
    enemySpeedMultiplier: 0.82,
    diveChanceMultiplier: 0.65,
    scoreMultiplier: 1,
  },
  ARCADE: {
    startingLives: 3,
    enemyFireRateMultiplier: 1,
    enemySpeedMultiplier: 1,
    diveChanceMultiplier: 1,
    scoreMultiplier: 1,
  },
  HARDCORE: {
    startingLives: 2,
    enemyFireRateMultiplier: 1.42,
    enemySpeedMultiplier: 1.25,
    diveChanceMultiplier: 1.5,
    scoreMultiplier: 1.5,
  },
};

export class StarwardEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: ArcadeAudio;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onPlayerImpact?: () => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudSyncAccumulator = 0;

  private gameState: GameState = 'TITLE_MENU';
  private difficulty: Difficulty = 'ARCADE';

  private score = 0;
  private highScore = 0;
  private wave = 1;
  private lives = 3;
  private combo = 1;
  private comboTimer = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private enemiesDefeated = 0;
  private waveBannerTimer = 0;

  private formationOffsetX = 0;
  private formationDir = 1;
  private formationDescent = 0;
  private saucerTimer = 14;
  private diveTimer = 4.5;
  private nextEnemyId = 1;

  private player: Player;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private powerUps: PowerUp[] = [];
  private particles: Particle[] = [];
  private floatingScores: FloatingScore[] = [];
  private stars: Star[] = [];

  private input: InputState = {left: false, right: false, fire: false};
  private pointerTargetX: number | null = null;
  private reducedMotion = false;

  constructor(
    canvas: HTMLCanvasElement,
    audio: ArcadeAudio,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onPlayerImpact?: () => void,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to initialize 2D canvas context');
    }
    this.ctx = context;
    this.audio = audio;
    this.onHudUpdate = onHudUpdate;
    this.onPlayerImpact = onPlayerImpact;

    this.highScore = this.loadHighScore();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.player = this.createInitialPlayer();
    this.initStars();
    this.emitHudSnapshot();
  }

  private loadHighScore(): number {
    try {
      const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveHighScore(value: number): void {
    try {
      window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage quota or private mode failures
    }
  }

  private createInitialPlayer(): Player {
    return {
      x: CANVAS_WIDTH / 2,
      y: CANVAS_HEIGHT - 54,
      width: 40,
      height: 30,
      speed: 380,
      cooldown: 0,
      invulnerableTimer: 0,
      hasShield: false,
      twinShotTimer: 0,
      rapidFireTimer: 0,
      thrusterPhase: 0,
    };
  }

  private initStars(): void {
    this.stars = [];
    for (let i = 0; i < 75; i += 1) {
      const layer = i % 3;
      this.stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        size: layer === 0 ? 1.1 : layer === 1 ? 1.7 : 2.3,
        speed: layer === 0 ? 18 : layer === 1 ? 38 : 66,
        alpha: layer === 0 ? 0.28 : layer === 1 ? 0.5 : 0.78,
      });
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.render();

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    if (this.gameState === 'TITLE_MENU') {
      this.lives = DIFFICULTY_TUNING[difficulty].startingLives;
      this.emitHudSnapshot();
    }
  }

  public getDifficulty(): Difficulty {
    return this.difficulty;
  }

  public getGameState(): GameState {
    return this.gameState;
  }

  public setInput(partial: Partial<InputState>): void {
    this.input = {...this.input, ...partial};
  }

  public setPointerTarget(canvasX: number | null): void {
    this.pointerTargetX = canvasX;
  }

  public startNewGame(): void {
    this.audio.unlock();
    const tuning = DIFFICULTY_TUNING[this.difficulty];
    this.score = 0;
    this.wave = 1;
    this.lives = tuning.startingLives;
    this.combo = 1;
    this.comboTimer = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.enemiesDefeated = 0;
    this.projectiles = [];
    this.powerUps = [];
    this.particles = [];
    this.floatingScores = [];
    this.player = this.createInitialPlayer();
    this.saucerTimer = 14;
    this.spawnWave(1);
    this.gameState = 'PLAYING';
    this.emitHudSnapshot();
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      this.emitHudSnapshot();
    } else if (this.gameState === 'PAUSED') {
      this.gameState = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.emitHudSnapshot();
    }
  }

  public returnToTitle(): void {
    this.gameState = 'TITLE_MENU';
    this.enemies = [];
    this.projectiles = [];
    this.powerUps = [];
    this.particles = [];
    this.floatingScores = [];
    this.lives = DIFFICULTY_TUNING[this.difficulty].startingLives;
    this.emitHudSnapshot();
  }

  private spawnWave(waveNum: number): void {
    this.enemies = [];
    this.formationOffsetX = 0;
    this.formationDir = 1;
    this.formationDescent = 0;
    this.waveBannerTimer = 2.0;
    this.diveTimer = Math.max(2.0, 4.8 - waveNum * 0.25);

    const cols = Math.min(9, 7 + Math.floor((waveNum - 1) / 2));
    const rows = Math.min(5, 4 + Math.floor((waveNum - 1) / 3));
    const spacingX = 58;
    const spacingY = 46;
    const startX = (CANVAS_WIDTH - (cols - 1) * spacingX) / 2;
    const startY = 76;

    for (let r = 0; r < rows; r += 1) {
      let type: EnemyType = 'SCOUT';
      let hp = 1;
      let points = 100;
      let width = 30;
      let height = 22;

      if (r === 0) {
        type = 'CRUISER';
        hp = waveNum >= 4 ? 3 : 2;
        points = 500;
        width = 36;
        height = 26;
      } else if (r === 1 || (rows >= 5 && r === 2)) {
        type = 'BOMBER';
        hp = 1;
        points = 250;
        width = 32;
        height = 24;
      }

      for (let c = 0; c < cols; c += 1) {
        const bx = startX + c * spacingX;
        const by = startY + r * spacingY;
        this.enemies.push({
          id: this.nextEnemyId++,
          type,
          x: bx,
          y: by,
          baseX: bx,
          baseY: by,
          width,
          height,
          hp,
          maxHp: hp,
          points,
          hitFlash: 0,
          fireCooldown: 1.4 + Math.random() * 4.2,
          diving: false,
          divePhase: 0,
          diveVx: 0,
          diveVy: 0,
          saucerDir: 1,
        });
      }
    }
  }

  private update(dt: number): void {
    // Always animate ambient starfield unless reduced motion is set
    const starMultiplier = this.reducedMotion
      ? 0.15
      : this.gameState === 'PLAYING'
        ? 1
        : 0.35;

    for (const star of this.stars) {
      star.y += star.speed * starMultiplier * dt;
      if (star.y > CANVAS_HEIGHT) {
        star.y = -2;
        star.x = Math.random() * CANVAS_WIDTH;
      }
    }

    if (this.gameState !== 'PLAYING') {
      return;
    }

    const tuning = DIFFICULTY_TUNING[this.difficulty];

    // Timers
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt, tuning);
    this.updateProjectiles(dt);
    this.updatePowerUps(dt);
    this.updateParticles(dt);
    this.updateFloatingScores(dt);

    // Check wave completion
    const activeFormationOrDivers = this.enemies.filter(
      (e) => e.type !== 'SAUCER',
    );
    if (activeFormationOrDivers.length === 0) {
      this.wave += 1;
      this.score += Math.round(250 * this.wave * tuning.scoreMultiplier);
      this.updateHighScore();
      this.audio.playWaveClear();
      this.spawnWave(this.wave);
      this.emitHudSnapshot();
      return;
    }

    // Periodic HUD sync for power-up timers
    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.1) {
      this.hudSyncAccumulator = 0;
      this.emitHudSnapshot();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.thrusterPhase += dt * 18;
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
    if (p.invulnerableTimer > 0) {
      p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
    }
    if (p.twinShotTimer > 0) {
      p.twinShotTimer = Math.max(0, p.twinShotTimer - dt);
    }
    if (p.rapidFireTimer > 0) {
      p.rapidFireTimer = Math.max(0, p.rapidFireTimer - dt);
    }

    let moveDir = 0;
    if (this.input.left) moveDir -= 1;
    if (this.input.right) moveDir += 1;

    if (moveDir !== 0) {
      p.x += moveDir * p.speed * dt;
      this.pointerTargetX = null;
    } else if (this.pointerTargetX !== null) {
      const diff = this.pointerTargetX - p.x;
      if (Math.abs(diff) > 2) {
        const step = Math.sign(diff) * Math.min(Math.abs(diff), p.speed * 1.45 * dt);
        p.x += step;
      }
    }

    const margin = p.width / 2 + 14;
    p.x = Math.max(margin, Math.min(CANVAS_WIDTH - margin, p.x));

    if (this.input.fire && p.cooldown <= 0) {
      this.firePlayerWeapon();
    }
  }

  private firePlayerWeapon(): void {
    const p = this.player;
    const isRapid = p.rapidFireTimer > 0;
    const isTwin = p.twinShotTimer > 0;

    p.cooldown = isRapid ? 0.125 : 0.24;

    if (isTwin) {
      this.projectiles.push(
        {
          x: p.x - 11,
          y: p.y - 16,
          vx: 0,
          vy: -560,
          width: 3.5,
          height: 14,
          fromPlayer: true,
          color: '#34d399',
        },
        {
          x: p.x + 11,
          y: p.y - 16,
          vx: 0,
          vy: -560,
          width: 3.5,
          height: 14,
          fromPlayer: true,
          color: '#34d399',
        },
      );
      this.shotsFired += 2;
    } else {
      this.projectiles.push({
        x: p.x,
        y: p.y - 18,
        vx: 0,
        vy: -560,
        width: 4,
        height: 15,
        fromPlayer: true,
        color: isRapid ? '#fbbf24' : '#10b981',
      });
      this.shotsFired += 1;
    }

    this.audio.playLaser(isTwin);
  }

  private updateEnemies(dt: number, tuning: DifficultyTuning): void {
    // Spawn bonus command saucer periodically
    this.saucerTimer -= dt;
    if (this.saucerTimer <= 0) {
      this.saucerTimer = 17 + Math.random() * 10;
      const fromLeft = Math.random() < 0.5;
      this.enemies.push({
        id: this.nextEnemyId++,
        type: 'SAUCER',
        x: fromLeft ? -30 : CANVAS_WIDTH + 30,
        y: 38,
        baseX: 0,
        baseY: 38,
        width: 44,
        height: 20,
        hp: 1,
        maxHp: 1,
        points: 1000,
        hitFlash: 0,
        fireCooldown: 999,
        diving: false,
        divePhase: 0,
        diveVx: 0,
        diveVy: 0,
        saucerDir: fromLeft ? 1 : -1,
      });
    }

    const formationEnemies = this.enemies.filter(
      (e) => e.type !== 'SAUCER' && !e.diving,
    );

    // Escalate formation horizontal speed as fewer enemies remain
    const remainingRatio = Math.max(0.25, formationEnemies.length / 36);
    const waveSpeedBoost = 1 + (this.wave - 1) * 0.1;
    const marchSpeed =
      (42 + (1 - remainingRatio) * 78) *
      waveSpeedBoost *
      tuning.enemySpeedMultiplier;

    this.formationOffsetX += this.formationDir * marchSpeed * dt;

    // Check formation bounds
    let hitEdge = false;
    for (const e of formationEnemies) {
      const worldX = e.baseX + this.formationOffsetX;
      if (
        (this.formationDir > 0 && worldX + e.width / 2 > CANVAS_WIDTH - 24) ||
        (this.formationDir < 0 && worldX - e.width / 2 < 24)
      ) {
        hitEdge = true;
        break;
      }
    }

    if (hitEdge) {
      this.formationDir *= -1;
      this.formationDescent = Math.min(130, this.formationDescent + 10);
    }

    // Trigger occasional diving attack
    this.diveTimer -= dt * tuning.diveChanceMultiplier;
    if (this.diveTimer <= 0 && formationEnemies.length > 0) {
      this.diveTimer = Math.max(1.8, 4.6 - this.wave * 0.25);
      const candidates = formationEnemies.filter(
        (e) => e.type === 'BOMBER' || e.type === 'SCOUT',
      );
      if (candidates.length > 0) {
        const diver = candidates[Math.floor(Math.random() * candidates.length)];
        diver.diving = true;
        diver.divePhase = 0;
        const dx = this.player.x - diver.x;
        diver.diveVx = Math.max(-130, Math.min(130, dx * 0.55));
        diver.diveVy = (185 + this.wave * 12) * tuning.enemySpeedMultiplier;
      }
    }

    const enemyProjSpeed =
      (235 + Math.min(120, (this.wave - 1) * 16)) *
      tuning.enemySpeedMultiplier;

    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.type === 'SAUCER') {
        e.x += e.saucerDir * 145 * dt;
        if (
          (e.saucerDir > 0 && e.x > CANVAS_WIDTH + 50) ||
          (e.saucerDir < 0 && e.x < -50)
        ) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.diving) {
        e.divePhase += dt * 4.5;
        e.x += (e.diveVx + Math.sin(e.divePhase) * 95) * dt;
        e.y += e.diveVy * dt;

        // Fire once mid-dive
        e.fireCooldown -= dt * 2;
        if (e.fireCooldown <= 0 && e.y < CANVAS_HEIGHT - 160) {
          e.fireCooldown = 2.2;
          this.spawnEnemyProjectile(e.x, e.y + 12, 0, enemyProjSpeed * 1.1);
        }

        if (e.y > CANVAS_HEIGHT + 30) {
          e.diving = false;
          e.y = -24;
          e.x = e.baseX + this.formationOffsetX;
        }
      } else {
        e.x = e.baseX + this.formationOffsetX;
        const targetY = e.baseY + this.formationDescent;
        e.y += (targetY - e.y) * Math.min(1, dt * 8);

        // Enemy firing logic
        e.fireCooldown -=
          dt * tuning.enemyFireRateMultiplier * (1 + (this.wave - 1) * 0.08);
        if (e.fireCooldown <= 0) {
          e.fireCooldown = 2.6 + Math.random() * 4.5;
          // Only fire if no friendly enemy directly blocks below
          const blocked = formationEnemies.some(
            (other) =>
              other.id !== e.id &&
              Math.abs(other.x - e.x) < 28 &&
              other.y > e.y,
          );
          if (!blocked && Math.random() < 0.65) {
            const aimVx =
              e.type === 'BOMBER'
                ? Math.max(-70, Math.min(70, (this.player.x - e.x) * 0.28))
                : 0;
            this.spawnEnemyProjectile(e.x, e.y + 14, aimVx, enemyProjSpeed);
          }
        }
      }

      // Check direct collision with player
      if (
        this.rectsOverlap(
          e.x - e.width * 0.42,
          e.y - e.height * 0.42,
          e.width * 0.84,
          e.height * 0.84,
          this.player.x - this.player.width * 0.4,
          this.player.y - this.player.height * 0.4,
          this.player.width * 0.8,
          this.player.height * 0.8,
        )
      ) {
        this.spawnEnemyDefeatEffect(e);
        this.enemies.splice(i, 1);
        this.damagePlayer();
        continue;
      }

      // If formation descends all the way into player defense line
      if (!e.diving && e.y + e.height / 2 >= this.player.y - 14) {
        this.damagePlayer();
        this.formationDescent = Math.max(0, this.formationDescent - 45);
      }
    }
  }

  private spawnEnemyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
  ): void {
    this.projectiles.push({
      x,
      y,
      vx,
      vy,
      width: 4.5,
      height: 11,
      fromPlayer: false,
      color: '#ef4444',
    });
  }

  private updateProjectiles(dt: number): void {
    const tuning = DIFFICULTY_TUNING[this.difficulty];

    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (proj.y < -24 || proj.y > CANVAS_HEIGHT + 24) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.fromPlayer) {
        let hit = false;
        for (let j = this.enemies.length - 1; j >= 0; j -= 1) {
          const e = this.enemies[j];
          if (
            this.rectsOverlap(
              proj.x - proj.width / 2,
              proj.y - proj.height / 2,
              proj.width,
              proj.height,
              e.x - e.width / 2,
              e.y - e.height / 2,
              e.width,
              e.height,
            )
          ) {
            hit = true;
            this.shotsHit += 1;
            e.hp -= 1;
            e.hitFlash = 0.1;

            if (e.hp <= 0) {
              this.handleEnemyDestroyed(j, tuning);
            } else {
              this.audio.playEnemyHit();
              this.spawnExplosion(proj.x, proj.y, '#93c5fd', 5);
            }
            break;
          }
        }
        if (hit) {
          this.projectiles.splice(i, 1);
        }
      } else {
        // Enemy bolt hitting player
        const p = this.player;
        if (
          this.rectsOverlap(
            proj.x - proj.width / 2,
            proj.y - proj.height / 2,
            proj.width,
            proj.height,
            p.x - p.width * 0.36,
            p.y - p.height * 0.36,
            p.width * 0.72,
            p.height * 0.72,
          )
        ) {
          this.projectiles.splice(i, 1);
          this.damagePlayer();
        }
      }
    }
  }

  private handleEnemyDestroyed(
    enemyIndex: number,
    tuning: DifficultyTuning,
  ): void {
    const e = this.enemies[enemyIndex];
    this.enemies.splice(enemyIndex, 1);
    this.enemiesDefeated += 1;

    // Update combo
    if (this.comboTimer > 0) {
      this.combo = Math.min(4, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.comboTimer = 2.2;

    const earned = Math.round(e.points * this.combo * tuning.scoreMultiplier);
    this.score += earned;
    this.updateHighScore();

    this.spawnEnemyDefeatEffect(e);
    this.floatingScores.push({
      x: e.x,
      y: e.y - 8,
      vy: -36,
      text: this.combo > 1 ? `+${earned} x${this.combo}` : `+${earned}`,
      color: e.type === 'SAUCER' ? '#fbbf24' : '#f8fafc',
      life: 0.75,
      maxLife: 0.75,
    });

    if (e.type === 'SAUCER') {
      this.audio.playSaucerBonus();
      this.spawnPowerUp(e.x, e.y, true);
    } else {
      this.audio.playExplosion(e.type === 'CRUISER');
      if (Math.random() < 0.11) {
        this.spawnPowerUp(e.x, e.y, false);
      }
    }

    this.emitHudSnapshot();
  }

  private spawnPowerUp(x: number, y: number, guaranteedVariety: boolean): void {
    const types: PowerUpType[] = ['TWIN_SHOT', 'RAPID_FIRE', 'SHIELD'];
    const type = guaranteedVariety
      ? types[Math.floor(Math.random() * types.length)]
      : types[Math.floor(Math.random() * types.length)];

    this.powerUps.push({
      x,
      y,
      vy: 105,
      size: 22,
      type,
      pulsePhase: 0,
    });
  }

  private updatePowerUps(dt: number): void {
    const p = this.player;
    for (let i = this.powerUps.length - 1; i >= 0; i -= 1) {
      const pu = this.powerUps[i];
      pu.y += pu.vy * dt;
      pu.pulsePhase += dt * 6;

      if (pu.y > CANVAS_HEIGHT + 24) {
        this.powerUps.splice(i, 1);
        continue;
      }

      if (
        this.rectsOverlap(
          pu.x - pu.size / 2,
          pu.y - pu.size / 2,
          pu.size,
          pu.size,
          p.x - p.width / 2,
          p.y - p.height / 2,
          p.width,
          p.height,
        )
      ) {
        this.applyPowerUp(pu.type);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private applyPowerUp(type: PowerUpType): void {
    this.audio.playPowerUp();
    let label = '';
    if (type === 'TWIN_SHOT') {
      this.player.twinShotTimer = 10;
      label = 'TWIN SHOT';
    } else if (type === 'RAPID_FIRE') {
      this.player.rapidFireTimer = 10;
      label = 'RAPID FIRE';
    } else {
      this.player.hasShield = true;
      label = 'SHIELD READY';
    }

    this.floatingScores.push({
      x: this.player.x,
      y: this.player.y - 28,
      vy: -32,
      text: label,
      color: '#34d399',
      life: 1.0,
      maxLife: 1.0,
    });
    this.emitHudSnapshot();
  }

  private damagePlayer(): void {
    if (this.player.invulnerableTimer > 0) return;

    if (this.player.hasShield) {
      this.player.hasShield = false;
      this.player.invulnerableTimer = 1.4;
      this.audio.playEnemyHit();
      this.spawnExplosion(this.player.x, this.player.y, '#10b981', 16);
      this.floatingScores.push({
        x: this.player.x,
        y: this.player.y - 26,
        vy: -32,
        text: 'SHIELD ABSORBED',
        color: '#10b981',
        life: 0.9,
        maxLife: 0.9,
      });
      this.emitHudSnapshot();
      return;
    }

    this.lives -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.player.invulnerableTimer = 2.0;
    this.player.twinShotTimer = 0;
    this.player.rapidFireTimer = 0;
    this.spawnExplosion(this.player.x, this.player.y, '#f59e0b', 22);

    if (this.onPlayerImpact) {
      this.onPlayerImpact();
    }

    if (this.lives <= 0) {
      this.lives = 0;
      this.gameState = 'GAME_OVER';
      this.audio.playGameOver();
    } else {
      this.audio.playPlayerHit();
    }

    this.emitHudSnapshot();
  }

  private updateHighScore(): void {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore(this.highScore);
    }
  }

  private spawnEnemyDefeatEffect(enemy: Enemy): void {
    const {x, y, type} = enemy;

    let primary = '#f59e0b';
    let secondary = '#fef3c7';
    let accent = '#ffffff';
    let sparkCount = 14;
    let debrisCount = 7;
    let ringMaxRadius = 32;

    if (type === 'BOMBER') {
      primary = '#ef4444';
      secondary = '#fca5a5';
      accent = '#fde68a';
      sparkCount = 18;
      debrisCount = 9;
      ringMaxRadius = 36;
    } else if (type === 'CRUISER') {
      primary = '#3b82f6';
      secondary = '#93c5fd';
      accent = '#f59e0b';
      sparkCount = 24;
      debrisCount = 12;
      ringMaxRadius = 46;
    } else if (type === 'SAUCER') {
      primary = '#f59e0b';
      secondary = '#fef3c7';
      accent = '#34d399';
      sparkCount = 30;
      debrisCount = 14;
      ringMaxRadius = 56;
    }

    if (this.reducedMotion) {
      sparkCount = Math.max(6, Math.floor(sparkCount * 0.4));
      debrisCount = Math.max(3, Math.floor(debrisCount * 0.4));
    }

    // Expanding shockwave ring
    this.particles.push({
      kind: 'RING',
      x,
      y,
      vx: 0,
      vy: 0,
      size: 2,
      life: 0.28,
      maxLife: 0.28,
      color: secondary,
      rotation: 0,
      vr: 0,
      drag: 1,
      radius: 6,
      maxRadius: ringMaxRadius,
    });

    if (type === 'SAUCER' || type === 'CRUISER') {
      this.particles.push({
        kind: 'RING',
        x,
        y,
        vx: 0,
        vy: 0,
        size: 1.5,
        life: 0.36,
        maxLife: 0.36,
        color: accent,
        rotation: 0,
        vr: 0,
        drag: 1,
        radius: 4,
        maxRadius: ringMaxRadius * 1.25,
      });
    }

    // White-hot core embers
    const emberCount = this.reducedMotion ? 3 : 6;
    for (let i = 0; i < emberCount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 15 + Math.random() * 55;
      const life = 0.16 + Math.random() * 0.14;
      this.particles.push({
        kind: 'EMBER',
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3.5 + Math.random() * 3.5,
        life,
        maxLife: life,
        color: i % 2 === 0 ? '#ffffff' : secondary,
        rotation: 0,
        vr: 0,
        drag: 0.9,
        radius: 0,
        maxRadius: 0,
      });
    }

    // High-velocity directional spark streaks
    for (let i = 0; i < sparkCount; i += 1) {
      const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.35;
      const speed = 110 + Math.random() * 190;
      const life = 0.22 + Math.random() * 0.22;
      this.particles.push({
        kind: 'SPARK',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.5 + Math.random() * 1.2,
        life,
        maxLife: life,
        color: i % 3 === 0 ? accent : primary,
        rotation: angle,
        vr: 0,
        drag: 0.93,
        radius: 0,
        maxRadius: 0,
      });
    }

    // Rotating hull debris shards
    for (let i = 0; i < debrisCount; i += 1) {
      const angle = (Math.PI * 2 * i) / debrisCount + Math.random() * 0.5;
      const speed = 45 + Math.random() * 115;
      const life = 0.35 + Math.random() * 0.28;
      this.particles.push({
        kind: 'DEBRIS',
        x: x + (Math.random() - 0.5) * (enemy.width * 0.4),
        y: y + (Math.random() - 0.5) * (enemy.height * 0.4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 3.5,
        life,
        maxLife: life,
        color: i % 2 === 0 ? primary : secondary,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 14,
        drag: 0.95,
        radius: 0,
        maxRadius: 0,
      });
    }
  }

  private spawnExplosion(
    x: number,
    y: number,
    color: string,
    count: number,
  ): void {
    const actualCount = this.reducedMotion ? Math.max(4, Math.floor(count * 0.5)) : count;
    for (let i = 0; i < actualCount; i += 1) {
      const angle = (Math.PI * 2 * i) / actualCount + Math.random() * 0.4;
      const speed = 45 + Math.random() * 145;
      const life = 0.25 + Math.random() * 0.3;
      this.particles.push({
        kind: 'EMBER',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.8 + Math.random() * 2.8,
        life,
        maxLife: life,
        color,
        rotation: 0,
        vr: 0,
        drag: 0.95,
        radius: 0,
        maxRadius: 0,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      if (pt.kind === 'RING') {
        const progress = 1 - pt.life / pt.maxLife;
        const eased = 1 - Math.pow(1 - progress, 2);
        pt.radius = 6 + (pt.maxRadius - 6) * eased;
        continue;
      }

      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const dragFactor = Math.pow(pt.drag, dt * 60);
      pt.vx *= dragFactor;
      pt.vy *= dragFactor;
      pt.rotation += pt.vr * dt;
    }
  }

  private updateFloatingScores(dt: number): void {
    for (let i = this.floatingScores.length - 1; i >= 0; i -= 1) {
      const fs = this.floatingScores[i];
      fs.y += fs.vy * dt;
      fs.life -= dt;
      if (fs.life <= 0) {
        this.floatingScores.splice(i, 1);
      }
    }
  }

  private rectsOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number,
  ): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  private emitHudSnapshot(): void {
    this.onHudUpdate({
      gameState: this.gameState,
      score: this.score,
      highScore: this.highScore,
      wave: this.wave,
      lives: this.lives,
      combo: this.combo,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      enemiesDefeated: this.enemiesDefeated,
      hasShield: this.player.hasShield,
      twinShotRemaining: Math.ceil(this.player.twinShotTimer),
      rapidFireRemaining: Math.ceil(this.player.rapidFireTimer),
      waveBannerTimer: this.waveBannerTimer,
    });
  }

  // ==================== HTML5 CANVAS RENDERING ====================

  private render(): void {
    const ctx = this.ctx;

    // Deep space background
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle tactical grid lines in deep background
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 60; x < CANVAS_WIDTH; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
      ctx.stroke();
    }

    // Starfield
    for (const star of this.stars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha})`;
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }

    if (this.gameState === 'TITLE_MENU') {
      return;
    }

    // Defense horizon line
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.18)';
    ctx.beginPath();
    ctx.moveTo(20, CANVAS_HEIGHT - 22);
    ctx.lineTo(CANVAS_WIDTH - 20, CANVAS_HEIGHT - 22);
    ctx.stroke();

    // Power-ups
    for (const pu of this.powerUps) {
      this.drawPowerUp(pu);
    }

    // Projectiles
    for (const proj of this.projectiles) {
      ctx.save();
      ctx.fillStyle = proj.color;
      ctx.shadowColor = proj.color;
      ctx.shadowBlur = 8;
      ctx.fillRect(
        proj.x - proj.width / 2,
        proj.y - proj.height / 2,
        proj.width,
        proj.height,
      );
      ctx.restore();
    }

    // Enemies
    for (const e of this.enemies) {
      this.drawEnemy(e);
    }

    // Player Ship
    this.drawPlayer();

    // Particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (pt.kind === 'RING') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, pt.size * alpha);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'SPARK') {
        const tailScale = 0.032;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = pt.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.vx * tailScale, pt.y - pt.vy * tailScale);
        ctx.stroke();
      } else if (pt.kind === 'DEBRIS') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rotation);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(-pt.size * 0.6, -pt.size * 0.45);
        ctx.lineTo(pt.size * 0.65, -pt.size * 0.2);
        ctx.lineTo(pt.size * 0.25, pt.size * 0.6);
        ctx.lineTo(-pt.size * 0.5, pt.size * 0.35);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // Floating score popups
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const fs of this.floatingScores) {
      ctx.globalAlpha = Math.max(0, fs.life / fs.maxLife);
      ctx.fillStyle = fs.color;
      ctx.fillText(fs.text, fs.x, fs.y);
    }
    ctx.globalAlpha = 1;

    // Wave transition banner inside canvas
    if (this.waveBannerTimer > 0 && this.gameState === 'PLAYING') {
      const alpha = Math.min(1, this.waveBannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(CANVAS_WIDTH / 2 - 120, CANVAS_HEIGHT / 2 - 34, 240, 62);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.strokeRect(CANVAS_WIDTH / 2 - 120, CANVAS_HEIGHT / 2 - 34, 240, 62);

      ctx.fillStyle = '#f59e0b';
      ctx.font = '700 22px "Oswald", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`WAVE ${this.wave}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 2);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(
        'FORMATION INBOUND',
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2 + 17,
      );
      ctx.restore();
    }
  }

  private drawPlayer(): void {
    const p = this.player;
    if (
      p.invulnerableTimer > 0 &&
      Math.floor(p.invulnerableTimer * 14) % 2 === 0
    ) {
      return;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Shield orb if active
    if (p.hasShield) {
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
      ctx.fill();
    }

    // Twin cannon pods if active
    if (p.twinShotTimer > 0) {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-14, -8, 3, 12);
      ctx.fillRect(11, -8, 3, 12);
    }

    // Thruster flame
    const flameLen = 7 + Math.sin(p.thrusterPhase) * 3.5;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-5, 13);
    ctx.lineTo(5, 13);
    ctx.lineTo(0, 13 + flameLen);
    ctx.closePath();
    ctx.fill();

    // Main starfighter fuselage
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(7, -2);
    ctx.lineTo(19, 10);
    ctx.lineTo(19, 14);
    ctx.lineTo(7, 10);
    ctx.lineTo(4, 14);
    ctx.lineTo(-4, 14);
    ctx.lineTo(-7, 10);
    ctx.lineTo(-19, 14);
    ctx.lineTo(-19, 10);
    ctx.lineTo(-7, -2);
    ctx.closePath();
    ctx.fill();

    // Wing accent stripes
    ctx.fillStyle = '#10b981';
    ctx.fillRect(-15, 7, 6, 3);
    ctx.fillRect(9, 7, 6, 3);

    // Cockpit visor
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(4, 1);
    ctx.lineTo(-4, 1);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawEnemy(e: Enemy): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(e.x, e.y);

    const flash = e.hitFlash > 0;

    if (e.type === 'SCOUT') {
      ctx.fillStyle = flash ? '#ffffff' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.lineTo(14, -2);
      ctx.lineTo(10, -10);
      ctx.lineTo(4, -5);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-14, -2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5, -2, 3, 4);
      ctx.fillRect(2, -2, 3, 4);
    } else if (e.type === 'BOMBER') {
      ctx.fillStyle = flash ? '#ffffff' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-15, -8);
      ctx.lineTo(-6, -11);
      ctx.lineTo(0, -6);
      ctx.lineTo(6, -11);
      ctx.lineTo(15, -8);
      ctx.lineTo(13, 6);
      ctx.lineTo(5, 11);
      ctx.lineTo(-5, 11);
      ctx.lineTo(-13, 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(-6, -3, 12, 4);
    } else if (e.type === 'CRUISER') {
      const damaged = e.hp < e.maxHp;
      ctx.fillStyle = flash ? '#ffffff' : damaged ? '#93c5fd' : '#3b82f6';
      ctx.beginPath();
      ctx.moveTo(-18, -4);
      ctx.lineTo(-10, -12);
      ctx.lineTo(10, -12);
      ctx.lineTo(18, -4);
      ctx.lineTo(16, 10);
      ctx.lineTo(7, 12);
      ctx.lineTo(-7, 12);
      ctx.lineTo(-16, 10);
      ctx.closePath();
      ctx.fill();

      // Armor core
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-9, -5, 18, 9);
      ctx.fillStyle = damaged ? '#f59e0b' : '#60a5fa';
      ctx.fillRect(-5, -2, 10, 3);
    } else {
      // SAUCER
      ctx.fillStyle = flash ? '#ffffff' : '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(0, 1, 21, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, -3, 8, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-12, 0, 4, 2);
      ctx.fillRect(-2, 0, 4, 2);
      ctx.fillRect(8, 0, 4, 2);
    }

    ctx.restore();
  }

  private drawPowerUp(pu: PowerUp): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(pu.x, pu.y);

    const color =
      pu.type === 'TWIN_SHOT'
        ? '#10b981'
        : pu.type === 'RAPID_FIRE'
          ? '#f59e0b'
          : '#38bdf8';

    const letter =
      pu.type === 'TWIN_SHOT' ? 'T' : pu.type === 'RAPID_FIRE' ? 'R' : 'S';

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -11, 22, 22, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 0, 1);

    ctx.restore();
  }
}
