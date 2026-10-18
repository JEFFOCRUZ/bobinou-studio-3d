import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { bboxSize } from "../cad/planes";
import { buildPrintReport } from "../cad/printScore";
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
  const [elapsed, setElapsed] = useState(0);
  const size = model?.bbox ? bboxSize(model.bbox) : null;
  const report = buildPrintReport(project, model?.volume ?? 0, model);
  const notes = report.notes;
  const toolMeta = TOOL_BY_ID[tool];
  const kernelOk = kernel.phase === "ready" && !kernel.busy;

  useEffect(() => {
    if (kernel.phase !== "loading") return;
    const tick = () => {
      const started = kernel.startedAt ?? Date.now();
      setElapsed(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [kernel.phase, kernel.startedAt]);

  const kernelLabel =
    kernel.phase === "loading"
      ? `Carregando OpenCascade… ${elapsed}s`
      : kernel.phase === "error"
        ? "Kernel indisponível"
        : kernel.busy
          ? "Recalculando"
          : "Pronto";

  return (
    <footer className="flex h-8 items-center gap-3 border-t border-line bg-panel px-3 font-mono text-[11px] text-muted">
      <span data-testid="status-kernel" className="inline-flex items-center gap-1.5">
        {kernel.busy || kernel.phase === "loading" ? (
          <LoaderCircle className="size-3 animate-spin text-gold" />
        ) : (
          <span className={kernelOk ? "size-1.5 rounded-full bg-[#34c759]" : "size-1.5 rounded-full bg-danger"} />
        )}
        <span className={kernel.phase === "error" ? "text-danger" : undefined}>{kernelLabel}</span>
      </span>
      <span className="h-3 w-px bg-line" aria-hidden />
      <span>mm</span>
      <span className="text-ink/70">{plane}</span>
      <span className="h-3 w-px bg-line" aria-hidden />
      <span data-testid="status-bbox">{size ? `${formatFixed(size[0])} × ${formatFixed(size[1])} × ${formatFixed(size[2])}` : "Sem sólido"}</span>
      <span data-testid="status-volume">{model && model.bodies.length > 0 ? `${formatFixed(model.volume, 2)} mm³` : "—"}</span>
      <button type="button" data-testid="print-check" className="hover:text-gold" onClick={() => setPrintOpen(true)}>
        Impressão {report.score}
      </button>
      {dirty ? <span className="text-gold">• alterado</span> : null}
      <span className="ml-auto min-w-0 truncate text-right">
        <span className="text-ink/80">{toolMeta?.label ?? tool}</span>
        {toolMeta?.shortcut ? <span className="ml-1.5 text-muted">[{toolMeta.shortcut}]</span> : null}
        <span className="mx-2 text-line">|</span>
        <span>{selection ? selectionLabel(selection.kind) : "Nada selecionado"}</span>
      </span>
      <Modal
        open={printOpen}
        onOpenChange={setPrintOpen}
        title={`Preparar para impressão · ${report.score}/100`}
        testId="print-report"
      >
        <p className="mb-2 text-sm text-muted" data-testid="print-verdict">
          {report.label}. 3MF multi-corpo usa slots AMS (extruder 1, 2…).
        </p>
        <ul className="flex flex-col gap-2 text-sm">
          {notes.map((note) => (
            <li key={note.message} className={note.level === "warn" ? "text-danger" : "text-ink"}>
              {note.message}
            </li>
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
