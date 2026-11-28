/**
 * Guitar Models, Pickup Architectures, Individual Pickup Types & Switching/Blend Combinations
 * Includes full Stratocaster HSS / HSH / SSS 5-way switching, Coil-Split, Series/Parallel,
 * 7-Way (Neck+Bridge / All 3), and Out-of-Phase wiring blends.
 */

export type PickupLayoutId =
  | 'HSS'
  | 'SSS'
  | 'HSH'
  | 'HH'
  | 'SS'
  | 'HS'
  | 'P90_P90'
  | 'H_ONLY'
  | 'S_ONLY'
  | 'PIEZO'
  | 'BASS_PJ';

export type PickupTypeId =
  | 'single_vintage'
  | 'single_hot'
  | 'single_noiseless'
  | 'tele_neck'
  | 'tele_bridge'
  | 'hot_rails'
  | 'humbucker_paf'
  | 'humbucker_high_gain'
  | 'humbucker_active'
  | 'filtertron'
  | 'p90_soapbar'
  | 'jazzmaster_single'
  | 'piezo_acoustic'
  | 'bass_split_p'
  | 'bass_single_j'
  | 'bass_humbucker';

export type PickupSlotKey = 'neck' | 'middle' | 'bridge';
export type BlendWiringMode = 'parallel' | 'series' | 'out_of_phase';

export interface PickupTypeDefinition {
  id: PickupTypeId;
  name: string;
  shortName: string;
  coilCount: 1 | 2;
  outputLevel: 'Baixo/Vintage' | 'Médio' | 'Alto' | 'Ativo' | 'Acústico';
  tonalCharacter: string;
}

export interface PickupPositionOption {
  id: string;
  switchLabel: string;
  title: string;
  activeSlots: PickupSlotKey[];
  isSplitActive: boolean;
  isBlend: boolean;
  wiringLabel: string;
  tonalSummary: string;
}

export interface GuitarModelPreset {
  id: string;
  name: string;
  brandStyle: string;
  bodyConstruction: string;
  defaultLayout: PickupLayoutId;
  defaultSlots: Partial<Record<PickupSlotKey, PickupTypeId>>;
  defaultCoilSplitBridge: boolean;
  defaultCoilSplitNeck: boolean;
  description: string;
}

export interface SelectedGuitarSetup {
  modelId: string;
  layout: PickupLayoutId;
  slots: Partial<Record<PickupSlotKey, PickupTypeId>>;
  positionId: string;
  coilSplitBridge: boolean;
  coilSplitNeck: boolean;
  sevenWayMod: boolean;
  wiringMode: BlendWiringMode;
  tuningOrNotes: string;
}

