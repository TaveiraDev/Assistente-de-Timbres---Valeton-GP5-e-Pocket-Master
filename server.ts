import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { Part } from '@google/genai';
import { getDeviceProfile } from './src/data/deviceProfiles.ts';
import type { PedalDeviceId } from './src/data/deviceProfiles.ts';
import {
  buildManualToneEngineeringGuide,
  PEDAL_MANUALS,
} from './src/data/pedalManualsKnowledge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const cachedManualPdfBase64: Partial<Record<PedalDeviceId, string>> = {};

function loadManualPdfBase64(deviceId: PedalDeviceId): string | null {
  const existing = cachedManualPdfBase64[deviceId];
  if (existing) {
    return existing;
  }

  const manual = PEDAL_MANUALS[deviceId];
  if (!manual) return null;

  const candidatePaths = [
    path.resolve(__dirname, manual.relativePdfPath),
    path.resolve(
      __dirname,
      'dist',
      manual.relativePdfPath.replace(/^public\//, '')
    ),
  ];

  for (const filePath of candidatePaths) {
    if (fs.existsSync(filePath)) {
      const encoded = fs.readFileSync(filePath).toString('base64');
      cachedManualPdfBase64[deviceId] = encoded;
      return encoded;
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
      'GEMINI_API_KEY is not configured. Check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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
      description: 'Ordered list containing all module IDs for the selected pedal.',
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

async function startServer() {
  // Preload official PDF manuals into memory on startup
  loadManualPdfBase64('gp5');
  loadManualPdfBase64('pocket_master');

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/ai/generate-tone', async (req: Request, res: Response) => {
    const promptText =
      typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const guitarContext =
      typeof req.body?.guitarContext === 'string'
        ? req.body.guitarContext.trim().slice(0, 1000)
        : '';
    const deviceId = parseDeviceId(req.body?.deviceId);
    const profile = getDeviceProfile(deviceId);
    const manualMeta = PEDAL_MANUALS[deviceId];

    if (!promptText) {
      res.status(400).json({ error: 'Descreva o timbre que você quer primeiro.' });
      return;
    }

    if (promptText.length > 1000) {
      res.status(400).json({
        error: 'A descrição do timbre deve ter até 1000 caracteres.',
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const catalog = buildCatalogPromptSummary(deviceId);
      const manualGuide = buildManualToneEngineeringGuide(deviceId);
      const chainIds = profile.defaultChainOrder.join(', ');

      const systemInstruction = `You are a master guitar & bass tone engineer programming a ${profile.name} (${manualMeta.firmwareVersion}) multi-effects processor.
Use BOTH the attached official ${manualMeta.title} (${manualMeta.firmwareVersion}) PDF manual AND the exact catalog & engineering guide below to craft the highest quality, hardware-accurate preset possible.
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
        `Consult the attached official ${profile.name} (${manualMeta.firmwareVersion}) manual and design the best possible tone for this request:`,
        guitarContext ? `\nPlayer Guitar & Pickup Configuration:\n${guitarContext}` : '',
        `\nTone Request:\n${promptText}`,
      ]
        .filter(Boolean)
        .join('\n');

      const contents = buildMultimodalContents(deviceId, userRequestBlock);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: TONE_RESPONSE_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'A IA retornou uma resposta vazia. Tente novamente.',
        });
        return;
      }

      res.json(JSON.parse(rawText));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Falha ao gerar timbre.';
      const statusCode =
        message.includes('GEMINI_API_KEY') || message.includes('API_KEY')
          ? 500
          : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/model-tone', async (req: Request, res: Response) => {
    const instruction =
      typeof req.body?.instruction === 'string'
        ? req.body.instruction.trim()
        : '';
    const guitarContext =
      typeof req.body?.guitarContext === 'string'
        ? req.body.guitarContext.trim().slice(0, 1000)
        : '';
    const deviceId = parseDeviceId(req.body?.deviceId);
    const currentPatch = req.body?.currentPatch;
    const profile = getDeviceProfile(deviceId);
    const manualMeta = PEDAL_MANUALS[deviceId];

    if (!instruction) {
      res.status(400).json({
        error: 'Descreva qual ajuste ou modelagem você deseja aplicar ao timbre.',
      });
      return;
    }

    if (!currentPatch || typeof currentPatch !== 'object') {
      res.status(400).json({ error: 'Estado atual do patch ausente.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const catalog = buildCatalogPromptSummary(deviceId);
      const manualGuide = buildManualToneEngineeringGuide(deviceId);
      const chainIds = profile.defaultChainOrder.join(', ');

      const systemInstruction = `You are a master guitar & bass tone engineer sculpting an EXISTING ${profile.name} (${manualMeta.firmwareVersion}) patch based on the player's modification request.
Use BOTH the attached official ${manualMeta.title} (${manualMeta.firmwareVersion}) PDF manual AND the exact catalog & engineering guide below. Preserve the core character of the current patch unless the user asks to swap amps/effects, and apply precise adjustments to modules, models, EQ, gain, or ambience tailored to the player's guitar and pickup configuration.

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
        `Consult the attached official ${profile.name} (${manualMeta.firmwareVersion}) manual and refine the patch below.`,
        guitarContext ? `\nPlayer Guitar & Pickup Configuration:\n${guitarContext}` : '',
        `\nCurrent Patch JSON:\n${JSON.stringify(currentPatch)}`,
        `\nRequested tone modeling/adjustment:\n${instruction}`,
      ]
        .filter(Boolean)
        .join('\n');

      const contents = buildMultimodalContents(deviceId, modelRequestBlock);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: TONE_RESPONSE_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'A IA retornou uma resposta vazia. Tente novamente.',
        });
        return;
      }

      res.json(JSON.parse(rawText));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Falha ao modelar timbre.';
      const statusCode =
        message.includes('GEMINI_API_KEY') || message.includes('API_KEY')
          ? 500
          : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GP-5 & Pocket Master Assistant running at http://localhost:${PORT}`);
  });
}

startServer();
