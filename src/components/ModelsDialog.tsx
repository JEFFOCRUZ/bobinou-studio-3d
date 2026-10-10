import { useMemo, useState } from "react";
import { TEMPLATE_CATALOG, type TemplateId, type TemplateInfo, type TemplateParams } from "../cad/templates";
import { guardUnsaved, useEditor } from "../store/editor";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";

const CATEGORIES: { id: TemplateInfo["category"]; label: string }[] = [
  { id: "impressao", label: "Impressão" },
  { id: "decoracao", label: "Decoração" },
  { id: "texto", label: "Texto" },
];

export function ModelsDialog() {
  const open = useEditor((state) => state.modelsOpen);
  const setOpen = useEditor((state) => state.setModelsOpen);
  const applyTemplate = useEditor((state) => state.applyTemplate);
  const busy = useEditor((state) => state.kernel.busy);
  const [selected, setSelected] = useState<TemplateId>("sign");
  const [params, setParams] = useState<TemplateParams>(() => ({ ...TEMPLATE_CATALOG.find((item) => item.id === "sign")!.defaults }));
  const [generating, setGenerating] = useState(false);

  const info = useMemo(() => TEMPLATE_CATALOG.find((item) => item.id === selected)!, [selected]);

  function choose(id: TemplateId) {
    const next = TEMPLATE_CATALOG.find((item) => item.id === id)!;
    setSelected(id);
    setParams({ ...next.defaults });
  }

  function setNumber(key: keyof TemplateParams, raw: string) {
    const value = Number(raw.replace(",", "."));
    if (!Number.isFinite(value)) return;
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  function generate() {
    guardUnsaved(() => {
      setGenerating(true);
      void applyTemplate(selected, params).finally(() => setGenerating(false));
    });
  }

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title="Modelos para personalizar"
      description="Escolha um ponto de partida, ajuste as cotas e gere. Pacifico e Chaveiro personalizado vêm do seu 3MF — escala, giro, corte e export STL."
      testId="models-dialog"
      wide
    >
      <div className="grid gap-4 md:grid-cols-[11rem_1fr]">
        <aside className="flex flex-col gap-3">
          {CATEGORIES.map((category) => {
            const items = TEMPLATE_CATALOG.filter((item) => item.category === category.id);
            if (items.length === 0) return null;
            return (
              <section key={category.id}>
                <h3 className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{category.label}</h3>
                <div className="flex flex-col gap-1">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`model-${item.id}`}
                      onClick={() => choose(item.id)}
                      className={
                        selected === item.id
                          ? "rounded-xl border border-gold/30 bg-gold/10 px-2.5 py-2 text-left text-sm text-gold-dim"
                          : "rounded-xl border border-transparent px-2.5 py-2 text-left text-sm text-ink hover:bg-black/[0.04]"
                      }
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </aside>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="rounded-2xl border border-line bg-elevated/80 p-3">
            <h3 className="text-sm font-semibold text-ink">{info.name}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{info.blurb}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {info.fields.map((field) => {
              if (field.kind === "text") {
                return (
                  <label key={field.key} className="col-span-2 flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-[0.14em] text-muted">{field.label}</span>
                    <input
                      data-testid={`model-field-${field.key}`}
                      value={String(params.text ?? "")}
                      maxLength={field.maxLength}
                      onChange={(event) => setParams((prev) => ({ ...prev, text: event.target.value }))}
                      className="h-9 rounded-xl border border-line bg-white px-2 text-sm text-ink outline-none focus:border-gold"
                    />
                  </label>
                );
              }
              const value = params[field.key];
              return (
                <label key={field.key} className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-muted">{field.label}</span>
                  <span className="relative">
                    <input
                      data-testid={`model-field-${field.key}`}
                      type="number"
                      min={field.min}
                      max={field.max}
                      step={field.step ?? 1}
                      value={typeof value === "number" ? value : ""}
                      onChange={(event) => setNumber(field.key, event.target.value)}
                      className="h-9 w-full rounded-xl border border-line bg-white px-2 pr-8 font-mono text-sm text-ink outline-none focus:border-gold"
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">{field.suffix ?? "mm"}</span>
                  </span>
                </label>
              );
            })}
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted">O modelo entra na árvore e continua editável (extrusão, furo, texto…).</p>
            <Button
              variant="gold"
              data-testid="generate-model"
              disabled={busy || generating}
              onClick={generate}
            >
              {generating ? "Gerando…" : "Gerar modelo"}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
