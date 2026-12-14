import type { StudioController, StudioSnapshot } from '@/controllers/StudioController';
import type { TranslationDictionary } from '@/i18n/translations';
import { Badge } from './ui/badge';

interface AirPianoDeckProps {
  controller: StudioController;
  snapshot: StudioSnapshot;
  t: TranslationDictionary;
}

export function AirPianoDeck({ controller, snapshot, t }: AirPianoDeckProps) {
  const activeSet = new Set(snapshot.activeNotes);

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-4 backdrop-blur-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-zinc-100">{t.instrumentAirPiano}</span>
          <Badge variant={snapshot.sustainActive ? 'warning' : 'default'}>
            {snapshot.sustainActive ? t.sustainOn : t.sustainOff}
          </Badge>
          <Badge variant="default">
            {t.octaveLabel}: {snapshot.octaveOffset > 0 ? '+1' : snapshot.octaveOffset}
          </Badge>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-zinc-400">
            {t.hoveredKey}:{' '}
            <span className="font-mono font-semibold text-cyan-300">
              {snapshot.hoveredNote ?? '—'}
            </span>
          </span>
          <span className="text-zinc-400">
            {t.activeNote}:{' '}
            <span className="font-mono font-semibold text-emerald-300">
              {snapshot.activeNotes.length > 0 ? snapshot.activeNotes.join(', ') : '—'}
            </span>
          </span>
        </div>
      </div>

      {/* Piano Key Strip */}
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

      <p className="mt-2.5 text-[11px] text-zinc-500">{t.clickKeyHint}</p>
    </div>
  );
}
