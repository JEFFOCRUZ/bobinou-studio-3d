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
  const [openGroup, setOpenGroup] = useState<string>("sketch");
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

  if (horizontal) {
    return (
      <nav className="flex gap-1 overflow-x-auto rounded-2xl glass-panel px-2 py-2" aria-label="Ferramentas">
        <ToolButton
          active={tool === "select"}
          horizontal
          label="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => setTool("select")}
          icon={<MousePointer2 className="size-4 shrink-0" />}
        />
        {TOOL_GROUPS.flatMap((group) => group.tools).map((item) => {
          const Icon = item.icon;
          return (
            <ToolButton
              key={item.id}
              active={tool === item.id}
              horizontal
              label={item.label}
              shortcut={item.shortcut}
              testId={`tool-${item.id}`}
              onClick={() => {
                if (item.id === "fuse" || item.id === "cut") booleanOp(item.id);
                else setTool(item.id);
              }}
              icon={<Icon className="size-4 shrink-0" />}
            />
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex h-full min-h-0 flex-col gap-2" aria-label="Ferramentas">
      <div className="rounded-2xl glass-panel p-2">
        <ToolButton
          active={tool === "select"}
          horizontal={false}
          label="Selecionar"
          shortcut="V"
          testId="tool-select"
          onClick={() => setTool("select")}
          icon={<MousePointer2 className="size-4 shrink-0" />}
        />
        <label className="relative mt-2 block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar"
            aria-label="Buscar ferramenta"
            className="h-8 w-full rounded-xl border border-line bg-white/80 pl-8 pr-2 text-xs text-ink outline-none placeholder:text-muted focus:border-gold"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl glass-panel p-2 scrollbar-thin">
        {groups.length === 0 ? <p className="px-2 py-3 text-xs text-muted">Nenhum comando.</p> : null}
        {groups.map((group) => {
          const expanded = needle ? true : openGroup === group.id;
          return (
            <section key={group.id} className="mb-1">
              <button
                type="button"
                onClick={() => setOpenGroup(expanded && !needle ? "" : group.id)}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-ink hover:bg-black/[0.04]"
              >
                {group.title}
                <span className="text-[10px] text-muted">{group.tools.length}</span>
              </button>
              {expanded ? (
                <div className="mb-2 flex flex-col gap-0.5">
                  {group.tools.map((item) => {
                    const Icon = item.icon;
                    return (
                      <ToolButton
                        key={item.id}
                        active={tool === item.id}
                        horizontal={false}
                        label={item.label}
                        shortcut={item.shortcut}
                        title={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ""} — ${item.hint}`}
                        testId={`tool-${item.id}`}
                        onClick={() => {
                          if (item.id === "fuse" || item.id === "cut") booleanOp(item.id);
                          else setTool(item.id);
                        }}
                        icon={<Icon className={cn("size-4 shrink-0", tool === item.id ? "text-gold" : "text-muted")} />}
                      />
                    );
                  })}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      <div className="rounded-2xl glass-panel px-3 py-2.5">
        <p className="text-[11px] leading-relaxed text-muted">{TOOL_BY_ID[tool]?.hint ?? "Escolha um comando."}</p>
        <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted/80">Esc · Del</p>
      </div>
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
        "group flex items-center gap-2 rounded-xl text-left transition-colors",
        horizontal ? "h-9 shrink-0 px-2.5" : "h-8 w-full px-2.5",
        active ? "bg-gold/10 text-gold-dim ring-1 ring-inset ring-gold/25" : "text-ink hover:bg-black/[0.04]",
      )}
    >
      {icon}
      <span className={cn("min-w-0 flex-1 truncate", horizontal ? "text-xs" : "text-[13px]")}>
        {horizontal && label.length > 10 ? `${label.slice(0, 8)}…` : label}
      </span>
      {shortcut && !horizontal ? (
        <kbd className={cn("rounded-md border px-1 font-mono text-[10px]", active ? "border-gold/30 text-gold-dim" : "border-line text-muted")}>
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
}