export const PICKUP_TYPES: PickupTypeDefinition[] = [
  {
    id: 'single_vintage',
    name: 'Single-Coil Vintage (Alnico V)',
    shortName: 'Single Alnico',
    coilCount: 1,
    outputLevel: 'Baixo/Vintage',
    tonalCharacter: 'Brilho cristalino, ataque estalado, agudos abertos e graves enxutos.',
  },
  {
    id: 'single_hot',
    name: 'Single-Coil Hot / Texas Overwound',
    shortName: 'Single Hot',
    coilCount: 1,
    outputLevel: 'Médio',
    tonalCharacter: 'Médios mais cheios e empurra o amp com mais facilidade mantendo o estalo.',
  },
  {
    id: 'single_noiseless',
    name: 'Single-Coil Noiseless (Stacked)',
    shortName: 'Noiseless',
    coilCount: 1,
    outputLevel: 'Médio',
    tonalCharacter: 'Timbre clássico de single sem ruído de 60Hz, ideal para ganho alto.',
  },
  {
    id: 'tele_neck',
    name: 'Telecaster Neck (Lipstick / Coberto)',
    shortName: 'Tele Neck',
    coilCount: 1,
    outputLevel: 'Baixo/Vintage',
    tonalCharacter: 'Aveludado, quente e focado nos médios, ótimo para jazz e blues limpo.',
  },
  {
    id: 'tele_bridge',
    name: 'Telecaster Bridge (Baseplate Aço)',
    shortName: 'Tele Bridge',
    coilCount: 1,
    outputLevel: 'Médio',
    tonalCharacter: 'Twang marcante, ataque rápido e corte agudo penetrante na mix.',
  },
  {
    id: 'hot_rails',
    name: 'Mini-Humbucker / Hot Rails (Formato Single)',
    shortName: 'Hot Rails',
    coilCount: 2,
    outputLevel: 'Alto',
    tonalCharacter: 'Corpo e sustain de humbucker alto ganho no tamanho de um single-coil.',
  },
  {
    id: 'humbucker_paf',
    name: 'Humbucker Vintage PAF (Alnico II / V)',
    shortName: 'Humbucker PAF',
    coilCount: 2,
    outputLevel: 'Médio',
    tonalCharacter: 'Médios orgânicos, graves quentes, compressão natural e agudos suaves.',
  },
  {
    id: 'humbucker_high_gain',
    name: 'Humbucker High-Output (Cerâmico / Moderno)',
    shortName: 'HB High-Gain',
    coilCount: 2,
    outputLevel: 'Alto',
    tonalCharacter: 'Saturação agressiva, graves firmes e harmônicos pronunciados para rock/metal.',
  },
  {
    id: 'humbucker_active',
    name: 'Humbucker Ativo (EMG 81/85 · Fluence)',
    shortName: 'HB Ativo',
    coilCount: 2,
    outputLevel: 'Ativo',
    tonalCharacter: 'Saída altíssima, zero ruído e ataque ultra-comprimido para metal moderno.',
  },
  {
    id: 'filtertron',
    name: 'Filter’Tron / Mini-HB Gretsch',
    shortName: 'Filter’Tron',
    coilCount: 2,
    outputLevel: 'Baixo/Vintage',
    tonalCharacter: 'Snappy, articulado e brilhante entre um single e um PAF clássico.',
  },
  {
    id: 'p90_soapbar',
    name: 'P-90 Soapbar / Dogear',
    shortName: 'P-90',
    coilCount: 1,
    outputLevel: 'Médio',
    tonalCharacter: 'Mordida crua nos médios, mais encorpado que single e mais aberto que humbucker.',
  },
  {
    id: 'jazzmaster_single',
    name: 'Jazzmaster Wide Single-Coil',
    shortName: 'JM Single',
    coilCount: 1,
    outputLevel: 'Baixo/Vintage',
    tonalCharacter: 'Espectro amplo, graves profundos e brilho vítreo para indie, surf e shoegaze.',
  },
  {
    id: 'piezo_acoustic',
    name: 'Piezo / Pré Eletroacústico',
    shortName: 'Piezo Acústico',
    coilCount: 1,
    outputLevel: 'Acústico',
    tonalCharacter: 'Resposta acústica limpa de gama estendida com ataque de palheta natural.',
  },
  {
    id: 'bass_split_p',
    name: 'Precision Split-Coil (Baixo)',
    shortName: 'Bass Split-P',
    coilCount: 2,
    outputLevel: 'Médio',
    tonalCharacter: 'Peso nos médio-graves e punch clássico de rock/soul.',
  },
  {
    id: 'bass_single_j',
    name: 'Jazz Bass Single-Coil (Baixo)',
    shortName: 'Bass J-Single',
    coilCount: 1,
    outputLevel: 'Baixo/Vintage',
    tonalCharacter: 'Definição nos agudos, rosnado nasal e clareza para slap e fingerstyle.',
  },
  {
    id: 'bass_humbucker',
    name: 'Bass Dual-Coil Humbucker (Music Man)',
    shortName: 'Bass Humbucker',
    coilCount: 2,
    outputLevel: 'Alto',
    tonalCharacter: 'Subgraves massivos, médio-agudos presentes e ataque percussivo.',
  },
];

export const PICKUP_LAYOUT_LABELS: Record<
  PickupLayoutId,
  { name: string; slots: PickupSlotKey[]; description: string }
