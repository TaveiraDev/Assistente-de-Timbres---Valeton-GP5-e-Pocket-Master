/**
 * Valeton GP-5 Signal Chain, Effect Models, Parameters & SysEx Protocol Definitions
 * Aligned 100% with Official Valeton GP-5 Online Manual (Firmware V1.0.3).
 */

export type GP5ModuleId =
  | 'NR'
  | 'PRE'
  | 'DST'
  | 'NS'
  | 'AMP'
  | 'CAB'
  | 'EQ'
  | 'MOD'
  | 'DLY'
  | 'RVB';

export type GP5ParameterScale =
  | 'linear'
  | 'percentage'
  | 'db'
  | 'ms'
  | 'hz'
  | 'enum'
  | 'boolean';

export interface GP5ParameterDef {
  id: string;
  name: string;
  shortName: string;
  /** Byte offset / parameter slot ID within the module SysEx frame (0x00 - 0x0F) */
  paramByte: number;
  min: number;
  max: number;
  defaultValue: number;
  step: number;
  unit?: string;
  scaleType: GP5ParameterScale;
  enumLabels?: string[];
}

export interface GP5EffectModel {
  id: string;
  /** Exact 16-bit effect model identifier (encoded as 7-bit nibbles in SysEx) */
  modelIdByte: number;
  name: string;
  basedOn: string;
  category: string;
  description: string;
  parameters: GP5ParameterDef[];
}

export interface GP5ModuleSysExAddress {
  /** Module block identifier byte */
  moduleByte: number;
  /** Parameter address byte for module bypass state (0 = off, 1 = on) */
  bypassParamByte: number;
  /** Parameter address byte for active effect model index */
  modelParamByte: number;
  /** Parameter address byte for slot position in signal chain */
  slotOrderByte: number;
}

export interface GP5ModuleDefinition {
  id: GP5ModuleId;
  index: number;
  name: string;
  shortName: string;
  description: string;
  colorHex: string;
  movable?: boolean;
  /** Standard USB-MIDI Control Change number for module bypass (CC#48 - CC#57) */
  bypassCC: number;
  sysexAddress: GP5ModuleSysExAddress;
  models: GP5EffectModel[];
}

export interface GP5ModuleRuntimeState {
  enabled: boolean;
  modelId: string;
  params: Record<string, number>;
}

export interface GP5PatchState {
  patchIndex: number;
  patchName: string;
  patchVolume: number;
  bpm: number;
  signalChainOrder: GP5ModuleId[];
  modules: Record<GP5ModuleId, GP5ModuleRuntimeState>;
}

export interface GP5PatchSummary {
  patchIndex: number;
  patchName: string;
  category: string;
  isUserModified?: boolean;
}

/**
 * Valeton / Changsha Hotone Audio SysEx Constants
 * Standard MIDI Manufacturer ID: 00 21 25 (short 21 25)
 */
export const GP5_SYSEX_PROTOCOL = {
  START_BYTE: 0xf0,
  END_BYTE: 0xf7,
  MANUFACTURER_ID: [0x21, 0x25] as const,
  MANUFACTURER_ID_EXTENDED: [0x00, 0x21, 0x25] as const,
  /** Device signature: 0x7E (Universal / Sub-ID) + ASCII "GP-5" */
  DEVICE_HEADER: [0x7e, 0x47, 0x50, 0x2d, 0x35] as const,
  COMPACT_DEVICE_ID: 0x05,
  OPCODES: {
    READ_PATCH: 0x11,
    PATCH_DATA_RESPONSE: 0x12,
    WRITE_PARAM: 0x13,
    TOGGLE_MODULE: 0x14,
    SELECT_MODEL: 0x15,
    REORDER_CHAIN: 0x16,
    SAVE_PATCH: 0x17,
    SAVE_PATCH_ACK: 0x18,
    PATCH_META: 0x19,
    REQUEST_PATCH_BANK: 0x1a,
    TUNER_STATE: 0x1b,
  },
  UNIVERSAL_DEVICE_INQUIRY: [0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7] as const,
  PARAMETER_DEBOUNCE_MS: 50,
  MAX_PATCH_NAME_LENGTH: 16,
  MIN_PATCH_INDEX: 0,
  MAX_PATCH_INDEX: 99,
} as const;

/** Official GP-5 Firmware V1.0.3 MIDI Control Information List (Manual p. 40) */
export const GP5_GLOBAL_CC = {
  MIDI_CHANNEL: 0, // Channel 1 (0-indexed)
  PATCH_SELECT: 0, // CC#0 (0-99)
  PATCH_VOLUME: 7, // CC#7 (0-100)
  BANK_PREV: 22, // CC#22
  BANK_NEXT: 23, // CC#23
  PATCH_PREV: 24, // CC#24
  PATCH_NEXT: 25, // CC#25
  SONGLIST_PREV: 29, // CC#29
  SONGLIST_NEXT: 30, // CC#30
  TUNER_TOGGLE: 58, // CC#58 (0-63: Off, 64-127: On)
  CTL: 69, // CC#69 (64-127: Trigger)
} as const;

export const DEFAULT_SIGNAL_CHAIN_ORDER: GP5ModuleId[] = [
  'NR',
  'PRE',
  'DST',
  'NS',
  'AMP',
  'CAB',
  'EQ',
  'MOD',
  'DLY',
  'RVB',
];

// ---------------------------------------------------------------------------
// Reusable Parameter Templates
// ---------------------------------------------------------------------------

const paramPct = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  defaultValue = 50
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min: 0,
  max: 100,
  defaultValue,
  step: 1,
  unit: '%',
  scaleType: 'percentage',
});

const paramLinear = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  min: number,
  max: number,
  defaultValue: number,
  unit = '',
  step = 1
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min,
  max,
  defaultValue,
  step,
  unit,
  scaleType: 'linear',
});

const paramDb = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  min = -12,
  max = 12,
  defaultValue = 0
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min,
  max,
  defaultValue,
  step: 1,
  unit: 'dB',
  scaleType: 'db',
});

const paramHz = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  min: number,
  max: number,
  defaultValue: number,
  step = 10
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min,
  max,
  defaultValue,
  step,
  unit: 'Hz',
  scaleType: 'hz',
});

const paramMs = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  min: number,
  max: number,
  defaultValue: number
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min,
  max,
  defaultValue,
  step: 5,
  unit: 'ms',
  scaleType: 'ms',
});

const paramEnum = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  enumLabels: string[],
  defaultValue = 0
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min: 0,
  max: Math.max(0, enumLabels.length - 1),
  defaultValue,
  step: 1,
  scaleType: 'enum',
  enumLabels,
});

const standardAmpParams = (
  defaults: {
    gain?: number;
    pres?: number;
    vol?: number;
    bass?: number;
    mid?: number;
    treble?: number;
  } = {},
  labels: { gain?: string; vol?: string } = {}
): GP5ParameterDef[] => [
  paramPct('gain', labels.gain ?? 'Gain', 'GAIN', 0x00, defaults.gain ?? 50),
  paramPct('pres', 'Presence', 'PRES', 0x01, defaults.pres ?? 50),
  paramPct('vol', labels.vol ?? 'Volume', 'VOL', 0x02, defaults.vol ?? 60),
  paramPct('bass', 'Bass', 'BASS', 0x03, defaults.bass ?? 50),
  paramPct('mid', 'Middle', 'MID', 0x04, defaults.mid ?? 50),
  paramPct('treble', 'Treble', 'TREB', 0x05, defaults.treble ?? 50),
];

const snapToneParams = (
  defaults: { gain?: number; vol?: number; bass?: number; mid?: number; treble?: number } = {}
): GP5ParameterDef[] => [
  paramPct('gain', 'Gain', 'GAIN', 0x00, defaults.gain ?? 50),
  paramPct('vol', 'Volume', 'VOL', 0x01, defaults.vol ?? 60),
  paramDb('bass', 'Bass', 'BASS', 0x02, -12, 12, defaults.bass ?? 0),
  paramDb('mid', 'Middle', 'MID', 0x03, -12, 12, defaults.mid ?? 0),
  paramDb('treble', 'Treble', 'TREB', 0x04, -12, 12, defaults.treble ?? 0),
];

const stdDelayParams = (
  minTime = 20,
  maxTime = 2000,
  defTime = 400,
  defMix = 35,
  defFb = 40
): GP5ParameterDef[] => [
  paramPct('mix', 'Mix', 'MIX', 0x00, defMix),
  paramMs('time', 'Time', 'TIME', 0x01, minTime, maxTime, defTime),
  paramPct('fb', 'Feedback', 'F.BK', 0x02, defFb),
  paramEnum('trail', 'Trail', 'TRAL', 0x03, ['Off', 'On'], 0),
];

