import { useEffect, useState } from "react";
import { analyzeSTL, stampStlHeader, type StlReport } from "./cad/stl";
import type { ProjectFile } from "./cad/types";
import { getKernel } from "./cad/worker/client";
import { AccountDialog } from "./components/AccountDialog";
import { ContextMenu } from "./components/ContextMenu";
import { ExportDialog } from "./components/ExportDialog";
import { Inspector } from "./components/Inspector";
import { LibraryDialog } from "./components/LibraryDialog";
import { ModelsDialog } from "./components/ModelsDialog";
import { ReverseDialog } from "./components/ReverseDialog";
import { ReverseWorkbench } from "./components/ReverseWorkbench";
import { ObjectTree } from "./components/ObjectTree";
import { StatusBar } from "./components/StatusBar";
import { ToolRail } from "./components/ToolRail";
import { TopBar } from "./components/TopBar";
import { Button } from "./components/ui/button";
import { Modal } from "./components/ui/dialog";
import { downloadBytes, fileSlug } from "./lib/format";
import { cn } from "./lib/cn";
import { TOOL_META } from "./lib/toolsMeta";
import { useEditor } from "./store/editor";
import { Viewport } from "./viewport/Viewport";

const SHORTCUTS = Object.fromEntries(
  TOOL_META.filter((tool) => tool.shortcut).map((tool) => [tool.shortcut!.toLowerCase(), tool.id]),
) as Record<string, (typeof TOOL_META)[number]["id"]>;

