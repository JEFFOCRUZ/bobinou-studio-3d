import { useMemo, useState, type ReactNode } from "react";
import { MousePointer2, Search } from "lucide-react";
import { cn } from "../lib/cn";
import { TOOL_BY_ID, TOOL_GROUPS } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";

export function ToolRail({ horizontal = false }: { horizontal?: boolean }) {
  const tool = useEditor((state) => state.tool);
  const setTool = useEditor((state) => state.setTool);
  const booleanOp = useEditor((state) => state.booleanOp);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const groups = useMemo(
    () =>
      TOOL_GROUPS.map((group) => ({
        ...group,
        tools: group.tools.filter(
          (item) => item.label.toLowerCase().includes(needle) || item.hint.toLowerCase().includes(needle),
        ),
      })).filter((group) => group.tools.length > 0),
    [needle],
  );

  return (
    <nav
      className={cn(
        "border-line bg-panel/95",
        horizontal ? "flex gap-2 overflow-x-auto border-t px-2 py-2" : "flex w-[228px] shrink-0 flex-col border-r",
      )}
      aria-label="Ferramentas"
    >
      <div className={cn(horizontal ? "contents" : "border-b border-line p-2.5")}>
        <ToolButton
          active={tool === "select"}
          horizontal={horizontal}
          label="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => setTool("select")}
          icon={<MousePointer2 className="size-4 shrink-0" />}
        />
        {horizontal ? null : (
          <label className="relative mt-2 block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar comando"
              aria-label="Buscar ferramenta"
              className="h-8 w-full rounded-md border border-line bg-ink pl-8 pr-2 text-xs text-paper outline-none placeholder:text-muted focus:border-gold"
            />
          </label>
        )}
      </div>
      <div className={cn(horizontal ? "flex items-center gap-2" : "min-h-0 flex-1 overflow-y-auto px-2 py-2 scrollbar-thin")}>
        {groups.length === 0 ? <p className="px-2 py-3 text-xs text-muted">Nenhum comando com “{query}”.</p> : null}
        {groups.map((group) => (
          <section key={group.id} className={cn(horizontal ? "flex items-center gap-1" : "mb-3.5")}>
            {horizontal ? null : (
              <h2 className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{group.title}</h2>
            )}
            <div className={cn(horizontal ? "flex gap-1" : "flex flex-col gap-0.5")}>
              {group.tools.map((item) => {
                const Icon = item.icon;
                return (
                  <ToolButton
                    key={item.id}
                    active={tool === item.id}
                    horizontal={horizontal}
                    label={item.label}
                    shortcut={item.shortcut}
                    title={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ""} — ${item.hint}`}
                    testId={`tool-${item.id}`}
                    onClick={() => {
                      if (item.id === "fuse" || item.id === "cut") {
                        booleanOp(item.id);
                        return;
                      }
                      setTool(item.id);
                    }}
                    icon={<Icon className={cn("size-4 shrink-0", tool === item.id ? "text-gold-bright" : "text-muted")} />}
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {horizontal ? null : (
        <div className="border-t border-line px-3 py-2.5">
          <p className="text-[11px] leading-relaxed text-muted">{TOOL_BY_ID[tool]?.hint ?? "Escolha um comando."}</p>
          <p className="mt-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/80">Esc cancela · Del exclui</p>
        </div>
      )}
    </nav>
  );
}

function ToolButton({
  active,
  horizontal,
  label,
  shortcut,
  title,
  testId,
  onClick,
  icon,
}: {
  active: boolean;
  horizontal: boolean;
  label: string;
  shortcut?: string;
  title?: string;
  testId: string;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title ?? (shortcut ? `${label} (${shortcut})` : label)}
      aria-label={shortcut ? `${label}, atalho ${shortcut}` : label}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "group flex items-center gap-2 rounded-md text-left transition-colors",
        horizontal ? "h-9 shrink-0 px-2" : "h-8 w-full px-2",
        active ? "bg-gold/15 text-gold-bright ring-1 ring-inset ring-gold/35" : "text-paper hover:bg-white/[0.04]",
      )}
    >
      {icon}
      <span className={cn("min-w-0 flex-1 truncate", horizontal ? "text-xs" : "text-[13px]")}>{horizontal && label.length > 10 ? label.slice(0, 8) + "…" : label}</span>
      {shortcut && !horizontal ? (
        <kbd className={cn("rounded border px-1 font-mono text-[10px]", active ? "border-gold/40 text-gold-bright" : "border-line text-muted group-hover:text-paper")}>
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
}
