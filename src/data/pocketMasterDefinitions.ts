/**
 * Sonicake Pocket Master (QME-10) Signal Chain, Effect Models, Parameters & MIDI/SysEx Definitions
 * Aligned 100% with Official Sonicake Pocket Master User Manual (Firmware V1.3.0).
 */

import {
  GP5EffectModel,
  GP5ModuleDefinition,
  GP5ModuleId,
  GP5ParameterDef,
} from './gp5Definitions';

export type PocketMasterModuleId =
  | 'NR'
  | 'FX1'
  | 'DRV'
  | 'AMP'
  | 'CAB'
  | 'EQ'
  | 'FX2'
  | 'DLY'
  | 'RVB';

/** Maps Pocket Master module slots cleanly onto the shared PedalModuleDefinition shape */
export interface PocketMasterModuleDefinition {
  id: PocketMasterModuleId;
  index: number;
  name: string;
  shortName: string;
  description: string;
  colorHex: string;
  movable: boolean;
  bypassCC: number;
  sysexAddress: {
    moduleByte: number;
    bypassParamByte: number;
    modelParamByte: number;
    slotOrderByte: number;
  };
  models: GP5EffectModel[];
}

export const POCKET_MASTER_SYSEX_PROTOCOL = {
  START_BYTE: 0xf0,
  END_BYTE: 0xf7,
  MANUFACTURER_ID: [0x21, 0x25] as const,
  /** Device signature: 0x7E + ASCII "QME1" (Pocket Master QME-10) */
  DEVICE_HEADER: [0x7e, 0x51, 0x4d, 0x45, 0x31] as const,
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
    REQUEST_EFFECT_CATALOG: 0x1c,
    EFFECT_CATALOG_RESPONSE: 0x1d,
  },
} as const;

/** Official Pocket Master Firmware V1.3.0 MIDI LIST (Manual pp. 20-21 / 155-156) */
export const POCKET_MASTER_GLOBAL_CC = {
  MIDI_CHANNEL: 0,
  PATCH_SELECT: 1, // CC#1 (1-100: 1-50 = P01~50, 51-100 = F01~50)
  MASTER_VOLUME: 6, // CC#6 (0-100)
  PRESET_VOLUME: 7, // CC#7 (0-100)
  BANK_PREV: 22, // CC#22
  BANK_NEXT: 23, // CC#23
  PRESET_PREV: 24, // CC#24
  PRESET_NEXT: 25, // CC#25
  TUNER_TOGGLE: 58, // CC#58 (0-63: OFF, 64-127: ON)
} as const;

export const POCKET_MASTER_CHAIN_ORDER: PocketMasterModuleId[] = [
  'NR',
  'FX1',
  'DRV',
  'AMP',
  'CAB',
  'EQ',
  'FX2',
  'DLY',
  'RVB',
];

const pmPct = (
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

const pmLinear = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  min: number,
  max: number,
  defaultValue: number,
  unit = ''
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min,
  max,
  defaultValue,
  step: 1,
  unit,
  scaleType: 'linear',
});

const pmDb = (
  id: string,
  name: string,
  shortName: string,
  paramByte: number,
  defaultValue = 0
): GP5ParameterDef => ({
  id,
  name,
  shortName,
  paramByte,
  min: -12,
  max: 12,
  defaultValue,
  step: 1,
  unit: 'dB',
  scaleType: 'db',
});

