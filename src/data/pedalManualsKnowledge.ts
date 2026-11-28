/**
 * Official User Manual References & Structured Tone-Engineering Guidelines
 * Embedded in-app for Valeton GP-5 (V1.0.3) and Sonicake Pocket Master (V1.3.0).
 */

import type { PedalDeviceId } from './deviceProfiles';

export interface PedalManualMetadata {
  deviceId: PedalDeviceId;
  title: string;
  firmwareVersion: string;
  relativePdfPath: string;
  engineeringGuide: string;
}

export const PEDAL_MANUALS: Record<PedalDeviceId, PedalManualMetadata> = {
  gp5: {
    deviceId: 'gp5',
    title: 'Valeton GP-5 Online User Manual',
    firmwareVersion: 'V1.0.3',
    relativePdfPath:
      'public/assets/aistudio/1748936007255.GP-5_Online_Manual_EN_Firmware_V1.0.3_cb7b7e5d.pdf',
    engineeringGuide: `OFFICIAL VALETON GP-5 (FIRMWARE V1.0.3) ENGINEERING GUIDELINES:
- Signal Chain Capacity: 10 module slots (NR, PRE, DST, N->S [NS], AMP, CAB, EQ, MOD, DLY, RVB); up to 9 modules can be active simultaneously! Never enable all 10 modules at once (keep at least 1 module bypassed, e.g., disable NS when using AMP+CAB, or disable AMP/DST when using a full-rig SnapTone).
- SnapTone (NS) vs AMP+CAB Rule: Factory SnapTone amp captures (Foxy 30, Twin RVB, UK 800, Mess TriM, Dizz VH, Mess 2C+, AGL DB BS, AMPG 6 BS, etc.) are full rig or amp captures with built-in cab character or pedal captures.
  * When using an Amp SnapTone file in NS, normally keep AMP disabled (and keep CAB disabled if using a full 2x12/4x12 SnapTone capture, unless combining a Pedal SnapTone like "Force OCD", "Revolt DST", "14 DST", "SweetDrive", or "FlagmanDST" into an AMP+CAB).
  * When building a classic AMP + CAB rig, keep NS disabled unless SnapTone/NAM is explicitly requested or clearly optimal.
- Routing & "No CAB" Context (Manual pp. 15-19):
  * Default FRFR / Audio Interface / Headphones / PA setup: Enable AMP + matched CAB (e.g., Dark Twin -> Dark Twin 2x12; Foxy 30N/TB -> Foxy 2x12; UK 45/50JP/800 -> UK GRN 4x12; EV 51 -> EV 4x12; Mess DualV/M -> Mess 4x12; Dizz VH/+ -> Dizz 4x12; Eagle 120/Power LD -> Eagle 4x12; Juice R100 -> Juice 4x12; Solo100 -> Solo 4x12; Bog RedV -> Bog 4x12; Classic Bass/Mess Bass -> AMPG 4x10).
  * If user states they plug into a real guitar amp INPUT or FX Loop Return: follow Manual pp. 16-18 (AMP+CAB OFF for Amp Input / 4-cable FX Loop; AMP ON + CAB OFF for FX Loop Return).
- Bass & Acoustic Tones:
  * Bass: Pair AMP "Classic Bass" / "Foxy Bass" / "Mess Bass" with CAB "AMPG 4x10" + optional DST "Bass OD" (using Blend) + EQ "Bass EQ 1/2" + PRE "COMP/COMP4". Or use Bass SnapTone captures (AGL DB BS, AMPG 6 BS, EB Faf BS, PV BS, Juice ODBS).
  * Acoustic: Pair AMP "AC Pre1/AC Pre2" (CAB off) or NS "AC SIM" / "Piezo SIM" with Light/Plate/Hall reverb and EQ.
- High-Gain Discipline: Always enable NR ("nr_gate") at ~30-55% threshold on high-gain or distorted rigs; tighten modern metal amps (EV 51, Mess DualM, Dizz VH+) with DST "Green OD" (low gain ~0-20%, high volume ~70-85%, tone ~55-65%) or EQ "Mess EQ" (gentle V-scoop at 750Hz).
- Time & Modulation Effects: Keep Delay "Sweet Echo" / "Slapback" within 20-300ms; enable "Trail" on DLY/RVB when smooth spillover is helpful (ambient/lead/worship). Use stereo "Ping Pong" delay when stereo ambience is requested.`,
  },
  pocket_master: {
    deviceId: 'pocket_master',
    title: 'Sonicake Pocket Master User Manual',
    firmwareVersion: 'V1.3.0',
    relativePdfPath:
      'public/assets/aistudio/Pocket_Master_Multi_Languages_User_Manual_Firmware_V1.3.0_5fe26fe4.pdf',
    engineeringGuide: `OFFICIAL SONICAKE POCKET MASTER QME-10 (FIRMWARE V1.3.0) ENGINEERING GUIDELINES:
- 9-Block Architecture: NR, FX1, DRV, AMP, CAB, EQ, FX2, DLY, RVB.
- Movable Blocks: NR, FX1, FX2, DLY, and RVB can be reordered freely in signalChainOrder! Place NR first (or right after DRV/AMP for high-gain noise control), FX1 before DRV/AMP for compressors/wah/boost/pitch/AC Sim, and FX2 after AMP/CAB for stereo chorus/flanger/phaser/tremolo (or before DRV/AMP for vintage Uni-Vibe/Phaser swirl).
- FX1 & FX2 Shared 18-Effect Pool: Both FX1 and FX2 contain COMP 1, COMP 2, Touch Wah, Auto Wah, Boost, A-Chorus, B-Chorus, Flanger, Phaser, Vibe, Vibrato, Tremolo, Sine Trem, Bias Trem, Octave, Pitch, Detune, AC Sim. Use FX1 modelIds ("pm_fx1_*") for FX1 and FX2 modelIds ("pm_fx2_*") for FX2.
- AMP & Clone (NAM) Mode: AMP includes 20 tube-modeled amps (TWD Deluxe, B-Man N/B, Dark Twin, Voks 30N/TB, Jazz 120, Brit 45/50JP/800, Sol100OD/LD, DizzyVH, Eng120, Halen51, CalifDualV/M, EngPower, FlymanB1+, BogXT) plus "Clone (NAM)" for user Neural Amp Modeler files.
- Amp + Cabinet Matching (Manual pp. 14-18):
  * Clean/American: TWD Deluxe -> TWD 1x8 or TWD 2x12; B-Man N/B -> TWD 2x12 or TWD-P 1x10; Dark Twin -> Double 2x12; Jazz 120 -> Jazz 2x12.
  * British Class-A/Crunch: Voks 30N/TB -> Voks 1x12; Brit 45 / Brit50 JP / Brit 800 -> BritGN 2x12 or BritGN 4x12.
  * High Gain: DizzyVH -> Dizzy 4x12; Halen51 -> Halen 4x12; Sol100OD/LD -> Sol 4x12; CalifDualV/M -> Dual 4x12; BogXT / FlymanB1+ -> Bog 4x12; Eng120 / EngPower -> Dual 4x12 or Dizzy 4x12.
- Acoustic Tones: Pocket Master does not have a dedicated AC preamp in AMP—use FX1 "AC Sim" (modes: Standard, Jumbo, Enhanced, Piezo) with AMP/CAB bypassed (or minimal clean EQ) plus Plate 1/Hall reverb!
- Bass Tones: Use EQ "Bass EQ" (50Hz, 120Hz, 400Hz, 800Hz, 4.5kHz) + FX1 "COMP 1/2" + warm low-gain B-Man N + TWD 2x12 / BritGN 4x12 (or AMP bypassed with DRV Dark Mouse/Scream blend-style low gain when tight clean DI is requested).
- Delay & Reverb Limits: DLY "Slap" and "Warm" have Time constrained strictly to 20-300ms. RVB "Air" and "Plate 2" have Damp; "Dream" has Damp & Mod.`,
  },
};

export function buildManualToneEngineeringGuide(deviceId: PedalDeviceId): string {
  return PEDAL_MANUALS[deviceId].engineeringGuide;
}
