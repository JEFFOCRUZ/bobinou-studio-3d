import { bboxSize } from "../cad/planes";
import { formatFixed } from "../lib/format";
import { useEditor } from "../store/editor";

export function StatusBar() {
  const kernel = useEditor((state) => state.kernel);
  const model = useEditor((state) => state.model);
  const selection = useEditor((state) => state.selection);
  const size = model?.bbox ? bboxSize(model.bbox) : null;
  const kernelLabel = kernel.phase === "loading" ? "Carregando OpenCascade" : kernel.phase === "error" ? "Kernel indisponível" : kernel.busy ? "Calculando" : "Kernel pronto";

  return (
    <footer className="flex h-8 shrink-0 items-center gap-4 border-t border-line bg-panel px-3 text-[11px] text-muted">
      <span data-testid="status-kernel">{kernelLabel}</span>
      <span>mm</span>
      <span data-testid="status-bbox">{size ? `${formatFixed(size[0])} × ${formatFixed(size[1])} × ${formatFixed(size[2])} mm` : "Sem sólido"}</span>
      <span data-testid="status-volume">{model && model.bodies.length > 0 ? `${formatFixed(model.volume, 2)} mm³` : "—"}</span>
      <span className="ml-auto truncate">{selection ? selectionLabel(selection.kind) : "Nada selecionado"}</span>
    </footer>
  );
}

function selectionLabel(kind: string): string {
  if (kind === "face") return "Face";
  if (kind === "edge") return "Aresta";
  if (kind === "entity") return "Entidade do esboço";
  return "Recurso";
}
