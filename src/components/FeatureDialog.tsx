/**
 * FluidCAD-style feature dialog: docks under the viewport (near the gizmo)
 * when a create/edit tool is active — not buried in the side dock.
 */
import { X } from "lucide-react";
import { TOOL_BY_ID } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";
import { CreatePanel } from "./CreatePanel";
import { Button } from "./ui/button";

export function FeatureDialog() {
  const tool = useEditor((state) => state.tool);
  const setTool = useEditor((state) => state.setTool);
  const creating = tool !== "select" && tool !== "fuse" && tool !== "cut";
  if (!creating) return null;

  const meta = TOOL_BY_ID[tool];

  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 z-30 w-[min(100%-1.5rem,22rem)] -translate-x-1/2 max-md:bottom-16"
      data-testid="feature-dialog"
    >
      <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-float">
        <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{meta?.label ?? tool}</p>
            <p className="truncate text-[10px] text-muted">
              {meta?.shortcut ? `Atalho ${meta.shortcut} · Esc cancela` : "Esc cancela"}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Fechar comando"
            title="Esc"
            onClick={() => setTool("select")}
          >
            <X className="size-4" />
          </Button>
        </div>
        <div className="max-h-[min(42vh,320px)] overflow-y-auto p-3 scrollbar-thin">
          <CreatePanel key={tool} tool={tool} />
        </div>
      </div>
    </div>
  );
}
