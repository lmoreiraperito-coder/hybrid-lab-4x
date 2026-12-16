// Optional Google Gemini Vision / PDF reader for Hybrid Lab
// Supports both legacy AIza... keys and new AQ.... Auth Keys via official x-goog-api-key header
// (with automatic Vertex Express fallback if the AQ. key was issued in Vertex AI Express Mode).

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

async function discoverFallbackGeminiModels(cleanKey, alreadyTried) {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'GET',
      headers: { 'x-goog-api-key': cleanKey }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];
    const candidates = models
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini/i.test(m.name || '') &&
        !/embedding|imagen|veo|tts|audio|live|aqa/i.test(m.name || '')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => name && !alreadyTried.has(name));

    // Prefer flash-lite / flash models (newest version numbers first)
    candidates.sort((a, b) => {
      const aFlash = /flash/i.test(a) ? 1 : 0;
      const bFlash = /flash/i.test(b) ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;
      return b.localeCompare(a, undefined, { numeric: true });
    });

    return candidates.slice(0, 3);
  } catch {
    return [];
  }
}

async function callGeminiRaw(apiKey, parts, expectJson = true) {
  const cleanKey = String(apiKey || '').replace(/[\s"'`]+/g, '');
  if (!cleanKey) {
    throw new Error('Cole sua chave gratuita do Google Gemini no Painel LM (ícone LM no topo).');
  }

  const bodyObj = {
    contents: [{ role: 'user', parts }],
    generationConfig: expectJson
      ? { temperature: 0.15, responseMimeType: 'application/json' }
      : { temperature: 0.1 }
  };
  const bodyStr = JSON.stringify(bodyObj);

  // Ordered primary models (2026+ Gemini 3.5 family recommended by Google AI Studio)
  const primaryModels = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3-flash',
    'gemini-2.5-flash-lite'
  ];

  const apiErrors = [];
  const netErrors = [];
  const triedModels = new Set();

  const tryAiStudioModel = async (modelName) => {
    triedModels.add(modelName);
    const label = `AI Studio (${modelName})`;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
        body: bodyStr
      });

      if (res.ok) {
        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!rawText) {
          throw new Error('A IA respondeu vazio. Tente uma imagem ou PDF mais nítido.');
        }
        return { rawText, endpointLabel: label };
      }

      const errData = await res.json().catch(() => null);
      const apiMsg = errData?.error?.message || `HTTP ${res.status}`;
      apiErrors.push(`${label} (${res.status}): ${apiMsg}`);
      return null;
    } catch (netErr) {
      netErrors.push(`${label}: ${netErr?.message || 'Erro de rede/CORS'}`);
      return null;
    }
  };

  for (const modelName of primaryModels) {
    const result = await tryAiStudioModel(modelName);
    if (result) return result;
  }

  // Future-proof auto-discovery fallback: query Google's live model list for this key
  const discoveredModels = await discoverFallbackGeminiModels(cleanKey, triedModels);
  for (const modelName of discoveredModels) {
    const result = await tryAiStudioModel(modelName);
    if (result) return result;
  }

  const finalMsg = apiErrors[0] || netErrors[0] || 'Não foi possível conectar ao Google Gemini.';
  throw new Error(finalMsg);
}

async function callGeminiJSON(apiKey, parts) {
  const { rawText } = await callGeminiRaw(apiKey, parts, true);
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned);
}

export async function testGeminiApiKey(apiKey) {
  const { endpointLabel } = await callGeminiRaw(
    apiKey,
    [{ text: 'Responda apenas: OK' }],
    false
  );
  return { ok: true, endpointLabel };
}

/**
 * Reads one or more CrossFit / LPO weekly WOD screenshots and transcribes each workout
 * mapped to its weekday key (SEG, TER, QUA, QUI, SEX, SAB, DOM).
 */
