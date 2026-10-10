import { useState } from "react";
import {
  ArrowUpFromLine,
  Box,
  Circle,
  CircleDot,
  Combine,
  Copy,
  Cylinder,
  FlipHorizontal2,
  Globe,
  Hexagon,
  Layers,
  MousePointer2,
  Move3d,
  Orbit,
  Radius,
  RotateCw,
  Scissors,
  Slash,
  Spline,
  Square,
  Triangle,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { Tool } from "../cad/types";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";

const GROUPS: { title: string; tools: { id: Tool; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Esboço",
    tools: [
      { id: "line", label: "Linha", icon: Slash },
      { id: "rectangle", label: "Retângulo", icon: Square },
      { id: "circle", label: "Círculo", icon: Circle },
      { id: "arc", label: "Arco", icon: Spline },
      { id: "ellipse", label: "Elipse", icon: Circle },
      { id: "polygon", label: "Polígono", icon: Hexagon },
    ],
  },
  {
    title: "Construir",
    tools: [
      { id: "extrude", label: "Extrusão", icon: ArrowUpFromLine },
      { id: "revolve", label: "Revolução", icon: RotateCw },
      { id: "loft", label: "Loft", icon: Orbit },
      { id: "hole", label: "Furo", icon: CircleDot },
      { id: "shell", label: "Casca", icon: Layers },
      { id: "box", label: "Cubo", icon: Box },
      { id: "cylinder", label: "Cilindro", icon: Cylinder },
      { id: "sphere", label: "Esfera", icon: Globe },
    ],
  },
  {
    title: "Modificar",
    tools: [
      { id: "fillet", label: "Arredondar", icon: Spline },
      { id: "chamfer", label: "Chanfro", icon: Triangle },
      { id: "fuse", label: "Unir", icon: Combine },
      { id: "cut", label: "Subtrair", icon: Scissors },
      { id: "move", label: "Mover", icon: Move3d },
      { id: "mirror", label: "Espelhar", icon: FlipHorizontal2 },
      { id: "pattern", label: "Padrão linear", icon: Copy },
      { id: "circular", label: "Padrão circular", icon: Radius },
      { id: "text", label: "Texto", icon: Type },
    ],
  },
];

export function ToolRail({ horizontal = false }: { horizontal?: boolean }) {
  const tool = useEditor((state) => state.tool);
  const setTool = useEditor((state) => state.setTool);
  const booleanOp = useEditor((state) => state.booleanOp);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  return (
    <nav className={cn("border-line bg-panel", horizontal ? "flex gap-2 overflow-x-auto border-t px-2 py-2" : "flex w-[212px] shrink-0 flex-col border-r")}>
      <div className={cn(horizontal ? "contents" : "border-b border-line p-2")}>
        <button
          type="button"
          data-testid="tool-select"
          aria-label="Selecionar"
          onClick={() => setTool("select")}
          className={cn(
            "flex h-9 items-center gap-2 rounded-md px-2 text-sm",
            tool === "select" ? "bg-gold/15 text-gold-bright" : "text-paper hover:bg-white/5",
            horizontal && "shrink-0",
          )}
        >
          <MousePointer2 className="size-4" />
          {horizontal ? null : "Selecionar"}
        </button>
        {horizontal ? null : (
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar ferramenta"
            aria-label="Buscar ferramenta"
            className="mt-2 h-8 w-full rounded-md border border-line bg-ink px-2 text-xs text-paper outline-none placeholder:text-muted focus:border-gold"
          />
        )}
      </div>
      <div className={cn(horizontal ? "flex items-center gap-2" : "min-h-0 flex-1 overflow-y-auto px-2 py-2")}>
        {GROUPS.map((group) => {
          const tools = group.tools.filter((item) => item.label.toLowerCase().includes(needle));
          if (tools.length === 0) return null;
          return (
            <section key={group.title} className={cn(horizontal ? "flex items-center gap-1" : "mb-3")}>
              {horizontal ? null : <h2 className="px-2 pb-1 text-[10px] uppercase tracking-[0.16em] text-muted">{group.title}</h2>}
              <div className={cn(horizontal ? "flex gap-1" : "flex flex-col gap-0.5")}>
                {tools.map((item) => {
                  const Icon = item.icon;
                  const active = tool === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-label={item.label}
                      data-testid={`tool-${item.id}`}
                      onClick={() => {
                        if (item.id === "fuse" || item.id === "cut") {
                          booleanOp(item.id);
                          return;
                        }
                        setTool(item.id);
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-md text-left",
                        horizontal ? "h-9 shrink-0 px-2" : "h-8 w-full px-2",
                        active ? "bg-gold/15 text-gold-bright" : "text-paper hover:bg-white/5",
                      )}
                    >
                      <Icon className="size-4 shrink-0 text-muted" />
                      <span className={cn("truncate", horizontal ? "text-xs" : "text-[13px]")}>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </nav>
  );
}