// Official 50 Factory SnapTone Files from Valeton GP-5 Manual V1.0.3 (pp. 37-39)
const FACTORY_SNAPTONE_SPECS: Array<[string, string, string, string]> = [
  // Pedal (5)
  ['14 DST', 'Fortin NATAS Pedal', 'Factory SnapTone · Pedal', 'High-gain boutique metal distortion pedal capture.'],
  ['Force OCD', 'Fulltone OCD V3 (HP)', 'Factory SnapTone · Pedal', 'Dynamic overdrive/distortion capture with British touch sensitivity.'],
  ['Revolt DST', 'Suhr Riot (Natural)', 'Factory SnapTone · Pedal', 'High-gain stack-in-a-box distortion pedal capture.'],
  ['SweetDrive', 'Mad Professor Sweet Honey', 'Factory SnapTone · Pedal', 'Touch-sensitive low-to-medium overdrive capture.'],
  ['FlagmanDST', 'British Modern High-Gain', 'Factory SnapTone · Pedal', 'Tight modern British high-gain distortion pedal capture.'],
  // Clean Amp (10)
  ['Foxy 30', 'VOX AC30 2x12 Clean', 'Factory SnapTone · Clean', 'Classic British Class-A 2x12 chime capture.'],
  ['Twin RVB', 'Fender 65 Twin Reverb 2x12', 'Factory SnapTone · Clean', 'Iconic Blackface Normal channel clean capture.'],
  ['Match 30', 'Matchless DC-30 Ch1 2x12', 'Factory SnapTone · Clean', 'Boutique Class-A chime and glassy harmonic depth.'],
  ['MessStar S', 'Mesa/Boogie Lone Star Special 1x12', 'Factory SnapTone · Clean', 'Warm, round boutique EL84 American clean tone.'],
  ['MessJP CH1', 'Mesa/Boogie JP2C Ch1 4x12', 'Factory SnapTone · Clean', 'High-headroom articulate clean channel capture.'],
  ['Rock2 CL', 'Two-Rock Classic Reverb 1x12', 'Factory SnapTone · Clean', 'Complex, three-dimensional D-style clean tone capture.'],
  ['Lany LH20', 'Laney Lionheart L20H Clean 2x12', 'Factory SnapTone · Clean', 'Warm British single-ended Class-A clean capture.'],
  ['SUPDual', 'Supro Dual-Tone CH1+2 2x12', 'Factory SnapTone · Clean', 'Vintage mid-forward swampy studio combo capture.'],
  ['BJ3 CL', 'Fender Blues Junior III Clean 1x12', 'Factory SnapTone · Clean', 'Compact 15W EL84 studio clean capture.'],
  ['UK BB CL', 'Marshall Bluesbreaker Clean 2x12', 'Factory SnapTone · Clean', 'Open-back 60s British combo clean foundation.'],
  // Overdrive Amp (6)
  ['BJ3 OD', 'Fender Blues Junior III OD 1x12', 'Factory SnapTone · Overdrive', 'Cranked Blues Junior fat overdrive capture.'],
  ['UK BB OD', 'Marshall Bluesbreaker OD 2x12', 'Factory SnapTone · Overdrive', 'Classic singing Clapton-era British breakup capture.'],
  ['UK 410 OD', 'Marshall JVM410 Crunch 4x12', 'Factory SnapTone · Overdrive', 'Punchy modern Marshall crunch channel capture.'],
  ['Rock2 OD', 'Two-Rock Custom Reverb OD 2x12', 'Factory SnapTone · Overdrive', 'Creamy, singing boutique lead overdrive capture.'],
  ['HW100', 'Hiwatt Custom 100 DR103 4x12', 'Factory SnapTone · Overdrive', 'Massive headroom British rock edge capture.'],
  ['Juice CR N', 'Orange CR120 Dirty 4x12', 'Factory SnapTone · Overdrive', 'Thick fuzzy British midrange grind capture.'],
  // Distortion Amp (10)
  ['Foxy 30JMI', 'VOX JMI AC30 2x12 Driven', 'Factory SnapTone · Distortion', 'Cranked JMI-era AC30 saturation and chime.'],
  ['Bog DST', 'Bogner Ecstasy 101B Ch3 4x12', 'Factory SnapTone · Distortion', 'Liquid hot-rodded brown-sound lead channel capture.'],
  ['CV XV', 'Carvin XV-212 Lead 2x12', 'Factory SnapTone · Distortion', 'Focused 80s/90s fusion lead channel capture.'],
  ['MessJP CH2', 'Mesa/Boogie JP2C Ch2 4x12', 'Factory SnapTone · Distortion', 'Tight percussive prog-rock rhythm crunch capture.'],
  ['MessJP CH3', 'Mesa/Boogie JP2C Ch3 4x12', 'Factory SnapTone · Distortion', 'Singing high-gain progressive lead channel capture.'],
  ['UK 800', 'Marshall JCM800 4x12', 'Factory SnapTone · Distortion', 'Iconic 80s hard rock and heavy metal roar capture.'],
  ['UK SLP', 'Marshall 1959SLP 4x12', 'Factory SnapTone · Distortion', 'Cranked 100W Super Lead Plexi roar capture.'],
  ['UK410 DST1', 'Marshall JVM410 OD1 Red 4x12', 'Factory SnapTone · Distortion', 'Modern hot-rodded Marshall OD1 Red capture.'],
  ['UK410 DST2', 'Marshall JVM410 OD2 Red 4x12', 'Factory SnapTone · Distortion', 'High-saturation aggressive Marshall OD2 Red capture.'],
  ['UK 900', 'Marshall JCM900 Ch.B 4x12', 'Factory SnapTone · Distortion', '90s alt-rock and punk aggressive bite capture.'],
  // Hi-Gain Amp (9)
  ['UK 2000', 'Marshall JCM2000 4x12', 'Factory SnapTone · Hi Gain', 'Heavy modern rock and nu-metal DSL/TSL capture.'],
  ['UK DSL', 'Marshall DSL100H OD2 4x12', 'Factory SnapTone · Hi Gain', 'Tight high-gain British rhythm and shred capture.'],
  ['Dizz VH', 'Diezel VH4 Ch4 4x12', 'Factory SnapTone · Hi Gain', 'Ultra-tight German precision metal saturation.'],
  ['Mess TriV', 'Mesa/Boogie Triple Rectifier Ch3 Vintage 4x12', 'Factory SnapTone · Hi Gain', 'Thick organic high-gain Rectifier Vintage voicing.'],
  ['Mess TriM', 'Mesa/Boogie Triple Rectifier Ch3 Modern 4x12', 'Factory SnapTone · Hi Gain', 'Scooped, ferocious modern metal Rectifier wall.'],
  ['Mess 2C+', 'Mesa/Boogie Mark IIC+ Lead 4x12', 'Factory SnapTone · Hi Gain', 'Legendary focused thrash & prog lead sustain.'],
  ['Eagle Iron', 'ENGL Ironball E606 Lead 4x12', 'Factory SnapTone · Hi Gain', 'Crisp European high-gain attack and harmonic compression.'],
  ['H&K BLK200', 'Hughes & Kettner Black Spirit 200 Lead 4x12', 'Factory SnapTone · Hi Gain', 'Modern versatile German high-gain lead capture.'],
  ['JuiceCRMAX', 'Orange CR120 Dirty Max 4x12', 'Factory SnapTone · Hi Gain', 'Stoner/doom/sludge maxed-out Orange saturation.'],
  // Bass Amp (8) + Acoustic Sim (2)
  ['AGL DB BS', 'Aguilar DB 750 Bass Amp', 'Factory SnapTone · Bass', 'Warm tube-hybrid modern funk & rock bass capture.'],
  ['AMPG 6 BS', 'Ampeg SVT-6 Pro Bass Amp', 'Factory SnapTone · Bass', 'Deep punchy low-mid SVT studio bass capture.'],
  ['EB Faf BS', 'EBS Fafner Bass Amp', 'Factory SnapTone · Bass', 'Articulate high-clarity slap and modern bass capture.'],
  ['HACK BS', 'Hartke HD50 Bass Combo', 'Factory SnapTone · Bass', 'Clean balanced practice and studio bass tone.'],
  ['PV BS', 'Peavey VB-2 All-Tube Bass', 'Factory SnapTone · Bass', 'Gritty all-tube rock bass growl capture.'],
  ['MATT BS', 'Markbass CMD 151P Bass', 'Factory SnapTone · Bass', 'Warm 15-inch Italian jazz/pop bass combo capture.'],
  ['H&K BS', 'Hughes & Kettner Bassmaster', 'Factory SnapTone · Bass', 'Vintage tube bass preamp saturation capture.'],
  ['Juice ODBS', 'Orange AD200B / Bass MKIII', 'Factory SnapTone · Bass', 'Thick vintage British tube bass grind capture.'],
  ['AC SIM', 'Enhance Acoustic Guitar Sim', 'Factory SnapTone · Acoustic', 'Neural acoustic body resonance enhancer for electric guitars.'],
  ['Piezo SIM', 'Piezo Acoustic Guitar Sim', 'Factory SnapTone · Acoustic', 'Bright piezo-style acoustic strum capture for electric guitars.'],
];

