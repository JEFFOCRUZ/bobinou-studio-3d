import { ChevronRight, Eye, EyeOff, Trash2 } from "lucide-react";
import { entityLabel, featureLabel } from "../cad/labels";
import type { FeatureError } from "../cad/types";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";

const noErrors: FeatureError[] = [];

export function ObjectTree({ variant = "history" }: { variant?: "groups" | "history" }) {
  const features = useEditor((state) => state.project.features);
  const selection = useEditor((state) => state.selection);
  const errors = useEditor((state) => state.model?.errors ?? noErrors);
  const setSelection = useEditor((state) => state.setSelection);
  const removeSelection = useEditor((state) => state.removeSelection);
  const setTool = useEditor((state) => state.setTool);
  const title = variant === "groups" ? "Grupos" : "História";
  const subtitle = variant === "groups" ? "Todos os itens" : `${features.length} item${features.length === 1 ? "" : "s"}`;

  return (
    <section className={cn("flex min-h-0 flex-col", variant === "groups" ? "h-full" : "h-56 shrink-0 border-t border-line/80")}>
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
          <button type="button" className="mt-0.5 flex items-center gap-0.5 text-[11px] text-muted hover:text-ink">
            {subtitle}
            <ChevronRight className="size-3 rotate-90 opacity-60" />
          </button>
        </div>
        <button
          type="button"
          title="Excluir seleção (Del)"
          className="rounded-xl p-1.5 text-muted hover:bg-black/[0.04] hover:text-danger disabled:opacity-30"
          disabled={!selection || selection.kind === "face" || selection.kind === "edge"}
          onClick={removeSelection}
          aria-label="Excluir recurso"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-thin">
        {features.length === 0 ? (
          <p className="px-2 text-xs leading-relaxed text-muted">
            {variant === "groups"
              ? "Nenhum item ainda. Importe um STL no Modelador ou desenhe um retângulo (R)."
              : "A história lista esboços e operações. Comece importando um STL ou com um retângulo (R)."}
          </p>
        ) : null}
        <ul className="flex flex-col gap-0.5">
          {features.map((feature) => {
            const failed = errors.some((error) => error.featureId === feature.id);
            const selected = selection?.kind === "feature" && selection.featureId === feature.id;
            return (
              <li key={feature.id}>
                <button
                  type="button"
                  data-testid="tree-feature"
                  data-feature-type={feature.type}
                  data-feature-id={feature.id}
                  onClick={() => {
                    setTool("select");
                    setSelection({ kind: "feature", featureId: feature.id });
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm",
                    selected ? "bg-gold/10 text-gold-dim" : "text-ink hover:bg-black/[0.04]",
                  )}
                >
                  <span className={cn("min-w-0 flex-1 truncate", feature.suppressed && "text-muted line-through")}>{featureLabel(feature)}</span>
                  <span
                    role="button"
                    tabIndex={0}
                    data-testid="suppress-feature"
                    title={feature.suppressed ? "Ativar" : "Ocultar / suprimir"}
                    className="shrink-0 rounded-lg p-1 text-muted hover:bg-black/[0.05] hover:text-ink"
                    onClick={(event) => {
                      event.stopPropagation();
                      useEditor.getState().toggleSuppressed(feature.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") useEditor.getState().toggleSuppressed(feature.id);
                    }}
                  >
                    {feature.suppressed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </span>
                  {failed ? <span className="size-1.5 shrink-0 rounded-full bg-danger" /> : null}
                </button>
                {feature.type === "sketch" ? (
                  <ul className="ml-3 border-l border-line pl-2">
                    {feature.entities.map((entity) => {
                      const entitySelected = selection?.kind === "entity" && selection.entityId === entity.id;
                      return (
                        <li key={entity.id}>
                          <button
                            type="button"
                            data-testid="tree-entity"
                            data-entity-kind={entity.kind}
                            data-entity-id={entity.id}
                            onClick={() => {
                              setTool("select");
                              setSelection({ kind: "entity", featureId: feature.id, entityId: entity.id });
                            }}
                            className={cn(
                              "w-full truncate rounded-xl px-2 py-1 text-left text-xs",
                              entitySelected ? "bg-gold/10 text-gold-dim" : "text-muted hover:text-ink",
                            )}
                          >
                            {entityLabel(entity)}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
