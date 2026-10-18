import { useRef, useState } from "react";
import { analyzeMeshForReverse, type ReverseAnalysis } from "../cad/reverseEngineer";
import { parseStlMesh } from "../cad/stlMesh";
import { guardUnsaved, useEditor } from "../store/editor";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";

export function ReverseDialog() {
  const open = useEditor((state) => state.reverseOpen);
  const setOpen = useEditor((state) => state.setReverseOpen);
  const reverseFromStl = useEditor((state) => state.reverseFromStl);
  const reverseSelectedMesh = useEditor((state) => state.reverseSelectedMesh);
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const fileRef = useRef<HTMLInputElement>(null);
  const [analysis, setAnalysis] = useState<ReverseAnalysis | null>(null);
  const [pending, setPending] = useState<{ name: string; positions: number[]; indices: number[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
      setOpen(false);
      reset();
    });
  }

  function applyMesh() {
    if (!selectedMesh || selectedMesh.type !== "mesh-import") return;
    reverseSelectedMesh(selectedMesh.id);
    setOpen(false);
    reset();
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
      title="Importar STL"
      description="BOBINOU STUDIO CAD analisa a malha e gera caixa, cilindro ou esfera paramétrica para você editar."
      testId="reverse-dialog"
      wide
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs leading-relaxed text-muted">
          Fluxo principal do modelador: scan/STL → sólido editável no navegador. Formas livres ficam como malha;
          sólidos claros viram recursos B-Rep.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="gold" data-testid="reverse-pick-stl" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? "Analisando…" : "Escolher STL"}
          </Button>
          {selectedMesh ? (
            <Button type="button" variant="line" data-testid="reverse-from-mesh" onClick={applyMesh}>
              Converter malha selecionada
            </Button>
          ) : null}
          <input
            ref={fileRef}
            data-testid="reverse-stl-file"
            type="file"
            accept=".stl,model/stl"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onFile(file);
            }}
          />
        </div>

        {error ? <p className="text-xs text-danger">{error}</p> : null}

        {analysis ? (
          <div className="rounded-2xl border border-line bg-elevated/80 p-3" data-testid="reverse-analysis">
            <p className="text-sm font-semibold text-ink">{analysis.summary}</p>
            <p className="mt-1 text-xs text-muted">
              Estratégia: <span className="text-ink">{labelStrategy(analysis.strategy)}</span> · volume malha{" "}
              {analysis.meshVolume.toFixed(0)} mm³ · bbox {analysis.boxVolume.toFixed(0)} mm³
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="gold" data-testid="reverse-apply" onClick={applyStl}>
                Gerar modelo editável
              </Button>
              <Button type="button" variant="line" onClick={reset}>
                Limpar
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted">Importe um STL de scan ou selecione uma malha OBJ/3MF já no projeto.</p>
        )}
      </div>
    </Modal>
  );
}

function labelStrategy(strategy: ReverseAnalysis["strategy"]): string {
  if (strategy === "box") return "caixa";
  if (strategy === "cylinder") return "cilindro";
  if (strategy === "sphere") return "esfera";
  if (strategy === "plate-holes") return "placa + furos";
  return "malha";
}
