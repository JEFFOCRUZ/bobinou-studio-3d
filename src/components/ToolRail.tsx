import { useMemo, useState, type ReactNode } from "react";
import { MousePointer2 } from "lucide-react";
import { cn } from "../lib/cn";
import { TOOL_BY_ID, TOOL_GROUPS } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";

/** FluidCAD-style vertical strip: ~32px icons with short labels under each tool. */
export function ToolRail({ horizontal = false }: { horizontal?: boolean }) {
  const tool = useEditor((state) => state.tool);
  const setTool = useEditor((state) => state.setTool);
  const booleanOp = useEditor((state) => state.booleanOp);
  const [hint, setHint] = useState(TOOL_BY_ID.select.hint);

  const flat = useMemo(() => TOOL_GROUPS.flatMap((group) => group.tools), []);

  function activate(id: (typeof flat)[number]["id"]) {
    if (id === "fuse" || id === "cut") booleanOp(id);
    else setTool(id);
    setHint(TOOL_BY_ID[id]?.hint ?? "");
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
      className="flex h-full w-[4.25rem] shrink-0 flex-col border-r border-line bg-panel"
      aria-label="Ferramentas"
      data-testid="tool-rail"
    >
      <div className="flex flex-col items-center gap-0.5 border-b border-line py-2">
        <IconBtn
          active={tool === "select"}
          label="Sel."
          fullLabel="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => activate("select")}
          onHover={() => setHint(TOOL_BY_ID.select.hint)}
          icon={<MousePointer2 className="size-[18px]" />}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-1 scrollbar-thin">
        {TOOL_GROUPS.map((group) => (
          <div key={group.id} className="mb-1.5 flex flex-col items-center gap-0.5 px-1">
            <span className="mb-0.5 mt-1 w-full truncate px-0.5 text-center text-[8px] font-semibold uppercase tracking-[0.1em] text-muted/75">
              {groupShort(group.title)}
            </span>
            {group.tools.map((item) => {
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
                  onHover={() => setHint(item.hint)}
                  icon={<Icon className="size-[18px]" />}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="shrink-0 border-t border-line px-1.5 py-2">
        <p className="line-clamp-5 text-[9px] leading-snug text-muted">{hint}</p>
      </div>
    </nav>
  );
}

function groupShort(title: string): string {
  if (title.toLowerCase().includes("esbo")) return "Esboço";
  if (title.toLowerCase().includes("sólid") || title.toLowerCase().includes("construir")) return "Sólido";
  if (title.toLowerCase().includes("modif")) return "Modif.";
  return title.slice(0, 6);
}

function shortLabel(label: string): string {
  const map: Record<string, string> = {
    Selecionar: "Sel.",
    Linha: "Linha",
    Retângulo: "Ret.",
    Círculo: "Circ.",
    Arco: "Arco",
    Ângulo: "Âng.",
    Polígono: "Pol.",
    Elipse: "Elip.",
    Extrusão: "Extr.",
    Furo: "Furo",
    Cubo: "Cubo",
    Cilindro: "Cil.",
    Esfera: "Esf.",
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
    Circular: "Circ.",
    Loft: "Loft",
    Texto: "Texto",
    Corte: "Corte",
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
  onHover,
  icon,
  compact = false,
}: {
  active: boolean;
  label: string;
  fullLabel: string;
  shortcut?: string;
  testId: string;
  onClick: () => void;
  onHover?: () => void;
  icon: ReactNode;
  compact?: boolean;
}) {
  const title = shortcut ? `${fullLabel} (${shortcut})` : fullLabel;
  return (
    <button
      type="button"
      title={title}
      aria-label={shortcut ? `${fullLabel}, atalho ${shortcut}` : fullLabel}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      onMouseEnter={onHover}
      className={cn(
        "flex flex-col items-center justify-center rounded-lg transition-colors",
        compact ? "size-11 gap-0 px-0.5" : "h-[3.15rem] w-[3.35rem] gap-0.5 px-0.5",
        active ? "bg-gold text-white shadow-sm" : "text-ink/80 hover:bg-elevated hover:text-ink",
      )}
    >
      {icon}
      <span className={cn("truncate text-[8px] font-medium leading-none", active ? "text-white/95" : "text-muted")}>
        {label}
      </span>
    </button>
  );
}