const SNAPTONE_MODELS: GP5EffectModel[] = [
  {
    id: 'ns_empty',
    modelIdByte: 0x0300,
    name: 'Empty',
    basedOn: 'Bypass / Empty User NAM Slot',
    category: 'User SnapTone',
    description: 'Empty SnapTone slot ready for User .nam file import.',
    parameters: snapToneParams(),
  },
  ...FACTORY_SNAPTONE_SPECS.map(([name, basedOn, category, description], idx) => ({
    id: `ns_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
    modelIdByte: 0x0301 + idx,
    name,
    basedOn,
    category,
    description,
    parameters: snapToneParams(),
  })),
];

const BUILTIN_CAB_SPECS: Array<[string, string, string, string]> = [
  ['TWD CP 1x8', 'Vintage Tweed Champ 1x8', '1x8', 'Small boxy vintage 1x8 open-back tweed speaker.'],
  ['Dark VIT 1x12', 'Vintage American 1x12 Combo', '1x12', 'Warm 1x12 American combo speaker for clean and edge-of-breakup.'],
  ['Foxy 1x12', 'VOX AC15 1x12', '1x12', 'Single 12-inch Alnico Blue open-back chime.'],
  ['L-Star 1x12', 'Mesa Lone Star 1x12', '1x12', 'Smooth boutique 1x12 open-back cabinet.'],
  ['Dark CS 2x12', 'Fender Custom Shop 2x12', '2x12', 'Sparkling 2x12 American combo cabinet.'],
  ['Dark Twin 2x12', 'Fender 65 Twin Reverb 2x12', '2x12', 'Wide clean headroom Jensen-voiced 2x12 cabinet.'],
  ['SUP Star 2x12', 'Supro 2x12 Vintage', '2x12', 'Punchy vintage blues/rock 2x12 cabinet.'],
  ['J-120 2x12', 'Roland JC-120 2x12', '2x12', 'Ultra-clean solid-state silver-cone 2x12 cabinet.'],
  ['Foxy 2x12', 'VOX AC30 2x12 Alnico Blue', '2x12', 'Classic British 2x12 chime and airy upper midrange.'],
  ['UK GRN 2x12', 'British 2x12 Greenback', '2x12', 'Focused 2x12 cabinet loaded with G12M Greenbacks.'],
  ['UK GRN 4x12', 'Marshall 1960 4x12 Greenback', '4x12', 'Classic 4x12 closed-back British rock cabinet.'],
  ['Bog 4x12', 'Bogner Uberkab 4x12', '4x12', 'Thick boutique 4x12 cabinet with balanced low-end punch.'],
  ['Dizz 4x12', 'Diezel 4x12 Front-Loaded', '4x12', 'Ultra-tight modern metal 4x12 cabinet.'],
  ['EV 4x12', 'EVH 5150III 4x12', '4x12', 'Aggressive high-gain 4x12 with tight pick attack.'],
  ['Solo 4x12', 'Soldano 4x12', '4x12', 'Focused 4x12 voiced for singing high-gain leads.'],
  ['Mess 4x12', 'Mesa Rectifier Standard 4x12', '4x12', 'Oversized 4x12 V30 cabinet for heavy rhythm walls.'],
  ['Eagle 4x12', 'ENGL Pro 4x12', '4x12', 'Crisp, fast-tracking European metal 4x12 V30 cabinet.'],
  ['Juice 4x12', 'Orange PPC412 4x12', '4x12', 'Thick, dark, woody British 4x12 cabinet.'],
  ['Bellman 2x12', 'Fender 59 Bassman 4x10 / 2x12', '2x12', 'Warm tweed cabinet with smooth mid bloom.'],
  ['AMPG 4x10', 'Ampeg SVT 4x10 Bass Cab', 'Bass Cab', 'Punchy 4x10 bass cabinet with tight sub-low projection.'],
];

const CAB_MODELS: GP5EffectModel[] = [
  ...BUILTIN_CAB_SPECS.map(([name, basedOn, category, description], idx) => ({
    id: `cab_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
    modelIdByte: 0x0501 + idx,
    name,
    basedOn,
    category,
    description,
    parameters: [paramPct('vol', 'Volume', 'VOL', 0x00, 75)],
  })),
  ...Array.from({ length: 20 }, (_, i) => ({
    id: `cab_user_ir_${i + 1}`,
    modelIdByte: 0x0580 + i,
    name: `User IR ${i + 1}`,
    basedOn: `Custom IR Slot ${String(i + 1).padStart(2, '0')}`,
    category: 'User IR',
    description: `Third-party WAV Impulse Response stored in User IR Slot ${i + 1}.`,
    parameters: [paramPct('vol', 'Volume', 'VOL', 0x00, 75)],
  })),
];

// ---------------------------------------------------------------------------
// Complete Official Valeton GP-5 Firmware V1.0.3 Module & Effect Catalog
// ---------------------------------------------------------------------------

