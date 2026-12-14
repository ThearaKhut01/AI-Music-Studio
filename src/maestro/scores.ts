export type OrchestraSection = 'strings' | 'woodwinds' | 'brass' | 'timpani';

export interface ScoreStep {
  /** Duration in quarter-note beats (e.g. 1 = quarter, 0.5 = eighth, 2 = half). */
  beats: number;
  strings?: string[];
  woodwinds?: string[];
  brass?: string[];
  timpani?: string;
}

export interface ClassicalScore {
  id: 'ode-to-joy' | 'hungarian-dance-5' | 'blue-danube';
  title: string;
  composer: string;
  timeSignature: '4/4' | '3/4';
  beatsPerBar: 4 | 3;
  baseBpm: number;
  steps: ScoreStep[];
}

export const CLASSICAL_SCORES: ClassicalScore[] = [
  {
    id: 'ode-to-joy',
    title: 'Ode to Joy (Symphony No. 9)',
    composer: 'Ludwig van Beethoven',
    timeSignature: '4/4',
    beatsPerBar: 4,
    baseBpm: 112,
    steps: [
      // Bar 1: E E F G
      { beats: 1, strings: ['E4', 'C4'], woodwinds: ['E5'], brass: ['C3', 'G3'], timpani: 'C2' },
      { beats: 1, strings: ['E4'], woodwinds: ['E5'] },
      { beats: 1, strings: ['F4', 'D4'], woodwinds: ['F5'], brass: ['G2', 'D3'] },
      { beats: 1, strings: ['G4', 'E4'], woodwinds: ['G5'] },
      // Bar 2: G F E D
      { beats: 1, strings: ['G4', 'C4'], woodwinds: ['G5'], brass: ['C3', 'E3'], timpani: 'G1' },
      { beats: 1, strings: ['F4'], woodwinds: ['F5'] },
      { beats: 1, strings: ['E4', 'C4'], woodwinds: ['E5'], brass: ['G2', 'B2'] },
      { beats: 1, strings: ['D4'], woodwinds: ['D5'] },
      // Bar 3: C C D E
      { beats: 1, strings: ['C4', 'E3'], woodwinds: ['C5'], brass: ['C3', 'G3'], timpani: 'C2' },
      { beats: 1, strings: ['C4'], woodwinds: ['C5'] },
      { beats: 1, strings: ['D4', 'G3'], woodwinds: ['D5'], brass: ['G2', 'D3'] },
      { beats: 1, strings: ['E4', 'C4'], woodwinds: ['E5'] },
      // Bar 4: E. D D-
      { beats: 1.5, strings: ['E4', 'C4'], woodwinds: ['E5'], brass: ['G2', 'B2', 'D3'], timpani: 'G1' },
      { beats: 0.5, strings: ['D4'], woodwinds: ['D5'] },
      { beats: 2, strings: ['D4', 'B3'], brass: ['G2', 'D3'] },
      // Bar 5: E E F G
      { beats: 1, strings: ['E4', 'C4'], woodwinds: ['E5'], brass: ['C3', 'G3'], timpani: 'C2' },
      { beats: 1, strings: ['E4'], woodwinds: ['E5'] },
      { beats: 1, strings: ['F4', 'D4'], woodwinds: ['F5'], brass: ['F2', 'C3'] },
      { beats: 1, strings: ['G4', 'E4'], woodwinds: ['G5'] },
      // Bar 6: G F E D
      { beats: 1, strings: ['G4', 'C4'], woodwinds: ['G5'], brass: ['C3', 'E3'], timpani: 'G1' },
      { beats: 1, strings: ['F4'], woodwinds: ['F5'] },
      { beats: 1, strings: ['E4', 'C4'], woodwinds: ['E5'], brass: ['F2', 'A2'] },
      { beats: 1, strings: ['D4'], woodwinds: ['D5'] },
      // Bar 7: C C D E
      { beats: 1, strings: ['C4', 'E3'], woodwinds: ['C5'], brass: ['C3', 'G3'], timpani: 'C2' },
      { beats: 1, strings: ['C4'], woodwinds: ['C5'] },
      { beats: 1, strings: ['D4', 'F3'], woodwinds: ['D5'], brass: ['G2', 'B2'] },
      { beats: 1, strings: ['E4', 'G3'], woodwinds: ['E5'] },
      // Bar 8: D. C C-
      { beats: 1.5, strings: ['D4', 'B3'], woodwinds: ['D5'], brass: ['G2', 'D3'], timpani: 'G1' },
      { beats: 0.5, strings: ['C4'], woodwinds: ['C5'] },
      { beats: 2, strings: ['C4', 'E4', 'G4'], woodwinds: ['C5'], brass: ['C3', 'G3'], timpani: 'C2' },
    ],
  },
  {
    id: 'hungarian-dance-5',
    title: 'Hungarian Dance No. 5',
    composer: 'Johannes Brahms',
    timeSignature: '4/4',
    beatsPerBar: 4,
    baseBpm: 122,
    steps: [
      // Expressive G-minor opening phrase
      { beats: 1.5, strings: ['D4', 'G3'], woodwinds: ['D5'], brass: ['G2', 'D3'], timpani: 'G1' },
      { beats: 0.5, strings: ['G4'], woodwinds: ['G5'] },
      { beats: 1.5, strings: ['Bb4', 'G4'], woodwinds: ['Bb5'], brass: ['G2', 'Bb2', 'D3'], timpani: 'D2' },
      { beats: 0.5, strings: ['G4'], woodwinds: ['G5'] },
      // F# G A G F# G
      { beats: 1, strings: ['F#4', 'D4'], woodwinds: ['F#5'], brass: ['D2', 'A2'], timpani: 'D2' },
      { beats: 0.5, strings: ['G4'], woodwinds: ['G5'] },
      { beats: 0.5, strings: ['A4'] },
      { beats: 1, strings: ['G4', 'Bb3'], brass: ['G2', 'D3'], timpani: 'G1' },
      { beats: 1, strings: ['D4'], woodwinds: ['D5'] },
      // Eb D C Bb A G
      { beats: 1, strings: ['Eb4', 'C4'], woodwinds: ['Eb5'], brass: ['C3', 'G3'], timpani: 'C2' },
      { beats: 0.5, strings: ['D4'], woodwinds: ['D5'] },
      { beats: 0.5, strings: ['C4'] },
      { beats: 1, strings: ['Bb3', 'G3'], brass: ['G2', 'D3'] },
      { beats: 1, strings: ['A3', 'F#3'], brass: ['D2', 'A2'], timpani: 'D2' },
      // Fiery turn
      { beats: 0.5, strings: ['G3'], woodwinds: ['G4'], timpani: 'G1' },
      { beats: 0.5, strings: ['A3'], woodwinds: ['A4'] },
      { beats: 0.5, strings: ['Bb3'], woodwinds: ['Bb4'] },
      { beats: 0.5, strings: ['C4'], woodwinds: ['C5'] },
      { beats: 1, strings: ['D4', 'G4', 'Bb4'], brass: ['G2', 'D3', 'G3'], timpani: 'G1' },
      { beats: 1, strings: ['D4', 'F#4', 'A4'], brass: ['D2', 'A2', 'D3'], timpani: 'D2' },
      // Grand cadence
      { beats: 2, strings: ['G4', 'Bb4', 'D5'], woodwinds: ['G5'], brass: ['G2', 'D3', 'G3'], timpani: 'G1' },
      { beats: 2, strings: ['G4', 'D4'], brass: ['G2', 'D3'] },
    ],
  },
  {
    id: 'blue-danube',
    title: 'The Blue Danube Waltz',
    composer: 'Johann Strauss II',
    timeSignature: '3/4',
    beatsPerBar: 3,
    baseBpm: 136,
    steps: [
      // Iconic D-major rising waltz motif (3/4 triangle pattern!)
      { beats: 1, strings: ['D4'], woodwinds: ['D5'], brass: ['D2', 'A2'], timpani: 'D2' },
      { beats: 1, strings: ['D4', 'F#4'], brass: ['A2', 'D3'] },
      { beats: 1, strings: ['F#4', 'A4'], woodwinds: ['F#5'], brass: ['A2', 'D3'] },

      { beats: 1, strings: ['A4', 'D4'], woodwinds: ['A5'], brass: ['D2', 'A2'], timpani: 'D2' },
      { beats: 1, strings: ['A4', 'F#4'], brass: ['A2', 'D3'] },
      { beats: 1, strings: ['A4', 'F#4'], woodwinds: ['F#5'] },

      { beats: 1, strings: ['F#4', 'D4'], woodwinds: ['F#5'], brass: ['A2', 'E3'], timpani: 'A1' },
      { beats: 1, strings: ['F#4', 'D4'], brass: ['A2', 'C#3'] },
      { beats: 1, strings: ['E4', 'C#4'], woodwinds: ['E5'] },

      { beats: 1, strings: ['E4', 'A3'], woodwinds: ['E5'], brass: ['A2', 'E3'], timpani: 'A1' },
      { beats: 1, strings: ['G4', 'C#4'], brass: ['A2', 'E3'] },
      { beats: 1, strings: ['G4', 'E4'], woodwinds: ['G5'] },

      // Second phrase
      { beats: 1, strings: ['E4', 'C#4'], woodwinds: ['E5'], brass: ['A2', 'E3'], timpani: 'A1' },
      { beats: 1, strings: ['E4', 'G4'], brass: ['A2', 'C#3'] },
      { beats: 1, strings: ['G4', 'B4'], woodwinds: ['G5'] },

      { beats: 1, strings: ['B4', 'E4'], woodwinds: ['B5'], brass: ['E2', 'B2'], timpani: 'E2' },
      { beats: 1, strings: ['A4', 'F#4'], brass: ['D2', 'A2'] },
      { beats: 1, strings: ['F#4', 'D4'], woodwinds: ['F#5'] },

      { beats: 1, strings: ['D4', 'F#4', 'A4'], woodwinds: ['D5'], brass: ['D2', 'A2', 'D3'], timpani: 'D2' },
      { beats: 1, strings: ['F#4', 'A4'], brass: ['A2', 'D3'] },
      { beats: 1, strings: ['D4', 'F#4'], woodwinds: ['A4'] },
    ],
  },
];
