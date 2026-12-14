import { X } from 'lucide-react';
import type { Locale, TranslationDictionary } from '@/i18n/translations';
import { Button } from './ui/button';

interface GestureGuideModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  t: TranslationDictionary;
}

export function GestureGuideModal({ open, onClose, locale, t }: GestureGuideModalProps) {
  if (!open) return null;

  const rows =
    locale === 'km'
      ? [
          ['ម្រាមដៃចង្អុលស្តាំ + ខ្ទាស់មេដៃ', 'លេងណូតតន្ត្រីក្នុងតំបន់ក្រិត (លែងម្រាមដើម្បីឈប់)'],
          ['របៀបរអិលបន្តណូត (Legato Slide)', 'រក្សាការខ្ទាស់ដៃស្តាំ រួចរំកិលឆ្លងគ្រាប់ចុចដើម្បីលេងបន្តគ្នា'],
          ['របារប្តូរឧបករណ៍លើអាកាស (ខាងលើ)', 'លើកម្រាមចង្អុលស្តាំឡើងលើតំបន់លេង រួចខ្ទាស់លើ PIANO / SYNTH / DRUMS / BASS / CHORD'],
          ['ដៃឆ្វេង (ឧបករណ៍មេឡូឌី)', 'បន្លាយសំឡេង (ខ្ទាស់), ប្តូរអុកតាវ ឬ កម្រិតសំឡេង (កម្ពស់ដៃ)'],
          ['ស្គរអាកាស (Air Drums)', 'ប្រើដៃទាំងពីរ ខ្ទាស់លើបន្ទះស្គរណាមួយដើម្បីវាយ'],
          ['ស៊ីនថេសៃហ្សឺអាកាស (Air Synth)', 'រំកិលដៃស្តាំឡើងចុះ (Y) ដើម្បីបើក-បិទតម្រងសំឡេង'],
        ]
      : [
          ['Right Index + Thumb Pinch', 'Play aimed note inside the calibrated zone (release to stop)'],
          ['Legato Slide Mode', 'Hold right-hand pinch and sweep horizontally across keys for smooth runs'],
          ['Air Quick-Bar (Top Strip)', 'Lift right index above the play zone and pinch PIANO / SYNTH / DRUMS / BASS / CHORD hands-free'],
          ['Left Hand (Melodic Modes)', 'Controls Sustain Pedal (pinch), Octave Shift (height), or Expression Volume (height)'],
          ['Two-Hand Air Drums', 'Pinch over any of the 6 pads with either right or left hand simultaneously'],
          ['Air Synth Filter Sweep', 'Move right hand vertically (Y) inside the zone to sweep the low-pass filter cutoff'],
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">{t.gestureGuideTitle}</h2>
          <Button size="icon" variant="ghost" onClick={onClose} title={t.closeLabel}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-2.5">
          {rows.map(([gesture, desc]) => (
            <div
              key={gesture}
              className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 px-3.5 py-2.5"
            >
              <p className="text-xs font-semibold text-emerald-300">{gesture}</p>
              <p className="mt-0.5 text-xs text-zinc-300">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-end">
          <Button size="sm" variant="outline" onClick={onClose}>
            {t.closeLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
