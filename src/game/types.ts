export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Difficulty = 'CASUAL' | 'ARCADE' | 'HARDCORE';

export type EnemyType = 'SCOUT' | 'BOMBER' | 'CRUISER' | 'SAUCER';

export type PowerUpType = 'TWIN_SHOT' | 'RAPID_FIRE' | 'SHIELD';

export interface Player {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  cooldown: number;
  invulnerableTimer: number;
  hasShield: boolean;
  twinShotTimer: number;
  rapidFireTimer: number;
  thrusterPhase: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  fromPlayer: boolean;
  color: string;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  points: number;
  hitFlash: number;
  fireCooldown: number;
  diving: boolean;
  divePhase: number;
  diveVx: number;
  diveVy: number;
  saucerDir: number;
}

export interface PowerUp {
  x: number;
  y: number;
  vy: number;
  size: number;
  type: PowerUpType;
  pulsePhase: number;
}

export type ParticleKind = 'SPARK' | 'DEBRIS' | 'RING' | 'EMBER';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vr: number;
  drag: number;
  radius: number;
  maxRadius: number;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
}

export interface FloatingScore {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface HudSnapshot {
  gameState: GameState;
  score: number;
  highScore: number;
  wave: number;
  lives: number;
  combo: number;
  shotsFired: number;
  shotsHit: number;
  enemiesDefeated: number;
  hasShield: boolean;
  twinShotRemaining: number;
  rapidFireRemaining: number;
  waveBannerTimer: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  fire: boolean;
}
