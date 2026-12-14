export type Locale = 'en' | 'km';

export interface TranslationDictionary {
  appTitle: string;
  appSubtitle: string;
  startStudio: string;
  stopStudio: string;
  cameraStarting: string;
  cameraActive: string;
  cameraOffline: string;
  cameraPermissionDenied: string;
  cameraNotFound: string;
  cameraBusy: string;
  cameraUnsupported: string;
  trackingLoading: string;
  trackingReady: string;
  trackingError: string;
  delegateGpu: string;
  delegateCpu: string;
  trackingEngineLabel: string;
  trackingEngineAuto: string;
  trackingEngineGpu: string;
  trackingEngineCpu: string;
  audioUnlocked: string;
  audioLocked: string;
  enableAudio: string;
  panicAllNotesOff: string;
  calibrateZone: string;
  calibratingTitle: string;
  calibrateStep1: string;
  calibrateStep2: string;
  calibrateCapture: string;
  calibrateCancel: string;
  calibrateReset: string;
  calibrationSaved: string;
  rightHandLabel: string;
  leftHandLabel: string;
  pinchActive: string;
  pinchReady: string;
  noHandDetected: string;
  instrumentAirPiano: string;
  instrumentAirSynth: string;
  instrumentAirDrums: string;
  instrumentAirBass: string;
  instrumentSelectorLabel: string;
  synthFilterLabel: string;
  metronomeLabel: string;
  exportTake: string;
  exportAudio: string;
  exportMidi: string;
  loopTake: string;
  playModeLabel: string;
  playModeLock: string;
  playModeGlide: string;
  airQuickBarLabel: string;
  gestureGuideTitle: string;
  gestureGuideButton: string;
  closeLabel: string;
  pinchSensitivityLabel: string;
  sensitivityTight: string;
  sensitivityBalanced: string;
  sensitivityEasy: string;
  drumsTwoHandHint: string;
  keyLayoutLabel: string;
  rootNoteLabel: string;
  layoutTwoOctaves: string;
  layoutOneOctave: string;
  layoutMinorTwoOctaves: string;
  layoutPentatonic: string;
  layoutBlues: string;
  chordModeLabel: string;
  chordModeSingle: string;
  chordModeTriad: string;
  leftHandControlLabel: string;
  leftModeSustain: string;
  leftModeOctave: string;
  leftModeVolume: string;
  leftModeOff: string;
  sustainOn: string;
  sustainOff: string;
  octaveLabel: string;
  masterVolume: string;
  reverbMix: string;
  delayMix: string;
  fullscreenEnter: string;
  fullscreenExit: string;
  stopAllTakes: string;
  midiOutTitle: string;
  midiOutConnect: string;
  midiOutOff: string;
  midiOutUnsupported: string;
  midiOutNone: string;
  cameraDevice: string;
  mirrorVideo: string;
  swapHandsLabel: string;
  showLandmarks: string;
  activeNote: string;
  hoveredKey: string;
  recorderTitle: string;
  recordStart: string;
  recordStop: string;
  playbackPlay: string;
  playbackStop: string;
  savedTakes: string;
  noTakesYet: string;
  deleteTake: string;
  airPlayingHint: string;
  handsDetected: string;
  fpsLabel: string;
  pinchRatioLabel: string;
  outputLevel: string;
  clickKeyHint: string;
  retryCamera: string;
  recordVideoStart: string;
  recordVideoStop: string;
}

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  en: {
    appTitle: 'AI Hand Music Studio',
    appSubtitle: 'Air Piano • Real-Time Spatial Hand Tracking',
    startStudio: 'Start Studio',
    stopStudio: 'Stop Studio',
    cameraStarting: 'Starting Camera...',
    cameraActive: 'Camera Live',
    cameraOffline: 'Camera Off',
    cameraPermissionDenied:
      'Camera permission was denied. Allow webcam access in your browser address bar and click Retry.',
    cameraNotFound: 'No webcam was detected on this device. Connect a camera and click Retry.',
    cameraBusy: 'Camera is currently in use by another application. Close it and click Retry.',
    cameraUnsupported:
      'Webcam API is unavailable in this browser or context. Use Chrome or Edge over HTTPS or localhost.',
    trackingLoading: 'Loading Hand Landmarker...',
    trackingReady: 'Tracking Active',
    trackingError: 'Tracking Error',
    delegateGpu: 'GPU',
    delegateCpu: 'CPU Fallback',
    trackingEngineLabel: 'Tracking Engine',
    trackingEngineAuto: 'Auto (GPU → CPU)',
    trackingEngineGpu: 'GPU (WebGL)',
    trackingEngineCpu: 'CPU (Compatible)',
    audioUnlocked: 'Audio Ready',
    audioLocked: 'Audio Locked',
    enableAudio: 'Enable Audio',
    panicAllNotesOff: 'All Notes Off',
    calibrateZone: 'Calibrate Play Zone',
    calibratingTitle: 'Air Zone Calibration',
    calibrateStep1: 'Point your RIGHT index finger to the TOP-LEFT corner of your playing area, then hold pinch or click Capture.',
    calibrateStep2: 'Point your RIGHT index finger to the BOTTOM-RIGHT corner of your playing area, then hold pinch or click Capture.',
    calibrateCapture: 'Capture Corner',
    calibrateCancel: 'Cancel',
    calibrateReset: 'Reset Default',
    calibrationSaved: 'Zone Calibrated',
    rightHandLabel: 'Right Hand (Notes)',
    leftHandLabel: 'Left Hand (Control)',
    pinchActive: 'PINCHING',
    pinchReady: 'OPEN',
    noHandDetected: 'Not Detected',
    instrumentAirPiano: 'Air Piano',
    instrumentAirSynth: 'Air Synth',
    instrumentAirDrums: 'Air Drums',
    instrumentAirBass: 'Air Bass',
    instrumentSelectorLabel: 'Instrument',
    synthFilterLabel: 'Filter Sweep (Y)',
    metronomeLabel: 'Metronome',
    exportTake: 'Export JSON',
    exportAudio: 'Download Audio',
    exportMidi: 'Export MIDI (.mid)',
    loopTake: 'Loop Playback',
    playModeLabel: 'Pinch Glide',
    playModeLock: 'Hold Note',
    playModeGlide: 'Legato Slide',
    airQuickBarLabel: 'Air Quick-Bar',
    gestureGuideTitle: 'Hands-Free Air Gesture Guide',
    gestureGuideButton: 'Guide',
    closeLabel: 'Close',
    pinchSensitivityLabel: 'Pinch Sensitivity',
    sensitivityTight: 'Tight (Precise)',
    sensitivityBalanced: 'Balanced',
    sensitivityEasy: 'Easy (Light)',
    drumsTwoHandHint: 'Two-hand Air Drums active • Pinch with either hand over a pad to strike',
    keyLayoutLabel: 'Scale & Keys',
    rootNoteLabel: 'Root Key',
    layoutTwoOctaves: 'Major • 2 Octaves (14 Keys)',
    layoutOneOctave: 'Major • 1 Octave (8 Keys)',
    layoutMinorTwoOctaves: 'Natural Minor • 2 Octaves (14 Keys)',
    layoutPentatonic: 'Pentatonic • 2 Octaves (10 Keys)',
    layoutBlues: 'Blues • 2 Octaves (12 Keys)',
    chordModeLabel: 'Voicing',
    chordModeSingle: 'Single Note',
    chordModeTriad: 'Diatonic Triad',
    leftHandControlLabel: 'Left-Hand Control',
    leftModeSustain: 'Sustain Pedal (Pinch)',
    leftModeOctave: 'Octave Shift (Height)',
    leftModeVolume: 'Expression Volume (Height)',
    leftModeOff: 'Disabled',
    sustainOn: 'SUSTAIN ON',
    sustainOff: 'SUSTAIN OFF',
    octaveLabel: 'Octave',
    masterVolume: 'Master Volume',
    reverbMix: 'Studio Reverb',
    delayMix: 'Tempo Delay',
    fullscreenEnter: 'Fullscreen Stage',
    fullscreenExit: 'Exit Fullscreen',
    stopAllTakes: 'Stop All',
    midiOutTitle: 'Web MIDI Output (DAW)',
    midiOutConnect: 'Scan MIDI Ports',
    midiOutOff: 'Internal Audio Only',
    midiOutUnsupported: 'Web MIDI is unsupported in this browser',
    midiOutNone: 'No external MIDI outputs detected',
    cameraDevice: 'Camera Input',
    mirrorVideo: 'Mirror Preview',
    swapHandsLabel: 'Swap L/R Hands',
    showLandmarks: 'Hand Overlay',
    activeNote: 'Playing',
    hoveredKey: 'Aiming',
    recorderTitle: 'Performance Recorder',
    recordStart: 'Record',
    recordStop: 'Stop Rec',
    playbackPlay: 'Play',
    playbackStop: 'Stop',
    savedTakes: 'Saved Takes (IndexedDB)',
    noTakesYet: 'No recorded takes yet. Pinch notes while recording to save a take.',
    deleteTake: 'Delete',
    airPlayingHint: 'Move right index finger across the calibrated zone. Pinch thumb + index to play, release to stop.',
    handsDetected: 'Hands',
    fpsLabel: 'FPS',
    pinchRatioLabel: 'Pinch',
    outputLevel: 'Output',
    clickKeyHint: 'Hands-free air playing active • Keys can also be clicked to audition audio',
    retryCamera: 'Retry Camera',
    recordVideoStart: 'Rec Video',
    recordVideoStop: 'Stop Video',
  },
  km: {
    appTitle: 'ស្ទូឌីយោតន្ត្រីដៃ AI',
    appSubtitle: 'ព្យាណូអាកាស • តាមដានដៃក្នុងពេលជាក់ស្តែង',
    startStudio: 'ចាប់ផ្តើមស្ទូឌីយោ',
    stopStudio: 'បញ្ឈប់ស្ទូឌីយោ',
    cameraStarting: 'កំពុងបើកកាមេរ៉ា...',
    cameraActive: 'កាមេរ៉ាកំពុងដំណើរការ',
    cameraOffline: 'កាមេរ៉ាបិទ',
    cameraPermissionDenied:
      'ការអនុញ្ញាតកាមេរ៉ាត្រូវបានបដិសេធ។ សូមអនុញ្ញាតកាមេរ៉ាក្នុងកម្មវិធីរុករក រួចចុចព្យាយាមម្តងទៀត។',
    cameraNotFound: 'រកមិនឃើញកាមេរ៉ានៅលើឧបករណ៍នេះទេ។ សូមភ្ជាប់កាមេរ៉ា រួចចុចព្យាយាមម្តងទៀត។',
    cameraBusy: 'កាមេរ៉ាកំពុងត្រូវបានប្រើដោយកម្មវិធីផ្សេង។ សូមបិទវា រួចចុចព្យាយាមម្តងទៀត។',
    cameraUnsupported:
      'កម្មវិធីរុករកនេះមិនគាំទ្រ API កាមេរ៉ាទេ។ សូមប្រើ Chrome ឬ Edge តាម HTTPS ឬ localhost។',
    trackingLoading: 'កំពុងផ្ទុកប្រព័ន្ធតាមដានដៃ...',
    trackingReady: 'ការតាមដានដំណើរការ',
    trackingError: 'កំហុសការតាមដាន',
    delegateGpu: 'GPU',
    delegateCpu: 'CPU បម្រុង',
    trackingEngineLabel: 'ម៉ាស៊ីនតាមដានដៃ',
    trackingEngineAuto: 'ស្វ័យប្រវត្តិ (GPU → CPU)',
    trackingEngineGpu: 'GPU (WebGL)',
    trackingEngineCpu: 'CPU (ទូទៅ)',
    audioUnlocked: 'សំឡេងរួចរាល់',
    audioLocked: 'សំឡេងជាប់សោ',
    enableAudio: 'បើកសំឡេង',
    panicAllNotesOff: 'បិទណូតទាំងអស់',
    calibrateZone: 'ក្រិតតំបន់លេង',
    calibratingTitle: 'ការក្រិតតំបន់លេងលើអាកាស',
    calibrateStep1: 'ចង្អុលម្រាមដៃចង្អុលស្តាំទៅជ្រុងលើ-ឆ្វេងនៃតំបន់លេង បន្ទាប់មកខ្ទាស់ម្រាម ឬចុចថតយក។',
    calibrateStep2: 'ចង្អុលម្រាមដៃចង្អុលស្តាំទៅជ្រុងក្រោម-ស្តាំនៃតំបន់លេង បន្ទាប់មកខ្ទាស់ម្រាម ឬចុចថតយក។',
    calibrateCapture: 'ថតយកជ្រុង',
    calibrateCancel: 'បោះបង់',
    calibrateReset: 'កំណត់លំនាំដើម',
    calibrationSaved: 'បានក្រិតតំបន់រួចរាល់',
    rightHandLabel: 'ដៃស្តាំ (ណូតតន្ត្រី)',
    leftHandLabel: 'ដៃឆ្វេង (ការគ្រប់គ្រង)',
    pinchActive: 'កំពុងខ្ទាស់',
    pinchReady: 'បើកម្រាម',
    noHandDetected: 'មិនឃើញដៃ',
    instrumentAirPiano: 'ព្យាណូអាកាស',
    instrumentAirSynth: 'ស៊ីនថេសៃហ្សឺអាកាស',
    instrumentAirDrums: 'ស្គរអាកាស',
    instrumentAirBass: 'បាសអាកាស',
    instrumentSelectorLabel: 'ឧបករណ៍តន្ត្រី',
    synthFilterLabel: 'តម្រងសំឡេង (Y)',
    metronomeLabel: 'មេត្រូណូម',
    exportTake: 'នាំចេញ JSON',
    exportAudio: 'ទាញយកសំឡេង',
    exportMidi: 'នាំចេញ MIDI (.mid)',
    loopTake: 'ចាក់ឡើងវិញជារង្វង់',
    playModeLabel: 'របៀបខ្ទាស់',
    playModeLock: 'រក្សាណូត',
    playModeGlide: 'រអិលបន្តណូត',
    airQuickBarLabel: 'របារប្តូរឧបករណ៍លើអាកាស',
    gestureGuideTitle: 'មគ្គុទ្ទេសក៍កាយវិការលេងលើអាកាស',
    gestureGuideButton: 'មគ្គុទ្ទេសក៍',
    closeLabel: 'បិទ',
    pinchSensitivityLabel: 'ភាពរសើបនៃការខ្ទាស់',
    sensitivityTight: 'តឹង (ច្បាស់លាស់)',
    sensitivityBalanced: 'មានតុល្យភាព',
    sensitivityEasy: 'ងាយស្រួល (ស្រាល)',
    drumsTwoHandHint: 'ស្គរអាកាសដៃទាំងពីរដំណើរការ • ខ្ទាស់ដៃណាមួយលើបន្ទះដើម្បីវាយស្គរ',
    keyLayoutLabel: 'មាត្រដ្ឋាន និងគ្រាប់ចុច',
    rootNoteLabel: 'សោរមូលដ្ឋាន',
    layoutTwoOctaves: 'Major • 2 អុកតាវ (14 គ្រាប់)',
    layoutOneOctave: 'Major • 1 អុកតាវ (8 គ្រាប់)',
    layoutMinorTwoOctaves: 'Minor • 2 អុកតាវ (14 គ្រាប់)',
    layoutPentatonic: 'Pentatonic • 2 អុកតាវ (10 គ្រាប់)',
    layoutBlues: 'Blues • 2 អុកតាវ (12 គ្រាប់)',
    chordModeLabel: 'ទម្រង់សំឡេង',
    chordModeSingle: 'ណូតទោល',
    chordModeTriad: 'អាគ័រ ៣ ណូត',
    leftHandControlLabel: 'ការគ្រប់គ្រងដៃឆ្វេង',
    leftModeSustain: 'បន្លាយសំឡេង (ខ្ទាស់)',
    leftModeOctave: 'ប្តូរអុកតាវ (កម្ពស់ដៃ)',
    leftModeVolume: 'កម្រិតសំឡេង (កម្ពស់ដៃ)',
    leftModeOff: 'បិទ',
    sustainOn: 'បន្លាយសំឡេង បើក',
    sustainOff: 'បន្លាយសំឡេង បិទ',
    octaveLabel: 'អុកតាវ',
    masterVolume: 'កម្រិតសំឡេងរួម',
    reverbMix: 'សំឡេងអេកូស្ទូឌីយោ',
    delayMix: 'ឌីឡេតាមចង្វាក់',
    fullscreenEnter: 'ពេញអេក្រង់',
    fullscreenExit: 'ចាកចេញពីពេញអេក្រង់',
    stopAllTakes: 'ឈប់ទាំងអស់',
    midiOutTitle: 'ច្រកចេញ Web MIDI (DAW)',
    midiOutConnect: 'ស្វែងរកច្រក MIDI',
    midiOutOff: 'សំឡេងខាងក្នុងតែប៉ុណ្ណោះ',
    midiOutUnsupported: 'កម្មវិធីរុករកនេះមិនគាំទ្រ Web MIDI ទេ',
    midiOutNone: 'រកមិនឃើញឧបករណ៍ MIDI ខាងក្រៅទេ',
    cameraDevice: 'ឧបករណ៍កាមេរ៉ា',
    mirrorVideo: 'ឆ្លុះកញ្ចក់វីដេអូ',
    swapHandsLabel: 'ប្តូរដៃឆ្វេង/ស្តាំ',
    showLandmarks: 'បង្ហាញចំណុចដៃ',
    activeNote: 'កំពុងលេង',
    hoveredKey: 'កំពុងតម្រង់',
    recorderTitle: 'ឧបករណ៍ថតការសម្តែង',
    recordStart: 'ថត',
    recordStop: 'ឈប់ថត',
    playbackPlay: 'ចាក់ស្តាប់',
    playbackStop: 'ឈប់',
    savedTakes: 'ការថតដែលបានរក្សាទុក (IndexedDB)',
    noTakesYet: 'មិនទាន់មានការថតទេ។ ខ្ទាស់ណូតពេលកំពុងថតដើម្បីរក្សាទុក។',
    deleteTake: 'លុប',
    airPlayingHint: 'រំកិលម្រាមចង្អុលស្តាំក្នុងតំបន់ក្រិត។ ខ្ទាស់មេដៃ និងម្រាមចង្អុលដើម្បីលេង លែងដើម្បីឈប់។',
    handsDetected: 'ដៃ',
    fpsLabel: 'FPS',
    pinchRatioLabel: 'ខ្ទាស់',
    outputLevel: 'កម្រិតចេញ',
    clickKeyHint: 'ការលេងលើអាកាសដំណើរការ • អាចចុចគ្រាប់ចុចដើម្បីសាកល្បងសំឡេងផងដែរ',
    retryCamera: 'ព្យាយាមបើកកាមេរ៉ាម្តងទៀត',
    recordVideoStart: 'ថតវីដេអូ',
    recordVideoStop: 'ឈប់ថតវីដេអូ',
  },
};
