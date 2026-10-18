import { useEffect, useState } from "react";
import { analyzeSTL, stampStlHeader, type StlReport } from "./cad/stl";
import type { ProjectFile } from "./cad/types";
import { getKernel } from "./cad/worker/client";
import { AccountDialog } from "./components/AccountDialog";
import { ContextMenu } from "./components/ContextMenu";
import { ExportDialog } from "./components/ExportDialog";
import { LibraryDialog } from "./components/LibraryDialog";
import { ModelsDialog } from "./components/ModelsDialog";
import { ReverseDialog } from "./components/ReverseDialog";
import { SideDock } from "./components/SideDock";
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
  const kernelBusy = useEditor((state) => state.kernel.busy || state.kernel.phase === "loading");

  useEffect(() => {
    const kernel = getKernel();
    const unsubscribe = kernel.onStatus((status) => {
      const current = useEditor.getState().kernel;
      useEditor.getState().setKernel({
        phase: status.phase,
        message: status.message,
        busy: current.busy,
        startedAt: status.startedAt ?? current.startedAt,
      });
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

  async function export3mf() {
    const current = useEditor.getState();
    if ((current.model?.bodies.length ?? 0) === 0) {
      current.flash("Não há sólido para exportar.", "error");
      return;
    }
    try {
      const buffer = await getKernel().export3MF(current.project);
      downloadBytes(new Uint8Array(buffer), `${fileSlug(current.project.name)}.3mf`, "model/3mf");
      current.flash("3MF exportado para o fatiador.", "ok");
    } catch (error) {
      current.flash(error instanceof Error ? error.message : "Falha ao exportar 3MF.", "error");
    }
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      {kernelBusy ? (
        <div className="absolute inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
          <div className="progress-bar h-full w-1/3 bg-gold" />
        </div>
      ) : null}

      <TopBar
        onExportStl={() => void exportStl()}
        onExportStep={() => void exportStep()}
        onExport3mf={() => void export3mf()}
      />

      {/* FluidCAD shell: labelled tool rail | modeling table | history/properties dock */}
      <div className="relative flex min-h-0 flex-1">
        <div className="hidden md:flex">
          <ToolRail />
        </div>

        <div className="relative min-w-0 flex-1 bg-[#e8eaed]" data-testid="modeling-table">
          <Viewport />
          <div className="absolute inset-x-0 bottom-0 z-20 px-2 pb-2 md:hidden">
            <ToolRail horizontal />
          </div>
        </div>

        <div
          className={cn(
            "z-20 flex shrink-0 flex-col bg-panel",
            panelOpen ? "flex" : "hidden",
            "absolute inset-y-0 right-0 w-[min(100%,340px)] shadow-xl md:static md:w-[312px] md:shadow-none",
          )}
        >
          <SideDock />
        </div>
      </div>

      <StatusBar />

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
            "toast-enter fixed bottom-12 left-1/2 z-40 max-w-md -translate-x-1/2 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg",
            toast.tone === "error"
              ? "border-danger/40 bg-white text-danger"
              : toast.tone === "ok"
                ? "border-gold/30 bg-white text-gold-dim"
                : "border-line bg-white text-ink",
          )}
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
