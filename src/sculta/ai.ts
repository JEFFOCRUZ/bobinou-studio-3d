import { CHATGPT_SCULTA_SYSTEM_PROMPT } from "./chatgptPrompt";
import { runLocalCadAi } from "./localCadAi";

export type AiProvider = "local" | "ollama" | "groq" | "gemini";

export type AiSettings = {
  provider: AiProvider;
  groqApiKey: string;
  geminiApiKey: string;
  ollamaUrl: string;
  ollamaModel: string;
  model: string;
};

const STORAGE_KEY = "bobinou-sculta-ai-settings-v2";

export const GROQ_FREE_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "mixtral-8x7b-32768",
] as const;

export const GEMINI_FREE_MODELS = ["gemini-2.0-flash", "gemini-2.0-flash-lite"] as const;

export const OLLAMA_SUGGESTED_MODELS = ["llama3.2", "qwen2.5-coder:7b", "mistral", "phi3"] as const;

export function loadAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiSettings>;
      const provider =
        parsed.provider === "ollama" ||
        parsed.provider === "groq" ||
        parsed.provider === "gemini" ||
        parsed.provider === "local"
          ? parsed.provider
          : "local";
      return {
        provider,
        groqApiKey: typeof parsed.groqApiKey === "string" ? parsed.groqApiKey : "",
        geminiApiKey: typeof parsed.geminiApiKey === "string" ? parsed.geminiApiKey : "",
        ollamaUrl: typeof parsed.ollamaUrl === "string" && parsed.ollamaUrl ? parsed.ollamaUrl : "http://127.0.0.1:11434",
        ollamaModel: typeof parsed.ollamaModel === "string" && parsed.ollamaModel ? parsed.ollamaModel : "llama3.2",
        model: typeof parsed.model === "string" && parsed.model ? parsed.model : "assistente-local",
      };
    }
  } catch {
    /* ignore */
  }
  return {
    provider: "local",
    groqApiKey: "",
    geminiApiKey: "",
    ollamaUrl: "http://127.0.0.1:11434",
    ollamaModel: "llama3.2",
    model: "assistente-local",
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

/** @deprecated use runLocalCadAi — mantido para testes */
export function generateOfflineScript(prompt: string, currentScript?: string): GenerateResult {
  const result = runLocalCadAi(prompt, currentScript);
  return {
    script: result.script,
    provider: "local",
    model: result.model,
    note: result.note,
  };
}

export async function probeOllama(baseUrl: string): Promise<{ ok: boolean; models: string[]; error?: string }> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/tags`, { method: "GET" });
    if (!response.ok) return { ok: false, models: [], error: `HTTP ${response.status}` };
    const data = (await response.json()) as { models?: { name?: string }[] };
    const models = (data.models ?? []).map((m) => m.name ?? "").filter(Boolean);
    return { ok: true, models };
  } catch (error) {
    return {
      ok: false,
      models: [],
      error: error instanceof Error ? error.message : "Ollama não respondeu (instale e rode ollama serve)",
    };
  }
}

async function callOllama(prompt: string, settings: AiSettings, currentScript?: string): Promise<GenerateResult> {
  const base = settings.ollamaUrl.replace(/\/$/, "");
  const model = settings.ollamaModel || "llama3.2";
  const userContent = currentScript?.trim()
    ? `Script atual:\n\`\`\`\n${currentScript}\n\`\`\`\n\nPedido: ${prompt}`
    : prompt;

  const response = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: "system", content: CHATGPT_SCULTA_SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Ollama: ${response.status} ${err.slice(0, 200)}`);
  }
  const data = (await response.json()) as { message?: { content?: string } };
  return {
    script: extractScript(data.message?.content ?? ""),
    provider: "ollama",
    model,
    note: "Gerado pelo Ollama no seu PC (grátis, sem chave).",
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
      headers: {
        "Content-Type": "application/json",
        "X-Bobinou-Client": "studio",
      },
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
    if (error instanceof TypeError) return null;
    throw error;
  }
}

/**
 * Gera Sculta-Pipe a partir de português.
 * Padrão: assistente local (zero API). Ollama opcional no PC. Groq/Gemini se tiver chave.
 */
export async function generateScultaFromPrompt(
  prompt: string,
  settings: AiSettings,
  currentScript?: string,
): Promise<GenerateResult> {
  const trimmed = prompt.trim();
  if (!trimmed) throw new Error("Digite o que deseja modelar.");

  if (settings.provider === "local") {
    return generateOfflineScript(trimmed, currentScript);
  }

  if (settings.provider === "ollama") {
    try {
      return await callOllama(trimmed, settings, currentScript);
    } catch (error) {
      const offline = generateOfflineScript(trimmed, currentScript);
      return {
        ...offline,
        note: `${error instanceof Error ? error.message : "Ollama falhou"}. Usei o assistente local.`,
      };
    }
  }

  const server = await callServer(trimmed, currentScript);
  if (server) return server;

  try {
    if (settings.provider === "gemini") return await callGemini(trimmed, settings, currentScript);
    if (settings.provider === "groq") return await callGroq(trimmed, settings, currentScript);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "NO_GROQ_KEY" || message === "NO_GEMINI_KEY" || /401|403|API/.test(message)) {
      const offline = generateOfflineScript(trimmed, currentScript);
      return {
        ...offline,
        note: "Sem chave válida. Usei o assistente local (sempre grátis no site).",
      };
    }
    throw error;
  }

  return generateOfflineScript(trimmed, currentScript);
}
