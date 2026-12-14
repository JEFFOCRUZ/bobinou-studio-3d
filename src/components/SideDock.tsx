import { Box, History, Printer, Sparkles } from "lucide-react";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";
import { Inspector } from "./Inspector";
import { ObjectTree } from "./ObjectTree";
import { ReverseWorkbench } from "./ReverseWorkbench";
import { ScultaPanel } from "./ScultaPanel";

/** FluidCAD-style right dock: timeline / print modules / bodies / Sculta. */
const TABS = [
  { id: "timeline" as const, label: "História", icon: History },
  { id: "import" as const, label: "Impressão", icon: Printer },
  { id: "sculta" as const, label: "Sculta", icon: Sparkles },
  { id: "properties" as const, label: "Sólido", icon: Box },
];

export function SideDock() {
  const sideTab = useEditor((state) => state.sideTab);
  const setSideTab = useEditor((state) => state.setSideTab);
  const featureCount = useEditor((state) => state.project.features.length);
  const bodyCount = useEditor((state) => state.model?.bodies.length ?? 0);

  return (
    <aside className="flex h-full min-h-0 w-full flex-col border-l border-line bg-panel" data-testid="side-dock">
      <div className="flex shrink-0 border-b border-line" role="tablist" aria-label="Painel lateral">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = sideTab === tab.id;
          const badge = tab.id === "timeline" ? featureCount : tab.id === "properties" ? bodyCount : 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`side-tab-${tab.id}`}
              onClick={() => setSideTab(tab.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1 px-1.5 py-2.5 text-[11px] font-medium transition-colors",
                active
                  ? "border-b-2 border-gold text-gold-dim"
                  : "border-b-2 border-transparent text-muted hover:bg-elevated hover:text-ink",
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">{tab.label}</span>
              {badge > 0 ? (
                <span
                  className={cn(
                    "rounded-md px-1 font-mono text-[10px]",
                    active ? "bg-gold/15 text-gold-dim" : "bg-elevated text-muted",
                  )}
                >
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden" role="tabpanel">
        {sideTab === "timeline" ? (
          <div className="flex h-full min-h-0 flex-col">
            <div className="min-h-0 flex-[1.2] overflow-hidden border-b border-line">
              <ObjectTree variant="history" />
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <Inspector mode="properties" />
            </div>
          </div>
        ) : null}
        {sideTab === "import" ? <ReverseWorkbench /> : null}
        {sideTab === "sculta" ? <ScultaPanel /> : null}
        {sideTab === "properties" ? (
          <div className="flex h-full min-h-0 flex-col">
            <BodiesPanel />
            <div className="min-h-0 flex-1 overflow-hidden border-t border-line">
              <Inspector mode="properties" />
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function BodiesPanel() {
  const bodies = useEditor((state) => state.model?.bodies ?? []);
  const selection = useEditor((state) => state.selection);
  const setSelection = useEditor((state) => state.setSelection);
  const volume = useEditor((state) => state.model?.volume ?? 0);

  return (
    <div className="shrink-0 border-b border-line px-3 py-2.5" data-testid="bodies-panel">
      <h2 className="text-[13px] font-semibold text-ink">Sólidos</h2>
      <p className="mt-0.5 text-[11px] text-muted">
        {bodies.length === 0
          ? "Nenhum corpo na mesa"
          : `${bodies.length} corpo${bodies.length === 1 ? "" : "s"} · ${volume.toFixed(1)} mm³`}
      </p>
      {bodies.length > 0 ? (
        <ul className="mt-2 flex max-h-28 flex-col gap-0.5 overflow-y-auto scrollbar-thin">
          {bodies.map((body) => {
            const selected = selection?.featureId === body.featureId;
            return (
              <li key={body.featureId}>
                <button
                  type="button"
                  className={cn(
                    "w-full truncate rounded-lg px-2 py-1.5 text-left text-xs",
                    selected ? "bg-gold/10 text-gold-dim" : "text-ink hover:bg-elevated",
                  )}
                  onClick={() => setSelection({ kind: "feature", featureId: body.featureId })}
                >
                  {body.name || body.featureId}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
