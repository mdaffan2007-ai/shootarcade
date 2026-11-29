import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {FieldManual, ManualTab} from './components/FieldManual';
import {CANVAS_HEIGHT, CANVAS_WIDTH, StarwardEngine} from './game/engine';
import {ArcadeAudio} from './game/sound';
import {Difficulty, HudSnapshot} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  gameState: 'TITLE_MENU',
  score: 0,
  highScore: 0,
  wave: 1,
  lives: 3,
  combo: 1,
  shotsFired: 0,
  shotsHit: 0,
  enemiesDefeated: 0,
  hasShield: false,
  twinShotRemaining: 0,
  rapidFireRemaining: 0,
  waveBannerTimer: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StarwardEngine | null>(null);
  const audioRef = useRef<ArcadeAudio | null>(null);
  const manualRef = useRef<HTMLElement | null>(null);
  const impactTimerRef = useRef<number | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [difficulty, setDifficulty] = useState<Difficulty>('ARCADE');
  const [muted, setMuted] = useState(false);
  const [crtEnabled, setCrtEnabled] = useState(true);
  const [manualTab, setManualTab] = useState<ManualTab>('controls');
  const [isShaking, setIsShaking] = useState(false);

  const triggerImpactShake = useCallback(() => {
    setIsShaking(true);
    if (impactTimerRef.current !== null) {
      window.clearTimeout(impactTimerRef.current);
    }
    impactTimerRef.current = window.setTimeout(() => {
      setIsShaking(false);
      impactTimerRef.current = null;
    }, 240);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const audio = new ArcadeAudio();
    audioRef.current = audio;

    const engine = new StarwardEngine(
      canvas,
      audio,
      (snapshot) => setHud(snapshot),
      triggerImpactShake,
    );
    engineRef.current = engine;
    engine.startLoop();

    return () => {
      engine.destroy();
      if (impactTimerRef.current !== null) {
        window.clearTimeout(impactTimerRef.current);
      }
    };
  }, [triggerImpactShake]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      const state = engine.getGameState();

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'a' ||
        e.key === 'A'
      ) {
        if (state === 'PLAYING') e.preventDefault();
        engine.setInput({left: true});
      } else if (
        e.key === 'ArrowRight' ||
        e.key === 'd' ||
        e.key === 'D'
      ) {
        if (state === 'PLAYING') e.preventDefault();
        engine.setInput({right: true});
      } else if (
        e.key === ' ' ||
        e.key === 'ArrowUp' ||
        e.key === 'w' ||
        e.key === 'W'
      ) {
        if (state === 'PLAYING') {
          e.preventDefault();
          engine.setInput({fire: true});
        } else if (state === 'TITLE_MENU' || state === 'GAME_OVER') {
          // Allow Enter/Space only when not focused on a button to avoid double-trigger
          if (document.activeElement?.tagName !== 'BUTTON') {
            e.preventDefault();
            engine.startNewGame();
          }
        }
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (state === 'PLAYING' || state === 'PAUSED') {
          e.preventDefault();
          engine.togglePause();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        engine.setInput({left: false});
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        engine.setInput({right: false});
      } else if (
        e.key === ' ' ||
        e.key === 'ArrowUp' ||
        e.key === 'w' ||
        e.key === 'W'
      ) {
        engine.setInput({fire: false});
      }
    };

    const handleBlur = () => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setInput({left: false, right: false, fire: false});
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const handleDifficultyChange = (nextDifficulty: Difficulty) => {
    setDifficulty(nextDifficulty);
    engineRef.current?.setDifficulty(nextDifficulty);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    audioRef.current?.setMuted(nextMuted);
    if (!nextMuted) {
      audioRef.current?.unlock();
    }
  };

  const handleNavManualClick = (tab: ManualTab) => {
    setManualTab(tab);
    manualRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  // Pointer/Touch steering directly on canvas
  const updatePointerCoords = (clientX: number) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const rect = canvas.getBoundingClientRect();
    const normalizedX = ((clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    engine.setPointerTarget(normalizedX);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.gameState !== 'PLAYING') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePointerCoords(e.clientX);
    engineRef.current?.setInput({fire: true});
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.gameState !== 'PLAYING') return;
    if (e.buttons > 0 || e.pointerType === 'touch') {
      updatePointerCoords(e.clientX);
    }
  };

  const handleCanvasPointerUp = () => {
    engineRef.current?.setPointerTarget(null);
    engineRef.current?.setInput({fire: false});
  };

  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  const isNewHighScore = hud.score > 0 && hud.score >= hud.highScore;

  return (
    <div className="min-h-screen flex flex-col bg-[#0c0f14] text-slate-100">
      {/* Three-Zone Top Bar Contract */}
      <header className="border-b border-white/[0.08] bg-[#0f131b]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-2xl font-bold tracking-wider text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
          >
            Starward
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-400"
          >
            <button
              type="button"
              onClick={() => handleNavManualClick('controls')}
              className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
            >
              Controls
            </button>
            <button
              type="button"
              onClick={() => handleNavManualClick('enemies')}
              className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
            >
              Enemy Guide
            </button>
            <button
              type="button"
              onClick={() => handleNavManualClick('powerups')}
              className="hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
            >
              Power-Ups
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-pressed={muted}
              className="arcade-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-white/15 bg-[#19202c] text-slate-100 hover:bg-[#232c3d] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {muted ? (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  <span>Sound Off</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Sound On</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Arcade Stage */}
      <main
        id="top"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 lg:py-8 flex flex-col lg:flex-row items-start gap-6 lg:gap-8"
      >
        {/* Primary Focal Anchor: HTML5 Canvas + CSS3 Arcade Cabinet */}
        <section
          aria-label="Arcade Game Cabinet"
          className={`w-full flex-1 min-w-0 arcade-cabinet-frame rounded-2xl p-4 sm:p-5 flex flex-col gap-4 ${
            isShaking ? 'animate-impact-shake' : ''
          }`}
        >
          {/* Integrated Cabinet HUD Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-1">
            <div className="flex items-center gap-6 sm:gap-8">
              <div>
                <div className="text-xs font-medium text-slate-400">Score</div>
                <div className="font-mono text-xl sm:text-2xl font-bold text-slate-100 tabular-nums leading-tight">
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400">
                  High Score
                </div>
                <div className="font-mono text-xl sm:text-2xl font-bold text-amber-400 tabular-nums leading-tight">
                  {hud.highScore.toLocaleString()}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400">Wave</div>
                <div className="font-mono text-xl sm:text-2xl font-bold text-slate-100 tabular-nums leading-tight">
                  {hud.wave}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Lives Counter with explicit numeric + icon cue */}
              <div
                aria-label={`Lives remaining: ${hud.lives}`}
                className="flex items-center gap-2 text-sm text-slate-300"
              >
                <div className="flex items-center gap-1" aria-hidden="true">
                  {Array.from({length: Math.max(0, hud.lives)}).map((_, i) => (
                    <Heart
                      key={i}
                      className="w-4 h-4 fill-red-500 text-red-500"
                    />
                  ))}
                  {hud.lives === 0 && (
                    <Heart className="w-4 h-4 text-slate-600" />
                  )}
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
                  {hud.lives} {hud.lives === 1 ? 'Life' : 'Lives'}
                </span>
              </div>

              {(hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    className="arcade-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/15 bg-[#1b2330] text-slate-100 hover:bg-[#253042] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    {hud.gameState === 'PAUSED' ? (
                      <>
                        <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame()}
                    aria-label="Restart game"
                    className="arcade-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/15 bg-[#1b2330] text-slate-300 hover:text-slate-100 hover:bg-[#253042] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Restart</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* HTML5 Canvas CRT Viewport */}
          <div
            className={`arcade-crt-well rounded-xl w-full aspect-[6/5] ${
              crtEnabled ? 'crt-scanlines' : ''
            }`}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="w-full h-full block touch-none select-none cursor-crosshair"
            />

            {/* State Overlay: Title Menu */}
            {hud.gameState === 'TITLE_MENU' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#070a10]/75 via-[#070a10]/85 to-[#070a10]/95">
                <div className="animate-overlay-in max-w-md flex flex-col items-center gap-5">
                  <div className="flex flex-col items-center gap-2">
                    <p className="text-xs font-medium tracking-wider text-amber-400 uppercase">
                      Classic Space Wave Shooter
                    </p>
                    <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-slate-100 text-balance">
                      Defend the Orbital Line
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-sm">
                      Pilot your interceptor through escalating alien waves,
                      catch falling upgrades, and intercept command saucers.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
                    <span>Move: ← → or A D</span>
                    <span aria-hidden="true">·</span>
                    <span>Fire: Space</span>
                    <span aria-hidden="true">·</span>
                    <span>Pause: P</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame()}
                    className="arcade-btn px-7 py-3 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a10]"
                  >
                    Start Game
                  </button>
                </div>
              </div>
            )}

            {/* State Overlay: Paused */}
            {hud.gameState === 'PAUSED' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-[#070a10]/82 backdrop-blur-[2px]">
                <div className="animate-overlay-in max-w-sm w-full bg-[#141922] border border-white/15 rounded-xl p-6 flex flex-col items-center gap-5">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-3xl font-bold text-slate-100">
                      Game Paused
                    </h2>
                    <p className="text-sm text-slate-400 font-mono tabular-nums">
                      Wave {hud.wave} · Score {hud.score.toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 w-full">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.togglePause()}
                      className="arcade-btn px-5 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.returnToTitle()}
                      className="arcade-btn px-5 py-2.5 text-sm font-medium rounded-lg border border-white/15 bg-[#1b2330] text-slate-200 hover:bg-[#253042] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      Exit to Title
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* State Overlay: Game Over */}
            {hud.gameState === 'GAME_OVER' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-[#070a10]/88 backdrop-blur-[2px]">
                <div className="animate-overlay-in max-w-md w-full bg-[#141922] border border-white/15 rounded-xl p-6 flex flex-col items-center gap-5">
                  <div className="flex flex-col items-center gap-1">
                    {isNewHighScore && (
                      <span className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                        New High Score
                      </span>
                    )}
                    <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-100">
                      Game Over
                    </h2>
                  </div>

                  <dl className="w-full grid grid-cols-2 gap-x-6 gap-y-3 border-y border-white/[0.08] py-4 text-left">
                    <div>
                      <dt className="text-xs text-slate-400">Final Score</dt>
                      <dd className="font-mono text-lg font-bold text-slate-100 tabular-nums">
                        {hud.score.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Wave Reached</dt>
                      <dd className="font-mono text-lg font-bold text-slate-100 tabular-nums">
                        Wave {hud.wave}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Enemies Cleared</dt>
                      <dd className="font-mono text-lg font-bold text-slate-100 tabular-nums">
                        {hud.enemiesDefeated}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Accuracy</dt>
                      <dd className="font-mono text-lg font-bold text-slate-100 tabular-nums">
                        {accuracy}%
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.startNewGame()}
                      className="arcade-btn px-6 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.returnToTitle()}
                      className="arcade-btn px-5 py-2.5 text-sm font-medium rounded-lg border border-white/15 bg-[#1b2330] text-slate-200 hover:bg-[#253042] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      Change Difficulty
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Mobile / Touch Arcade Pad (>= 44px touch targets) */}
          <div className="flex lg:hidden items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Move Left"
                onPointerDown={() => engineRef.current?.setInput({left: true})}
                onPointerUp={() => engineRef.current?.setInput({left: false})}
                onPointerLeave={() => engineRef.current?.setInput({left: false})}
                onPointerCancel={() =>
                  engineRef.current?.setInput({left: false})
                }
                className="arcade-btn h-12 w-16 rounded-xl border border-white/15 bg-[#1b2330] text-slate-100 active:bg-amber-500 active:text-slate-950 flex items-center justify-center touch-none select-none"
              >
                <ChevronLeft className="w-6 h-6" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Move Right"
                onPointerDown={() => engineRef.current?.setInput({right: true})}
                onPointerUp={() => engineRef.current?.setInput({right: false})}
                onPointerLeave={() =>
                  engineRef.current?.setInput({right: false})
                }
                onPointerCancel={() =>
                  engineRef.current?.setInput({right: false})
                }
                className="arcade-btn h-12 w-16 rounded-xl border border-white/15 bg-[#1b2330] text-slate-100 active:bg-amber-500 active:text-slate-950 flex items-center justify-center touch-none select-none"
              >
                <ChevronRight className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onPointerDown={() => {
                if (hud.gameState === 'TITLE_MENU') {
                  engineRef.current?.startNewGame();
                } else {
                  engineRef.current?.setInput({fire: true});
                }
              }}
              onPointerUp={() => engineRef.current?.setInput({fire: false})}
              onPointerLeave={() => engineRef.current?.setInput({fire: false})}
              onPointerCancel={() =>
                engineRef.current?.setInput({fire: false})
              }
              className="arcade-btn h-12 px-6 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 touch-none select-none"
            >
              <Crosshair className="w-4 h-4" aria-hidden="true" />
              <span>Fire</span>
            </button>
          </div>
        </section>

        {/* Secondary Column: Cabinet Setup & Field Manual */}
        <FieldManual
          activeTab={manualTab}
          onTabChange={setManualTab}
          hud={hud}
          difficulty={difficulty}
          onDifficultyChange={handleDifficultyChange}
          crtEnabled={crtEnabled}
          onToggleCrt={setCrtEnabled}
          manualRef={manualRef}
        />
      </main>
    </div>
  );
}
