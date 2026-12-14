import { Copy, Download, KeyRound, Loader2, Play, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { uid } from "../cad/id";
import { parseStlMesh } from "../cad/stlMesh";
import { cn } from "../lib/cn";
import { downloadBytes, fileSlug } from "../lib/format";
import {
  GEMINI_FREE_MODELS,
  GROQ_FREE_MODELS,
  OLLAMA_SUGGESTED_MODELS,
  generateScultaFromPrompt,
  loadAiSettings,
  probeOllama,
  saveAiSettings,
  type AiSettings,
} from "../sculta/ai";
import {
  CHATGPT_SCULTA_SYSTEM_PROMPT,
  DEFAULT_SCULTA_SCRIPT,
  SCULTA_EXAMPLES,
} from "../sculta/chatgptPrompt";
import { scultaEval, scultaExport } from "../sculta/client";
import { useEditor } from "../store/editor";
import { Button } from "./ui/button";

const SCULTA_FEATURE_PREFIX = "Sculta · ";

export function ScultaPanel() {
  const project = useEditor((state) => state.project);
  const commit = useEditor((state) => state.commit);
  const flash = useEditor((state) => state.flash);
  const setSelection = useEditor((state) => state.setSelection);

  const [script, setScript] = useState(project.scultaScript ?? DEFAULT_SCULTA_SCRIPT);
  const [log, setLog] = useState(project.scultaLastLog ?? "");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings());
  const [ollamaStatus, setOllamaStatus] = useState("");

  const partSummary = useMemo(() => {
    const lines = log.split("\n").filter((line) => line.includes("WT=") || line.startsWith("OK") || /Assistente|Ollama|local|IA:/.test(line));
    return lines.slice(0, 8).join("\n");
  }, [log]);

  function persistSettings(next: AiSettings) {
    setSettings(next);
    saveAiSettings(next);
  }

  async function runScript(nextScript = script) {
    setBusy(true);
    try {
      const result = await scultaEval(nextScript);
      const mesh = parseStlMesh(result.stl, "sculta.stl");
      const featureId = uid();
      commit((current) => ({
        ...current,
        scultaScript: nextScript,
        scultaHistory: [...(current.scultaHistory ?? []), nextScript].slice(-40),
        scultaLastLog: result.text,
        updatedAt: new Date().toISOString(),
        features: [
          ...current.features.filter(
            (feature) => !(feature.type === "mesh-import" && feature.name.startsWith(SCULTA_FEATURE_PREFIX)),
          ),
          {
            type: "mesh-import",
            id: featureId,
            name: `${SCULTA_FEATURE_PREFIX}${mesh.name}`,
            positions: mesh.positions,
            indices: mesh.indices,
            translation: [0, 0, 0] as [number, number, number],
            rotation: [0, 0, 0] as [number, number, number],
            scale: 1,
          },
        ],
      }));
      setSelection({ kind: "feature", featureId });
      setLog(result.text);
      setScript(nextScript);
      flash("Sculta executou o script (WT=ok). Modelo no viewport.", "ok");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao executar Sculta.";
      setLog(message);
      flash(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function askAi(andRun: boolean) {
    setAiBusy(true);
    try {
      if (
        (settings.provider === "groq" && !settings.groqApiKey.trim()) ||
        (settings.provider === "gemini" && !settings.geminiApiKey.trim())
      ) {
        const which = settings.provider === "groq" ? "Groq" : "Gemini";
        flash(`Cole a chave ${which} em Assistente, ou use o assistente local.`, "info");
      }

      const result = await generateScultaFromPrompt(prompt, settings, script);
      const aiLog = [
        result.note,
        `IA: ${result.provider} · ${result.model}`,
        andRun ? "Executando no motor Sculta…" : "Revise e clique em Executar.",
      ]
        .filter(Boolean)
        .join("\n");
      setScript(result.script);
      setLog(aiLog);
      flash(result.note ?? `Script gerado (${result.provider}).`, result.note?.includes("Sem chave") ? "info" : "ok");
      if (andRun) {
        await runScript(result.script);
        setLog((prev) => [aiLog, prev].filter(Boolean).join("\n"));
        if (result.note) flash(result.note, result.note.includes("Sem chave") ? "info" : "ok");
      }
    } catch (error) {
      flash(error instanceof Error ? error.message : "Falha na IA.", "error");
    } finally {
      setAiBusy(false);
    }
  }

  async function exportFormat(format: "stl" | "3mf" | "glb" | "obj" | "step") {
    if (!script.trim()) {
      flash("Não há script para exportar.", "error");
      return;
    }
    setBusy(true);
    try {
      const bytes = await scultaExport(script, format);
      downloadBytes(new Uint8Array(bytes), `${fileSlug(project.name)}.${format}`, mimeFor(format));
      flash(`Exportado ${format.toUpperCase()} pelo motor Sculta.`, "ok");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Falha na exportação Sculta.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function copyPrompt() {
    await navigator.clipboard.writeText(CHATGPT_SCULTA_SYSTEM_PROMPT);
    setCopied(true);
    flash("Prompt ChatGPT copiado (opcional).", "ok");
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function checkOllama() {
    setOllamaStatus("Testando…");
    const result = await probeOllama(settings.ollamaUrl);
    if (result.ok) {
      setOllamaStatus(`OK · modelos: ${result.models.slice(0, 5).join(", ") || "(nenhum — rode ollama pull llama3.2)"}`);
      flash("Ollama encontrado no seu PC.", "ok");
    } else {
      setOllamaStatus(result.error ?? "Não encontrado");
      flash("Ollama não está rodando. Instale em ollama.com e rode: ollama pull llama3.2", "info");
    }
  }

  const locked = busy || aiBusy;

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="sculta-panel">
      <div className="shrink-0 border-b border-line px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-gold" />
          <h2 className="text-[13px] font-semibold text-ink">Modelagem Sculta</h2>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          <strong className="text-ink">Sem API:</strong> o assistente local já modela no site. Opcional: Ollama no seu PC
          (grátis) para frases mais complexas.
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="sm" variant="line" onClick={() => setShowSettings((v) => !v)} disabled={locked}>
            <KeyRound className="size-3.5" />
            Assistente
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void copyPrompt()} disabled={locked}>
            <Copy className="size-3.5" />
            {copied ? "Copiado" : "Prompt ChatGPT"}
          </Button>
          <Button size="sm" variant="gold" onClick={() => void runScript()} disabled={locked} data-testid="sculta-run">
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            Executar
          </Button>
        </div>
      </div>

      {showSettings ? (
        <div className="shrink-0 space-y-2 border-b border-line bg-elevated/50 px-3 py-2.5 text-[11px]">
          <label className="flex flex-col gap-1">
            <span className="text-muted">Como gerar o script</span>
            <select
              className="rounded-md border border-line bg-canvas px-2 py-1.5 text-ink"
              value={settings.provider}
              onChange={(event) => {
                const provider = event.target.value as AiSettings["provider"];
                persistSettings({
                  ...settings,
                  provider,
                  model:
                    provider === "local"
                      ? "assistente-local"
                      : provider === "ollama"
                        ? settings.ollamaModel
                        : provider === "gemini"
                          ? GEMINI_FREE_MODELS[0]
                          : GROQ_FREE_MODELS[0],
                });
              }}
            >
              <option value="local">Assistente local (recomendado · zero cadastro)</option>
              <option value="ollama">Ollama no seu PC (grátis · instale ollama.com)</option>
              <option value="groq">Groq (precisa chave grátis)</option>
              <option value="gemini">Gemini (precisa chave grátis)</option>
            </select>
          </label>

          {settings.provider === "local" ? (
            <p className="rounded-md border border-line bg-canvas px-2 py-1.5 text-muted">
              Entende português com medidas: caixa, placa, furos, esfera, tubo, flange, engrenagem. Sem internet.
            </p>
          ) : null}

          {settings.provider === "ollama" ? (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-muted">URL do Ollama</span>
                <input
                  className="rounded-md border border-line bg-canvas px-2 py-1.5 font-mono text-ink"
                  value={settings.ollamaUrl}
                  onChange={(event) => persistSettings({ ...settings, ollamaUrl: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-muted">Modelo</span>
                <input
                  list="ollama-models"
                  className="rounded-md border border-line bg-canvas px-2 py-1.5 font-mono text-ink"
                  value={settings.ollamaModel}
                  onChange={(event) =>
                    persistSettings({ ...settings, ollamaModel: event.target.value, model: event.target.value })
                  }
                />
                <datalist id="ollama-models">
                  {OLLAMA_SUGGESTED_MODELS.map((model) => (
                    <option key={model} value={model} />
                  ))}
                </datalist>
              </label>
              <Button size="sm" variant="line" type="button" onClick={() => void checkOllama()}>
                Testar Ollama
              </Button>
              {ollamaStatus ? <p className="text-muted">{ollamaStatus}</p> : null}
              <p className="text-muted">
                No seu computador: instale{" "}
                <a className="text-gold-dim underline" href="https://ollama.com" target="_blank" rel="noreferrer">
                  ollama.com
                </a>
                , depois <code className="rounded bg-canvas px-1">ollama pull llama3.2</code>
              </p>
            </>
          ) : null}

          {settings.provider === "groq" ? (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-muted">Chave Groq</span>
                <input
                  type="password"
                  className="rounded-md border border-line bg-canvas px-2 py-1.5 font-mono text-ink"
                  value={settings.groqApiKey}
                  placeholder="gsk_…"
                  onChange={(event) => persistSettings({ ...settings, groqApiKey: event.target.value })}
                />
              </label>
              <select
                className="rounded-md border border-line bg-canvas px-2 py-1.5 text-ink"
                value={settings.model}
                onChange={(event) => persistSettings({ ...settings, model: event.target.value })}
              >
                {GROQ_FREE_MODELS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </>
          ) : null}

          {settings.provider === "gemini" ? (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-muted">Chave Gemini</span>
                <input
                  type="password"
                  className="rounded-md border border-line bg-canvas px-2 py-1.5 font-mono text-ink"
                  value={settings.geminiApiKey}
                  onChange={(event) => persistSettings({ ...settings, geminiApiKey: event.target.value })}
                />
              </label>
              <select
                className="rounded-md border border-line bg-canvas px-2 py-1.5 text-ink"
                value={settings.model}
                onChange={(event) => persistSettings({ ...settings, model: event.target.value })}
              >
                {GEMINI_FREE_MODELS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="shrink-0 space-y-2 border-b border-line px-3 py-2.5">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-muted">Descreva a peça (português)</span>
          <textarea
            data-testid="sculta-ai-prompt"
            rows={3}
            value={prompt}
            disabled={locked}
            placeholder="Ex.: Caixa 100 mm de comprimento, 80 de largura e 40 de altura, paredes de 2 mm e quatro furos de 3 mm"
            onChange={(event) => setPrompt(event.target.value)}
            className="resize-none rounded-lg border border-line bg-canvas px-2.5 py-2 text-[12px] text-ink outline-none focus:border-gold/50"
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="gold"
            disabled={locked || !prompt.trim()}
            onClick={() => void askAi(true)}
            data-testid="sculta-ai-run"
          >
            {aiBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Wand2 className="size-3.5" />}
            Gerar e modelar
          </Button>
          <Button size="sm" variant="line" disabled={locked || !prompt.trim()} onClick={() => void askAi(false)}>
            Só gerar script
          </Button>
        </div>
      </div>

      <div className="shrink-0 border-b border-line px-3 py-2">
        <p className="mb-1.5 text-[10px] font-semibold tracking-wide text-muted uppercase">Exemplos</p>
        <div className="flex flex-wrap gap-1">
          {SCULTA_EXAMPLES.map((example) => (
            <button
              key={example.label}
              type="button"
              disabled={locked}
              onClick={() => {
                setScript(example.script);
                setPrompt(example.label);
                void runScript(example.script);
              }}
              className="rounded-md border border-line bg-elevated px-2 py-1 text-[11px] text-ink hover:border-gold/40 hover:text-gold-dim disabled:opacity-50"
            >
              {example.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 scrollbar-thin">
        <div className="shrink-0 rounded-lg border border-line bg-elevated/60 p-2">
          <p className="text-[10px] font-semibold tracking-wide text-muted uppercase">Status</p>
          <pre
            data-testid="sculta-status"
            className="mt-1 max-h-20 overflow-auto whitespace-pre-wrap font-mono text-[10px] text-ink scrollbar-thin"
          >
            {partSummary || log || "Pronto — use o assistente local sem cadastro."}
          </pre>
        </div>

        <label className="flex min-h-40 flex-1 flex-col gap-1">
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted">
            <Wand2 className="size-3.5" />
            Script Sculta-Pipe
          </span>
          <textarea
            data-testid="sculta-script"
            value={script}
            spellCheck={false}
            disabled={locked}
            onChange={(event) => setScript(event.target.value)}
            className={cn(
              "min-h-40 w-full flex-1 resize-y rounded-lg border border-line bg-canvas px-2.5 py-2",
              "font-mono text-[11px] leading-relaxed text-ink outline-none focus:border-gold/50",
            )}
          />
        </label>

        <div className="flex shrink-0 flex-wrap gap-1.5 pb-1">
          {(["stl", "3mf", "glb", "obj", "step"] as const).map((format) => (
            <Button key={format} size="sm" variant="line" disabled={locked} onClick={() => void exportFormat(format)}>
              <Download className="size-3.5" />.{format}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function mimeFor(format: string) {
  switch (format) {
    case "stl":
      return "model/stl";
    case "3mf":
      return "model/3mf";
    case "glb":
      return "model/gltf-binary";
    case "obj":
      return "text/plain";
    case "step":
      return "application/step";
    default:
      return "application/octet-stream";
  }
}