export const GP5_MODULES: GP5ModuleDefinition[] = [
  {
    id: 'NR',
    index: 0,
    name: 'Noise Reduction',
    shortName: 'NR',
    description: 'Input noise gate & hum suppression stage (CC#48)',
    colorHex: '#22C55E',
    bypassCC: 48,
    sysexAddress: {
      moduleByte: 0x00,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'nr_gate',
        modelIdByte: 0x0001,
        name: 'Gate',
        basedOn: 'ISP Decimator',
        category: 'Noise Gate',
        description: 'Linearized time-vector noise gate eliminating unwanted hum and hiss.',
        parameters: [paramPct('thre', 'Threshold', 'THRE', 0x00, 35)],
      },
    ],
  },
  {
    id: 'PRE',
    index: 1,
    name: 'Pre-Effects',
    shortName: 'PRE',
    description: 'Compressors, boosters, envelope filters, octave, pitch, and detune (CC#49)',
    colorHex: '#06B6D4',
    bypassCC: 49,
    sysexAddress: {
      moduleByte: 0x01,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pre_comp',
        modelIdByte: 0x0101,
        name: 'COMP',
        basedOn: 'Ross Compressor',
        category: 'Compressor',
        description: 'Classic OTA compressor for smooth sustain and percussive attack.',
        parameters: [
          paramPct('sustain', 'Sustain', 'SUST', 0x00, 55),
          paramPct('vol', 'Volume', 'VOL', 0x01, 60),
        ],
      },
      {
        id: 'pre_comp4',
        modelIdByte: 0x0102,
        name: 'COMP4',
        basedOn: 'Keeley C4 4-Knob Compressor',
        category: 'Compressor',
        description: 'Four-knob studio-grade compressor with adjustable attack and input clipping.',
        parameters: [
          paramPct('sustain', 'Sustain', 'SUST', 0x00, 50),
          paramPct('attack', 'Attack', 'ATK', 0x01, 45),
          paramPct('vol', 'Volume', 'VOL', 0x02, 60),
          paramPct('clip', 'Clipping', 'CLIP', 0x03, 50),
        ],
      },
      {
        id: 'pre_boost',
        modelIdByte: 0x0103,
        name: 'Boost',
        basedOn: 'Xotic EP Booster',
        category: 'Boost',
        description: 'Discrete preamp boost adding musical richness, +3dB toggle, and bright switch.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 45),
          paramEnum('plus3db', '+3dB Switch', '+3DB', 0x01, ['0dB (Off)', '+3dB (On)'], 0),
          paramEnum('bright', 'Bright Switch', 'BRGT', 0x02, ['Vintage', 'Flat'], 1),
        ],
      },
      {
        id: 'pre_micro_boost',
        modelIdByte: 0x0104,
        name: 'Micro Boost',
        basedOn: 'MXR M133 Micro Amp',
        category: 'Boost',
        description: 'Clean single-knob boost for pushing amp overdrive or lifting solos.',
        parameters: [paramPct('gain', 'Gain', 'GAIN', 0x00, 50)],
      },
      {
        id: 'pre_b_boost',
        modelIdByte: 0x0105,
        name: 'B-Boost',
        basedOn: 'Xotic BB Preamp',
        category: 'Boost',
        description: 'Wide-headroom boost & light overdrive with active 2-band EQ.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 40),
          paramPct('vol', 'Volume', 'VOL', 0x01, 65),
          paramPct('bass', 'Bass', 'BASS', 0x02, 50),
          paramPct('treble', 'Treble', 'TREB', 0x03, 55),
        ],
      },
      {
        id: 'pre_toucher',
        modelIdByte: 0x0106,
        name: 'Toucher',
        basedOn: 'Dynamic Envelope Wah',
        category: 'Filter / Wah',
        description: 'Pick-responsive dynamic envelope filter with Guitar/Bass voicing.',
        parameters: [
          paramPct('sense', 'Sensitivity', 'SENS', 0x00, 60),
          paramPct('range', 'Range', 'RNG', 0x01, 65),
          paramPct('q', 'Filter Q', 'Q', 0x02, 55),
          paramPct('mix', 'Mix', 'MIX', 0x03, 100),
          paramEnum('mode', 'Mode', 'MODE', 0x04, ['Guitar', 'Bass'], 0),
        ],
      },
      {
        id: 'pre_crier',
        modelIdByte: 0x0107,
        name: 'Crier',
        basedOn: 'Auto LFO Wah',
        category: 'Filter / Wah',
        description: 'Tempo-independent auto-sweeping wah with independent low/high limits.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 60),
          paramPct('rate', 'Rate', 'RATE', 0x01, 45),
          paramPct('vol', 'Volume', 'VOL', 0x02, 70),
          paramPct('low', 'Low Freq', 'LOW', 0x03, 35),
          paramPct('q', 'Filter Q', 'Q', 0x04, 55),
          paramPct('high', 'High Freq', 'HIGH', 0x05, 75),
        ],
      },
      {
        id: 'pre_octa',
        modelIdByte: 0x0108,
        name: 'OCTA',
        basedOn: 'Polyphonic Octave',
        category: 'Pitch',
        description: 'Independent low -1 octave, high +1 octave, and dry mix controls.',
        parameters: [
          paramPct('low', 'Low Oct', 'LOW', 0x00, 50),
          paramPct('high', 'High Oct', 'HIGH', 0x01, 25),
          paramPct('dry', 'Dry', 'DRY', 0x02, 85),
        ],
      },
      {
        id: 'pre_pitch',
        modelIdByte: 0x0109,
        name: 'Pitch',
        basedOn: 'Polyphonic Pitch Shifter',
        category: 'Pitch',
        description: 'Wide-range ±24 semitone polyphonic pitch shifter for drop tunings & harmonies.',
        parameters: [
          paramLinear('pitch', 'High/Low Pitch', 'PTCH', 0x00, -24, 24, -2, 'st'),
          paramPct('dry', 'Dry', 'DRY', 0x01, 0),
          paramPct('wet', 'H/L-VOL', 'WET', 0x02, 100),
        ],
      },
      {
        id: 'pre_detune',
        modelIdByte: 0x010a,
        name: 'Detune',
        basedOn: 'Micro Pitch Detune',
        category: 'Pitch',
        description: 'Rich double-tracked chorus-like stereo thickening without LFO wobble.',
        parameters: [
          paramLinear('detune', 'Detune', 'DETN', 0x00, -50, 50, 12, 'ct'),
          paramPct('mix', 'Dry/Wet', 'MIX', 0x01, 50),
        ],
      },
    ],
  },
  {
    id: 'DST',
    index: 2,
    name: 'Distortion / Overdrive',
    shortName: 'DST',
    description: 'Analog-modeled overdrive, distortion, and fuzz stompboxes (CC#50)',
    colorHex: '#F97316',
    bypassCC: 50,
    sysexAddress: {
      moduleByte: 0x02,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'dst_green_od',
        modelIdByte: 0x0201,
        name: 'Green OD',
        basedOn: 'Ibanez TS-808 Tube Screamer',
        category: 'Overdrive',
        description: 'Classic mid-humped overdrive ideal as a solo boost or high-gain tightener.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 35),
          paramPct('tone', 'Tone', 'TONE', 0x01, 58),
          paramPct('vol', 'Volume', 'VOL', 0x02, 72),
        ],
      },
      {
        id: 'dst_yellow_od',
        modelIdByte: 0x0202,
        name: 'Yellow OD',
        basedOn: '70s Compact Asymmetric Overdrive',
        category: 'Overdrive',
        description: 'Classic yellow asymmetric-clipping overdrive with crunchy harmonic texture.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 45),
          paramPct('tone', 'Tone', 'TONE', 0x01, 55),
          paramPct('vol', 'Volume', 'VOL', 0x02, 68),
        ],
      },
      {
        id: 'dst_super_od',
        modelIdByte: 0x0203,
        name: 'Super OD',
        basedOn: 'BOSS SD-1 Super Overdrive',
        category: 'Overdrive',
        description: 'Asymmetric clipping overdrive with crisp upper-mid bite.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 45),
          paramPct('tone', 'Tone', 'TONE', 0x01, 55),
          paramPct('vol', 'Volume', 'VOL', 0x02, 68),
        ],
      },
      {
        id: 'dst_sm_dist',
        modelIdByte: 0x0204,
        name: 'SM Dist',
        basedOn: 'Classic Orange 3-Knob Distortion (DS-1)',
        category: 'Distortion',
        description: 'Raw hard-clipping 3-knob distortion great for 80s rock and 90s grunge.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 65),
          paramPct('tone', 'Tone', 'TONE', 0x01, 50),
          paramPct('vol', 'Volume', 'VOL', 0x02, 60),
        ],
      },
      {
        id: 'dst_plustortion',
        modelIdByte: 0x0205,
        name: 'Plustortion',
        basedOn: 'MXR M104 Distortion+',
        category: 'Distortion',
        description: 'Classic 70s germanium hard-clipping rock distortion.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 62),
          paramPct('vol', 'Volume', 'VOL', 0x01, 64),
        ],
      },
      {
        id: 'dst_la_charger',
        modelIdByte: 0x0206,
        name: 'La Charger',
        basedOn: 'MI Audio Crunch Box',
        category: 'Distortion',
        description: 'High-gain British Marshall-in-a-box distortion with singing sustain.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 68),
          paramPct('tone', 'Tone', 'TONE', 0x01, 54),
          paramPct('vol', 'Volume', 'VOL', 0x02, 58),
        ],
      },
      {
        id: 'dst_darktale',
        modelIdByte: 0x0207,
        name: 'Darktale',
        basedOn: 'ProCo RAT (LM308)',
        category: 'Distortion',
        description: 'Aggressive LM308 op-amp distortion with reverse-acting Filter knob.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 62),
          paramPct('filter', 'Filter', 'FILT', 0x01, 45),
          paramPct('vol', 'Volume', 'VOL', 0x02, 60),
        ],
      },
      {
        id: 'dst_sora_fuzz',
        modelIdByte: 0x0208,
        name: 'Sora Fuzz',
        basedOn: 'Dallas Arbiter Fuzz Face (Blue)',
        category: 'Fuzz',
        description: 'Warm singing vintage fuzz that cleans up smoothly with guitar volume.',
        parameters: [
          paramPct('fuzz', 'Fuzz', 'FUZZ', 0x00, 70),
          paramPct('vol', 'Volume', 'VOL', 0x01, 62),
        ],
      },
      {
        id: 'dst_red_haze',
        modelIdByte: 0x0209,
        name: 'Red Haze',
        basedOn: 'Classic Red Fuzz Face',
        category: 'Fuzz',
        description: 'Rich harmonic classic rock fuzz with fat saturated low end.',
        parameters: [
          paramPct('fuzz', 'Fuzz', 'FUZZ', 0x00, 72),
          paramPct('vol', 'Volume', 'VOL', 0x01, 62),
        ],
      },
      {
        id: 'dst_bass_od',
        modelIdByte: 0x020a,
        name: 'Bass OD',
        basedOn: 'Dedicated Bass Overdrive w/ Blend',
        category: 'Bass Drive',
        description: 'Bass overdrive with clean Blend control to preserve fundamental low end.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 50),
          paramPct('blend', 'Blend', 'BLND', 0x01, 50),
          paramPct('vol', 'Volume', 'VOL', 0x02, 64),
          paramPct('bass', 'Bass', 'BASS', 0x03, 55),
          paramPct('treble', 'Treble', 'TREB', 0x04, 52),
        ],
      },
    ],
  },
  {
    id: 'NS',
    index: 3,
    name: 'SnapTone (N→S)',
    shortName: 'N→S',
    description: '50 Factory & User Neural Amp Modeler (NAM) SnapTone captures (CC#51)',
    colorHex: '#EAB308',
    bypassCC: 51,
    sysexAddress: {
      moduleByte: 0x03,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: SNAPTONE_MODELS,
  },
  {
    id: 'AMP',
    index: 4,
    name: 'Amplifier',
    shortName: 'AMP',
    description: '32 Clean, Drive, Hi-Gain, Bass & Acoustic preamp models (CC#52)',
    colorHex: '#EF4444',
    bypassCC: 52,
    sysexAddress: {
      moduleByte: 0x04,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      // Clean (7)
      {
        id: 'amp_tweedy',
        modelIdByte: 0x0401,
        name: 'Tweedy',
        basedOn: 'Fender Tweed Deluxe',
        category: 'Clean',
        description: 'Classic 50s tweed combo with warm mid bloom and dynamic breakup.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 42),
          paramPct('tone', 'Tone', 'TONE', 0x01, 55),
          paramPct('vol', 'Volume', 'VOL', 0x02, 65),
        ],
      },
      {
        id: 'amp_bellman_59n',
        modelIdByte: 0x0402,
        name: 'Bellman 59N',
        basedOn: 'Fender 59 Bassman (Normal Ch)',
        category: 'Clean',
        description: 'Full, round Normal channel Bassman clean with 4x10 authority.',
        parameters: standardAmpParams({ gain: 38, pres: 45, vol: 66, bass: 54, mid: 52, treble: 56 }),
      },
      {
        id: 'amp_dark_twin',
        modelIdByte: 0x0403,
        name: 'Dark Twin',
        basedOn: 'Fender 65 Twin Reverb',
        category: 'Clean',
        description: 'Sparkling high-headroom American Blackface clean with Bright switch.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 32),
          paramPct('vol', 'Volume', 'VOL', 0x01, 68),
          paramPct('bass', 'Bass', 'BASS', 0x02, 48),
          paramPct('mid', 'Middle', 'MID', 0x03, 52),
          paramPct('treble', 'Treble', 'TREB', 0x04, 62),
          paramEnum('bright', 'Bright', 'BRGT', 0x05, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'amp_foxy_30n',
        modelIdByte: 0x0404,
        name: 'Foxy 30N',
        basedOn: 'VOX AC30HW (Normal Ch)',
        category: 'Clean',
        description: 'Pure Class-A Normal channel chime with Tone Cut and Bright switch.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 42),
          paramPct('tone_cut', 'Tone Cut', 'CUT', 0x01, 35),
          paramPct('vol', 'Volume', 'VOL', 0x02, 66),
          paramEnum('bright', 'Bright', 'BRGT', 0x03, ['Off', 'On'], 1),
        ],
      },
      {
        id: 'amp_j120_cl',
        modelIdByte: 0x0405,
        name: 'J-120 CL',
        basedOn: 'Roland JC-120 Jazz Chorus',
        category: 'Clean',
        description: 'Ultra-clean solid-state chime, ideal as a sterile stereo pedal platform.',
        parameters: [
          paramPct('vol', 'Volume', 'VOL', 0x00, 68),
          paramPct('bass', 'Bass', 'BASS', 0x01, 50),
          paramPct('mid', 'Middle', 'MID', 0x02, 50),
          paramPct('treble', 'Treble', 'TREB', 0x03, 58),
          paramEnum('bright', 'Bright', 'BRGT', 0x04, ['Off', 'On'], 1),
        ],
      },
      {
        id: 'amp_match_cl',
        modelIdByte: 0x0406,
        name: 'Match CL',
        basedOn: 'Matchless Chieftain 212 (Clean)',
        category: 'Clean',
        description: 'Boutique British-voiced clean with glassy touch sensitivity.',
        parameters: standardAmpParams({ gain: 40, pres: 50, vol: 66, bass: 50, mid: 54, treble: 58 }),
      },
      {
        id: 'amp_lstar_cl',
        modelIdByte: 0x0407,
        name: 'L-Star CL',
        basedOn: 'Mesa/Boogie Lone Star (Ch1 Clean)',
        category: 'Clean',
        description: 'Lush, warm Texas-blues boutique clean with rich harmonic body.',
        parameters: standardAmpParams({ gain: 36, pres: 48, vol: 68, bass: 52, mid: 52, treble: 60 }),
      },
      // Drive (9)
      {
        id: 'amp_uk_45',
        modelIdByte: 0x0408,
        name: 'UK 45',
        basedOn: 'Marshall JTM45',
        category: 'Drive',
        description: 'Warm, woody 60s British blues-rock crunch.',
        parameters: standardAmpParams({ gain: 56, pres: 52, vol: 64, bass: 50, mid: 58, treble: 58 }),
      },
      {
        id: 'amp_uk_50jp',
        modelIdByte: 0x0409,
        name: 'UK 50JP',
        basedOn: 'Marshall JMP50 (1987 Jumped)',
        category: 'Drive',
        description: 'Jumped-channel vintage British crunch blending bright and normal inputs.',
        parameters: standardAmpParams(
          { gain: 60, pres: 55, vol: 64, bass: 50, mid: 60, treble: 58 },
          { gain: 'Gain (1/2)' }
        ),
      },
      {
        id: 'amp_uk_800',
        modelIdByte: 0x040a,
        name: 'UK 800',
        basedOn: 'Marshall JCM800 2203',
        category: 'Drive',
        description: 'Iconic 80s hard rock and heavy metal roar with cutting upper mids.',
        parameters: standardAmpParams({ gain: 66, pres: 58, vol: 60, bass: 52, mid: 62, treble: 62 }),
      },
      {
        id: 'amp_bellman_59b',
        modelIdByte: 0x040b,
        name: 'Bellman 59B',
        basedOn: 'Fender 59 Bassman (Bright Ch)',
        category: 'Drive',
        description: 'Pushed Bright channel Bassman crunch with snapping blues attack.',
        parameters: standardAmpParams({ gain: 58, pres: 54, vol: 64, bass: 52, mid: 58, treble: 60 }),
      },
      {
        id: 'amp_foxy_30tb',
        modelIdByte: 0x040c,
        name: 'Foxy 30TB',
        basedOn: 'VOX AC30HW (Top Boost Ch)',
        category: 'Drive',
        description: 'Chimey Class-A Top Boost crunch with Cool/Hot character toggle.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 56),
          paramPct('tone_cut', 'Tone Cut', 'CUT', 0x01, 40),
          paramPct('vol', 'Volume', 'VOL', 0x02, 64),
          paramPct('bass', 'Bass', 'BASS', 0x03, 48),
          paramPct('treble', 'Treble', 'TREB', 0x04, 62),
          paramEnum('char', 'Character', 'CHAR', 0x05, ['Cool', 'Hot'], 0),
        ],
      },
      {
        id: 'amp_supdual_od',
        modelIdByte: 0x040d,
        name: 'SUPDual OD',
        basedOn: 'Supro Dual-Tone 1624T (Dirty)',
        category: 'Drive',
        description: 'Raw vintage rock grit with gritty power-tube compression.',
        parameters: [
          paramPct('gain', 'Gain (1/2)', 'GAIN', 0x00, 62),
          paramPct('tone', 'Tone (1/2)', 'TONE', 0x01, 54),
          paramPct('vol', 'Volume', 'VOL', 0x02, 64),
        ],
      },
      {
        id: 'amp_solo100_od',
        modelIdByte: 0x040e,
        name: 'Solo100 OD',
        basedOn: 'Soldano SLO-100 (Crunch Ch)',
        category: 'Drive',
        description: 'Muscular American boutique crunch with focused low end.',
        parameters: standardAmpParams({ gain: 62, pres: 56, vol: 60, bass: 54, mid: 58, treble: 60 }),
      },
      {
        id: 'amp_z38_od',
        modelIdByte: 0x040f,
        name: 'Z38 OD',
        basedOn: 'Dr. Z Maz 38 Sr.',
        category: 'Drive',
        description: 'Articulate boutique EL84 crunch bridging Blackface & British chime.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 54),
          paramPct('tone_cut', 'Tone Cut', 'CUT', 0x01, 40),
          paramPct('vol', 'Volume', 'VOL', 0x02, 64),
          paramPct('bass', 'Bass', 'BASS', 0x03, 50),
          paramPct('mid', 'Middle', 'MID', 0x04, 56),
          paramPct('treble', 'Treble', 'TREB', 0x05, 58),
        ],
      },
      {
        id: 'amp_bad_kt_od',
        modelIdByte: 0x0410,
        name: 'Bad-KT OD',
        basedOn: 'Bad Cat Hot Cat 30 (OD Ch)',
        category: 'Drive',
        description: 'Snarling Class-A overdrive with aggressive Edge harmonic bite.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 60),
          paramPct('pres', 'Presence', 'PRES', 0x01, 55),
          paramPct('vol', 'Volume', 'VOL', 0x02, 62),
          paramPct('bass', 'Bass', 'BASS', 0x03, 52),
          paramPct('mid', 'Middle', 'MID', 0x04, 54),
          paramPct('treble', 'Treble', 'TREB', 0x05, 60),
          paramPct('edge', 'Edge', 'EDGE', 0x06, 55),
        ],
      },
      // Hi Gain (11)
      {
        id: 'amp_juice_r100',
        modelIdByte: 0x0411,
        name: 'Juice R100',
        basedOn: 'Orange Rockerverb 100 (Dirty Ch)',
        category: 'Hi Gain',
        description: 'Thick, woolly British high-gain saturation with massive midrange weight.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 68),
          paramPct('vol', 'Volume', 'VOL', 0x01, 60),
          paramPct('bass', 'Bass', 'BASS', 0x02, 56),
          paramPct('mid', 'Middle', 'MID', 0x03, 58),
          paramPct('treble', 'Treble', 'TREB', 0x04, 56),
        ],
      },
      {
        id: 'amp_dizz_vh',
        modelIdByte: 0x0412,
        name: 'Dizz VH',
        basedOn: 'Diezel VH4 (Ch 3)',
        category: 'Hi Gain',
        description: 'Tight, articulate progressive metal rhythm channel.',
        parameters: standardAmpParams({ gain: 70, pres: 58, vol: 58, bass: 56, mid: 52, treble: 60 }),
      },
      {
        id: 'amp_dizz_vh_plus',
        modelIdByte: 0x0413,
        name: 'Dizz VH+',
        basedOn: 'Diezel VH4 (Ch 4)',
        category: 'Hi Gain',
        description: 'Extreme high-gain channel 4 saturation for crushing riffs and leads.',
        parameters: standardAmpParams({ gain: 76, pres: 60, vol: 56, bass: 58, mid: 50, treble: 62 }),
      },
      {
        id: 'amp_eagle_120',
        modelIdByte: 0x0414,
        name: 'Eagle 120',
        basedOn: 'ENGL Savage 120',
        category: 'Hi Gain',
        description: 'Razor-sharp German metal precision with percussive low-end tightness.',
        parameters: standardAmpParams({ gain: 74, pres: 62, vol: 56, bass: 54, mid: 54, treble: 64 }),
      },
      {
        id: 'amp_ev_51',
        modelIdByte: 0x0415,
        name: 'EV 51',
        basedOn: 'Peavey 5150 / EVH 5150 (Lead Ch)',
        category: 'Hi Gain',
        description: 'Relentless modern metal gain, aggressive midrange grind, and fast attack.',
        parameters: standardAmpParams({ gain: 72, pres: 62, vol: 56, bass: 54, mid: 50, treble: 62 }),
      },
      {
        id: 'amp_solo100_ld',
        modelIdByte: 0x0416,
        name: 'Solo100 LD',
        basedOn: 'Soldano SLO-100 (Overdrive Ch)',
        category: 'Hi Gain',
        description: 'Singing liquid lead sustain and harmonically rich 80s/90s high-gain.',
        parameters: standardAmpParams({ gain: 72, pres: 60, vol: 58, bass: 54, mid: 56, treble: 60 }),
      },
      {
        id: 'amp_mess_dualv',
        modelIdByte: 0x0417,
        name: 'Mess DualV',
        basedOn: 'Mesa/Boogie Dual Rectifier (Vintage)',
        category: 'Hi Gain',
        description: 'Thick, singing Rectifier Vintage high-gain voicing.',
        parameters: standardAmpParams({ gain: 72, pres: 56, vol: 58, bass: 56, mid: 48, treble: 60 }),
      },
      {
        id: 'amp_mess_dualm',
        modelIdByte: 0x0418,
        name: 'Mess DualM',
        basedOn: 'Mesa/Boogie Dual Rectifier (Modern)',
        category: 'Hi Gain',
        description: 'Massive modern scooped metal rhythm wall with aggressive low punch.',
        parameters: standardAmpParams({ gain: 76, pres: 62, vol: 56, bass: 58, mid: 42, treble: 64 }),
      },
      {
        id: 'amp_power_ld',
        modelIdByte: 0x0419,
        name: 'Power LD',
        basedOn: 'ENGL Powerball II (Lead)',
        category: 'Hi Gain',
        description: 'Ultra-saturated compressed modern metal lead & djent voicings.',
        parameters: standardAmpParams({ gain: 76, pres: 60, vol: 56, bass: 55, mid: 48, treble: 62 }),
      },
      {
        id: 'amp_flagman_plus',
        modelIdByte: 0x041a,
        name: 'Flagman+',
        basedOn: 'Friedman BE-100 (BE/HBE Ch)',
        category: 'Hi Gain',
        description: 'Hot-rodded boutique British Plexi saturation with tight low end.',
        parameters: standardAmpParams({ gain: 70, pres: 58, vol: 58, bass: 54, mid: 58, treble: 60 }),
      },
      {
        id: 'amp_bog_redv',
        modelIdByte: 0x041b,
        name: 'Bog RedV',
        basedOn: 'Bogner Ecstasy 101B (Red Ch)',
        category: 'Hi Gain',
        description: 'Warm, fluid boutique high-gain Red channel for expressive leads.',
        parameters: standardAmpParams({ gain: 72, pres: 56, vol: 58, bass: 54, mid: 56, treble: 58 }),
      },
      // Bass (3)
      {
        id: 'amp_classic_bass',
        modelIdByte: 0x041c,
        name: 'Classic Bass',
        basedOn: 'Ampeg SVT',
        category: 'Bass',
        description: 'Iconic all-tube bass amp with selectable 5-point midrange frequency.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 48),
          paramPct('bass', 'Bass', 'BASS', 0x01, 60),
          paramPct('mid', 'Middle', 'MID', 0x02, 54),
          paramPct('treble', 'Treble', 'TREB', 0x03, 52),
          paramEnum('mid_freq', 'Mid Freq', 'MDFQ', 0x04, ['220Hz', '450Hz', '800Hz', '1.6kHz', '3kHz'], 1),
          paramPct('vol', 'Volume', 'VOL', 0x05, 68),
        ],
      },
      {
        id: 'amp_foxy_bass',
        modelIdByte: 0x041d,
        name: 'Foxy Bass',
        basedOn: 'VOX AC100 Vintage Bass Amp',
        category: 'Bass',
        description: 'Vintage British Beatles-era warm tube bass tone.',
        parameters: [
          paramPct('vol', 'Volume', 'VOL', 0x00, 68),
          paramPct('bass', 'Bass', 'BASS', 0x01, 58),
          paramPct('treble', 'Treble', 'TREB', 0x02, 50),
        ],
      },
      {
        id: 'amp_mess_bass',
        modelIdByte: 0x041e,
        name: 'Mess Bass',
        basedOn: 'Mesa/Boogie Bass 400+',
        category: 'Bass',
        description: 'High-headroom tube bass punch with articulate rock grit.',
        parameters: [
          paramPct('gain', 'Gain', 'GAIN', 0x00, 50),
          paramPct('vol', 'Volume', 'VOL', 0x01, 68),
          paramPct('bass', 'Bass', 'BASS', 0x02, 60),
          paramPct('mid', 'Middle', 'MID', 0x03, 54),
          paramPct('treble', 'Treble', 'TREB', 0x04, 54),
        ],
      },
      // Acoustic (2)
      {
        id: 'amp_ac_pre1',
        modelIdByte: 0x041f,
        name: 'AC Pre1',
        basedOn: 'AER Colourizer Acoustic Preamp (Low/Mid EQ)',
        category: 'Acoustic',
        description: 'Studio acoustic preamp with low/mid notch/boost EQ shaping (90–1600 Hz).',
        parameters: [
          paramPct('vol', 'Volume', 'VOL', 0x00, 70),
          paramPct('tone', 'Tone', 'TONE', 0x01, 52),
          paramPct('balance', 'Balance', 'BAL', 0x02, 50),
          paramHz('eq_freq', 'EQ Freq', 'EQFQ', 0x03, 90, 1600, 320, 10),
          paramLinear('eq_q', 'EQ Q', 'EQ Q', 0x04, 1, 100, 40),
          paramDb('eq_gain', 'EQ Gain', 'EQGN', 0x05, -12, 12, 0),
        ],
      },
      {
        id: 'amp_ac_pre2',
        modelIdByte: 0x0420,
        name: 'AC Pre2',
        basedOn: 'AER Colourizer Acoustic Preamp (High EQ)',
        category: 'Acoustic',
        description: 'Studio acoustic preamp with presence/air EQ band (680–11000 Hz).',
        parameters: [
          paramPct('vol', 'Volume', 'VOL', 0x00, 70),
          paramPct('tone', 'Tone', 'TONE', 0x01, 55),
          paramPct('balance', 'Balance', 'BAL', 0x02, 50),
          paramHz('eq_freq', 'EQ Freq', 'EQFQ', 0x03, 680, 11000, 3500, 50),
          paramLinear('eq_q', 'EQ Q', 'EQ Q', 0x04, 1, 100, 40),
          paramDb('eq_gain', 'EQ Gain', 'EQGN', 0x05, -12, 12, 0),
        ],
      },
    ],
  },
  {
    id: 'CAB',
    index: 5,
    name: 'Cabinet / IR',
    shortName: 'CAB',
    description: '20 Built-in Speaker Cabinets + 20 User IR Slots (CC#53)',
    colorHex: '#A855F7',
    bypassCC: 53,
    sysexAddress: {
      moduleByte: 0x05,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: CAB_MODELS,
  },
  {
    id: 'EQ',
    index: 6,
    name: 'Equalizer',
    shortName: 'EQ',
    description: '5 Graphic EQ models for guitar and bass sculpting (CC#54)',
    colorHex: '#3B82F6',
    bypassCC: 54,
    sysexAddress: {
      moduleByte: 0x06,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'eq_guitar_1',
        modelIdByte: 0x0601,
        name: 'Guitar EQ 1',
        basedOn: 'Valeton 5-Band Guitar EQ 1',
        category: 'Guitar EQ',
        description: '5-band guitar EQ at 125Hz, 400Hz, 800Hz, 1.6kHz, 4kHz + Output Volume.',
        parameters: [
          paramDb('b125', '125 Hz', '125', 0x00, -12, 12, 0),
          paramDb('b400', '400 Hz', '400', 0x01, -12, 12, 0),
          paramDb('b800', '800 Hz', '800', 0x02, -12, 12, 0),
          paramDb('b1600', '1.6 kHz', '1.6K', 0x03, -12, 12, 0),
          paramDb('b4000', '4 kHz', '4K', 0x04, -12, 12, 0),
          paramPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
      {
        id: 'eq_guitar_2',
        modelIdByte: 0x0602,
        name: 'Guitar EQ 2',
        basedOn: 'Valeton 5-Band Guitar EQ 2',
        category: 'Guitar EQ',
        description: '5-band guitar EQ at 100Hz, 500Hz, 1kHz, 3kHz, 6kHz + Output Volume.',
        parameters: [
          paramDb('b100', '100 Hz', '100', 0x00, -12, 12, 0),
          paramDb('b500', '500 Hz', '500', 0x01, -12, 12, 0),
          paramDb('b1000', '1 kHz', '1K', 0x02, -12, 12, 0),
          paramDb('b3000', '3 kHz', '3K', 0x03, -12, 12, 0),
          paramDb('b6000', '6 kHz', '6K', 0x04, -12, 12, 0),
          paramPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
      {
        id: 'eq_bass_1',
        modelIdByte: 0x0603,
        name: 'Bass EQ 1',
        basedOn: 'Valeton 5-Band Bass EQ 1',
        category: 'Bass EQ',
        description: '5-band bass EQ at 33Hz, 150Hz, 600Hz, 2kHz, 8kHz + Output Volume.',
        parameters: [
          paramDb('b33', '33 Hz', '33', 0x00, -12, 12, 0),
          paramDb('b150', '150 Hz', '150', 0x01, -12, 12, 0),
          paramDb('b600', '600 Hz', '600', 0x02, -12, 12, 0),
          paramDb('b2000', '2 kHz', '2K', 0x03, -12, 12, 0),
          paramDb('b8000', '8 kHz', '8K', 0x04, -12, 12, 0),
          paramPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
      {
        id: 'eq_bass_2',
        modelIdByte: 0x0604,
        name: 'Bass EQ 2',
        basedOn: 'Valeton 5-Band Bass EQ 2',
        category: 'Bass EQ',
        description: '5-band bass EQ at 50Hz, 120Hz, 400Hz, 800Hz, 4.5kHz + Output Volume.',
        parameters: [
          paramDb('b50', '50 Hz', '50', 0x00, -12, 12, 0),
          paramDb('b120', '120 Hz', '120', 0x01, -12, 12, 0),
          paramDb('b400', '400 Hz', '400', 0x02, -12, 12, 0),
          paramDb('b800', '800 Hz', '800', 0x03, -12, 12, 0),
          paramDb('b4500', '4.5 kHz', '4.5K', 0x04, -12, 12, 0),
          paramPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
      {
        id: 'eq_mess',
        modelIdByte: 0x0605,
        name: 'Mess EQ',
        basedOn: 'Mesa/Boogie Mark-Series 5-Band Graphic EQ',
        category: 'V-Shape Metal EQ',
        description: 'Legendary Mark-series V-shape EQ at 80Hz, 240Hz, 750Hz, 2.2kHz, 6.6kHz.',
        parameters: [
          paramDb('b80', '80 Hz', '80', 0x00, -12, 12, 3),
          paramDb('b240', '240 Hz', '240', 0x01, -12, 12, 1),
          paramDb('b750', '750 Hz', '750', 0x02, -12, 12, -5),
          paramDb('b2200', '2.2 kHz', '2.2K', 0x03, -12, 12, 2),
          paramDb('b6600', '6.6 kHz', '6.6K', 0x04, -12, 12, 3),
        ],
      },
    ],
  },
  {
    id: 'MOD',
    index: 7,
    name: 'Modulation',
    shortName: 'MOD',
    description: '11 Chorus, Flanger, Phaser, Vibe, Rotary, Vibrato & Tremolo effects (CC#55)',
    colorHex: '#EC4899',
    bypassCC: 55,
    sysexAddress: {
      moduleByte: 0x07,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'mod_a_chorus',
        modelIdByte: 0x0701,
        name: 'A-Chorus',
        basedOn: 'Arion SCH-1 Analog Chorus',
        category: 'Chorus',
        description: 'Classic warm analog chorus with Tone control.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 55),
          paramPct('rate', 'Rate', 'RATE', 0x01, 40),
          paramPct('tone', 'Tone', 'TONE', 0x02, 55),
        ],
      },
      {
        id: 'mod_b_chorus',
        modelIdByte: 0x0702,
        name: 'B-Chorus',
        basedOn: 'Analog Bass Chorus',
        category: 'Chorus',
        description: 'Wide low-end-preserving chorus suited for bass and rich clean guitar.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 50),
          paramPct('rate', 'Rate', 'RATE', 0x01, 38),
          paramPct('vol', 'Volume', 'VOL', 0x02, 65),
        ],
      },
      {
        id: 'mod_jet',
        modelIdByte: 0x0703,
        name: 'Jet',
        basedOn: 'Classic Jet Flanger',
        category: 'Flanger',
        description: 'Classic sweeping jet-plane analog flanger.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 60),
          paramPct('rate', 'Rate', 'RATE', 0x01, 32),
          paramPct('pdelay', 'Pre-Delay', 'PDLY', 0x02, 35),
          paramPct('fb', 'Feedback', 'F.BK', 0x03, 48),
        ],
      },
      {
        id: 'mod_n_jet',
        modelIdByte: 0x0704,
        name: 'N-Jet',
        basedOn: 'Negative-Phase Jet Flanger',
        category: 'Flanger',
        description: 'Hollow negative-feedback flanger producing vocal comb-filter sweeps.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 62),
          paramPct('rate', 'Rate', 'RATE', 0x01, 35),
          paramPct('pdelay', 'Pre-Delay', 'PDLY', 0x02, 35),
          paramPct('fb', 'Feedback', 'F.BK', 0x03, 52),
        ],
      },
      {
        id: 'mod_o_phase',
        modelIdByte: 0x0705,
        name: 'O-Phase',
        basedOn: 'MXR M101 Phase 90',
        category: 'Phaser',
        description: 'Iconic single-knob warm orange 4-stage analog phaser.',
        parameters: [paramPct('rate', 'Rate', 'RATE', 0x00, 42)],
      },
      {
        id: 'mod_m_vibe',
        modelIdByte: 0x0706,
        name: 'M-Vibe',
        basedOn: 'Voodoo Lab Micro Vibe / Uni-Vibe',
        category: 'Vibe',
        description: 'Lush photocell swirl famous on 60s/70s blues-rock leads.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 65),
          paramPct('rate', 'Rate', 'RATE', 0x01, 44),
        ],
      },
      {
        id: 'mod_v_roto',
        modelIdByte: 0x0707,
        name: 'V-Roto',
        basedOn: 'Vintage Rotary Speaker (Leslie)',
        category: 'Rotary',
        description: '3D spinning horn and drum speaker modulation.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 60),
          paramPct('rate', 'Rate', 'RATE', 0x01, 55),
        ],
      },
      {
        id: 'mod_vibrato',
        modelIdByte: 0x0708,
        name: 'Vibrato',
        basedOn: 'BBD Pitch Vibrato (VB-2)',
        category: 'Vibrato',
        description: 'Pure pitch modulation for warped lofi vinyl or expressive chords.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 45),
          paramPct('rate', 'Rate', 'RATE', 0x01, 48),
          paramPct('vol', 'Volume', 'VOL', 0x02, 65),
        ],
      },
      {
        id: 'mod_o_trem',
        modelIdByte: 0x0709,
        name: 'O-Trem',
        basedOn: 'Optical Amp Tremolo',
        category: 'Tremolo',
        description: 'Smooth tube-amp optical amplitude pulse.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 58),
          paramPct('rate', 'Rate', 'RATE', 0x01, 48),
        ],
      },
      {
        id: 'mod_sine_trem',
        modelIdByte: 0x070a,
        name: 'Sine Trem',
        basedOn: 'Precision Sine-Wave Tremolo',
        category: 'Tremolo',
        description: 'Silky symmetrical sine-wave tremolo with Volume compensation.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 60),
          paramPct('rate', 'Rate', 'RATE', 0x01, 50),
          paramPct('vol', 'Volume', 'VOL', 0x02, 65),
        ],
      },
      {
        id: 'mod_bias_trem',
        modelIdByte: 0x070b,
        name: 'Bias Trem',
        basedOn: 'Vintage Tube Bias Tremolo',
        category: 'Tremolo',
        description: 'Organic asymmetrical tube-bias tremolo with Bias waveform shaping.',
        parameters: [
          paramPct('depth', 'Depth', 'DPTH', 0x00, 58),
          paramPct('rate', 'Rate', 'RATE', 0x01, 46),
          paramPct('vol', 'Volume', 'VOL', 0x02, 65),
          paramPct('bias', 'Bias', 'BIAS', 0x03, 50),
        ],
      },
    ],
  },
  {
    id: 'DLY',
    index: 8,
    name: 'Delay',
    shortName: 'DLY',
    description: '10 Digital, Analog, Tape, Tube, Modulated & Stereo Ping Pong delays (CC#56)',
    colorHex: '#14B8A6',
    bypassCC: 56,
    sysexAddress: {
      moduleByte: 0x08,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'dly_pure',
        modelIdByte: 0x0801,
        name: 'Pure',
        basedOn: 'Studio Pure Digital Delay',
        category: 'Digital',
        description: 'Pure, crystal-clear digital echoes with Trail bypass option.',
        parameters: stdDelayParams(20, 2000, 420, 32, 38),
      },
      {
        id: 'dly_analog',
        modelIdByte: 0x0802,
        name: 'Analog',
        basedOn: 'Maxon AD900 / BBD Analog Delay',
        category: 'Analog',
        description: 'Warm darkened BBD analog repeats that sit organically behind lead playing.',
        parameters: stdDelayParams(20, 1200, 360, 35, 42),
      },
      {
        id: 'dly_slapback',
        modelIdByte: 0x0803,
        name: 'Slapback',
        basedOn: 'Vintage Country / Rockabilly Slapback',
        category: 'Slapback',
        description: 'Short 20–300ms slapback echo ideal for country, rockabilly, and thickening.',
        parameters: stdDelayParams(20, 300, 110, 40, 18),
      },
      {
        id: 'dly_sweet_echo',
        modelIdByte: 0x0804,
        name: 'Sweet Echo',
        basedOn: 'Boutique Compact Analog Echo',
        category: 'Analog',
        description: 'Musical 20–300ms sweet analog echo that never muddies fast picking.',
        parameters: stdDelayParams(20, 300, 220, 34, 35),
      },
      {
        id: 'dly_tape',
        modelIdByte: 0x0805,
        name: 'Tape',
        basedOn: 'Classic Tape Echo',
        category: 'Tape',
        description: 'Warm magnetic tape saturation and smooth high-frequency roll-off.',
        parameters: stdDelayParams(20, 2000, 440, 36, 44),
      },
      {
        id: 'dly_tube',
        modelIdByte: 0x0806,
        name: 'Tube',
        basedOn: 'Echoplex / Tube Tape Echo',
        category: 'Tape',
        description: 'Fat tube-driven tape echo adding harmonic sheen to repeats.',
        parameters: stdDelayParams(20, 2000, 420, 36, 42),
      },
      {
        id: 'dly_rev_echo',
        modelIdByte: 0x0807,
        name: 'Rev Echo',
        basedOn: 'Reverse Echo',
        category: 'Ambient',
        description: 'Backwards-played delay slices for psychedelic textures.',
        parameters: stdDelayParams(50, 2000, 520, 42, 35),
      },
      {
        id: 'dly_ring_echo',
        modelIdByte: 0x0808,
        name: 'Ring Echo',
        basedOn: 'Ring-Modulated Delay',
        category: 'Modulated',
        description: 'Sci-fi ring-modulated echoes with metallic harmonic textures.',
        parameters: [
          ...stdDelayParams(20, 2000, 420, 36, 40),
          paramPct('rmix', 'Ring Mix', 'RMIX', 0x04, 45),
          paramPct('freq', 'Ring Freq', 'FREQ', 0x05, 50),
          paramPct('tone', 'Tone', 'TONE', 0x06, 55),
        ],
      },
      {
        id: 'dly_sweep_echo',
        modelIdByte: 0x0809,
        name: 'Sweep Echo',
        basedOn: 'Sweeping Filter Delay',
        category: 'Modulated',
        description: 'Lush modulated delay with sweeping low-pass filter on each repeat.',
        parameters: [
          ...stdDelayParams(20, 2000, 440, 38, 44),
          paramPct('sdepth', 'Sweep Depth', 'SDPT', 0x04, 50),
          paramPct('srate', 'Sweep Rate', 'SRAT', 0x05, 40),
        ],
      },
      {
        id: 'dly_ping_pong',
        modelIdByte: 0x080a,
        name: 'Ping Pong',
        basedOn: 'Stereo Ping-Pong Delay',
        category: 'Stereo',
        description: 'Alternating Left/Right stereo bouncing repeats (requires TRS stereo out).',
        parameters: stdDelayParams(20, 2000, 380, 38, 44),
      },
    ],
  },
  {
    id: 'RVB',
    index: 9,
    name: 'Reverb',
    shortName: 'RVB',
    description: '10 Room, Hall, Plate, Spring, Church & Ambient Cloud reverbs (CC#57)',
    colorHex: '#6366F1',
    bypassCC: 57,
    sysexAddress: {
      moduleByte: 0x09,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'rvb_air',
        modelIdByte: 0x0901,
        name: 'Air',
        basedOn: 'Short Studio Early Reflections',
        category: 'Room',
        description: 'Subtle close-mic room air that breathes life into direct amp tones.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 24),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 28),
          paramPct('damp', 'Damp', 'DAMP', 0x02, 55),
          paramEnum('trail', 'Trail', 'TRAL', 0x03, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'rvb_room',
        modelIdByte: 0x0902,
        name: 'Room',
        basedOn: 'Studio Live Room',
        category: 'Acoustic',
        description: 'Tight natural studio room ambience.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 26),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 34),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'rvb_hall',
        modelIdByte: 0x0903,
        name: 'Hall',
        basedOn: 'Concert Hall',
        category: 'Acoustic',
        description: 'Expansive concert hall reverb with smooth, warm tails.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 34),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 56),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'rvb_church',
        modelIdByte: 0x0904,
        name: 'Church',
        basedOn: 'Cathedral Space',
        category: 'Ambient',
        description: 'Long cathedral reflections for soaring swells and worship/post-rock.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 42),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 72),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 1),
        ],
      },
      {
        id: 'rvb_plate_l',
        modelIdByte: 0x0905,
        name: 'Plate L',
        basedOn: 'Large Vintage Plate',
        category: 'Vintage',
        description: 'Dense large-plate studio reflection ideal for clean chords and leads.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 30),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 48),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'rvb_plate',
        modelIdByte: 0x0906,
        name: 'Plate',
        basedOn: 'EMT 140 Steel Plate',
        category: 'Vintage',
        description: 'Classic bright studio plate with adjustable high-frequency Damp.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 30),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 48),
          paramPct('damp', 'Damp', 'DAMP', 0x02, 58),
          paramEnum('trail', 'Trail', 'TRAL', 0x03, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'rvb_spring',
        modelIdByte: 0x0907,
        name: 'Spring',
        basedOn: 'Fender 63 Tube Spring Tank',
        category: 'Vintage',
        description: 'Classic surf and blues spring tank drip and splash.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 35),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 45),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'rvb_n_star',
        modelIdByte: 0x0908,
        name: 'N-Star',
        basedOn: 'Shimmer / Octave Starlight Reverb',
        category: 'Ambient',
        description: 'Luminous shimmering ambient reverb with upper harmonic sparkle.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 42),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 74),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 1),
        ],
      },
      {
        id: 'rvb_deepsea',
        modelIdByte: 0x0909,
        name: 'Deepsea',
        basedOn: 'Submerged Cavern Ambient Reverb',
        category: 'Ambient',
        description: 'Vast, dark enveloping ambient wash for atmospheric pads.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 44),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 76),
          paramEnum('trail', 'Trail', 'TRAL', 0x02, ['Off', 'On'], 1),
        ],
      },
      {
        id: 'rvb_sweet_space',
        modelIdByte: 0x090a,
        name: 'Sweet Space',
        basedOn: 'Modulated Boutique Cloud Reverb',
        category: 'Ambient',
        description: 'Silky modulated cloud reverb with independent Damp and Mod controls.',
        parameters: [
          paramPct('mix', 'Mix', 'MIX', 0x00, 40),
          paramPct('decay', 'Decay', 'DCAY', 0x01, 70),
          paramPct('damp', 'Damp', 'DAMP', 0x02, 50),
          paramPct('mod', 'Mod', 'MOD', 0x03, 45),
          paramEnum('trail', 'Trail', 'TRAL', 0x04, ['Off', 'On'], 1),
        ],
      },
    ],
  },
];

