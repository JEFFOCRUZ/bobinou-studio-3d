import { Trash2 } from "lucide-react";
import { entityLabel, featureLabel } from "../cad/labels";
import type { FeatureError } from "../cad/types";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";

const noErrors: FeatureError[] = [];

export function ObjectTree() {
  const features = useEditor((state) => state.project.features);
  const selection = useEditor((state) => state.selection);
  const errors = useEditor((state) => state.model?.errors ?? noErrors);
  const setSelection = useEditor((state) => state.setSelection);
  const removeSelection = useEditor((state) => state.removeSelection);
  const setTool = useEditor((state) => state.setTool);

  return (
    <section className="flex h-60 shrink-0 flex-col border-t border-line bg-ink/25">
      <div className="flex items-center justify-between px-3 py-2">
        <div>
          <h2 className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Árvore do modelo</h2>
          <p className="mt-0.5 text-[10px] text-muted/80">{features.length} recurso{features.length === 1 ? "" : "s"}</p>
        </div>
        <button
          type="button"
          title="Excluir seleção (Del)"
          className="rounded-md p-1.5 text-muted hover:bg-white/5 hover:text-danger disabled:opacity-30"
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
            A árvore lista esboços e operações. Comece com um retângulo (R) e extruda (E).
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
                  className={cn("flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm", selected ? "bg-gold/15 text-gold-bright" : "text-paper hover:bg-white/5")}
                >
                  <span className={cn("truncate", feature.suppressed && "text-muted line-through")}>{featureLabel(feature)}</span>
                  <span
                    role="button"
                    tabIndex={0}
                    data-testid="suppress-feature"
                    className="ml-2 shrink-0 text-[10px] uppercase tracking-wide text-muted hover:text-gold"
                    onClick={(event) => {
                      event.stopPropagation();
                      useEditor.getState().toggleSuppressed(feature.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") useEditor.getState().toggleSuppressed(feature.id);
                    }}
                  >
                    {feature.suppressed ? "ativar" : "suprimir"}
                  </span>
                  {failed ? <span className="ml-2 size-1.5 shrink-0 rounded-full bg-danger" /> : null}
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
                            className={cn("w-full truncate rounded-md px-2 py-1 text-left text-xs", entitySelected ? "bg-gold/15 text-gold-bright" : "text-muted hover:text-paper")}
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
