import { CHATGPT_SCULTA_SYSTEM_PROMPT } from "./chatgptPrompt";

export type AiProvider = "groq" | "gemini" | "offline";

export type AiSettings = {
  provider: AiProvider;
  groqApiKey: string;
  geminiApiKey: string;
  model: string;
};

const STORAGE_KEY = "bobinou-sculta-ai-settings";

export const GROQ_FREE_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "mixtral-8x7b-32768",
] as const;

export const GEMINI_FREE_MODELS = ["gemini-2.0-flash", "gemini-2.0-flash-lite"] as const;

export function loadAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiSettings>;
      return {
        provider: parsed.provider === "gemini" || parsed.provider === "offline" ? parsed.provider : "groq",
        groqApiKey: typeof parsed.groqApiKey === "string" ? parsed.groqApiKey : "",
        geminiApiKey: typeof parsed.geminiApiKey === "string" ? parsed.geminiApiKey : "",
        model:
          typeof parsed.model === "string" && parsed.model
            ? parsed.model
            : "llama-3.3-70b-versatile",
      };
    }
  } catch {
    /* ignore */
  }
  return {
    provider: "groq",
    groqApiKey: "",
    geminiApiKey: "",
    model: "llama-3.3-70b-versatile",
  };
}

export function saveAiSettings(settings: AiSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export type GenerateResult = {
  script: string;
  provider: AiProvider | "server";
  model: string;
  note?: string;
};

function extractScript(text: string): string {
  const fenced = text.match(/```(?:sculta|pipe|text)?\s*([\s\S]*?)```/i);
  let script = (fenced?.[1] ?? text).trim();
  script = script.replace(/^sculta-pipe\n/i, "").trim();
  if (!/units\s*\(/i.test(script)) script = `units("mm")\n${script}`;
  return script;
}

/** Fallback local gratuito: interpreta pedidos comuns em PT sem chave de API. */
export function generateOfflineScript(prompt: string, currentScript?: string): GenerateResult {
  const p = prompt.toLowerCase();
  let script = "";

  if (/esfera|bola/.test(p)) {
    const d = Number(p.match(/(\d+(?:[.,]\d+)?)\s*mm/)?.[1]?.replace(",", ".")) || 30;
    script = `units("mm")\nbola = sphere(${(d / 2).toFixed(2)}, segs=48)\n  | mat("pla", color=(0.9, 0.55, 0.2))\n`;
  } else if (/caixa|box|hollow|oca|tampa/.test(p)) {
    script = `units("mm")
caixa = box(100, 80, 40)
  | shell(2, open_top=true)
  | cut(cyl(1.5, 50), at=[(-40,-30,20), (-40,30,20), (40,-30,20), (40,30,20)])
  | mat("pla", color=(0.2, 0.55, 0.75))
`;
  } else if (/placa|furos|furo/.test(p)) {
    script = `units("mm")
placa = box(80, 40, 5)
  | cut(cyl(3, 12), at=[(-30,-12,0), (-30,12,0), (30,-12,0), (30,12,0)])
  | bevel(vertical, 1)
  | mat("petg", color=(0.35, 0.7, 0.45))
`;
  } else if (/cilindro|tubo/.test(p)) {
    script = `units("mm")
tubo = pipe(20, 16, 40)
  | mat("pla", color=(0.3, 0.45, 0.7))
`;
  } else if (/aumente|altura|60/.test(p) && currentScript) {
    script = currentScript.replace(/box\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\)/, (_m, a, b) => `box(${a}, ${b}, 60)`);
    if (script === currentScript) {
      script = `units("mm")\npeca = box(60, 40, 60)\n  | mat("pla", color=(0.25, 0.55, 0.78))\n`;
    }
  } else {
    script = `units("mm")
peca = box(40, 30, 15)
  | bevel(vertical, 1.5)
  | mat("pla", color=(0.25, 0.55, 0.78))
`;
  }

  return {
    script: script.trim() + "\n",
    provider: "offline",
    model: "regras-locais",
    note: "Modo offline (sem chave). Para IA de verdade, use Groq grátis em console.groq.com",
  };
}

async function callGroq(prompt: string, settings: AiSettings, currentScript?: string): Promise<GenerateResult> {
  const key = settings.groqApiKey.trim();
  if (!key) throw new Error("NO_GROQ_KEY");
  const model = settings.model || "llama-3.3-70b-versatile";
  const userContent = currentScript?.trim()
    ? `Script atual:\n\`\`\`\n${currentScript}\n\`\`\`\n\nPedido: ${prompt}`
    : prompt;

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: CHATGPT_SCULTA_SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq: ${response.status} ${err.slice(0, 240)}`);
  }
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content ?? "";
  return { script: extractScript(text), provider: "groq", model };
}

async function callGemini(prompt: string, settings: AiSettings, currentScript?: string): Promise<GenerateResult> {
  const key = settings.geminiApiKey.trim();
  if (!key) throw new Error("NO_GEMINI_KEY");
  const model = settings.model.startsWith("gemini") ? settings.model : "gemini-2.0-flash";
  const userContent = currentScript?.trim()
    ? `Script atual:\n\`\`\`\n${currentScript}\n\`\`\`\n\nPedido: ${prompt}`
    : prompt;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `${CHATGPT_SCULTA_SYSTEM_PROMPT}\n\n${userContent}` }] }],
      generationConfig: { temperature: 0.2 },
    }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini: ${response.status} ${err.slice(0, 240)}`);
  }
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "";
  return { script: extractScript(text), provider: "gemini", model };
}

async function callServer(prompt: string, currentScript?: string): Promise<GenerateResult | null> {
  try {
    const response = await fetch("/api/sculta-ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, currentScript }),
    });
    if (response.status === 404 || response.status === 501) return null;
    if (!response.ok) {
      const err = await response.text();
      throw new Error(err.slice(0, 240) || `API ${response.status}`);
    }
    const data = (await response.json()) as { script?: string; model?: string; provider?: string };
    if (!data.script) return null;
    return {
      script: extractScript(data.script),
      provider: "server",
      model: data.model ?? "server",
      note: data.provider ? `Servidor (${data.provider})` : undefined,
    };
  } catch (error) {
    if (error instanceof TypeError) return null; // network / no API in static host
    throw error;
  }
}

/**
 * Gera Sculta-Pipe a partir de português.
 * Ordem: API do servidor (GROQ_API_KEY) → Groq/Gemini com chave local → offline.
 */
export async function generateScultaFromPrompt(
  prompt: string,
  settings: AiSettings,
  currentScript?: string,
): Promise<GenerateResult> {
  const trimmed = prompt.trim();
  if (!trimmed) throw new Error("Digite o que deseja modelar.");

  if (settings.provider === "offline") {
    return generateOfflineScript(trimmed, currentScript);
  }

  const server = await callServer(trimmed, currentScript);
  if (server) return server;

  try {
    if (settings.provider === "gemini") {
      return await callGemini(trimmed, settings, currentScript);
    }
    return await callGroq(trimmed, settings, currentScript);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "NO_GROQ_KEY" || message === "NO_GEMINI_KEY") {
      const offline = generateOfflineScript(trimmed, currentScript);
      return {
        ...offline,
        note: "Sem chave de IA. Usei o modo offline. Em Configurações, cole uma chave grátis do Groq (console.groq.com).",
      };
    }
    throw error;
  }
}