const pmMs = (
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

const pmEnum = (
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

const pmStandardAmpParams = (
  defaults: {
    gain?: number;
    pres?: number;
    vol?: number;
    bass?: number;
    mid?: number;
    treble?: number;
  } = {}
): GP5ParameterDef[] => [
  pmPct('gain', 'Gain', 'GAIN', 0x00, defaults.gain ?? 50),
  pmPct('pres', 'Presence', 'PRES', 0x01, defaults.pres ?? 50),
  pmPct('vol', 'Volume', 'VOL', 0x02, defaults.vol ?? 60),
  pmPct('bass', 'Bass', 'BASS', 0x03, defaults.bass ?? 50),
  pmPct('mid', 'Middle', 'MID', 0x04, defaults.mid ?? 50),
  pmPct('treble', 'Treble', 'TREB', 0x05, defaults.treble ?? 50),
];

/** Official 18 Shared Effects available in both FX1 and FX2 blocks (Manual pp. 13-15 / 148-150) */
function buildFxBlockModels(
  prefix: 'fx1' | 'fx2',
  baseByte: number
): GP5EffectModel[] {
  return [
    {
      id: `pm_${prefix}_comp1`,
      modelIdByte: baseByte + 0x01,
      name: 'COMP 1',
      basedOn: 'Ross Compressor',
      category: 'Dynamics',
      description: 'Classic OTA compressor delivering smooth sustain and punch.',
      parameters: [
        pmPct('sustain', 'Sustain', 'SUST', 0x00, 52),
        pmPct('vol', 'Volume', 'VOL', 0x01, 62),
      ],
    },
    {
      id: `pm_${prefix}_comp2`,
      modelIdByte: baseByte + 0x02,
      name: 'COMP 2',
      basedOn: 'Keeley C4 Compressor',
      category: 'Dynamics',
      description: '4-knob studio compressor with Attack and Clipping control.',
      parameters: [
        pmPct('sustain', 'Sustain', 'SUST', 0x00, 50),
        pmPct('attack', 'Attack', 'ATK', 0x01, 45),
        pmPct('vol', 'Volume', 'VOL', 0x02, 62),
        pmPct('clip', 'Clipping', 'CLIP', 0x03, 50),
      ],
    },
    {
      id: `pm_${prefix}_touch_wah`,
      modelIdByte: baseByte + 0x03,
      name: 'Touch Wah',
      basedOn: 'Dynamic Envelope Wah',
      category: 'Filter',
      description: 'Pick-responsive dynamic envelope filter with Guitar and Bass modes.',
      parameters: [
        pmPct('sense', 'Sensitivity', 'SENS', 0x00, 60),
        pmPct('range', 'Range', 'RNG', 0x01, 62),
        pmPct('q', 'Q', 'Q', 0x02, 55),
        pmPct('mix', 'Mix', 'MIX', 0x03, 100),
        pmEnum('mode', 'Mode', 'MODE', 0x04, ['Guitar', 'Bass'], 0),
      ],
    },
    {
      id: `pm_${prefix}_auto_wah`,
      modelIdByte: baseByte + 0x04,
      name: 'Auto Wah',
      basedOn: 'LFO Auto Wah',
      category: 'Filter',
      description: 'Automatic sweeping wah with adjustable range and resonance Q.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 60),
        pmPct('rate', 'Rate', 'RATE', 0x01, 45),
        pmPct('vol', 'Volume', 'VOL', 0x02, 68),
        pmPct('low', 'Low Freq', 'LOW', 0x03, 35),
        pmPct('high', 'High Freq', 'HIGH', 0x04, 75),
        pmPct('q', 'Q', 'Q', 0x05, 55),
      ],
    },
    {
      id: `pm_${prefix}_boost`,
      modelIdByte: baseByte + 0x05,
      name: 'Boost',
      basedOn: 'Xotic EP Booster',
      category: 'Boost',
      description: 'Clean preamp booster with +3dB switch and Vintage/Flat EQ toggle.',
      parameters: [
        pmPct('gain', 'Gain', 'GAIN', 0x00, 45),
        pmEnum('plus3db', '+3dB', '+3DB', 0x01, ['Off', '+3dB'], 0),
        pmEnum('bright', 'Bright', 'BRGT', 0x02, ['Vintage', 'Flat'], 1),
      ],
    },
    {
      id: `pm_${prefix}_a_chorus`,
      modelIdByte: baseByte + 0x06,
      name: 'A-Chorus',
      basedOn: 'Arion SCH-1 Analog Chorus',
      category: 'Modulation',
      description: 'Warm classic analog stereo chorus.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 55),
        pmPct('rate', 'Rate', 'RATE', 0x01, 40),
        pmPct('tone', 'Tone', 'TONE', 0x02, 55),
      ],
    },
    {
      id: `pm_${prefix}_b_chorus`,
      modelIdByte: baseByte + 0x07,
      name: 'B-Chorus',
      basedOn: 'B-Series Analog Chorus',
      category: 'Modulation',
      description: 'Smooth analog chorus tailored for rich chords and bass.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 52),
        pmPct('rate', 'Rate', 'RATE', 0x01, 38),
        pmPct('tone', 'Tone', 'TONE', 0x02, 52),
      ],
    },
    {
      id: `pm_${prefix}_flanger`,
      modelIdByte: baseByte + 0x08,
      name: 'Flanger',
      basedOn: 'Classic Jet Flanger',
      category: 'Modulation',
      description: 'Sweeping jet-plane modulation with Pre-Delay and Feedback.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 58),
        pmPct('rate', 'Rate', 'RATE', 0x01, 35),
        pmPct('pdelay', 'Pre-Delay', 'PDLY', 0x02, 35),
        pmPct('fb', 'Feedback', 'F.BK', 0x03, 45),
      ],
    },
    {
      id: `pm_${prefix}_phaser`,
      modelIdByte: baseByte + 0x09,
      name: 'Phaser',
      basedOn: 'MXR Phase 90',
      category: 'Modulation',
      description: 'Iconic single-knob 4-stage warm analog phaser.',
      parameters: [pmPct('rate', 'Rate', 'RATE', 0x00, 42)],
    },
    {
      id: `pm_${prefix}_vibe`,
      modelIdByte: baseByte + 0x0a,
      name: 'Vibe',
      basedOn: 'Uni-Vibe / Micro Vibe',
      category: 'Modulation',
      description: 'Throbbing vintage photocell swirl.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 65),
        pmPct('rate', 'Rate', 'RATE', 0x01, 44),
      ],
    },
    {
      id: `pm_${prefix}_vibrato`,
      modelIdByte: baseByte + 0x0b,
      name: 'Vibrato',
      basedOn: 'BBD Pitch Vibrato (VB-2)',
      category: 'Modulation',
      description: 'Pure pitch vibrato for lush warped textures.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 45),
        pmPct('rate', 'Rate', 'RATE', 0x01, 48),
      ],
    },
    {
      id: `pm_${prefix}_tremolo`,
      modelIdByte: baseByte + 0x0c,
      name: 'Tremolo',
      basedOn: 'Optical Amp Tremolo',
      category: 'Modulation',
      description: 'Smooth vintage optical amplitude modulation.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 58),
        pmPct('rate', 'Rate', 'RATE', 0x01, 48),
      ],
    },
    {
      id: `pm_${prefix}_sine_trem`,
      modelIdByte: baseByte + 0x0d,
      name: 'Sine Trem',
      basedOn: 'Sine-Wave Tremolo',
      category: 'Modulation',
      description: 'Symmetrical sine-wave tremolo with Volume compensation.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 60),
        pmPct('rate', 'Rate', 'RATE', 0x01, 50),
        pmPct('vol', 'Volume', 'VOL', 0x02, 65),
      ],
    },
    {
      id: `pm_${prefix}_bias_trem`,
      modelIdByte: baseByte + 0x0e,
      name: 'Bias Trem',
      basedOn: 'Tube Bias Tremolo',
      category: 'Modulation',
      description: 'Asymmetrical tube-bias tremolo pulse.',
      parameters: [
        pmPct('depth', 'Depth', 'DPTH', 0x00, 58),
        pmPct('rate', 'Rate', 'RATE', 0x01, 46),
        pmPct('vol', 'Volume', 'VOL', 0x02, 65),
        pmPct('bias', 'Bias', 'BIAS', 0x03, 50),
      ],
    },
    {
      id: `pm_${prefix}_octave`,
      modelIdByte: baseByte + 0x0f,
      name: 'Octave',
      basedOn: 'Polyphonic Octave',
      category: 'Pitch',
      description: 'Independent low octave, high octave, and dry level.',
      parameters: [
        pmPct('low', 'Low Oct', 'LOW', 0x00, 50),
        pmPct('high', 'High Oct', 'HIGH', 0x01, 25),
        pmPct('dry', 'Dry', 'DRY', 0x02, 85),
      ],
    },
    {
      id: `pm_${prefix}_pitch`,
      modelIdByte: baseByte + 0x10,
      name: 'Pitch',
      basedOn: 'Polyphonic Pitch Shifter',
      category: 'Pitch',
      description: 'Wide-range ±24 semitone pitch shift for drop tunings and harmonies.',
      parameters: [
        paramPitch(0x00),
        pmPct('dry', 'Dry', 'DRY', 0x01, 0),
        pmPct('wet', 'H/L-VOL', 'WET', 0x02, 100),
      ],
    },
    {
      id: `pm_${prefix}_detune`,
      modelIdByte: baseByte + 0x11,
      name: 'Detune',
      basedOn: 'Micro Pitch Detune',
      category: 'Pitch',
      description: '±50 cents detune for wide stereo studio doubling.',
      parameters: [
        pmLinear('detune', 'Detune', 'DETN', 0x00, -50, 50, 12, 'ct'),
        pmPct('mix', 'Dry/Wet', 'MIX', 0x01, 50),
      ],
    },
    {
      id: `pm_${prefix}_ac_sim`,
      modelIdByte: baseByte + 0x12,
      name: 'AC Sim',
      basedOn: 'Acoustic Guitar Simulator',
      category: 'Acoustic Sim',
      description: 'Transforms electric pickups into acoustic guitar with 4 resonance modes.',
      parameters: [
        pmPct('body', 'Body', 'BODY', 0x00, 55),
        pmPct('top', 'Top', 'TOP', 0x01, 52),
        pmPct('vol', 'Volume', 'VOL', 0x02, 70),
        pmEnum('mode', 'Mode', 'MODE', 0x03, ['Standard', 'Jumbo', 'Enhanced', 'Piezo'], 0),
      ],
    },
  ];
}