export const GP5_MODULE_MAP: Record<GP5ModuleId, GP5ModuleDefinition> =
  GP5_MODULES.reduce(
    (acc, mod) => {
      acc[mod.id] = mod;
      return acc;
    },
    {} as Record<GP5ModuleId, GP5ModuleDefinition>
  );

// ---------------------------------------------------------------------------
// Lookup & Serialization Helpers
// ---------------------------------------------------------------------------

export function getModuleDefinition(moduleId: GP5ModuleId): GP5ModuleDefinition {
  return GP5_MODULE_MAP[moduleId];
}

export function getEffectModel(
  moduleId: GP5ModuleId,
  modelId: string
): GP5EffectModel {
  const mod = GP5_MODULE_MAP[moduleId];
  return mod.models.find((m) => m.id === modelId) ?? mod.models[0];
}

export function getEffectModelByByte(
  moduleId: GP5ModuleId,
  modelIdByte: number
): GP5EffectModel | undefined {
  return GP5_MODULE_MAP[moduleId].models.find(
    (m) => m.modelIdByte === modelIdByte
  );
}

export function createDefaultParamsForModel(
  model: GP5EffectModel
): Record<string, number> {
  const params: Record<string, number> = {};
  for (const param of model.parameters) {
    params[param.id] = param.defaultValue;
  }
  return params;
}

