import React from 'react';
import {Monitor, Shield, Zap} from 'lucide-react';
import {Difficulty, HudSnapshot} from '../game/types';

export type ManualTab = 'controls' | 'enemies' | 'powerups';

interface FieldManualProps {
  activeTab: ManualTab;
  onTabChange: (tab: ManualTab) => void;
  hud: HudSnapshot;
  difficulty: Difficulty;
  onDifficultyChange: (difficulty: Difficulty) => void;
  crtEnabled: boolean;
  onToggleCrt: (enabled: boolean) => void;
  manualRef: React.RefObject<HTMLElement | null>;
}

const DIFFICULTIES: {value: Difficulty; label: string}[] = [
  {value: 'CASUAL', label: 'Casual'},
  {value: 'ARCADE', label: 'Arcade'},
  {value: 'HARDCORE', label: 'Hardcore'},
];

export function FieldManual({
  activeTab,
  onTabChange,
  hud,
  difficulty,
  onDifficultyChange,
  crtEnabled,
  onToggleCrt,
  manualRef,
}: FieldManualProps) {
  const isPlayingOrPaused: boolean =
    hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED';

  const weaponLabel =
    hud.twinShotRemaining > 0 && hud.rapidFireRemaining > 0
      ? `Twin + Rapid (${Math.max(hud.twinShotRemaining, hud.rapidFireRemaining)}s)`
      : hud.twinShotRemaining > 0
        ? `Twin Shot (${hud.twinShotRemaining}s)`
        : hud.rapidFireRemaining > 0
          ? `Rapid Fire (${hud.rapidFireRemaining}s)`
          : 'Standard Laser';

  return (
    <aside
      ref={manualRef}
      aria-label="Cabinet Controls and Field Manual"
      className="w-full lg:w-[360px] shrink-0 bg-[#141922] border border-white/10 rounded-xl p-5 flex flex-col gap-6"
    >
      {/* Difficulty & Display Controls */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold tracking-wide text-slate-100">
            Cabinet Setup
          </h2>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {isPlayingOrPaused ? 'Locked in match' : 'Ready'}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-slate-400">Difficulty</span>
          <div
            role="group"
            aria-label="Select difficulty"
            className="grid grid-cols-3 gap-1 p-1 bg-[#0c0f14] border border-white/[0.08] rounded-lg"
          >
            {DIFFICULTIES.map((item) => {
              const active = difficulty === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  disabled={isPlayingOrPaused}
                  onClick={() => onDifficultyChange(item.value)}
                  className={`arcade-btn px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    active
                      ? 'bg-[#1f2735] text-amber-400 border border-amber-400/30'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  } ${isPlayingOrPaused ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="inline-flex items-center gap-2 text-sm text-slate-300">
            <Monitor className="w-4 h-4 text-slate-400" aria-hidden="true" />
            CSS3 CRT Scanlines
          </span>
          <div
            role="group"
            aria-label="Toggle CRT scanlines"
            className="flex items-center gap-1 p-1 bg-[#0c0f14] border border-white/[0.08] rounded-lg"
          >
            <button
              type="button"
              onClick={() => onToggleCrt(true)}
              className={`arcade-btn px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                crtEnabled
                  ? 'bg-[#1f2735] text-emerald-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              On
            </button>
            <button
              type="button"
              onClick={() => onToggleCrt(false)}
              className={`arcade-btn px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                !crtEnabled
                  ? 'bg-[#1f2735] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Off
            </button>
          </div>
        </div>
      </section>

      <hr className="border-white/[0.08]" />

      {/* Active Ship Status */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold tracking-wide text-slate-100">
          Ship Systems
        </h2>
        <dl className="divide-y divide-white/[0.07] text-sm">
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="inline-flex items-center gap-2 text-slate-400">
              <Zap className="w-4 h-4 text-amber-400" aria-hidden="true" />
              Weapon
            </dt>
            <dd className="font-mono text-xs font-medium text-slate-100 tabular-nums">
              {weaponLabel}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="inline-flex items-center gap-2 text-slate-400">
              <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              Energy Shield
            </dt>
            <dd
              className={`font-mono text-xs font-medium tabular-nums ${
                hud.hasShield ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {hud.hasShield ? 'Active (1 Hit)' : 'Offline'}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-slate-400">Combo Multiplier</dt>
            <dd className="font-mono text-xs font-medium text-amber-400 tabular-nums">
              x{hud.combo}
            </dd>
          </div>
        </dl>
      </section>

      <hr className="border-white/[0.08]" />

      {/* Interactive Field Manual Tabs */}
      <section className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label="Field manual sections"
          className="grid grid-cols-3 gap-1 p-1 bg-[#0c0f14] border border-white/[0.08] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'controls'}
            onClick={() => onTabChange('controls')}
            className={`arcade-btn px-2 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              activeTab === 'controls'
                ? 'bg-[#1f2735] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Controls
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'enemies'}
            onClick={() => onTabChange('enemies')}
            className={`arcade-btn px-2 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              activeTab === 'enemies'
                ? 'bg-[#1f2735] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Enemies
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'powerups'}
            onClick={() => onTabChange('powerups')}
            className={`arcade-btn px-2 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              activeTab === 'powerups'
                ? 'bg-[#1f2735] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Power-Ups
          </button>
        </div>

        {activeTab === 'controls' && (
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">Steer Left / Right</span>
              <span className="flex items-center gap-1.5 shrink-0">
                <kbd className="arcade-keycap">←</kbd>
                <kbd className="arcade-keycap">→</kbd>
                <span className="text-xs text-slate-500">or</span>
                <kbd className="arcade-keycap">A</kbd>
                <kbd className="arcade-keycap">D</kbd>
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">Fire Laser</span>
              <span className="flex items-center gap-1.5 shrink-0">
                <kbd className="arcade-keycap">Space</kbd>
                <span className="text-xs text-slate-500">or</span>
                <kbd className="arcade-keycap">↑</kbd>
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">Pause / Resume</span>
              <span className="flex items-center gap-1.5 shrink-0">
                <kbd className="arcade-keycap">P</kbd>
                <span className="text-xs text-slate-500">or</span>
                <kbd className="arcade-keycap">Esc</kbd>
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed pt-1">
              You can also drag across the screen with a mouse or touch to steer
              and fire continuously.
            </p>
          </div>
        )}

        {activeTab === 'enemies' && (
          <ul className="divide-y divide-white/[0.07] text-sm">
            <li className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <svg
                  width="24"
                  height="20"
                  viewBox="-16 -12 32 24"
                  aria-hidden="true"
                >
                  <polygon
                    points="0,11 14,-2 10,-10 4,-5 -4,-5 -10,-10 -14,-2"
                    fill="#f59e0b"
                  />
                </svg>
                <div>
                  <div className="font-medium text-slate-100">Scout Wing</div>
                  <div className="text-xs text-slate-400">1 Hit · Formation</div>
                </div>
              </div>
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                100 pts
              </span>
            </li>
            <li className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <svg
                  width="24"
                  height="20"
                  viewBox="-16 -12 32 24"
                  aria-hidden="true"
                >
                  <polygon
                    points="-15,-8 -6,-11 0,-6 6,-11 15,-8 13,6 5,11 -5,11 -13,6"
                    fill="#ef4444"
                  />
                </svg>
                <div>
                  <div className="font-medium text-slate-100">Dive Bomber</div>
                  <div className="text-xs text-slate-400">
                    1 Hit · Aimed bolts
                  </div>
                </div>
              </div>
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                250 pts
              </span>
            </li>
            <li className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <svg
                  width="24"
                  height="20"
                  viewBox="-19 -13 38 26"
                  aria-hidden="true"
                >
                  <polygon
                    points="-18,-4 -10,-12 10,-12 18,-4 16,10 7,12 -7,12 -16,10"
                    fill="#3b82f6"
                  />
                </svg>
                <div>
                  <div className="font-medium text-slate-100">Heavy Cruiser</div>
                  <div className="text-xs text-slate-400">
                    2+ Hits · Armored hull
                  </div>
                </div>
              </div>
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                500 pts
              </span>
            </li>
            <li className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <svg
                  width="24"
                  height="20"
                  viewBox="-22 -12 44 24"
                  aria-hidden="true"
                >
                  <ellipse cx="0" cy="1" rx="20" ry="7" fill="#f59e0b" />
                  <path d="M -8 -2 A 8 8 0 0 1 8 -2 Z" fill="#fef3c7" />
                </svg>
                <div>
                  <div className="font-medium text-slate-100">
                    Command Saucer
                  </div>
                  <div className="text-xs text-slate-400">
                    Bonus · Drops upgrade
                  </div>
                </div>
              </div>
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                1000 pts
              </span>
            </li>
          </ul>
        )}

        {activeTab === 'powerups' && (
          <ul className="divide-y divide-white/[0.07] text-sm">
            <li className="py-2.5 flex items-center gap-3">
              <span className="w-7 h-7 rounded-md border-2 border-emerald-400 bg-[#0c0f14] text-emerald-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                T
              </span>
              <div>
                <div className="font-medium text-slate-100">Twin Shot</div>
                <div className="text-xs text-slate-400">
                  Fires dual parallel plasma bolts for 10 seconds.
                </div>
              </div>
            </li>
            <li className="py-2.5 flex items-center gap-3">
              <span className="w-7 h-7 rounded-md border-2 border-amber-400 bg-[#0c0f14] text-amber-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                R
              </span>
              <div>
                <div className="font-medium text-slate-100">Rapid Fire</div>
                <div className="text-xs text-slate-400">
                  Doubles laser fire rate for 10 seconds.
                </div>
              </div>
            </li>
            <li className="py-2.5 flex items-center gap-3">
              <span className="w-7 h-7 rounded-md border-2 border-sky-400 bg-[#0c0f14] text-sky-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                S
              </span>
              <div>
                <div className="font-medium text-slate-100">Energy Shield</div>
                <div className="text-xs text-slate-400">
                  Absorbs the next direct hit without losing a life.
                </div>
              </div>
            </li>
          </ul>
        )}
      </section>
    </aside>
  );
}
