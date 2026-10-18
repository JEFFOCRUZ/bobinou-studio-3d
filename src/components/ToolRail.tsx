import { useMemo, useState, type ReactNode } from "react";
import { MousePointer2 } from "lucide-react";
import { cn } from "../lib/cn";
import { TOOL_BY_ID, TOOL_GROUPS } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";

/** FluidCAD-style vertical icon strip — tools grouped, tooltips on hover. */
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
      <nav className="flex gap-1 overflow-x-auto border border-line bg-panel px-2 py-1.5 shadow-sm" aria-label="Ferramentas">
        <IconBtn
          active={tool === "select"}
          label="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => activate("select")}
          icon={<MousePointer2 className="size-4" />}
        />
        {flat.map((item) => {
          const Icon = item.icon;
          return (
            <IconBtn
              key={item.id}
              active={tool === item.id}
              label={item.label}
              shortcut={item.shortcut}
              testId={`tool-${item.id}`}
              onClick={() => activate(item.id)}
              icon={<Icon className="size-4" />}
            />
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex h-full w-12 shrink-0 flex-col border-r border-line bg-panel" aria-label="Ferramentas" data-testid="tool-rail">
      <div className="flex flex-col items-center gap-0.5 border-b border-line py-2">
        <IconBtn
          active={tool === "select"}
          label="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => activate("select")}
          onHover={() => setHint(TOOL_BY_ID.select.hint)}
          icon={<MousePointer2 className="size-4" />}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-1 scrollbar-thin">
        {TOOL_GROUPS.map((group) => (
          <div key={group.id} className="mb-1 flex flex-col items-center gap-0.5 px-1">
            <span className="mb-0.5 mt-1 w-full truncate px-0.5 text-center text-[8px] font-semibold uppercase tracking-[0.08em] text-muted/70">
              {group.title.slice(0, 4)}
            </span>
            {group.tools.map((item) => {
              const Icon = item.icon;
              return (
                <IconBtn
                  key={item.id}
                  active={tool === item.id}
                  label={item.label}
                  shortcut={item.shortcut}
                  testId={`tool-${item.id}`}
                  onClick={() => activate(item.id)}
                  onHover={() => setHint(item.hint)}
                  icon={<Icon className="size-4" />}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="shrink-0 border-t border-line px-1.5 py-2">
        <p className="line-clamp-4 text-[9px] leading-snug text-muted">{hint}</p>
      </div>
    </nav>
  );
}

function IconBtn({
  active,
  label,
  shortcut,
  testId,
  onClick,
  onHover,
  icon,
}: {
  active: boolean;
  label: string;
  shortcut?: string;
  testId: string;
  onClick: () => void;
  onHover?: () => void;
  icon: ReactNode;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={shortcut ? `${label}, atalho ${shortcut}` : label}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      onMouseEnter={onHover}
      className={cn(
        "flex size-9 items-center justify-center rounded-lg transition-colors",
        active ? "bg-gold text-white shadow-sm" : "text-ink/80 hover:bg-elevated hover:text-ink",
      )}
    >
      {icon}
    </button>
  );
}
