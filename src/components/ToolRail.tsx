import {
  ArrowUpFromLine,
  Box,
  Circle,
  CircleDot,
  Combine,
  Cylinder,
  Globe,
  MousePointer2,
  Move3d,
  Scissors,
  Slash,
  Spline,
  Square,
  Triangle,
  Type,
  Layers,
  FlipHorizontal2,
  Copy,
  RotateCw,
  Hexagon,
  Radius,
  Orbit,
  type LucideIcon,
} from "lucide-react";
import type { Tool } from "../cad/types";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";

const GROUPS: { title: string; tools: { id: Tool; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Esboço",
    tools: [
      { id: "select", label: "Selecionar", icon: MousePointer2 },
      { id: "line", label: "Linha", icon: Slash },
      { id: "rectangle", label: "Retângulo", icon: Square },
      { id: "circle", label: "Círculo", icon: Circle },
      { id: "polygon", label: "Polígono", icon: Hexagon },
      { id: "ellipse", label: "Elipse", icon: Circle },
      { id: "arc", label: "Arco", icon: Spline },
    ],
  },
  {
    title: "Sólido",
    tools: [
      { id: "extrude", label: "Extrudar", icon: ArrowUpFromLine },
      { id: "hole", label: "Furo", icon: CircleDot },
      { id: "box", label: "Cubo", icon: Box },
      { id: "cylinder", label: "Cilindro", icon: Cylinder },
      { id: "sphere", label: "Esfera", icon: Globe },
    ],
  },
  {
    title: "Editar",
    tools: [
      { id: "fuse", label: "Unir", icon: Combine },
      { id: "cut", label: "Subtrair", icon: Scissors },
      { id: "move", label: "Mover", icon: Move3d },
      { id: "fillet", label: "Bordas", icon: Spline },
      { id: "chamfer", label: "Chanfro", icon: Triangle },
      { id: "shell", label: "Casca", icon: Layers },
      { id: "revolve", label: "Revolver", icon: RotateCw },
      { id: "loft", label: "Loft", icon: Orbit },
      { id: "mirror", label: "Espelho", icon: FlipHorizontal2 },
      { id: "pattern", label: "Padrão", icon: Copy },
      { id: "circular", label: "Circular", icon: Radius },
      { id: "text", label: "Texto", icon: Type },
    ],
  },
];

export function ToolRail({ horizontal = false }: { horizontal?: boolean }) {
  const tool = useEditor((state) => state.tool);
  const setTool = useEditor((state) => state.setTool);
  const booleanOp = useEditor((state) => state.booleanOp);

  return (
    <nav className={cn("border-line bg-panel", horizontal ? "flex gap-2 overflow-x-auto border-t px-2 py-2" : "flex w-[92px] shrink-0 flex-col gap-3 overflow-y-auto border-r px-2 py-3")}>
      {GROUPS.map((group) => (
        <div key={group.title} className={cn(horizontal ? "flex items-center gap-1" : "flex flex-col gap-1")}>
          {horizontal ? null : <p className="px-1 text-[9px] uppercase tracking-[0.16em] text-muted">{group.title}</p>}
          {group.tools.map((item) => {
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
                  "flex items-center gap-1 rounded-md text-left",
                  horizontal ? "h-10 shrink-0 px-2" : "h-12 w-full flex-col justify-center",
                  active ? "bg-gold/15 text-gold-bright" : "text-muted hover:bg-white/5 hover:text-paper",
                )}
              >
                <Icon className="size-4" />
                <span className={cn("truncate", horizontal ? "text-xs" : "max-w-full text-[9px]")}>{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
