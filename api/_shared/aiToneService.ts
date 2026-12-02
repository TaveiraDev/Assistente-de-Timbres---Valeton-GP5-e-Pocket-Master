import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import type { Part } from '@google/genai';
import { getDeviceProfile } from '../../src/data/deviceProfiles';
import type { PedalDeviceId } from '../../src/data/deviceProfiles';
import {
  buildManualToneEngineeringGuide,
  PEDAL_MANUALS,
} from '../../src/data/pedalManualsKnowledge';

const cachedManualPdfBase64: Partial<Record<PedalDeviceId, string>> = {};

export function loadManualPdfBase64(deviceId: PedalDeviceId): string | null {
  const existing = cachedManualPdfBase64[deviceId];
  if (existing) {
    return existing;
  }

  const manual = PEDAL_MANUALS[deviceId];
  if (!manual) return null;

  const cwd = process.cwd();
  const candidatePaths = [
    path.resolve(cwd, manual.relativePdfPath),
    path.resolve(cwd, 'dist', manual.relativePdfPath.replace(/^public\//, '')),
    path.resolve(cwd, manual.relativePdfPath.replace(/^public\//, '')),
  ];

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const encoded = fs.readFileSync(filePath).toString('base64');
        cachedManualPdfBase64[deviceId] = encoded;
        return encoded;
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}

function buildMultimodalContents(
  deviceId: PedalDeviceId,
  promptText: string
): { parts: Part[] } {
  const parts: Part[] = [];
  const pdfBase64 = loadManualPdfBase64(deviceId);

  if (pdfBase64) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: pdfBase64,
      },
    });
  }

  parts.push({ text: promptText });
  return { parts };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada. Adicione GEMINI_API_KEY nas variáveis de ambiente (Vercel Settings > Environment Variables ou .env).'
    );
  }
  return new GoogleGenAI({ apiKey });
}

function getGeminiModelId(): string {
  return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
}

function buildCatalogPromptSummary(deviceId: PedalDeviceId): string {
  const profile = getDeviceProfile(deviceId);
  return profile.modules
    .map((mod) => {
      const modelsText = mod.models
        .map((m) => {
          const paramsText = m.parameters
            .map((p) => {
              if (p.scaleType === 'enum' && p.enumLabels) {
                const opts = p.enumLabels
                  .map((lbl, idx) => `${idx}=${lbl}`)
                  .join(', ');
                return `${p.id} (enum ${p.min}..${p.max}: ${opts})`;
              }
              return `${p.id} (${p.min}..${p.max}${p.unit ? p.unit : ''})`;
            })
            .join('; ');
          return `  - modelId: "${m.id}" | ${m.name} (based on ${m.basedOn}) | params: [${paramsText}]`;
        })
        .join('\n');
      return `MODULE "${mod.id}" (${mod.name}):\n${modelsText}`;
    })
    .join('\n\n');
}

const TONE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    patchName: {
      type: Type.STRING,
      description: 'Short preset name up to 16 characters.',
    },
    patchVolume: {
      type: Type.INTEGER,
      description: 'Master patch volume between 40 and 95.',
    },
    bpm: {
      type: Type.INTEGER,
      description: 'Tempo in BPM between 40 and 240.',
    },
    reasoning: {
      type: Type.STRING,
      description:
        'Brief 1-2 sentence explanation of the sculpted tone in the user language.',
    },
    signalChainOrder: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Ordered list containing all module IDs for the selected pedal.',
    },
    modules: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          moduleId: { type: Type.STRING },
          enabled: { type: Type.BOOLEAN },
          modelId: { type: Type.STRING },
          params: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                paramId: { type: Type.STRING },
                value: { type: Type.NUMBER },
              },
              required: ['paramId', 'value'],
            },
          },
        },
        required: ['moduleId', 'enabled', 'modelId', 'params'],
      },
    },
  },
  required: [
    'patchName',
    'patchVolume',
    'bpm',
    'reasoning',
    'signalChainOrder',
    'modules',
  ],
};