> = {
  HSS: {
    name: 'HSS (Strat Fat · S + S + H)',
    slots: ['neck', 'middle', 'bridge'],
    description:
      'Versatilidade máxima: Singles no braço/meio + Humbucker na ponte com mescla Auto-Split na posição 2.',
  },
  SSS: {
    name: 'SSS (Strat Clássica · 3 Singles)',
    slots: ['neck', 'middle', 'bridge'],
    description:
      'Três single-coils com as 5 posições clássicas e os timbres "quack" nas posições 2 e 4.',
  },
  HSH: {
    name: 'HSH (Superstrat · H + S + H)',
    slots: ['neck', 'middle', 'bridge'],
    description:
      'Humbuckers no braço e ponte com Single no meio e mesclas Split + Meio nas posições 2 e 4.',
  },
  HH: {
    name: 'HH (2 Humbuckers)',
    slots: ['neck', 'bridge'],
    description:
      'Configuração clássica Les Paul / SG / Superstrat HH com opção de Coil-Split e mescla central.',
  },
  SS: {
    name: 'SS (2 Singles · Tele / Jazzmaster)',
    slots: ['neck', 'bridge'],
    description:
      'Dois single-coils com chave de 3 ou 4 posições (paralelo ou série).',
  },
  HS: {
    name: 'HS (Humbucker Braço + Single Ponte)',
    slots: ['neck', 'bridge'],
    description:
      'Combinação estilo Tele Custom: braço gordo em humbucker e ponte estalada em single-coil.',
  },
  P90_P90: {
    name: 'P-90 Dual (2x P-90)',
    slots: ['neck', 'bridge'],
    description:
      'Mordida crua nos médios com mescla central hum-cancelling.',
  },
  H_ONLY: {
    name: 'H (1 Humbucker na Ponte)',
    slots: ['bridge'],
    description: 'Ligação direta estilo rock/metal 80s ou Junior com opção de Split.',
  },
  S_ONLY: {
    name: 'S (1 Single / Esquire)',
    slots: ['bridge'],
    description: 'Captador único na ponte com resposta direta e dinâmica pura.',
  },
  PIEZO: {
    name: 'Piezo / Eletroacústico',
    slots: ['bridge'],
    description: 'Captação acústica piezo/mic para violões de aço ou nylon.',
  },
  BASS_PJ: {
    name: 'Baixo PJ / JJ / HH',
    slots: ['neck', 'bridge'],
    description: 'Captação dupla de contrabaixo com controle de balanço Braço + Ponte.',
  },
};

