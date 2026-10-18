import { useMemo, type ReactNode } from "react";
import { MousePointer2 } from "lucide-react";
import { cn } from "../lib/cn";
import { TOOL_BY_ID, TOOL_GROUPS } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";

/** Clean FluidCAD-style strip: icons with readable labels, no clipped footer. */
export function ToolRail({ horizontal = false }: { horizontal?: boolean }) {
  const tool = useEditor((state) => state.tool);
  const setTool = useEditor((state) => state.setTool);
  const booleanOp = useEditor((state) => state.booleanOp);

  const flat = useMemo(
    () =>
      TOOL_GROUPS.flatMap((group) => group.tools).filter((item) => !HIDDEN.has(item.id)),
    [],
  );

  function activate(id: (typeof flat)[number]["id"]) {
    if (id === "fuse" || id === "cut") booleanOp(id);
    else setTool(id);
  }

  if (horizontal) {
    return (
      <nav
        className="flex gap-0.5 overflow-x-auto rounded-xl border border-line bg-panel px-1.5 py-1 shadow-float"
        aria-label="Ferramentas"
      >
        <IconBtn
          active={tool === "select"}
          label="Sel."
          fullLabel="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => activate("select")}
          icon={<MousePointer2 className="size-4" />}
          compact
        />
        {flat.map((item) => {
          const Icon = item.icon;
          return (
            <IconBtn
              key={item.id}
              active={tool === item.id}
              label={shortLabel(item.label)}
              fullLabel={item.label}
              shortcut={item.shortcut}
              testId={`tool-${item.id}`}
              onClick={() => activate(item.id)}
              icon={<Icon className="size-4" />}
              compact
            />
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      className="flex h-full w-16 shrink-0 flex-col border-r border-line bg-panel"
      aria-label="Ferramentas"
      data-testid="tool-rail"
    >
      <div className="flex flex-col items-center border-b border-line py-2">
        <IconBtn
          active={tool === "select"}
          label="Sel."
          fullLabel={TOOL_BY_ID.select.hint}
          shortcut="V"
          testId="tool-select"
          onClick={() => activate("select")}
          icon={<MousePointer2 className="size-5" />}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-2 scrollbar-thin">
        {TOOL_GROUPS.map((group) => {
          const tools = group.tools.filter((item) => !HIDDEN.has(item.id));
          if (tools.length === 0) return null;
          return (
            <div key={group.id} className="mb-2 flex flex-col items-center gap-1 px-1">
              <span className="w-full px-1 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                {groupShort(group.title)}
              </span>
              {tools.map((item) => {
                const Icon = item.icon;
                return (
                  <IconBtn
                    key={item.id}
                    active={tool === item.id}
                    label={shortLabel(item.label)}
                    fullLabel={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ""} — ${item.hint}`}
                    shortcut={item.shortcut}
                    testId={`tool-${item.id}`}
                    onClick={() => activate(item.id)}
                    icon={<Icon className="size-5" />}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </nav>
  );
}

/** Hide niche tools from the rail to reduce clutter; still reachable via shortcuts if defined. */
const HIDDEN = new Set<string>(["angle", "ellipse", "polygon", "circular", "loft", "slice", "sphere"]);

function groupShort(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("esbo")) return "Esboço";
  if (t.includes("sólid") || t.includes("construir") || t.includes("build")) return "Sólido";
  if (t.includes("modif")) return "Modif.";
  return title.slice(0, 7);
}

function shortLabel(label: string): string {
  const map: Record<string, string> = {
    Selecionar: "Sel.",
    Linha: "Linha",
    Retângulo: "Ret.",
    Círculo: "Circ.",
    Arco: "Arco",
    Extrusão: "Extr.",
    Furo: "Furo",
    Cubo: "Cubo",
    Cilindro: "Cil.",
    União: "União",
    Subtração: "Sub.",
    Mover: "Mover",
    Girar: "Girar",
    Filete: "File.",
    Chanfro: "Chan.",
    Casca: "Casca",
    Revolução: "Rev.",
    Espelho: "Esp.",
    Padrão: "Padr.",
    Texto: "Texto",
  };
  return map[label] ?? label.slice(0, 5);
}

function IconBtn({
  active,
  label,
  fullLabel,
  shortcut,
  testId,
  onClick,
  icon,
  compact = false,
}: {
  active: boolean;
  label: string;
  fullLabel: string;
  shortcut?: string;
  testId: string;
  onClick: () => void;
  icon: ReactNode;
  compact?: boolean;
}) {
  const title = shortcut ? `${fullLabel.split(" — ")[0]}` : fullLabel;
  return (
    <button
      type="button"
      title={title}
      aria-label={shortcut ? `${label}, atalho ${shortcut}` : label}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center rounded-lg transition-colors",
        compact ? "h-11 min-w-11 gap-0.5 px-1" : "h-12 w-14 gap-1",
        active ? "bg-gold text-white shadow-sm" : "text-ink/85 hover:bg-elevated hover:text-ink",
      )}
    >
      {icon}
      <span className={cn("text-[9px] font-medium leading-none", active ? "text-white" : "text-muted")}>{label}</span>
    </button>
  );
}
