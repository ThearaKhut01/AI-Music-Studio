import type { RecordedTake } from '@/engines/types';

function encodeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function uint16BE(n: number): [number, number] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function uint32BE(n: number): [number, number, number, number] {
  return [(n >> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/**
 * Encodes a RecordedTake into a Standard MIDI File (SMF Type 0, 480 PPQ).
 * Drums are routed to General MIDI channel 10 (0x09); melodic instruments to channel 1 (0x00).
 */
export function encodeTakeToMidi(take: RecordedTake, bpm = 120): Uint8Array {
  const ppq = 480;
  const safeBpm = Math.min(240, Math.max(40, Math.round(bpm)));
  const usPerQuarter = Math.round(60_000_000 / safeBpm);
  const ticksPerMs = (ppq * safeBpm) / 60_000;
  const channel = take.instrument === 'air-drums' ? 9 : 0;

  const track: number[] = [];

  // Meta event: Set Tempo (FF 51 03 tt tt tt) at delta 0
  track.push(
    0x00,
    0xff,
    0x51,
    0x03,
    (usPerQuarter >> 16) & 0xff,
    (usPerQuarter >> 8) & 0xff,
    usPerQuarter & 0xff,
  );

  // Program change for melodic instruments
  if (channel === 0) {
    const program =
      take.instrument === 'air-synth' ? 81 : take.instrument === 'air-bass' ? 33 : 0;
    track.push(0x00, 0xc0 | channel, program);
  }

  const sorted = [...take.events].sort((a, b) => a.timeOffsetMs - b.timeOffsetMs);
  let lastTick = 0;

  for (const ev of sorted) {
    const tick = Math.max(lastTick, Math.round(ev.timeOffsetMs * ticksPerMs));
    const delta = tick - lastTick;
    lastTick = tick;

    const note = Math.min(127, Math.max(0, Math.round(ev.midi)));
    const vel = Math.min(127, Math.max(1, Math.round(ev.velocity * 127)));

    if (ev.type === 'noteOn') {
      track.push(...encodeVarLen(delta), 0x90 | channel, note, vel);
      // For one-shot drums, pair a short noteOff 60 ticks later so DAWs see clean drum hits
      if (take.instrument === 'air-drums') {
        track.push(...encodeVarLen(60), 0x80 | channel, note, 0);
        lastTick += 60;
      }
    } else if (take.instrument !== 'air-drums') {
      track.push(...encodeVarLen(delta), 0x80 | channel, note, 0);
    }
  }

  // End of Track meta event (FF 2F 00)
  track.push(0x00, 0xff, 0x2f, 0x00);

  // Header chunk: MThd, length=6, format=0, ntrks=1, division=ppq
  const header = [
    0x4d, 0x54, 0x68, 0x64,
    ...uint32BE(6),
    ...uint16BE(0),
    ...uint16BE(1),
    ...uint16BE(ppq),
  ];

  // Track chunk: MTrk, length, data
  const trackChunk = [0x4d, 0x54, 0x72, 0x6b, ...uint32BE(track.length), ...track];

  return new Uint8Array([...header, ...trackChunk]);
}