export async function transcribeWodPrintsWithGemini(apiKey, printEntries = []) {
  if (!printEntries || printEntries.length === 0) {
    throw new Error('Suba pelo menos um print no Quadro da Semana antes de ler com IA.');
  }

  const prompt = `Você é um assistente de treino de CrossFit e LPO em português do Brasil.
Analise a(s) imagem(ns) enviada(s) com a programação semanal de treinos (WODs de CrossFit e/ou LPO).
Transcreva fielmente cada treino encontrado, identificando o dia da semana correspondente.

Responda EXCLUSIVAMENTE um JSON válido neste formato exato:
{
  "workouts": [
    {
      "weekday": "SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM",
      "modality": "crossfit" | "lpo",
      "title": "Título curto do treino ou WOD (ex: Metcon For Time / Técnica Snatch)",
      "description": "Transcrição limpa e completa do treino com blocos, séries, reps e cargas"
    }
  ]
}

Regras:
- Use exatamente as siglas SEG, TER, QUA, QUI, SEX, SAB ou DOM.
- Se um print não mostrar claramente o dia da semana, deduza pela ordem ou use "QUA" para CrossFit e "TER" para LPO.
- Mantenha a transcrição fiel, bem organizada em linhas curtas com marcadores "•".`;

  const parts = [{ text: prompt }];
  printEntries.slice(0, 6).forEach((entry) => {
    if (entry.buffer) {
      parts.push({
        inlineData: {
          mimeType: entry.mimeType || 'image/jpeg',
          data: arrayBufferToBase64(entry.buffer)
        }
      });
    }
  });

  const parsed = await callGeminiJSON(apiKey, parts);
  if (!parsed || !Array.isArray(parsed.workouts)) {
    throw new Error('Não foi possível identificar os treinos nos prints.');
  }
  return parsed.workouts;
}

/**
 * Reads an uploaded Strong Base PDF and extracts mobility & core protocols
 * so they immediately populate the yellow "Mobilidade & Strong Base" block on Hoje
 * and get saved into the 6-month Strong Base archive.
 */
export async function parseStrongBasePdfWithGemini(apiKey, pdfEntry) {
  if (!pdfEntry || !pdfEntry.buffer) {
    throw new Error('PDF inválido para leitura.');
  }

  const prompt = `Você é um especialista em treinamento físico e mobilidade (protocolo Strong Base).
Leia TODAS as páginas e seções deste PDF da planilha Strong Base com muita atenção aos DIAS DA SEMANA (Segunda, Terça, Quarta, Quinta, Sexta — e Sábado/Domingo se existirem).

Responda EXCLUSIVAMENTE um JSON válido neste formato exato:
{
  "label": "Nome/período identificado na planilha (ex: Strong Base • Semana 1)",
  "summary": "Resumo curto de 1 frase do foco desta semana",
  "byDay": {
    "SEG": {
      "title": "Foco/título do bloco de Segunda (curto)",
      "items": [
        "Exercício 1 de Segunda com séries, repetições ou tempo exatos da planilha"
      ]
    },
    "TER": {
      "title": "Foco/título do bloco de Terça (curto)",
      "items": [
        "Exercício 1 de Terça com séries, repetições ou tempo exatos da planilha"
      ]
    },
    "QUA": { "title": "...", "items": ["..."] },
    "QUI": { "title": "...", "items": ["..."] },
    "SEX": { "title": "...", "items": ["..."] }
  },
  "upperMobility": [
    "Resumo de mobilidade superior (fallback caso não haja separação por dia)"
  ],
  "lowerMobility": [
    "Resumo de mobilidade inferior (fallback caso não haja separação por dia)"
  ],
  "generalNotes": "Observações importantes de execução ou frequência"
}

REGRAS OBRIGATÓRIAS:
- Use EXATAMENTE as chaves SEG, TER, QUA, QUI, SEX (e SAB/DOM apenas se a planilha tiver treino nesses dias).
- Se a planilha usar "Dia 1 / Dia 2 / Dia 3 / Dia 4 / Dia 5" ou datas de segunda a sexta, mapeie fielmente Dia 1 -> SEG, Dia 2 -> TER, Dia 3 -> QUA, Dia 4 -> QUI, Dia 5 -> SEX.
- NUNCA repita o conteúdo de Segunda-feira na Terça-feira ou nos outros dias: cada dia em "byDay" deve conter SOMENTE os exercícios daquele dia específico na planilha.
- Mantenha TODOS os exercícios de aquecimento, mobilidade, ativação e core de cada dia com suas séries, repetições e tempos (ex: "2x 10/lado", "3x 30s").
- Escreva em português do Brasil, de forma limpa e direta.`;

  const parts = [
    { text: prompt },
    {
      inlineData: {
        mimeType: pdfEntry.mimeType || 'application/pdf',
        data: arrayBufferToBase64(pdfEntry.buffer)
      }
    }
  ];

  const parsed = await callGeminiJSON(apiKey, parts);
  const hasByDay = parsed?.byDay && typeof parsed.byDay === 'object' && Object.keys(parsed.byDay).length > 0;
  const hasLegacy = Array.isArray(parsed?.upperMobility) || Array.isArray(parsed?.lowerMobility);
  if (!parsed || (!hasByDay && !hasLegacy)) {
    throw new Error('Não foi possível extrair os blocos de mobilidade deste PDF.');
  }
  return parsed;
}