function paramPitch(paramByte: number): GP5ParameterDef {
  return pmLinear('pitch', 'High/Low Pitch', 'PTCH', paramByte, -24, 24, -2, 'st');
}

const PM_BUILTIN_CAB_SPECS: Array<[string, string, string, string]> = [
  ['TWD 1x8', 'Vintage Tweed Champ 1x8', '1x8', 'Classic small tweed 1x8 cabinet.'],
  ['TWD-P 1x10', 'Fender Princeton 1x10', '1x10', 'Sweet studio 1x10 open-back cabinet.'],
  ['Viblux 1x12', 'Fender Vibrolux 1x12', '1x12', 'Punchy American 1x12 combo speaker.'],
  ['Voks 1x12', 'VOX AC15 1x12', '1x12', 'Single 12-inch Alnico Blue British combo cabinet.'],
  ['TWD 2x12', 'Fender Tweed 2x12', '2x12', 'Warm 2x12 vintage American cabinet.'],
  ['Double 2x12', 'Fender 65 Twin Reverb 2x12', '2x12', 'Wide clean headroom 2x12 cabinet.'],
  ['Star 2x12', 'Mesa Lone Star 2x12', '2x12', 'Full-bodied boutique 2x12 cabinet.'],
  ['Jazz 2x12', 'Roland JC-120 2x12', '2x12', 'Ultra-clean solid-state silver-cone 2x12 cabinet.'],
  ['BritGN 2x12', 'British 2x12 Greenback', '2x12', 'Focused 2x12 rock cabinet loaded with Greenbacks.'],
  ['BritGN 4x12', 'Marshall 4x12 Greenback', '4x12', 'Classic 4x12 closed-back British rock cabinet.'],
  ['Bog 4x12', 'Bogner 4x12', '4x12', 'Thick boutique 4x12 cabinet for rock and lead tones.'],
  ['Dizzy 4x12', 'Diezel 4x12', '4x12', 'Ultra-tight modern metal 4x12 cabinet.'],
  ['Halen 4x12', 'EVH 5150 4x12', '4x12', 'Aggressive high-gain 4x12 cabinet.'],
  ['Sol 4x12', 'Soldano 4x12', '4x12', 'Focused 4x12 voiced for soaring leads.'],
  ['Dual 4x12', 'Mesa Rectifier 4x12', '4x12', 'Heavy oversized V30 4x12 metal cabinet.'],
];