export function encodeU16ToNibbles(value: number): [number, number, number, number] {
  const clamped = Math.max(0, Math.min(0xffff, Math.round(value)));
  return [
    (clamped >> 12) & 0x0f,
    (clamped >> 8) & 0x0f,
    (clamped >> 4) & 0x0f,
    clamped & 0x0f,
  ];
}

export function decodeNibblesToU16(bytes: Uint8Array | number[], offset = 0): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  const b3 = bytes[offset + 3] ?? 0;
  return ((b0 & 0x0f) << 12) | ((b1 & 0x0f) << 8) | ((b2 & 0x0f) << 4) | (b3 & 0x0f);
}

export function normalizeParamToWireValue(
  paramDef: GP5ParameterDef,
  value: number
): number {
  const clamped = Math.max(paramDef.min, Math.min(paramDef.max, value));
  const span = paramDef.max - paramDef.min;
  if (span <= 0) return 0;
  if (paramDef.scaleType === 'enum' || paramDef.scaleType === 'boolean') {
    return Math.round(clamped - paramDef.min);
  }
  return Math.round(((clamped - paramDef.min) / span) * 10000);
}

export function denormalizeWireValueToParam(
  paramDef: GP5ParameterDef,
  wireValue: number
): number {
  if (paramDef.scaleType === 'enum' || paramDef.scaleType === 'boolean') {
    return Math.max(paramDef.min, Math.min(paramDef.max, paramDef.min + wireValue));
  }
  const span = paramDef.max - paramDef.min;
  const raw = paramDef.min + (Math.max(0, Math.min(10000, wireValue)) / 10000) * span;
  const stepped = Math.round(raw / paramDef.step) * paramDef.step;
  return Math.max(paramDef.min, Math.min(paramDef.max, stepped));
}

