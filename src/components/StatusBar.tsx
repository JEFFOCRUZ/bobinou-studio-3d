import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { bboxSize } from "../cad/planes";
import { inspectPrint } from "../cad/print";
import { formatFixed } from "../lib/format";
import { TOOL_BY_ID } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";
import { Modal } from "./ui/dialog";

export function StatusBar() {
  const kernel = useEditor((state) => state.kernel);
  const model = useEditor((state) => state.model);
  const project = useEditor((state) => state.project);
  const selection = useEditor((state) => state.selection);
  const tool = useEditor((state) => state.tool);
  const plane = useEditor((state) => state.plane);
  const dirty = useEditor((state) => state.dirty);
  const [printOpen, setPrintOpen] = useState(false);
  const size = model?.bbox ? bboxSize(model.bbox) : null;
  const notes = inspectPrint(project, model?.volume ?? 0);
  const toolMeta = TOOL_BY_ID[tool];
  const kernelOk = kernel.phase === "ready" && !kernel.busy;
  const kernelLabel =
    kernel.phase === "loading"
      ? "Carregando OpenCascade"
      : kernel.phase === "error"
        ? "Kernel indisponível"
        : kernel.busy
          ? "Recalculando sólido"
          : "Kernel pronto";

  return (
    <footer className="flex h-9 shrink-0 items-center gap-3 border-t border-line bg-panel px-3 font-mono text-[11px] text-muted">
      <span data-testid="status-kernel" className="inline-flex items-center gap-1.5">
        {kernel.busy || kernel.phase === "loading" ? (
          <LoaderCircle className="size-3 animate-spin text-gold" />
        ) : (
          <span className={kernelOk ? "size-1.5 rounded-full bg-[#6bbf7a]" : "size-1.5 rounded-full bg-danger"} />
        )}
        <span className={kernel.phase === "error" ? "text-danger" : undefined}>{kernelLabel}</span>
      </span>
      <Separator />
      <span title="Unidade do modelo">mm</span>
      <span title="Plano de esboço ativo" className="text-paper/80">
        {plane}
      </span>
      <Separator />
      <span data-testid="status-bbox" title="Caixa delimitadora">
        {size ? `${formatFixed(size[0])} × ${formatFixed(size[1])} × ${formatFixed(size[2])}` : "Sem sólido"}
      </span>
      <span data-testid="status-volume" title="Volume B-Rep">
        {model && model.bodies.length > 0 ? `${formatFixed(model.volume, 2)} mm³` : "—"}
      </span>
      <button type="button" data-testid="print-check" className="hover:text-gold" onClick={() => setPrintOpen(true)}>
        Impressão
      </button>
      {dirty ? <span className="text-gold">• alterado</span> : null}
      <span className="ml-auto min-w-0 truncate text-right">
        <span className="text-paper/85">{toolMeta?.label ?? tool}</span>
        {toolMeta?.shortcut ? <span className="ml-1.5 text-muted">[{toolMeta.shortcut}]</span> : null}
        <span className="mx-2 text-line">|</span>
        <span>{selection ? selectionLabel(selection.kind) : "Nada selecionado"}</span>
      </span>
      <Modal open={printOpen} onOpenChange={setPrintOpen} title="Preparar para impressão" testId="print-report">
        <ul className="flex flex-col gap-2 text-sm">
          {notes.map((note) => (
            <li key={note.message} className={note.level === "warn" ? "text-danger" : "text-paper"}>
              {note.message}
            </li>
          ))}
        </ul>
      </Modal>
    </footer>
  );
}

function Separator() {
  return <span className="h-3 w-px bg-line" aria-hidden />;
}

function selectionLabel(kind: string): string {
  if (kind === "face") return "Face";
  if (kind === "edge") return "Aresta";
  if (kind === "entity") return "Entidade do esboço";
  return "Recurso";
}
