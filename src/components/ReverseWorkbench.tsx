import { ChevronDown, FileUp, LoaderCircle, Printer, Shapes } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { decomposeMeshToPrimitives, type DecomposeReport } from "../cad/fit/meshDecompose";
import { analyzeMeshForReverse, type ReverseAnalysis } from "../cad/reverseEngineer";
import { parseStlMesh } from "../cad/stlMesh";
import { cn } from "../lib/cn";
import { guardUnsaved, useEditor } from "../store/editor";
import { PrintCustomizer } from "./PrintCustomizer";
import { Button } from "./ui/button";

/**
 * Painel Importar: impressão 3D (customizer + modelos) + STL/scan → sólido editável.
 * Layout alinhado ao shell FluidCAD do BOBINOU STUDIO CAD.
 */
export function ReverseWorkbench({ compact = false }: { compact?: boolean }) {
  const reverseFromStl = useEditor((state) => state.reverseFromStl);
  const reverseSelectedMesh = useEditor((state) => state.reverseSelectedMesh);
  const fitPrimitivesFromMesh = useEditor((state) => state.fitPrimitivesFromMesh);
  const applyCadQueryCode = useEditor((state) => state.applyCadQueryCode);
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const fileRef = useRef<HTMLInputElement>(null);
  const [analysis, setAnalysis] = useState<ReverseAnalysis | null>(null);
  const [fitReport, setFitReport] = useState<DecomposeReport | null>(null);
  const [pending, setPending] = useState<{ name: string; positions: number[]; indices: number[] } | null>(null);
  const [codeDraft, setCodeDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  const selectedMesh =
    selection &&
    project.features.find((feature) => feature.id === selection.featureId && feature.type === "mesh-import");

  function reset() {
    setAnalysis(null);
    setFitReport(null);
    setPending(null);
    setError("");
    setCodeDraft("");
  }

  function onFile(file: File) {
    setBusy(true);
    setError("");
    void file
      .arrayBuffer()
      .then((buffer) => {
        const mesh = parseStlMesh(buffer, file.name);
        const next = analyzeMeshForReverse(mesh.positions, mesh.indices, mesh.name);
        let fit: DecomposeReport | null = null;
        try {
          fit = decomposeMeshToPrimitives(mesh.positions, mesh.indices, mesh.name);
        } catch {
          fit = null;
        }
        setPending(mesh);
        setAnalysis(next);
        setFitReport(fit);
        setCodeDraft(fit?.code || next.code || "");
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

  function applyFit() {
    if (!pending) return;
    guardUnsaved(() => {
      fitPrimitivesFromMesh(pending);
      reset();
    });
  }

  function applyCode() {
    const code = codeDraft.trim();
    if (!code) return;
    guardUnsaved(() => {
      applyCadQueryCode(code, pending?.name || "CadQuery");
      reset();
      setShowPaste(false);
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
          fitPrimitivesFromMesh(mesh);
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
      <div className="border-b border-line/80 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Printer className="size-3.5 text-gold" />
          <h2 className="text-[13px] font-semibold text-ink">Módulos de impressão</h2>
        </div>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          Peças prontas para a mesa. Personalize o nome ou importe um STL.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin">
        <div className="pt-3">
          <PrintCustomizer />
        </div>

        <div className="mt-3 rounded-xl border border-line bg-elevated/50">
          <button
            type="button"
            data-testid="workbench-scan-toggle"
            className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
            onClick={() => setScanOpen((open) => !open)}
          >
            <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
              <FileUp className="size-3.5 text-muted" />
              Importar scan / STL
            </span>
            <ChevronDown className={cn("size-3.5 text-muted transition-transform", scanOpen && "rotate-180")} />
          </button>

          {scanOpen || analysis || selectedMesh ? (
            <div className="border-t border-line/80 px-2.5 pb-2.5 pt-2">
              <div
                data-testid="workbench-dropzone"
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={cn(
                  "flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-3 py-4 text-center transition-colors",
                  dragging ? "border-gold bg-gold/10" : "border-line bg-white/80",
                )}
              >
                <FileUp className={cn("size-5", dragging ? "text-gold" : "text-muted")} />
                <p className="text-xs font-medium text-ink">Solte o STL aqui</p>
                <p className="text-[11px] text-muted">fit de primitivos / CadQuery</p>
                <Button
                  type="button"
                  size="sm"
                  variant="line"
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
                  <p className="text-sm font-semibold text-ink">{fitReport?.summary || analysis.summary}</p>
                  <p className="mt-1 text-[11px] text-muted">
                    {labelStrategy(analysis.strategy)} · {analysis.cad?.pointCount ?? "—"} pts · malha{" "}
                    {analysis.meshVolume.toFixed(0)} mm³
                  </p>
                  {fitReport && fitReport.fits.length > 0 ? (
                    <ul className="mt-2 flex flex-col gap-1" data-testid="workbench-fit-list">
                      {fitReport.fits.map((fit, index) => (
                        <li key={`${fit.kind}-${index}`} className="rounded-lg bg-elevated/80 px-2 py-1 text-[11px] text-ink">
                          <span className={fit.role === "subtract" ? "text-danger" : "text-gold"}>
                            {fit.role === "subtract" ? "−" : "+"}
                          </span>{" "}
                          {fit.summary}
                          <span className="text-muted"> · RMS {(fit.rms * 1000).toFixed(1)} µm</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {codeDraft ? (
                    <label className="mt-2 block">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gold">Código CAD</span>
                      <textarea
                        data-testid="workbench-cad-code"
                        value={codeDraft}
                        onChange={(event) => setCodeDraft(event.target.value)}
                        rows={6}
                        spellCheck={false}
                        className="mt-1 w-full resize-y rounded-xl border border-line bg-elevated/80 p-2 font-mono text-[10px] leading-relaxed text-ink outline-none focus:border-gold"
                      />
                    </label>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="gold" data-testid="workbench-fit" onClick={applyFit}>
                      <Shapes className="size-3.5" />
                      Fit primitivos
                    </Button>
                    <Button type="button" size="sm" variant="line" data-testid="workbench-apply" onClick={applyStl}>
                      Gerar simples
                    </Button>
                    {codeDraft.trim() ? (
                      <Button type="button" size="sm" variant="line" data-testid="workbench-apply-code" onClick={applyCode}>
                        Importar tudo
                      </Button>
                    ) : null}
                    <Button type="button" size="sm" variant="line" onClick={reset}>
                      Limpar
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="mt-3">
                <button
                  type="button"
                  className="text-[11px] font-medium text-gold hover:text-gold-dim"
                  data-testid="workbench-toggle-paste"
                  onClick={() => setShowPaste((value) => !value)}
                >
                  {showPaste ? "Ocultar colar código" : "Colar código CadQuery"}
                </button>
                {showPaste ? (
                  <div className="mt-2 rounded-2xl border border-line bg-white/90 p-3">
                    <textarea
                      data-testid="workbench-paste-code"
                      value={codeDraft}
                      onChange={(event) => setCodeDraft(event.target.value)}
                      rows={5}
                      placeholder={'import cadquery as cq\nr = cq.Workplane("XY").box(60, 40, 5)'}
                      spellCheck={false}
                      className="w-full resize-y rounded-xl border border-line bg-elevated/80 p-2 font-mono text-[10px] leading-relaxed text-ink outline-none focus:border-gold"
                    />
                    <Button type="button" size="sm" variant="gold" className="mt-2" data-testid="workbench-paste-apply" onClick={applyCode}>
                      Importar tudo do código
                    </Button>
                  </div>
                ) : null}
              </div>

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
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function labelStrategy(strategy: ReverseAnalysis["strategy"]): string {
  if (strategy === "box") return "caixa";
  if (strategy === "cylinder") return "cilindro";
  if (strategy === "sphere") return "esfera";
  if (strategy === "plate-holes") return "placa + furos";
  return "malha";
}