export function encodeAsciiTo7Bit(text: string, length: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    const code = i < text.length ? text.charCodeAt(i) : 0x20;
    out.push(code >= 0x20 && code <= 0x7e ? code : 0x20);
  }
  return out;
}

export function decode7BitToAscii(bytes: Uint8Array | number[]): string {
  return Array.from(bytes)
    .map((b) => (b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : ' '))
    .join('')
    .trimEnd();
}

export function computeSysExChecksum(bytes: number[]): number {
  let xor = 0;
  for (const b of bytes) {
    xor ^= b & 0x7f;
  }
  return xor & 0x7f;
}

export function formatParamDisplayValue(
  param: GP5ParameterDef,
  value: number
): string {
  if (param.scaleType === 'enum' && param.enumLabels) {
    return param.enumLabels[Math.round(value)] ?? String(value);
  }
  if (param.scaleType === 'db') {
    const rounded = Math.round(value);
    return `${rounded > 0 ? '+' : ''}${rounded} dB`;
  }
  if (param.scaleType === 'hz') {
    if (value >= 1000) {
      return `${(value / 1000).toFixed(1)} kHz`;
    }
    return `${Math.round(value)} Hz`;
  }
  if (param.unit) {
    return `${Math.round(value)}${param.unit === '%' ? '%' : ` ${param.unit}`}`;
  }
  return String(Math.round(value));
}