export const GUITAR_MODELS: GuitarModelPreset[] = [
  {
    id: 'strat_hss',
    name: 'Stratocaster HSS',
    brandStyle: 'Fender / Suhr / Yamaha Pacifica',
    bodyConstruction: 'Alder/Ash · Braço Bolt-on Maple · Escala 25.5"',
    defaultLayout: 'HSS',
    defaultSlots: {
      neck: 'single_vintage',
      middle: 'single_vintage',
      bridge: 'humbucker_paf',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'A rainha da versatilidade: singles estalados no braço/meio + humbucker encorpado na ponte com mescla HSS na posição 2.',
  },
  {
    id: 'strat_sss',
    name: 'Stratocaster SSS',
    brandStyle: 'Fender Stratocaster Clássica',
    bodyConstruction: 'Alder/Ash · Braço Maple/Rosewood · Escala 25.5"',
    defaultLayout: 'SSS',
    defaultSlots: {
      neck: 'single_vintage',
      middle: 'single_vintage',
      bridge: 'single_vintage',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Timbre clássico de blues, funk, pop e surf com as icônicas mesclas fora de fase/paralelo nas posições 2 e 4.',
  },
  {
    id: 'superstrat_hsh',
    name: 'Superstrat HSH / Ibanez RG',
    brandStyle: 'Ibanez RG / JEM / Charvel / Ernie Ball',
    bodyConstruction: 'Basswood/Mahogany · Braço fino 24 trastes · Floyd Rose',
    defaultLayout: 'HSH',
    defaultSlots: {
      neck: 'humbucker_paf',
      middle: 'single_hot',
      bridge: 'humbucker_high_gain',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Focada em shred, fusion e rock moderno com 5 posições e auto-split nas posições intermediárias 2 e 4.',
  },
  {
    id: 'tele_ss',
    name: 'Telecaster SS',
    brandStyle: 'Fender Telecaster',
    bodyConstruction: 'Ash/Alder · Ponte fixa Brass Saddles · Escala 25.5"',
    defaultLayout: 'SS',
    defaultSlots: {
      neck: 'tele_neck',
      bridge: 'tele_bridge',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Twang cortante na ponte, calor aveludado no braço e mescla central cristalina (paralelo ou série).',
  },
  {
    id: 'les_paul_hh',
    name: 'Les Paul / SG (HH)',
    brandStyle: 'Gibson / Epiphone / PRS Singlecut',
    bodyConstruction: 'Mogno + Tampo Maple · Braço colado · Escala 24.75"',
    defaultLayout: 'HH',
    defaultSlots: {
      neck: 'humbucker_paf',
      bridge: 'humbucker_paf',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Sustain longo, médios encorpados e calor clássico com opção de Coil-Split para timbres mais estalados.',
  },
  {
    id: 'superstrat_hh',
    name: 'Superstrat / Metal HH',
    brandStyle: 'ESP / Schecter / Jackson / PRS Custom 24',
    bodyConstruction: 'Mogno/Alder · 24 trastes · Escala 25.5"',
    defaultLayout: 'HH',
    defaultSlots: {
      neck: 'humbucker_paf',
      bridge: 'humbucker_active',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Captação de alta saída para metal, djent e rock moderno com ataque firme e graves controlados.',
  },
  {
    id: 'semi_hollow_hh',
    name: 'Semi-Acústica ES-335',
    brandStyle: 'Gibson ES-335 / Gretsch / Epiphone Casino',
    bodyConstruction: 'Corpo Semi-Hollow c/ bloco central · Escala 24.75"',
    defaultLayout: 'HH',
    defaultSlots: {
      neck: 'humbucker_paf',
      bridge: 'filtertron',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Ressonância amadeirada e ar acústico ideal para jazz, blues, indie e classic rock.',
  },
  {
    id: 'tele_hs',
    name: 'Telecaster Custom HS',
    brandStyle: 'Fender Telecaster Custom / Nash',
    bodyConstruction: 'Alder · Humbucker no Braço + Single na Ponte',
    defaultLayout: 'HS',
    defaultSlots: {
      neck: 'humbucker_paf',
      bridge: 'tele_bridge',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Equilíbrio único entre solos gordos no braço e base percussiva na ponte.',
  },
  {
    id: 'jazzmaster_p90',
    name: 'Jazzmaster / Les Paul Special',
    brandStyle: 'Fender Jazzmaster / Gibson Special P-90',
    bodyConstruction: 'Corpo Offset ou Mogno Slab · Captadores P-90 / Wide Single',
    defaultLayout: 'P90_P90',
    defaultSlots: {
      neck: 'p90_soapbar',
      bridge: 'p90_soapbar',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Dinâmica explosiva e rugido médio cru perfeito para punk, grunge, indie e blues.',
  },
  {
    id: 'acoustic_piezo',
    name: 'Violão Eletroacústico',
    brandStyle: 'Taylor / Martin / Takamine',
    bodyConstruction: 'Corpo Acústico · Captação Piezo / Pré',
    defaultLayout: 'PIEZO',
    defaultSlots: {
      bridge: 'piezo_acoustic',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Timbre acústico natural para dedilhados, bases folk e simulações acústicas.',
  },
  {
    id: 'bass_pj',
    name: 'Contrabaixo 4/5 Cordas',
    brandStyle: 'Fender Precision/Jazz · Music Man',
    bodyConstruction: 'Corpo Alder/Ash · Captação P/J ou Dual Coil',
    defaultLayout: 'BASS_PJ',
    defaultSlots: {
      neck: 'bass_split_p',
      bridge: 'bass_single_j',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Configuração dedicada para contrabaixo com controle entre grave encorpado (braço) e definição (ponte).',
  },
  {
    id: 'custom_guitar',
    name: 'Personalizada (Custom)',
    brandStyle: 'Qualquer modelo / Partscaster',
    bodyConstruction: 'Monte livremente o layout e os captadores individuais',
    defaultLayout: 'HSS',
    defaultSlots: {
      neck: 'single_vintage',
      middle: 'single_vintage',
      bridge: 'humbucker_high_gain',
    },
    defaultCoilSplitBridge: false,
    defaultCoilSplitNeck: false,
    description:
      'Configure manualmente cada posição de captador, tipo de bobina, split e mescla.',
  },
];

export function getPickupType(id?: PickupTypeId): PickupTypeDefinition {
  return (
    PICKUP_TYPES.find((p) => p.id === id) ??
    PICKUP_TYPES[0]
  );
}

export function getGuitarModel(id: string): GuitarModelPreset {
  return GUITAR_MODELS.find((g) => g.id === id) ?? GUITAR_MODELS[0];
}

export function getPositionsForSetup(
  setup: Pick<
    SelectedGuitarSetup,
    'layout' | 'coilSplitBridge' | 'coilSplitNeck' | 'sevenWayMod' | 'wiringMode'
  >
): PickupPositionOption[] {
  const wiringText =
    setup.wiringMode === 'series'
      ? 'Série'
      : setup.wiringMode === 'out_of_phase'
        ? 'Fora de Fase'
        : 'Paralelo';

  switch (setup.layout) {
    case 'HSS': {
      const bridgeIsSplit = setup.coilSplitBridge;
      const list: PickupPositionOption[] = [
        {
          id: 'pos1_bridge',
          switchLabel: 'Posição 1',
          title: bridgeIsSplit
            ? 'Ponte (Humbucker Splitado → Single)'
            : 'Ponte (Humbucker Full)',
          activeSlots: ['bridge'],
          isSplitActive: bridgeIsSplit,
          isBlend: false,
          wiringLabel: bridgeIsSplit ? 'Bobina Única (Split)' : 'Humbucker Série',
          tonalSummary: bridgeIsSplit
            ? 'Som mais fino, estalado e brilhante de single na ponte.'
            : 'Máximo corpo, peso nos médios e punch sem ruído para bases e solos.',
        },
        {
          id: 'pos2_bridge_middle',
          switchLabel: 'Posição 2',
          title: bridgeIsSplit
            ? 'Mescla HSS: Ponte (Auto-Split) + Meio'
            : 'Mescla HSS: Ponte (Split Padrão) + Meio',
          activeSlots: ['bridge', 'middle'],
          isSplitActive: true,
          isBlend: true,
          wiringLabel: `Auto-Split + Meio (${wiringText})`,
          tonalSummary:
            'Clássico "quack" cristalino da Strat HSS, reduzindo ruído e trazendo brilho vítreo para funk/pop.',
        },
        {
          id: 'pos2_bridge_full_middle',
          switchLabel: 'Posição 2 (Full)',
          title: 'Mescla Gorda: Ponte (Humbucker Full) + Meio',
          activeSlots: ['bridge', 'middle'],
          isSplitActive: false,
          isBlend: true,
          wiringLabel: `Humbucker Full + Meio (${wiringText})`,
          tonalSummary:
            'Mescla encorpada mantendo as duas bobinas da ponte junto com o single do meio.',
        },
        {
          id: 'pos3_middle',
          switchLabel: 'Posição 3',
          title: 'Meio (Single-Coil Isolado)',
          activeSlots: ['middle'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Single Isolado',
          tonalSummary:
            'Equilíbrio natural entre ataque da ponte e calor do braço, ótimo para bases limpas e crunch.',
        },
        {
          id: 'pos4_middle_neck',
          switchLabel: 'Posição 4',
          title: 'Mescla Strat: Meio + Braço',
          activeSlots: ['middle', 'neck'],
          isSplitActive: false,
          isBlend: true,
          wiringLabel: `2 Singles (${wiringText} · Hum-Cancelling)`,
          tonalSummary:
            'Timbre icônico estilo John Mayer / SRV / Knopfler: doce, oco, percussivo e sem ruído.',
        },
        {
          id: 'pos5_neck',
          switchLabel: 'Posição 5',
          title: 'Braço (Single-Coil)',
          activeSlots: ['neck'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Single Isolado',
          tonalSummary:
            'Quente, redondo, com graves profundos e brilho vítreo para blues, neo-soul e solos cantados.',
        },
      ];

      if (setup.sevenWayMod) {
        list.push(
          {
            id: 'pos_7way_nb',
            switchLabel: 'Mod 7-Way',
            title: bridgeIsSplit
              ? 'Mescla Tele: Braço + Ponte Split'
              : 'Mescla 7-Way: Braço (S) + Ponte (H)',
            activeSlots: ['neck', 'bridge'],
            isSplitActive: bridgeIsSplit,
            isBlend: true,
            wiringLabel: `Braço + Ponte (${wiringText})`,
            tonalSummary:
              'Combina o grave doce do braço com o corte firme da ponte em estilo Tele/Gilmour.',
          },
          {
            id: 'pos_7way_all',
            switchLabel: 'Mod All-3',
            title: 'Todos Ligados: Braço + Meio + Ponte',
            activeSlots: ['neck', 'middle', 'bridge'],
            isSplitActive: bridgeIsSplit,
            isBlend: true,
            wiringLabel: `3 Captadores (${wiringText})`,
            tonalSummary:
              'Som amplo e complexo unindo as três posições simultaneamente.',
          }
        );
      }
      return list;
    }

    case 'SSS': {
      const list: PickupPositionOption[] = [
        {
          id: 'pos1_bridge',
          switchLabel: 'Posição 1',
          title: 'Ponte (Single-Coil)',
          activeSlots: ['bridge'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Single Isolado',
          tonalSummary: 'Brilho cortante, ataque rápido e presença agressiva.',
        },
        {
          id: 'pos2_bridge_middle',
          switchLabel: 'Posição 2',
          title: 'Mescla: Ponte + Meio',
          activeSlots: ['bridge', 'middle'],
          isSplitActive: false,
          isBlend: true,
          wiringLabel: `2 Singles (${wiringText} · Hum-Cancelling)`,
          tonalSummary: 'Timbre clássico estalado ("quack") para funk, country e pop.',
        },
        {
          id: 'pos3_middle',
          switchLabel: 'Posição 3',
          title: 'Meio (Single-Coil)',
          activeSlots: ['middle'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Single Isolado',
          tonalSummary: 'Foco equilibrado nos médios para bases versáteis.',
        },
        {
          id: 'pos4_middle_neck',
          switchLabel: 'Posição 4',
          title: 'Mescla: Meio + Braço',
          activeSlots: ['middle', 'neck'],
          isSplitActive: false,
          isBlend: true,
          wiringLabel: `2 Singles (${wiringText} · Hum-Cancelling)`,
          tonalSummary: 'Sino cristalino e profundidade lírica estilo Stratocaster.',
        },
        {
          id: 'pos5_neck',
          switchLabel: 'Posição 5',
          title: 'Braço (Single-Coil)',
          activeSlots: ['neck'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Single Isolado',
          tonalSummary: 'Quente, vocal e dinâmico para blues e cleans expressivos.',
        },
      ];
      if (setup.sevenWayMod) {
        list.push(
          {
            id: 'pos_7way_nb',
            switchLabel: 'Mod 7-Way',
            title: 'Mescla: Braço + Ponte',
            activeSlots: ['neck', 'bridge'],
            isSplitActive: false,
            isBlend: true,
            wiringLabel: `Braço + Ponte (${wiringText})`,
            tonalSummary: 'Mistura clássica estilo Telecaster em uma Stratocaster.',
          },
          {
            id: 'pos_7way_all',
            switchLabel: 'Mod All-3',
            title: 'Todos: Braço + Meio + Ponte',
            activeSlots: ['neck', 'middle', 'bridge'],
            isSplitActive: false,
            isBlend: true,
            wiringLabel: `3 Singles (${wiringText})`,
            tonalSummary: 'Textura cheia e aberta somando os 3 single-coils.',
          }
        );
      }
      return list;
    }

    case 'HSH': {
      return [
        {
          id: 'pos1_bridge',
          switchLabel: 'Posição 1',
          title: setup.coilSplitBridge
            ? 'Ponte (Humbucker Splitado)'
            : 'Ponte (Humbucker Full)',
          activeSlots: ['bridge'],
          isSplitActive: setup.coilSplitBridge,
          isBlend: false,
          wiringLabel: setup.coilSplitBridge ? 'Split Single' : 'Humbucker Série',
          tonalSummary: setup.coilSplitBridge
            ? 'Corte definido de single na ponte.'
            : 'Ataque de alto ganho e sustentação firme.',
        },
        {
          id: 'pos2_bridge_middle',
          switchLabel: 'Posição 2',
          title: 'Mescla HSH: Ponte (Auto-Split) + Meio',
          activeSlots: ['bridge', 'middle'],
          isSplitActive: true,
          isBlend: true,
          wiringLabel: `Bobina Interna Ponte + Meio (${wiringText})`,
          tonalSummary: 'Timbre híbrido limpo e estalado para arpejos e funk rock.',
        },
        {
          id: 'pos3_middle',
          switchLabel: 'Posição 3',
          title: 'Meio (Single-Coil) / Ambos Split',
          activeSlots: ['middle'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Single Central',
          tonalSummary: 'Posição central cristalina para passagens limpas.',
        },
        {
          id: 'pos4_middle_neck',
          switchLabel: 'Posição 4',
          title: 'Mescla HSH: Meio + Braço (Auto-Split)',
          activeSlots: ['middle', 'neck'],
          isSplitActive: true,
          isBlend: true,
          wiringLabel: `Meio + Bobina Interna Braço (${wiringText})`,
          tonalSummary: 'Som doce de Strat posição 4 com definição extra nos médios.',
        },
        {
          id: 'pos5_neck',
          switchLabel: 'Posição 5',
          title: setup.coilSplitNeck
            ? 'Braço (Humbucker Splitado)'
            : 'Braço (Humbucker Full)',
          activeSlots: ['neck'],
          isSplitActive: setup.coilSplitNeck,
          isBlend: false,
          wiringLabel: setup.coilSplitNeck ? 'Split Single' : 'Humbucker Série',
          tonalSummary: setup.coilSplitNeck
            ? 'Clareza de single-coil no braço.'
            : 'Solos líquidos, cremosos e jazz/fusion.',
        },
        ...(setup.sevenWayMod
          ? [
              {
                id: 'pos_7way_nb',
                switchLabel: 'Mod Blend',
                title: 'Mescla: Braço + Ponte (Ambos Splitados)',
                activeSlots: ['neck', 'bridge'] as PickupSlotKey[],
                isSplitActive: true,
                isBlend: true,
                wiringLabel: `Bobinas Internas (${wiringText})`,
                tonalSummary: 'Timbre cristalino estilo Tele/PRS posição intermediária.',
              },
            ]
          : []),
      ];
    }

    case 'HH': {
      return [
        {
          id: 'pos1_bridge',
          switchLabel: 'Ponte',
          title: setup.coilSplitBridge
            ? 'Ponte (Coil Split → Single)'
            : 'Ponte (Humbucker Full)',
          activeSlots: ['bridge'],
          isSplitActive: setup.coilSplitBridge,
          isBlend: false,
          wiringLabel: setup.coilSplitBridge ? 'Split Single' : 'Humbucker Série',
          tonalSummary: setup.coilSplitBridge
            ? 'Ataque mais seco e estalado na ponte.'
            : 'Riffs pesados, rock clássico e solos com máxima presença.',
        },
        {
          id: 'pos2_both',
          switchLabel: 'Meio (Mescla)',
          title:
            setup.coilSplitBridge || setup.coilSplitNeck
              ? 'Mescla HH c/ Coil-Split'
              : 'Mescla: Braço + Ponte',
          activeSlots: ['neck', 'bridge'],
          isSplitActive: setup.coilSplitBridge || setup.coilSplitNeck,
          isBlend: true,
          wiringLabel: `${wiringText}`,
          tonalSummary:
            setup.wiringMode === 'out_of_phase'
              ? 'Som nasal vocal clássico estilo Peter Green.'
              : 'Combinação equilibrada entre o corpo do braço e o corte da ponte.',
        },
        {
          id: 'pos3_neck',
          switchLabel: 'Braço',
          title: setup.coilSplitNeck
            ? 'Braço (Coil Split → Single)'
            : 'Braço (Humbucker Full)',
          activeSlots: ['neck'],
          isSplitActive: setup.coilSplitNeck,
          isBlend: false,
          wiringLabel: setup.coilSplitNeck ? 'Split Single' : 'Humbucker Série',
          tonalSummary: setup.coilSplitNeck
            ? 'Clean aberto e definido estilo single.'
            : 'Timbre gordo, quente e cremoso para jazz e solos sustain.',
        },
      ];
    }

    case 'SS':
    case 'HS':
    case 'P90_P90': {
      return [
        {
          id: 'pos1_bridge',
          switchLabel: 'Ponte',
          title:
            setup.layout === 'P90_P90'
              ? 'Ponte (P-90)'
              : 'Ponte (Single-Coil)',
          activeSlots: ['bridge'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Captador Ponte',
          tonalSummary: 'Corte brilhante, ataque imediato e crunch agressivo.',
        },
        {
          id: 'pos2_both',
          switchLabel: 'Meio (Mescla)',
          title: 'Mescla: Braço + Ponte',
          activeSlots: ['neck', 'bridge'],
          isSplitActive: setup.layout === 'HS' && setup.coilSplitNeck,
          isBlend: true,
          wiringLabel: `2 Captadores (${wiringText})`,
          tonalSummary:
            setup.wiringMode === 'series'
              ? 'Ligação em série estilo 4-way Tele: som mais gordo e alto ganho.'
              : 'Mescla estalada e aberta, perfeita para bases funk/country/indie.',
        },
        {
          id: 'pos3_neck',
          switchLabel: 'Braço',
          title:
            setup.layout === 'HS'
              ? setup.coilSplitNeck
                ? 'Braço (Humbucker Splitado)'
                : 'Braço (Humbucker Full)'
              : setup.layout === 'P90_P90'
                ? 'Braço (P-90)'
                : 'Braço (Single-Coil)',
          activeSlots: ['neck'],
          isSplitActive: setup.layout === 'HS' && setup.coilSplitNeck,
          isBlend: false,
          wiringLabel: 'Captador Braço',
          tonalSummary: 'Calor encorpado com definição nos acordes e leads.',
        },
      ];
    }

    case 'BASS_PJ': {
      return [
        {
          id: 'pos1_bridge',
          switchLabel: 'Ponte',
          title: 'Ponte (Definição / J-Growl)',
          activeSlots: ['bridge'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Ponte 100%',
          tonalSummary: 'Médios articulados e rosnado focado estilo Jaco.',
        },
        {
          id: 'pos2_both',
          switchLabel: 'Mescla 50/50',
          title: 'Mescla: Braço + Ponte (PJ/JJ)',
          activeSlots: ['neck', 'bridge'],
          isSplitActive: false,
          isBlend: true,
          wiringLabel: `Braço + Ponte (${wiringText})`,
          tonalSummary: 'Equilíbrio ideal para slap e linhas modernas com sub e brilho.',
        },
        {
          id: 'pos3_neck',
          switchLabel: 'Braço',
          title: 'Braço (Precision / Sub Punch)',
          activeSlots: ['neck'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: 'Braço 100%',
          tonalSummary: 'Grave cheio e fundamental sólida no meio da banda.',
        },
      ];
    }

    case 'H_ONLY':
      return [
        {
          id: 'pos1_bridge',
          switchLabel: 'Único',
          title: setup.coilSplitBridge
            ? 'Ponte (Coil Split → Single)'
            : 'Ponte (Humbucker Full)',
          activeSlots: ['bridge'],
          isSplitActive: setup.coilSplitBridge,
          isBlend: false,
          wiringLabel: setup.coilSplitBridge ? 'Split Single' : 'Humbucker Série',
          tonalSummary: 'Resposta direta sem carga de outros captadores.',
        },
      ];

    case 'S_ONLY':
    case 'PIEZO':
    default:
      return [
        {
          id: 'pos1_bridge',
          switchLabel: 'Direto',
          title:
            setup.layout === 'PIEZO'
              ? 'Captação Piezo / Acústica'
              : 'Captador Único (Direto)',
          activeSlots: ['bridge'],
          isSplitActive: false,
          isBlend: false,
          wiringLabel: setup.layout === 'PIEZO' ? 'Ativo / Piezo' : 'Single Direto',
          tonalSummary:
            setup.layout === 'PIEZO'
              ? 'Sinal eletroacústico de faixa ampla.'
              : 'Ataque puro e resposta dinâmica imediata.',
        },
      ];
  }
}

export function createInitialGuitarSetup(modelId = 'strat_hss'): SelectedGuitarSetup {
  const model = getGuitarModel(modelId);
  const setup: SelectedGuitarSetup = {
    modelId: model.id,
    layout: model.defaultLayout,
    slots: { ...model.defaultSlots },
    positionId:
      model.defaultLayout === 'HSS' || model.defaultLayout === 'SSS'
        ? 'pos2_bridge_middle'
        : 'pos1_bridge',
    coilSplitBridge: model.defaultCoilSplitBridge,
    coilSplitNeck: model.defaultCoilSplitNeck,
    sevenWayMod: false,
    wiringMode: 'parallel',
    tuningOrNotes: '',
  };

  const positions = getPositionsForSetup(setup);
  if (!positions.some((p) => p.id === setup.positionId)) {
    setup.positionId = positions[0]?.id ?? 'pos1_bridge';
  }
  return setup;
}

export function getActivePosition(
  setup: SelectedGuitarSetup
): PickupPositionOption {
  const positions = getPositionsForSetup(setup);
  return (
    positions.find((p) => p.id === setup.positionId) ?? positions[0]
  );
}

export function formatGuitarPickupsLabel(setup: SelectedGuitarSetup): string {
  const layoutSlots = PICKUP_LAYOUT_LABELS[setup.layout].slots;
  const parts = layoutSlots.map((slot) => {
    const slotName =
      slot === 'neck' ? 'Braço' : slot === 'middle' ? 'Meio' : 'Ponte';
    const pickup = getPickupType(setup.slots[slot]);
    return `${slotName}: ${pickup.shortName}`;
  });
  return `${setup.layout.replace('_', '+')} (${parts.join(' · ')})`;
}

export function formatGuitarSetupSummary(setup: SelectedGuitarSetup): string {
  const model = getGuitarModel(setup.modelId);
  return `${model.name} · ${model.defaultLayout.replace('_', '+')}`;
}

export function buildGuitarAiPromptContext(setup: SelectedGuitarSetup): string {
  const model = getGuitarModel(setup.modelId);
  const layoutDef = PICKUP_LAYOUT_LABELS[setup.layout];
  const pickupDetails = layoutDef.slots
    .map((slot) => {
      const slotLabel =
        slot === 'neck' ? 'Braço' : slot === 'middle' ? 'Meio' : 'Ponte';
      const pickup = getPickupType(setup.slots[slot]);
      return `${slotLabel}: ${pickup.name} (${pickup.outputLevel} — ${pickup.tonalCharacter})`;
    })
    .join(' | ');

  return [
    `Instrumento: ${model.name} (${model.brandStyle} — ${model.bodyConstruction})`,
    `Captadores do Modelo (${setup.layout.replace('_', '+')}): ${pickupDetails}`,
    setup.tuningOrNotes.trim()
      ? `Observações/Afinação do músico: ${setup.tuningOrNotes.trim()}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');
}
