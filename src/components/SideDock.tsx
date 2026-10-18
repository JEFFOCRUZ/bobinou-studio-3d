import { FileUp, History, SlidersHorizontal } from "lucide-react";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";
import { Inspector } from "./Inspector";
import { ObjectTree } from "./ObjectTree";
import { ReverseWorkbench } from "./ReverseWorkbench";

const TABS = [
  { id: "timeline" as const, label: "Modelo", icon: History },
  { id: "import" as const, label: "Importar", icon: FileUp },
  { id: "properties" as const, label: "Editar", icon: SlidersHorizontal },
];

export function SideDock() {
  const sideTab = useEditor((state) => state.sideTab);
  const setSideTab = useEditor((state) => state.setSideTab);
  const featureCount = useEditor((state) => state.project.features.length);

  return (
    <aside className="flex h-full min-h-0 w-full flex-col border-l border-line bg-panel" data-testid="side-dock">
      <div className="flex shrink-0 border-b border-line" role="tablist" aria-label="Painel lateral">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = sideTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`side-tab-${tab.id}`}
              onClick={() => setSideTab(tab.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-[11px] font-medium transition-colors",
                active ? "border-b-2 border-gold text-gold-dim" : "border-b-2 border-transparent text-muted hover:bg-elevated hover:text-ink",
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.id === "timeline" && featureCount > 0 ? (
                <span className={cn("rounded-md px-1 font-mono text-[10px]", active ? "bg-gold/15 text-gold-dim" : "bg-elevated text-muted")}>
                  {featureCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden" role="tabpanel">
        {sideTab === "timeline" ? (
          <div className="flex h-full min-h-0 flex-col">
            <div className="min-h-0 flex-[1.15] overflow-hidden border-b border-line">
              <ObjectTree variant="history" />
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <Inspector />
            </div>
          </div>
        ) : null}
        {sideTab === "import" ? <ReverseWorkbench /> : null}
        {sideTab === "properties" ? <Inspector /> : null}
      </div>
    </aside>
  );
}