const PM_CAB_MODELS: GP5EffectModel[] = [
  ...PM_BUILTIN_CAB_SPECS.map(([name, basedOn, category, description], idx) => ({
    id: `pm_cab_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
    modelIdByte: 0x1401 + idx,
    name,
    basedOn,
    category,
    description,
    parameters: [pmPct('vol', 'Volume', 'VOL', 0x00, 75)],
  })),
  ...Array.from({ length: 5 }, (_, i) => ({
    id: `pm_cab_user_ir_${i + 1}`,
    modelIdByte: 0x1480 + i,
    name: `User IR ${i + 1}`,
    basedOn: `Custom Pocket Master IR Slot ${i + 1}`,
    category: 'User IR',
    description: `User-imported WAV Impulse Response slot #${i + 1}.`,
    parameters: [pmPct('vol', 'Volume', 'VOL', 0x00, 75)],
  })),
];

export const POCKET_MASTER_MODULES: PocketMasterModuleDefinition[] = [
  {
    id: 'NR',
    index: 0,
    name: 'Noise Reduction',
    shortName: 'NR',
    description: 'Movable noise gate block (CC#43)',
    colorHex: '#22C55E',
    movable: true,
    bypassCC: 43,
    sysexAddress: {
      moduleByte: 0x00,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pm_nr_gate',
        modelIdByte: 0x1001,
        name: 'Gate',
        basedOn: 'Noise Gate',
        category: 'Dynamics',
        description: 'Fast noise suppression gate for clean or high-gain rigs.',
        parameters: [pmPct('thre', 'Threshold', 'THRE', 0x00, 35)],
      },
    ],
  },
  {
    id: 'FX1',
    index: 1,
    name: 'FX1 (Pre / Mod)',
    shortName: 'FX1',
    description: 'Movable 18-effect block: Comp, Wah, Boost, Mod, Pitch & AC Sim (CC#44)',
    colorHex: '#06B6D4',
    movable: true,
    bypassCC: 44,
    sysexAddress: {
      moduleByte: 0x01,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: buildFxBlockModels('fx1', 0x1100),
  },
  {
    id: 'DRV',
    index: 2,
    name: 'Drive / Distortion',
    shortName: 'DRV',
    description: '7 Overdrive, Distortion & Fuzz stompboxes (CC#45)',
    colorHex: '#F97316',
    movable: false,
    bypassCC: 45,
    sysexAddress: {
      moduleByte: 0x02,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pm_drv_scream',
        modelIdByte: 0x1201,
        name: 'Scream',
        basedOn: 'Ibanez TS808 Tube Screamer',
        category: 'Overdrive',
        description: 'Classic mid-focused tube screamer overdrive.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 35),
          pmPct('tone', 'Tone', 'TONE', 0x01, 56),
          pmPct('vol', 'Volume', 'VOL', 0x02, 70),
        ],
      },
      {
        id: 'pm_drv_butter_od',
        modelIdByte: 0x1202,
        name: 'Butter OD',
        basedOn: 'MXR M104 / Smooth Asymmetric OD',
        category: 'Overdrive',
        description: 'Warm, transparent 2-knob overdrive great for pushing tube breakup.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 48),
          pmPct('vol', 'Volume', 'VOL', 0x01, 70),
        ],
      },
      {
        id: 'pm_drv_jp_dist',
        modelIdByte: 0x1203,
        name: 'JP Dist',
        basedOn: 'Classic Japanese 3-Knob Distortion (DS-1)',
        category: 'Distortion',
        description: 'Punchy hard-clipping rock distortion with crisp upper bite.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 64),
          pmPct('tone', 'Tone', 'TONE', 0x01, 52),
          pmPct('vol', 'Volume', 'VOL', 0x02, 60),
        ],
      },
      {
        id: 'pm_drv_shark',
        modelIdByte: 0x1204,
        name: 'Shark',
        basedOn: 'MI Audio Crunch Box / British High-Gain Pedal',
        category: 'Distortion',
        description: 'Tight British stack-in-a-box distortion.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 68),
          pmPct('tone', 'Tone', 'TONE', 0x01, 54),
          pmPct('vol', 'Volume', 'VOL', 0x02, 58),
        ],
      },
      {
        id: 'pm_drv_dark_mouse',
        modelIdByte: 0x1205,
        name: 'Dark Mouse',
        basedOn: 'ProCo RAT',
        category: 'Distortion',
        description: 'Gritty hard-clipping distortion with reverse-acting Filter knob.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 62),
          pmPct('filter', 'Filter', 'FILT', 0x01, 48),
          pmPct('vol', 'Volume', 'VOL', 0x02, 60),
        ],
      },
      {
        id: 'pm_drv_grey_fuzz',
        modelIdByte: 0x1206,
        name: 'Grey Fuzz',
        basedOn: 'Classic Vintage Silicon/Germanium Fuzz Face',
        category: 'Fuzz',
        description: 'Organic vintage fuzz that responds to picking dynamics and volume.',
        parameters: [
          pmPct('fuzz', 'Fuzz', 'FUZZ', 0x00, 68),
          pmPct('vol', 'Volume', 'VOL', 0x01, 62),
        ],
      },
      {
        id: 'pm_drv_red_fuzz',
        modelIdByte: 0x1207,
        name: 'Red Fuzz',
        basedOn: 'Classic Red Fuzz Face',
        category: 'Fuzz',
        description: 'Fat saturated vintage fuzz for soaring solos and riff walls.',
        parameters: [
          pmPct('fuzz', 'Fuzz', 'FUZZ', 0x00, 72),
          pmPct('vol', 'Volume', 'VOL', 0x01, 62),
        ],
      },
    ],
  },
  {
    id: 'AMP',
    index: 3,
    name: 'Amplifier / NAM Clone',
    shortName: 'AMP',
    description: '20 Amp Models + NAM Clone slots (CC#46)',
    colorHex: '#EF4444',
    movable: false,
    bypassCC: 46,
    sysexAddress: {
      moduleByte: 0x03,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pm_amp_twd_deluxe',
        modelIdByte: 0x1301,
        name: 'TWD Deluxe',
        basedOn: 'Fender Tweed Deluxe',
        category: 'Clean / Edge',
        description: 'Organic 50s tweed combo with singing midrange breakup.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 44),
          pmPct('tone', 'Tone', 'TONE', 0x01, 54),
          pmPct('vol', 'Volume', 'VOL', 0x02, 64),
        ],
      },
      {
        id: 'pm_amp_bman_n',
        modelIdByte: 0x1302,
        name: 'B-Man N',
        basedOn: 'Fender 59 Bassman (Normal Ch)',
        category: 'Clean',
        description: 'Warm, full-bodied Bassman Normal channel clean.',
        parameters: pmStandardAmpParams({ gain: 38, pres: 46, vol: 66, bass: 54, mid: 52, treble: 56 }),
      },
      {
        id: 'pm_amp_dark_twin',
        modelIdByte: 0x1303,
        name: 'Dark Twin',
        basedOn: 'Fender 65 Twin Reverb',
        category: 'Clean',
        description: 'Crystal American clean tone with high headroom and Bright toggle.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 32),
          pmPct('vol', 'Volume', 'VOL', 0x01, 68),
          pmPct('bass', 'Bass', 'BASS', 0x02, 48),
          pmPct('mid', 'Middle', 'MID', 0x03, 52),
          pmPct('treble', 'Treble', 'TREB', 0x04, 62),
          pmEnum('bright', 'Bright', 'BRGT', 0x05, ['Off', 'On'], 0),
        ],
      },
      {
        id: 'pm_amp_voks_30n',
        modelIdByte: 0x1304,
        name: 'Voks 30N',
        basedOn: 'VOX AC30 (Normal Ch)',
        category: 'Clean',
        description: 'Class-A Normal channel chime with Tone Cut and Bright toggle.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 42),
          pmPct('tone_cut', 'Tone Cut', 'CUT', 0x01, 35),
          pmPct('vol', 'Volume', 'VOL', 0x02, 66),
          paramBrightEnum(0x03),
        ],
      },
      {
        id: 'pm_amp_jazz_120',
        modelIdByte: 0x1305,
        name: 'Jazz 120',
        basedOn: 'Roland JC-120',
        category: 'Clean',
        description: 'Ultra-clean solid-state chime, ideal as a sterile pedal platform.',
        parameters: [
          pmPct('vol', 'Volume', 'VOL', 0x00, 68),
          pmPct('bass', 'Bass', 'BASS', 0x01, 50),
          pmPct('mid', 'Middle', 'MID', 0x02, 50),
          pmPct('treble', 'Treble', 'TREB', 0x03, 58),
          paramBrightEnum(0x04),
        ],
      },
      {
        id: 'pm_amp_brit_45',
        modelIdByte: 0x1306,
        name: 'Brit 45',
        basedOn: 'Marshall JTM45',
        category: 'Crunch',
        description: 'Warm 60s British blues-rock punch and dynamic crunch.',
        parameters: pmStandardAmpParams({ gain: 56, pres: 52, vol: 64, bass: 50, mid: 58, treble: 58 }),
      },
      {
        id: 'pm_amp_brit50_jp',
        modelIdByte: 0x1307,
        name: 'Brit50 JP',
        basedOn: 'Marshall JMP50 Jumped',
        category: 'Crunch',
        description: 'Jumped-channel Plexi crunch with singing midrange drive.',
        parameters: pmStandardAmpParams({ gain: 60, pres: 55, vol: 62, bass: 50, mid: 60, treble: 58 }),
      },
      {
        id: 'pm_amp_brit_800',
        modelIdByte: 0x1308,
        name: 'Brit 800',
        basedOn: 'Marshall JCM800',
        category: 'Crunch / Rock',
        description: 'Tight 80s hard rock crunch and articulate lead mids.',
        parameters: pmStandardAmpParams({ gain: 66, pres: 58, vol: 60, bass: 52, mid: 62, treble: 62 }),
      },
      {
        id: 'pm_amp_bman_b',
        modelIdByte: 0x1309,
        name: 'B-Man B',
        basedOn: 'Fender 59 Bassman (Bright Ch)',
        category: 'Crunch',
        description: 'Bright-channel cranked Bassman crunch with snapping bite.',
        parameters: pmStandardAmpParams({ gain: 58, pres: 54, vol: 64, bass: 52, mid: 58, treble: 60 }),
      },
      {
        id: 'pm_amp_voks_30tb',
        modelIdByte: 0x130a,
        name: 'Voks 30TB',
        basedOn: 'VOX AC30 Top Boost',
        category: 'Crunch',
        description: 'Chimey Class-A EL84 sparkle with Cool/Hot character toggle.',
        parameters: [
          pmPct('gain', 'Gain', 'GAIN', 0x00, 56),
          pmPct('tone_cut', 'Tone Cut', 'CUT', 0x01, 40),
          pmPct('vol', 'Volume', 'VOL', 0x02, 64),
          pmPct('bass', 'Bass', 'BASS', 0x03, 48),
          pmPct('treble', 'Treble', 'TREB', 0x04, 62),
          pmEnum('char', 'Character', 'CHAR', 0x05, ['Cool', 'Hot'], 0),
        ],
      },
      {
        id: 'pm_amp_sol100_od',
        modelIdByte: 0x130b,
        name: 'Sol100OD',
        basedOn: 'Soldano SLO-100 Crunch',
        category: 'Crunch',
        description: 'Boutique American high-headroom rock crunch.',
        parameters: pmStandardAmpParams({ gain: 62, pres: 56, vol: 60, bass: 54, mid: 58, treble: 60 }),
      },
      {
        id: 'pm_amp_dizzyvh',
        modelIdByte: 0x130c,
        name: 'DizzyVH',
        basedOn: 'Diezel VH4 (High Gain)',
        category: 'High Gain',
        description: 'Ultra-tight German progressive metal saturation.',
        parameters: pmStandardAmpParams({ gain: 74, pres: 60, vol: 56, bass: 56, mid: 52, treble: 62 }),
      },
      {
        id: 'pm_amp_eng120',
        modelIdByte: 0x130d,
        name: 'Eng120',
        basedOn: 'ENGL Savage 120',
        category: 'High Gain',
        description: 'Sharp European metal attack with articulate tight low end.',
        parameters: pmStandardAmpParams({ gain: 74, pres: 62, vol: 56, bass: 54, mid: 54, treble: 64 }),
      },
      {
        id: 'pm_amp_halen51',
        modelIdByte: 0x130e,
        name: 'Halen51',
        basedOn: 'Peavey 5150 / EVH 5150',
        category: 'High Gain',
        description: 'Relentless modern metal gain and aggressive midrange grind.',
        parameters: pmStandardAmpParams({ gain: 72, pres: 62, vol: 56, bass: 54, mid: 50, treble: 62 }),
      },
      {
        id: 'pm_amp_sol100ld',
        modelIdByte: 0x130f,
        name: 'Sol100LD',
        basedOn: 'Soldano SLO-100 Overdrive',
        category: 'High Gain',
        description: 'Singing liquid lead sustain and focused harmonic saturation.',
        parameters: pmStandardAmpParams({ gain: 72, pres: 60, vol: 58, bass: 54, mid: 56, treble: 60 }),
      },
      {
        id: 'pm_amp_califdualv',
        modelIdByte: 0x1310,
        name: 'CalifDualV',
        basedOn: 'Mesa/Boogie Dual Rectifier (Vintage)',
        category: 'High Gain',
        description: 'Thick organic Rectifier Vintage high-gain voicing.',
        parameters: pmStandardAmpParams({ gain: 72, pres: 56, vol: 58, bass: 56, mid: 48, treble: 60 }),
      },
      {
        id: 'pm_amp_califdualm',
        modelIdByte: 0x1311,
        name: 'CalifDualM',
        basedOn: 'Mesa/Boogie Dual Rectifier (Modern)',
        category: 'High Gain',
        description: 'Heavy modern metal rhythm wall with aggressive low punch.',
        parameters: pmStandardAmpParams({ gain: 76, pres: 62, vol: 56, bass: 58, mid: 42, treble: 64 }),
      },
      {
        id: 'pm_amp_engpower',
        modelIdByte: 0x1312,
        name: 'EngPower',
        basedOn: 'ENGL Powerball II',
        category: 'High Gain',
        description: 'Saturated modern djent & metal lead channel.',
        parameters: pmStandardAmpParams({ gain: 76, pres: 60, vol: 56, bass: 55, mid: 48, treble: 62 }),
      },
      {
        id: 'pm_amp_flymanb1',
        modelIdByte: 0x1313,
        name: 'FlymanB1+',
        basedOn: 'Friedman BE-100',
        category: 'High Gain',
        description: 'Hot-rodded British high-gain rock and lead amplifier.',
        parameters: pmStandardAmpParams({ gain: 70, pres: 58, vol: 58, bass: 54, mid: 58, treble: 60 }),
      },
      {
        id: 'pm_amp_bogxt',
        modelIdByte: 0x1314,
        name: 'BogXT',
        basedOn: 'Bogner Ecstasy 101B Red Ch',
        category: 'High Gain',
        description: 'Fluid boutique high-gain lead channel with rich harmonic bloom.',
        parameters: pmStandardAmpParams({ gain: 72, pres: 56, vol: 58, bass: 54, mid: 56, treble: 58 }),
      },
      {
        id: 'pm_amp_clone_nam',
        modelIdByte: 0x1380,
        name: 'Clone (NAM)',
        basedOn: 'Neural Amp Modeler (NAM) Clone Slots (User 1–5)',
        category: 'NAM Clone',
        description: 'Switch AMP module Mode from Basic to Clone to load NAM captures.',
        parameters: [
          pmPct('gain', 'Input Gain', 'GAIN', 0x00, 50),
          pmPct('vol', 'Volume', 'VOL', 0x01, 60),
          pmDb('bass', 'Bass', 'BASS', 0x02, 0),
          pmDb('mid', 'Middle', 'MID', 0x03, 0),
          pmDb('treble', 'Treble', 'TREB', 0x04, 0),
        ],
      },
    ],
  },
  {
    id: 'CAB',
    index: 4,
    name: 'Cabinet / IR',
    shortName: 'CAB',
    description: '15 Built-in Speaker Cabinets + 5 User IR Slots (CC#47)',
    colorHex: '#A855F7',
    movable: false,
    bypassCC: 47,
    sysexAddress: {
      moduleByte: 0x04,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: PM_CAB_MODELS,
  },
  {
    id: 'EQ',
    index: 5,
    name: 'Equalizer',
    shortName: 'EQ',
    description: '3 Graphic EQ models for guitar & bass sculpting (CC#48)',
    colorHex: '#3B82F6',
    movable: false,
    bypassCC: 48,
    sysexAddress: {
      moduleByte: 0x05,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pm_eq_gt1',
        modelIdByte: 0x1501,
        name: 'GT EQ 1',
        basedOn: '5-Band Guitar EQ 1',
        category: 'Guitar EQ',
        description: '5-band guitar EQ at 125Hz, 400Hz, 800Hz, 1.6kHz, 4kHz + Output Volume.',
        parameters: [
          pmDb('b125', '125 Hz', '125', 0x00, 0),
          pmDb('b400', '400 Hz', '400', 0x01, 0),
          pmDb('b800', '800 Hz', '800', 0x02, 0),
          pmDb('b1600', '1.6 kHz', '1.6K', 0x03, 0),
          pmDb('b4000', '4 kHz', '4K', 0x04, 0),
          pmPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
      {
        id: 'pm_eq_gt2',
        modelIdByte: 0x1502,
        name: 'GT EQ 2',
        basedOn: '5-Band Guitar EQ 2',
        category: 'Guitar EQ',
        description: '5-band guitar EQ at 100Hz, 500Hz, 1kHz, 3kHz, 6kHz + Output Volume.',
        parameters: [
          pmDb('b100', '100 Hz', '100', 0x00, 0),
          pmDb('b500', '500 Hz', '500', 0x01, 0),
          pmDb('b1000', '1 kHz', '1K', 0x02, 0),
          pmDb('b3000', '3 kHz', '3K', 0x03, 0),
          pmDb('b6000', '6 kHz', '6K', 0x04, 0),
          pmPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
      {
        id: 'pm_eq_bass',
        modelIdByte: 0x1503,
        name: 'Bass EQ',
        basedOn: '5-Band Bass EQ',
        category: 'Bass EQ',
        description: '5-band bass EQ at 50Hz, 120Hz, 400Hz, 800Hz, 4.5kHz + Output Volume.',
        parameters: [
          pmDb('b50', '50 Hz', '50', 0x00, 0),
          pmDb('b120', '120 Hz', '120', 0x01, 0),
          pmDb('b400', '400 Hz', '400', 0x02, 0),
          pmDb('b800', '800 Hz', '800', 0x03, 0),
          pmDb('b4500', '4.5 kHz', '4.5K', 0x04, 0),
          pmPct('vol', 'Volume', 'VOL', 0x05, 50),
        ],
      },
    ],
  },
  {
    id: 'FX2',
    index: 6,
    name: 'FX2 (Pre / Mod)',
    shortName: 'FX2',
    description: 'Movable 18-effect block: Comp, Wah, Boost, Mod, Pitch & AC Sim (CC#49)',
    colorHex: '#EC4899',
    movable: true,
    bypassCC: 49,
    sysexAddress: {
      moduleByte: 0x06,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: buildFxBlockModels('fx2', 0x1600),
  },
  {
    id: 'DLY',
    index: 7,
    name: 'Delay',
    shortName: 'DLY',
    description: 'Movable 9-model Delay block (CC#50)',
    colorHex: '#14B8A6',
    movable: true,
    bypassCC: 50,
    sysexAddress: {
      moduleByte: 0x07,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pm_dly_pure',
        modelIdByte: 0x1701,
        name: 'Pure',
        basedOn: 'Studio Pure Digital Delay',
        category: 'Digital',
        description: 'Crystal-clear digital repeats across the full frequency range.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 32),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 2000, 420),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 36),
        ],
      },
      {
        id: 'pm_dly_slap',
        modelIdByte: 0x1702,
        name: 'Slap',
        basedOn: 'Classic Country / Rockabilly Slapback',
        category: 'Slapback',
        description: 'Tight short slapback echo for country, surf, and vintage rockabilly.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 38),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 300, 110),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 18),
        ],
      },
      {
        id: 'pm_dly_warm',
        modelIdByte: 0x1703,
        name: 'Warm',
        basedOn: 'Boutique Compact Warm Analog Echo',
        category: 'Analog',
        description: 'Warm, unobtrusive analog repeats tailored for solos.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 34),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 300, 220),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 35),
        ],
      },
      {
        id: 'pm_dly_mag',
        modelIdByte: 0x1704,
        name: 'Mag',
        basedOn: 'Magnetic Tape Echo',
        category: 'Tape',
        description: 'Warm magnetic tape echo with organic high-end decay.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 36),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 2000, 440),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 42),
        ],
      },
      {
        id: 'pm_dly_tube',
        modelIdByte: 0x1705,
        name: 'Tube',
        basedOn: 'Echoplex / Tube Tape Echo',
        category: 'Tape',
        description: 'Tube-driven tape echo with rich harmonic warmth.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 36),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 2000, 420),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 42),
        ],
      },
      {
        id: 'pm_dly_reverse',
        modelIdByte: 0x1706,
        name: 'Reverse',
        basedOn: 'Reverse Echo',
        category: 'Ambient',
        description: 'Backwards-played delay slices for psychedelic ambient textures.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 40),
          pmMs('time', 'Time', 'TIME', 0x01, 50, 2000, 520),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 35),
        ],
      },
      {
        id: 'pm_dly_analog',
        modelIdByte: 0x1707,
        name: 'Analog',
        basedOn: 'BBD Analog Delay',
        category: 'Analog',
        description: 'Darkened BBD analog echoes sitting smoothly behind dry guitar.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 34),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 1200, 350),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 40),
        ],
      },
      {
        id: 'pm_dly_sweep',
        modelIdByte: 0x1708,
        name: 'Sweep',
        basedOn: 'Modulated Sweep Filter Delay',
        category: 'Modulated',
        description: 'Delay with sweeping low-pass filter modulation on the repeats.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 38),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 2000, 440),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 42),
          pmPct('sdepth', 'Sweep Depth', 'SDPT', 0x03, 50),
          pmPct('srate', 'Sweep Rate', 'SRAT', 0x04, 40),
        ],
      },
      {
        id: 'pm_dly_pingpong',
        modelIdByte: 0x1709,
        name: 'Ping Pong',
        basedOn: 'Stereo Ping-Pong Delay',
        category: 'Stereo',
        description: 'Stereo left-right alternating echoes.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 38),
          pmMs('time', 'Time', 'TIME', 0x01, 20, 2000, 380),
          pmPct('fb', 'Feedback', 'F.BK', 0x02, 44),
        ],
      },
    ],
  },
  {
    id: 'RVB',
    index: 8,
    name: 'Reverb',
    shortName: 'RVB',
    description: 'Movable 10-model Reverb block (CC#51)',
    colorHex: '#6366F1',
    movable: true,
    bypassCC: 51,
    sysexAddress: {
      moduleByte: 0x08,
      bypassParamByte: 0x7f,
      modelParamByte: 0x7e,
      slotOrderByte: 0x7d,
    },
    models: [
      {
        id: 'pm_rvb_air',
        modelIdByte: 0x1801,
        name: 'Air',
        basedOn: 'Short Studio Air Reflections',
        category: 'Room',
        description: 'Subtle room air adding natural breath around direct amp cabs.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 24),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 28),
          pmPct('damp', 'Damp', 'DAMP', 0x02, 55),
        ],
      },
      {
        id: 'pm_rvb_room',
        modelIdByte: 0x1802,
        name: 'Room',
        basedOn: 'Studio Live Room',
        category: 'Acoustic',
        description: 'Natural tight room ambience.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 26),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 35),
        ],
      },
      {
        id: 'pm_rvb_hall',
        modelIdByte: 0x1803,
        name: 'Hall',
        basedOn: 'Concert Hall',
        category: 'Acoustic',
        description: 'Rich spacious concert hall reflections.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 34),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 58),
        ],
      },
      {
        id: 'pm_rvb_church',
        modelIdByte: 0x1804,
        name: 'Church',
        basedOn: 'Cathedral Space',
        category: 'Ambient',
        description: 'Long cathedral tail for worship, swells, and ambient soundscapes.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 42),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 72),
        ],
      },
      {
        id: 'pm_rvb_plate1',
        modelIdByte: 0x1805,
        name: 'Plate 1',
        basedOn: 'Large Vintage Steel Plate',
        category: 'Vintage',
        description: 'Dense large plate reverb ideal for chords and leads.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 30),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 48),
        ],
      },
      {
        id: 'pm_rvb_plate2',
        modelIdByte: 0x1806,
        name: 'Plate 2',
        basedOn: 'EMT 140 Steel Plate w/ Damp',
        category: 'Vintage',
        description: 'Classic studio plate with adjustable high-frequency Damp.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 30),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 48),
          pmPct('damp', 'Damp', 'DAMP', 0x02, 58),
        ],
      },
      {
        id: 'pm_rvb_spring',
        modelIdByte: 0x1807,
        name: 'Spring',
        basedOn: 'Fender 63 Spring Tank',
        category: 'Vintage',
        description: 'Classic surf, blues, and vintage combo spring drip.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 35),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 45),
        ],
      },
      {
        id: 'pm_rvb_light',
        modelIdByte: 0x1808,
        name: 'Light',
        basedOn: 'Shimmer / Octave Starlight Reverb',
        category: 'Ambient',
        description: 'Bright, luminous upper-harmonic shimmer wash.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 42),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 74),
        ],
      },
      {
        id: 'pm_rvb_ocean',
        modelIdByte: 0x1809,
        name: 'Ocean',
        basedOn: 'Deep Ambient Cavern Reverb',
        category: 'Ambient',
        description: 'Deep, enveloping atmospheric tail for swells and ambient pads.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 44),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 76),
        ],
      },
      {
        id: 'pm_rvb_dream',
        modelIdByte: 0x180a,
        name: 'Dream',
        basedOn: 'Modulated Dream Cloud Reverb',
        category: 'Ambient',
        description: 'Lush modulated cloud reverb with Damp and Mod depth controls.',
        parameters: [
          pmPct('mix', 'Mix', 'MIX', 0x00, 40),
          pmPct('decay', 'Decay', 'DCAY', 0x01, 72),
          pmPct('damp', 'Damp', 'DAMP', 0x02, 50),
          pmPct('mod', 'Mod', 'MOD', 0x03, 48),
        ],
      },
    ],
  },
];

function paramBrightEnum(paramByte: number): GP5ParameterDef {
  return pmEnum('bright', 'Bright', 'BRGT', paramByte, ['Off', 'On'], 0);
}

/**
 * Helper to expose Pocket Master modules as GP5ModuleDefinition-compatible records
 * for unified store/UI handling.
 */
export const POCKET_MASTER_AS_UNIFIED_MODULES: GP5ModuleDefinition[] =
  POCKET_MASTER_MODULES.map((m) => ({
    ...m,
    id: m.id as unknown as GP5ModuleId,
  }));
