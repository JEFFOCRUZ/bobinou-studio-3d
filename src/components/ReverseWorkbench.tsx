import { FileUp, LoaderCircle, Sparkles } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { analyzeMeshForReverse, type ReverseAnalysis } from "../cad/reverseEngineer";
import { parseStlMesh } from "../cad/stlMesh";
import { cn } from "../lib/cn";
import { guardUnsaved, useEditor } from "../store/editor";
import { Button } from "./ui/button";

/**
 * Painel principal do modelador: STL/scan → sólido editável.
 * Visual Studio 2D (glass) · marca BOBINOU STUDIO 3D.
 */
export function ReverseWorkbench({ compact = false }: { compact?: boolean }) {
  const reverseFromStl = useEditor((state) => state.reverseFromStl);
  const reverseSelectedMesh = useEditor((state) => state.reverseSelectedMesh);
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const fileRef = useRef<HTMLInputElement>(null);
  const [analysis, setAnalysis] = useState<ReverseAnalysis | null>(null);
  const [pending, setPending] = useState<{ name: string; positions: number[]; indices: number[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const selectedMesh =
    selection &&
    project.features.find((feature) => feature.id === selection.featureId && feature.type === "mesh-import");

  function reset() {
    setAnalysis(null);
    setPending(null);
    setError("");
  }

  function onFile(file: File) {
    setBusy(true);
    setError("");
    void file
      .arrayBuffer()
      .then((buffer) => {
        const mesh = parseStlMesh(buffer, file.name);
        const next = analyzeMeshForReverse(mesh.positions, mesh.indices);
        setPending(mesh);
        setAnalysis(next);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Falha ao ler o STL.");
        reset();
      })
      .finally(() => setBusy(false));
  }

  function applyStl() {
    if (!pending) return;
    guardUnsaved(() => {
      reverseFromStl(pending);
      reset();
    });
  }

  function applyAndGenerate(file: File) {
    setBusy(true);
    setError("");
    void file
      .arrayBuffer()
      .then((buffer) => {
        const mesh = parseStlMesh(buffer, file.name);
        guardUnsaved(() => {
          reverseFromStl(mesh);
          reset();
        });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Falha ao ler o STL.");
      })
      .finally(() => setBusy(false));
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith(".stl")) {
      setError("Solte um arquivo .STL para gerar o modelo editável.");
      return;
    }
    applyAndGenerate(file);
  }

  if (compact) {
    return (
      <div className="flex flex-col gap-2 p-3">
        <p className="text-[11px] leading-relaxed text-muted">Importar outro scan</p>
        <Button type="button" size="sm" variant="gold" data-testid="workbench-pick-stl-compact" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <FileUp className="size-3.5" />}
          STL
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".stl,model/stl"
          className="hidden"
          data-testid="workbench-stl-file-compact"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) applyAndGenerate(file);
          }}
        />
      </div>
    );
  }

  return (
    <section className="flex h-full min-h-0 flex-col" data-testid="reverse-workbench">
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-3.5 text-gold" />
          <h2 className="text-[13px] font-semibold text-ink">Modelador</h2>
        </div>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          Importe um STL/scan e gere sólido paramétrico editável.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin">
        <div
          data-testid="workbench-dropzone"
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-3 py-6 text-center transition-colors",
            dragging ? "border-gold bg-gold/10" : "border-line bg-elevated/70",
          )}
        >
          <FileUp className={cn("size-6", dragging ? "text-gold" : "text-muted")} />
          <p className="text-xs font-medium text-ink">Solte o STL aqui</p>
          <p className="text-[11px] text-muted">ou escolha um arquivo do computador</p>
          <Button
            type="button"
            size="sm"
            variant="gold"
            className="mt-1"
            data-testid="workbench-pick-stl"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? (
              <>
                <LoaderCircle className="size-3.5 animate-spin" />
                Analisando…
              </>
            ) : (
              <>
                <FileUp className="size-3.5" />
                Escolher STL
              </>
            )}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".stl,model/stl"
            className="hidden"
            data-testid="workbench-stl-file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onFile(file);
            }}
          />
        </div>

        {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}

        {analysis && pending ? (
          <div className="mt-3 rounded-2xl border border-line bg-white/90 p-3" data-testid="workbench-analysis">
            <p className="text-sm font-semibold text-ink">{analysis.summary}</p>
            <p className="mt-1 text-[11px] text-muted">
              {labelStrategy(analysis.strategy)} · malha {analysis.meshVolume.toFixed(0)} mm³ · bbox{" "}
              {analysis.boxVolume.toFixed(0)} mm³
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="gold" data-testid="workbench-apply" onClick={applyStl}>
                Gerar editável
              </Button>
              <Button type="button" size="sm" variant="line" onClick={reset}>
                Limpar
              </Button>
            </div>
          </div>
        ) : null}

        {selectedMesh ? (
          <div className="mt-3 rounded-2xl border border-line bg-white/90 p-3">
            <p className="text-xs text-muted">Malha selecionada: {selectedMesh.name}</p>
            <Button
              type="button"
              size="sm"
              variant="line"
              className="mt-2"
              data-testid="workbench-from-mesh"
              onClick={() => reverseSelectedMesh(selectedMesh.id)}
            >
              Converter em editável
            </Button>
          </div>
        ) : null}

        <div className="mt-4 rounded-2xl border border-line/80 bg-white/60 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">Depois de gerar</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Edite medidas no painel, faça furo, extrusão, mover/girar e exporte STL/STEP — tudo no BOBINOU STUDIO 3D.
          </p>
        </div>
      </div>
    </section>
  );
}

function labelStrategy(strategy: ReverseAnalysis["strategy"]): string {
  if (strategy === "box") return "caixa";
  if (strategy === "cylinder") return "cilindro";
  if (strategy === "sphere") return "esfera";
  return "malha";
}