function parseDeviceId(raw: unknown): PedalDeviceId {
  return raw === 'pocket_master' ? 'pocket_master' : 'gp5';
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

export async function processGenerateTone(
  rawBody: Record<string, unknown> | undefined
): Promise<ApiResult> {
  const promptText =
    typeof rawBody?.prompt === 'string' ? rawBody.prompt.trim() : '';
  const guitarContext =
    typeof rawBody?.guitarContext === 'string'
      ? rawBody.guitarContext.trim().slice(0, 1000)
      : '';
  const deviceId = parseDeviceId(rawBody?.deviceId);
  const profile = getDeviceProfile(deviceId);
  const manualMeta = PEDAL_MANUALS[deviceId];

  if (!promptText) {
    return {
      status: 400,
      body: { error: 'Descreva o timbre que você quer primeiro.' },
    };
  }

  if (promptText.length > 1000) {
    return {
      status: 400,
      body: { error: 'A descrição do timbre deve ter até 1000 caracteres.' },
    };
  }

  try {
    const ai = getGeminiClient();
    const catalog = buildCatalogPromptSummary(deviceId);
    const manualGuide = buildManualToneEngineeringGuide(deviceId);
    const chainIds = profile.defaultChainOrder.join(', ');

    const systemInstruction = `You are a master guitar & bass tone engineer programming a ${profile.name} (${manualMeta.firmwareVersion}) multi-effects processor.
Use BOTH the attached official ${manualMeta.title} (${manualMeta.firmwareVersion}) PDF manual (if attached) AND the exact catalog & engineering guide below to craft the highest quality, hardware-accurate preset possible.
Also tailor gain staging, Noise Gate threshold, input EQ, and amp/cab voicing specifically for the player's selected guitar, pickup types, and pickup switch blend (e.g., compensate single-coil 60Hz hum and bright bridge transients vs tighter low-end and moderate gain for high-output humbuckers, or acoustic/bass blocks when applicable).

${manualGuide}

Strict Output Rules:
1. Return ALL ${profile.modules.length} modules (${chainIds}) in the "modules" array, choosing whether each module should be enabled or bypassed (enabled: false).
2. Use ONLY exact moduleIds, modelIds, and paramIds from the ${profile.name} catalog below and keep parameter values strictly within [min..max].
3. Keep "patchName" concise (<= 16 ASCII characters, no emojis).
4. Write "reasoning" in the same language as the user's prompt (1 to 2 clear sentences explaining the amp/SnapTone, drive, cab, and time/modulation choices based on the official manual and selected pickups).
5. Output valid JSON matching the schema.

${profile.name.toUpperCase()} HARDWARE CATALOG:
${catalog}`;

    const userRequestBlock = [
      `Consult the official ${profile.name} (${manualMeta.firmwareVersion}) manual and design the best possible tone for this request:`,
      guitarContext
        ? `\nPlayer Guitar & Pickup Configuration:\n${guitarContext}`
        : '',
      `\nTone Request:\n${promptText}`,
    ]
      .filter(Boolean)
      .join('\n');

    const contents = buildMultimodalContents(deviceId, userRequestBlock);

    const response = await ai.models.generateContent({
      model: getGeminiModelId(),
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: TONE_RESPONSE_SCHEMA,
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return {
        status: 502,
        body: { error: 'A IA retornou uma resposta vazia. Tente novamente.' },
      };
    }

    return {
      status: 200,
      body: JSON.parse(rawText) as Record<string, unknown>,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha ao gerar timbre.';
    const statusCode =
      message.includes('GEMINI_API_KEY') || message.includes('API_KEY')
        ? 500
        : 502;
    return { status: statusCode, body: { error: message } };
  }
}

export async function processModelTone(
  rawBody: Record<string, unknown> | undefined
): Promise<ApiResult> {
  const instruction =
    typeof rawBody?.instruction === 'string'
      ? rawBody.instruction.trim()
      : '';
  const guitarContext =
    typeof rawBody?.guitarContext === 'string'
      ? rawBody.guitarContext.trim().slice(0, 1000)
      : '';
  const deviceId = parseDeviceId(rawBody?.deviceId);
  const currentPatch = rawBody?.currentPatch;
  const profile = getDeviceProfile(deviceId);
  const manualMeta = PEDAL_MANUALS[deviceId];

  if (!instruction) {
    return {
      status: 400,
      body: {
        error:
          'Descreva qual ajuste ou modelagem você deseja aplicar ao timbre.',
      },
    };
  }

  if (!currentPatch || typeof currentPatch !== 'object') {
    return {
      status: 400,
      body: { error: 'Estado atual do patch ausente.' },
    };
  }

  try {
    const ai = getGeminiClient();
    const catalog = buildCatalogPromptSummary(deviceId);
    const manualGuide = buildManualToneEngineeringGuide(deviceId);
    const chainIds = profile.defaultChainOrder.join(', ');

    const systemInstruction = `You are a master guitar & bass tone engineer sculpting an EXISTING ${profile.name} (${manualMeta.firmwareVersion}) patch based on the player's modification request.
Use BOTH the attached official ${manualMeta.title} (${manualMeta.firmwareVersion}) PDF manual (if attached) AND the exact catalog & engineering guide below. Preserve the core character of the current patch unless the user asks to swap amps/effects, and apply precise adjustments to modules, models, EQ, gain, or ambience tailored to the player's guitar and pickup configuration.

${manualGuide}

Strict Output Rules:
1. Return ALL ${profile.modules.length} modules (${chainIds}) in the "modules" array using ONLY exact moduleIds, modelIds, and paramIds from the ${profile.name} catalog below.
2. Keep parameter values strictly within [min..max].
3. Keep "patchName" <= 16 ASCII characters.
4. Write "reasoning" in the same language as the user's request (1-2 sentences describing what was modified).
5. Output valid JSON matching the schema.

${profile.name.toUpperCase()} HARDWARE CATALOG:
${catalog}`;

    const modelRequestBlock = [
      `Consult the official ${profile.name} (${manualMeta.firmwareVersion}) manual and refine the patch below.`,
      guitarContext
        ? `\nPlayer Guitar & Pickup Configuration:\n${guitarContext}`
        : '',
      `\nCurrent Patch JSON:\n${JSON.stringify(currentPatch)}`,
      `\nRequested tone modeling/adjustment:\n${instruction}`,
    ]
      .filter(Boolean)
      .join('\n');

    const contents = buildMultimodalContents(deviceId, modelRequestBlock);

    const response = await ai.models.generateContent({
      model: getGeminiModelId(),
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: TONE_RESPONSE_SCHEMA,
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return {
        status: 502,
        body: { error: 'A IA retornou uma resposta vazia. Tente novamente.' },
      };
    }

    return {
      status: 200,
      body: JSON.parse(rawText) as Record<string, unknown>,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha ao modelar timbre.';
    const statusCode =
      message.includes('GEMINI_API_KEY') || message.includes('API_KEY')
        ? 500
        : 502;
    return { status: statusCode, body: { error: message } };
  }
}