export default function App() {
  const [report, setReport] = useState<StlReport | null>(null);
  const confirm = useEditor((state) => state.confirm);
  const clearConfirm = useEditor((state) => state.clearConfirm);
  const panelOpen = useEditor((state) => state.panelOpen);
  const toast = useEditor((state) => state.toast);
  const featureCount = useEditor((state) => state.project.features.length);
  const kernelBusy = useEditor((state) => state.kernel.busy || state.kernel.phase === "loading");
  const emptyProject = featureCount === 0;

  useEffect(() => {
    const kernel = getKernel();
    const unsubscribe = kernel.onStatus((status) => {
      const current = useEditor.getState().kernel;
      useEditor.getState().setKernel({ phase: status.phase, message: status.message, busy: current.busy });
    });
    let token = 0;
    const rebuild = (next: ProjectFile) => {
      const current = ++token;
      const kernelState = useEditor.getState().kernel;
      useEditor.getState().setKernel({ ...kernelState, busy: true });
      kernel
        .rebuild(next)
        .then((result) => {
          if (current !== token) return;
          useEditor.getState().setModel(result);
          const phase = useEditor.getState().kernel;
          useEditor.getState().setKernel({ ...phase, busy: false });
        })
        .catch((error: unknown) => {
          if (current !== token) return;
          const message = error instanceof Error ? error.message : "Falha ao regenerar o modelo.";
          if (message === "stale") return;
          useEditor.getState().setKernel({ phase: "error", busy: false, message });
        });
    };
    rebuild(useEditor.getState().project);
    const unsub = useEditor.subscribe((state, previous) => {
      if (state.project !== previous.project) rebuild(state.project);
    });
    return () => {
      unsubscribe();
      unsub();
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (event.metaKey || event.ctrlKey || event.altKey) {
        const state = useEditor.getState();
        const key = event.key.toLowerCase();
        if (key === "s") {
          event.preventDefault();
          void state.save();
        } else if (key === "z") {
          event.preventDefault();
          if (event.shiftKey) state.redo();
          else state.undo();
        } else if (key === "y") {
          event.preventDefault();
          state.redo();
        }
        return;
      }
      const state = useEditor.getState();
      if (event.key === "Escape") {
        if (state.holeDraft) state.cancelHoleDraft();
        state.setTool("select");
        return;
      }
      if (event.key === "Enter" && state.holeDraft) {
        event.preventDefault();
        state.commitHoleDraft();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        state.removeSelection();
        return;
      }
      const toolId = SHORTCUTS[event.key.toLowerCase()];
      if (toolId) {
        event.preventDefault();
        if (toolId === "fuse" || toolId === "cut") state.booleanOp(toolId);
        else state.setTool(toolId);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function exportStl() {
    const current = useEditor.getState();
    if ((current.model?.bodies.length ?? 0) === 0) {
      current.flash("Não há sólido para exportar.", "error");
      return;
    }
    try {
      const buffer = await getKernel().exportSTL(current.project);
      const bytes = stampStlHeader(new Uint8Array(buffer));
      const analysis = analyzeSTL(bytes);
      downloadBytes(bytes, `${fileSlug(current.project.name)}.stl`, "model/stl");
      setReport(analysis);
      current.flash(analysis.watertight ? "STL fechado exportado." : "STL exportado com arestas abertas.", analysis.watertight ? "ok" : "error");
    } catch (error) {
      current.flash(error instanceof Error ? error.message : "Falha ao exportar STL.", "error");
    }
  }

  async function exportStep() {
    const current = useEditor.getState();
    if ((current.model?.bodies.length ?? 0) === 0) {
      current.flash("Não há sólido para exportar.", "error");
      return;
    }
    try {
      const buffer = await getKernel().exportSTEP(current.project);
      const bytes = new Uint8Array(buffer);
      const head = new TextDecoder().decode(bytes.slice(0, 16));
      if (!head.startsWith("ISO-10303-21")) throw new Error("O kernel não gerou um STEP válido.");
      downloadBytes(bytes, `${fileSlug(current.project.name)}.step`, "model/step");
      current.flash("STEP exportado. A edição paramétrica continua no arquivo do projeto.", "ok");
    } catch (error) {
      current.flash(error instanceof Error ? error.message : "Falha ao exportar STEP.", "error");
    }
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#eceef2] text-ink">
      {kernelBusy ? (
        <div className="absolute inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
          <div className="progress-bar h-full w-1/3 bg-gold" />
        </div>
      ) : null}

      <TopBar onExportStl={() => void exportStl()} onExportStep={() => void exportStep()} />

      <div className="relative min-h-0 flex-1">
        <Viewport />

        <div className="pointer-events-none absolute inset-0 z-20 hidden md:block">
          <aside className="pointer-events-auto absolute bottom-12 left-3 top-3 flex w-[220px] flex-col overflow-hidden rounded-2xl glass-panel">
            {emptyProject ? <ReverseWorkbench /> : <ObjectTree variant="groups" />}
          </aside>

          <div className="pointer-events-auto absolute bottom-12 left-[240px] top-3 flex w-[196px] flex-col">
            <ToolRail />
          </div>

          <aside
            className={cn(
              "pointer-events-auto absolute bottom-12 right-3 top-3 flex w-[300px] flex-col overflow-hidden rounded-2xl glass-panel",
              panelOpen ? "flex" : "hidden",
            )}
          >
            <Inspector />
            {!emptyProject ? <ObjectTree variant="history" /> : null}
          </aside>
        </div>

        <div className="md:hidden">
          {emptyProject ? (
            <aside className="absolute inset-x-2 top-2 z-20 max-h-[42%] overflow-hidden rounded-2xl glass-panel">
              <ReverseWorkbench />
            </aside>
          ) : null}
          <div className="absolute inset-x-0 bottom-8 z-20 px-2">
            <ToolRail horizontal />
          </div>
          <aside
            className={cn(
              "absolute inset-y-2 right-2 z-30 flex w-[min(100%-1rem,300px)] flex-col overflow-hidden rounded-2xl glass-panel",
              panelOpen ? "flex" : "hidden",
            )}
          >
            <Inspector />
            {!emptyProject ? <ObjectTree variant="history" /> : null}
          </aside>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-20">
          <StatusBar />
        </div>
      </div>

      <ContextMenu />
      <LibraryDialog />
      <ModelsDialog />
      <ReverseDialog />
      <AccountDialog />
      <ExportDialog report={report} onClose={() => setReport(null)} />
      <Modal open={confirm !== null} onOpenChange={(open) => { if (!open) clearConfirm(); }} title="Alterações não salvas" testId="confirm-dialog">
        <p className="text-sm text-ink">{confirm?.title}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={clearConfirm}>Cancelar</Button>
          <Button
            variant="gold"
            data-testid="confirm-discard"
            onClick={() => {
              const run = confirm?.run;
              clearConfirm();
              run?.();
            }}
          >
            Continuar
          </Button>
        </div>
      </Modal>
      {toast ? (
        <div
          data-testid="toast"
          className={cn(
            "toast-enter fixed bottom-14 left-1/2 z-40 max-w-md -translate-x-1/2 rounded-2xl border px-3.5 py-2.5 text-sm shadow-xl backdrop-blur-md",
            toast.tone === "error"
              ? "border-danger/40 bg-white/95 text-danger"
              : toast.tone === "ok"
                ? "border-gold/30 bg-white/95 text-gold-dim"
                : "border-line bg-white/95 text-ink",
          )}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