// ---------------------------------------------------------------------------
// Clean Empty Patch & 100-Slot Bank Initialization (No Pre-Built Presets)
// ---------------------------------------------------------------------------

export function createDefaultPatchState(
  patchIndex = 0,
  patchName?: string
): GP5PatchState {
  const clamped = Math.max(0, Math.min(99, patchIndex));
  const modules = {} as Record<GP5ModuleId, GP5ModuleRuntimeState>;

  for (const mod of GP5_MODULES) {
    const defaultModel = mod.models[0];
    modules[mod.id] = {
      enabled: false,
      modelId: defaultModel.id,
      params: createDefaultParamsForModel(defaultModel),
    };
  }

  return {
    patchIndex: clamped,
    patchName: patchName ?? `Empty ${String(clamped).padStart(2, '0')}`,
    patchVolume: 75,
    bpm: 120,
    signalChainOrder: [...DEFAULT_SIGNAL_CHAIN_ORDER],
    modules,
  };
}

export function createFactoryPatchForSlot(slotIndex: number): GP5PatchState {
  const clamped = Math.max(0, Math.min(99, slotIndex));
  return createDefaultPatchState(clamped, `Empty ${String(clamped).padStart(2, '0')}`);
}

export function createInitialPatchBank(): GP5PatchSummary[] {
  return Array.from({ length: 100 }, (_, index) => ({
    patchIndex: index,
    patchName: `Empty ${String(index).padStart(2, '0')}`,
    category: 'Empty Slot',
    isUserModified: false,
  }));
}
