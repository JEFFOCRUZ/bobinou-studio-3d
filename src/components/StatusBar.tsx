import { useState } from "react";
import { bboxSize } from "../cad/planes";
import { inspectPrint } from "../cad/print";
import { formatFixed } from "../lib/format";
import { useEditor } from "../store/editor";
import { Modal } from "./ui/dialog";

export function StatusBar() {
  const kernel = useEditor((state) => state.kernel);
  const model = useEditor((state) => state.model);
  const project = useEditor((state) => state.project);
  const selection = useEditor((state) => state.selection);
  const [printOpen, setPrintOpen] = useState(false);
  const size = model?.bbox ? bboxSize(model.bbox) : null;
  const notes = inspectPrint(project, model?.volume ?? 0);
  const kernelLabel = kernel.phase === "loading" ? "Carregando OpenCascade" : kernel.phase === "error" ? "Kernel indisponível" : kernel.busy ? "Calculando" : "Kernel pronto";

  return (
    <footer className="flex h-8 shrink-0 items-center gap-4 border-t border-line bg-panel px-3 text-[11px] text-muted">
      <span data-testid="status-kernel">{kernelLabel}</span>
      <span>mm</span>
      <span data-testid="status-bbox">{size ? `${formatFixed(size[0])} × ${formatFixed(size[1])} × ${formatFixed(size[2])} mm` : "Sem sólido"}</span>
      <span data-testid="status-volume">{model && model.bodies.length > 0 ? `${formatFixed(model.volume, 2)} mm³` : "—"}</span>
      <button type="button" data-testid="print-check" className="hover:text-gold" onClick={() => setPrintOpen(true)}>Impressão</button>
      <span className="ml-auto truncate">{selection ? selectionLabel(selection.kind) : "Nada selecionado"}</span>
      <Modal open={printOpen} onOpenChange={setPrintOpen} title="Preparar para impressão" testId="print-report">
        <ul className="flex flex-col gap-2 text-sm">
          {notes.map((note) => (
            <li key={note.message} className={note.level === "warn" ? "text-danger" : "text-paper"}>{note.message}</li>
          ))}
        </ul>
      </Modal>
    </footer>
  );
}

function selectionLabel(kind: string): string {
  if (kind === "face") return "Face";
  if (kind === "edge") return "Aresta";
  if (kind === "entity") return "Entidade do esboço";
  return "Recurso";
}
