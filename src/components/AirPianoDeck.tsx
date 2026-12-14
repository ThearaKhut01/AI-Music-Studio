import { Drum, Guitar, Piano, Waves } from 'lucide-react';
import type { StudioController, StudioSnapshot } from '@/controllers/StudioController';
import type { InstrumentId } from '@/engines/types';
import type { TranslationDictionary } from '@/i18n/translations';
import { Badge } from './ui/badge';

interface AirPianoDeckProps {
  controller: StudioController;
  snapshot: StudioSnapshot;
  t: TranslationDictionary;
}

export function AirPianoDeck({ controller, snapshot, t }: AirPianoDeckProps) {
  const activeSet = new Set(snapshot.activeNotes);
  const isDrums = snapshot.instrumentId === 'air-drums';

  const instruments: Array<{ id: InstrumentId; label: string; icon: typeof Piano }> = [
    { id: 'air-piano', label: t.instrumentAirPiano, icon: Piano },
    { id: 'air-synth', label: t.instrumentAirSynth, icon: Waves },
    { id: 'air-drums', label: t.instrumentAirDrums, icon: Drum },
    { id: 'air-bass', label: t.instrumentAirBass, icon: Guitar },
  ];

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-4 backdrop-blur-md">
      {/* Instrument Switcher & Live Status */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {instruments.map(({ id, label, icon: Icon }) => {
            const selected = snapshot.instrumentId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => controller.setInstrument(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  selected
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-sm shadow-emerald-500/15'
                    : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!isDrums && (
            <>
              <Badge variant={snapshot.sustainActive ? 'warning' : 'default'}>
                {snapshot.sustainActive ? t.sustainOn : t.sustainOff}
              </Badge>
              <Badge variant="default">
                {t.octaveLabel}: {snapshot.octaveOffset > 0 ? '+1' : snapshot.octaveOffset}
              </Badge>
            </>
          )}
          {snapshot.instrumentId === 'air-synth' && (
            <Badge variant="info">
              {t.synthFilterLabel}: {Math.round(snapshot.synthFilterNorm * 100)}%
            </Badge>
          )}
          <span className="text-zinc-400">
            {t.activeNote}:{' '}
            <span className="font-mono font-semibold text-emerald-300">
              {snapshot.activeNotes.length > 0 ? snapshot.activeNotes.join(', ') : '—'}
            </span>
          </span>
        </div>
      </div>

      {/* 2D Air Drum Pad Grid vs Melodic Key Strip */}
      {isDrums ? (
        <div className="grid grid-cols-3 gap-2">
          {snapshot.keys.map((pad) => {
            const isActive = activeSet.has(pad.noteName);
            const isRightHovered = snapshot.hoveredKeyIndex === pad.index;
            const isLeftHovered = snapshot.leftHoveredKeyIndex === pad.index;

            return (
              <button
                key={pad.noteName}
                type="button"
                onMouseDown={() => void controller.auditionNoteOn(pad.noteName, pad.midi)}
                onTouchStart={(e) => {
                  e.preventDefault();
                  void controller.auditionNoteOn(pad.noteName, pad.midi);
                }}
                className={`flex h-20 flex-col items-center justify-center rounded-xl border transition-all select-none cursor-pointer ${
                  isActive
                    ? 'border-rose-400 bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/30 scale-[0.98]'
                    : isRightHovered
                      ? 'border-cyan-400 bg-zinc-800/90 text-cyan-200'
                      : isLeftHovered
                        ? 'border-amber-400 bg-zinc-800/90 text-amber-200'
                        : 'border-zinc-700/80 bg-zinc-950/90 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-900'
                }`}
              >
                <span className="font-mono text-sm font-bold tracking-wide">{pad.label}</span>
                <span
                  className={`mt-0.5 font-mono text-[10px] ${
                    isActive ? 'text-rose-100' : 'text-zinc-500'
                  }`}
                >
                  {pad.sublabel}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${snapshot.keys.length}, minmax(0, 1fr))`,
          }}
        >
          {snapshot.keys.map((key) => {
            const isActive = activeSet.has(key.noteName);
            const isHovered = snapshot.hoveredKeyIndex === key.index;

            return (
              <button
                key={key.noteName}
                type="button"
                onMouseDown={() => void controller.auditionNoteOn(key.noteName, key.midi)}
                onMouseUp={() => controller.auditionNoteOff(key.noteName)}
                onMouseLeave={() => {
                  if (isActive) controller.auditionNoteOff(key.noteName);
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  void controller.auditionNoteOn(key.noteName, key.midi);
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  controller.auditionNoteOff(key.noteName);
                }}
                className={`group relative flex h-24 flex-col items-center justify-between rounded-lg border px-1 py-2.5 transition-all select-none cursor-pointer ${
                  isActive
                    ? 'border-emerald-400 bg-gradient-to-b from-emerald-400 to-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/35 translate-y-0.5'
                    : isHovered
                      ? 'border-cyan-400 bg-zinc-800 text-cyan-200 shadow-md shadow-cyan-500/15'
                      : 'border-zinc-700/80 bg-zinc-950/90 text-zinc-300 hover:border-zinc-500 hover:bg-zinc-900'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isActive
                      ? 'bg-zinc-950'
                      : isHovered
                        ? 'bg-cyan-400'
                        : 'bg-zinc-700'
                  }`}
                />
                <div className="flex flex-col items-center leading-tight">
                  <span className="font-mono text-sm font-bold">{key.label}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      isActive ? 'text-zinc-900' : 'text-zinc-500'
                    }`}
                  >
                    {key.octave}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <p className="mt-2.5 text-[11px] text-zinc-500">
        {isDrums ? t.drumsTwoHandHint : t.clickKeyHint}
      </p>
    </div>
  );
}
