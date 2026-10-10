import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sketchPreview } from "../cad/preview";
import { latestPullSketch } from "../cad/sketch";
import type { PlaneId, Tool } from "../cad/types";
import { cn } from "../lib/cn";
import { toolHint } from "../lib/toolsMeta";
import { useEditor } from "../store/editor";
import { createViewport, type ViewName, type ViewportApi, type ViewportHandlers } from "./createViewport";

export function Viewport() {
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<ViewportApi | null>(null);
  const handlers = useRef<ViewportHandlers | null>(null);
  const fitted = useRef(false);
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null);
  const [ortho, setOrtho] = useState(false);

  const tool = useEditor((state) => state.tool);
  const wireframe = useEditor((state) => state.wireframe);
  const plane = useEditor((state) => state.plane);
  const model = useEditor((state) => state.model);
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const kernel = useEditor((state) => state.kernel);

  handlers.current = {
    tool: () => useEditor.getState().tool,
    plane: () => useEditor.getState().plane,
    onSelect: (next) => useEditor.getState().setSelection(next),
    onRectangle: (value) => useEditor.getState().addSketchEntity(useEditor.getState().plane, { kind: "rectangle", ...value }),
    onCircle: (value) => useEditor.getState().addSketchEntity(useEditor.getState().plane, { kind: "circle", ...value }),
    onLine: (value) => useEditor.getState().addSketchEntity(useEditor.getState().plane, { kind: "line", ...value }),
    onLabel: setLabel,
    onMoveBody: (featureId, delta) => useEditor.getState().moveBody(featureId, delta),
    onSketchPlane: (next) => {
      const editor = useEditor.getState();
      editor.setPlane(next);
      editor.setTool("rectangle");
      editor.flash(`Esboço no plano ${next}. Arraste na grade para desenhar.`);
    },
    pullInfo: () => {
      const pull = latestPullSketch(useEditor.getState().project);
      if (!pull) return null;
      return { plane: pull.sketch.plane, bounds: pull.bounds, distance: pull.distance };
    },
    onPull: (distance) => useEditor.getState().pullExtrude(distance),
    onPlaceText: (position) => useEditor.getState().placeText(position),
    wireframe: () => useEditor.getState().wireframe,
    extrudeDistance: (featureId) => {
      const feature = useEditor.getState().project.features.find((item) => item.id === featureId);
      return feature?.type === "extrude" ? feature.distance : null;
    },
    onPullFace: (featureId, value, normal) => useEditor.getState().pullFace(featureId, value, normal),
    sketchPoints: () => {
      const state = useEditor.getState();
      const points: [number, number][] = [];
      for (const feature of state.project.features) {
        if (feature.type !== "sketch" || feature.plane !== state.plane) continue;
        for (const entity of feature.entities) {
          if (entity.kind === "line") {
            points.push([entity.x1, entity.y1], [entity.x2, entity.y2], [(entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2]);
          } else if (entity.kind === "rectangle") {
            const hx = entity.width / 2;
            const hy = entity.height / 2;
            points.push(
              [entity.centerX, entity.centerY],
              [entity.centerX - hx, entity.centerY - hy],
              [entity.centerX + hx, entity.centerY - hy],
              [entity.centerX + hx, entity.centerY + hy],
              [entity.centerX - hx, entity.centerY + hy],
            );
          } else points.push([entity.cx, entity.cy]);
        }
      }
      return points;
    },
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !handlers.current) return;
    const api = createViewport(host, handlers.current);
    apiRef.current = api;
    return () => {
      api.dispose();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.setBodies(model?.bodies ?? [], selection);
  }, [model, selection, wireframe]);

  useEffect(() => {
    apiRef.current?.setSketches(sketchPreview(project, selection));
  }, [project, selection]);

  useEffect(() => {
    const drawing = isDrawing(tool);
    apiRef.current?.setPlane(plane, drawing || (model?.bodies.length ?? 0) === 0);
  }, [plane, tool, model]);

  useEffect(() => {
    if (!fitted.current && model && model.bodies.length > 0 && model.bbox) {
      apiRef.current?.fit(model.bbox);
      fitted.current = true;
    }
  }, [model]);

  const contextHint = contextMessage(tool, plane);

  return (
    <div className="relative min-h-0 min-w-0 flex-1 bg-[#dfe3e8]" data-testid="viewport">
      <div ref={hostRef} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_42%,rgba(15,18,24,0.42))]" />

      {label ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-9 rounded border border-gold/45 bg-ink/92 px-2.5 py-1 font-mono text-xs text-gold-bright shadow-lg"
          style={{ left: label.x, top: label.y }}
        >
          {label.text}
        </div>
      ) : null}

      <div className="absolute left-3 top-3 z-10 flex max-w-[min(100%-1.5rem,22rem)] flex-col gap-2">
        {contextHint ? (
          <div className="rounded-lg border border-line/80 bg-ink/88 px-3 py-2 text-xs leading-relaxed text-paper shadow-lg backdrop-blur-md">
            <div className="mb-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-gold">Comando</div>
            {contextHint}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">
            <ViewButton
              testId="start-sketch"
              label="Novo esboço"
              title="Abrir esboço (R)"
              onClick={() => {
                useEditor.getState().setTool("rectangle");
                useEditor.getState().flash("Esboço aberto. Arraste na grade ou preencha as medidas.");
              }}
            />
            <ViewButton testId="start-text" label="Texto" title="Texto (T)" onClick={() => useEditor.getState().setTool("text")} />
            <ViewButton testId="start-edge" label="Bordas" title="Arredondar aresta (F)" onClick={() => useEditor.getState().setTool("fillet")} />
            <ViewButton testId="open-models-viewport" label="Modelos" title="Biblioteca de modelos para personalizar" onClick={() => useEditor.getState().setModelsOpen(true)} />
            <ViewButton testId="template-keychain" label="Chaveiro" onClick={() => void useEditor.getState().applyTemplate("keychain")} />
            <ViewButton testId="template-frame" label="Quadro" onClick={() => void useEditor.getState().applyTemplate("frame")} />
          </div>
        )}
      </div>

      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-line/70 bg-ink/82 p-1 shadow-lg backdrop-blur-md">
        <ViewButton testId="view-front" label="Frente" title="Vista frontal" onClick={() => apiRef.current?.setView("front")} />
        <ViewButton testId="view-top" label="Topo" title="Vista superior" onClick={() => apiRef.current?.setView("top")} />
        <ViewButton testId="view-right" label="Lateral" title="Vista lateral" onClick={() => apiRef.current?.setView("right")} />
        <ViewButton testId="view-iso" label="Iso" title="Vista isométrica" onClick={() => apiRef.current?.setView("iso")} />
        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
        <ViewButton testId="view-fit" label="Ajustar" title="Enquadrar modelo (F se não estiver em ferramenta)" onClick={() => apiRef.current?.fit(model?.bbox ?? null)} />
        <ViewButton testId="view-wire" label={wireframe ? "Sólido" : "Aramado"} title="Alternar aramado" onClick={() => useEditor.getState().toggleWireframe()} />
        <ViewButton
          testId="view-ortho"
          label={ortho ? "Perspectiva" : "Ortográfica"}
          title="Alternar projeção"
          onClick={() => {
            const next = !ortho;
            setOrtho(next);
            apiRef.current?.setOrtho(next);
          }}
        />
      </div>

      <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden rounded-lg border border-line/70 bg-ink/82 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] text-muted shadow-lg backdrop-blur-md sm:block">
        Plano <span className="ml-1 text-paper">{plane}</span>
      </div>

      {kernel.phase === "ready" && (model?.bodies.length ?? 0) === 0 && !isDrawing(tool) && tool === "select" ? (
        <div className="pointer-events-none absolute left-1/2 top-1/2 w-[min(100%-2rem,26rem)] -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="rounded-xl border border-line/60 bg-ink/55 px-5 py-4 shadow-xl backdrop-blur-sm">
            <p className="text-sm font-medium text-paper">Espaço de modelagem</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Abra <span className="text-gold-bright">Modelos</span> para um letreiro, chaveiro ou placa já parametrizados,
              ou pressione <kbd className="rounded border border-line px-1 font-mono text-[10px] text-paper">R</kbd> e extruda com{" "}
              <kbd className="rounded border border-line px-1 font-mono text-[10px] text-paper">E</kbd>.
            </p>
          </div>
        </div>
      ) : null}

      {kernel.busy && kernel.phase === "ready" ? (
        <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold/30 bg-ink/90 px-3 py-1 text-xs text-gold-bright shadow-lg">
          <LoaderCircle className="size-3.5 animate-spin" />
          Recalculando B-Rep…
        </div>
      ) : null}

      {kernel.phase === "loading" ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#dfe3e8]/85 backdrop-blur-[2px]">
          <div className="text-center">
            <LoaderCircle className="mx-auto size-6 animate-spin text-gold" />
            <p className="mt-3 text-sm text-ink/90">Carregando o kernel OpenCascade</p>
            <p className="mt-1 text-xs text-ink/55">O modelo B-Rep é calculado em WebAssembly, fora da malha visual.</p>
          </div>
        </div>
      ) : null}

      {kernel.phase === "error" ? (
        <div className="absolute inset-x-3 top-3 z-20 rounded-lg border border-danger/40 bg-ink/92 px-3 py-2 text-sm text-danger shadow-lg">
          {kernel.message || "O kernel geométrico não iniciou."}
          <p className="mt-1 text-xs text-muted">{toolHint("select")}</p>
        </div>
      ) : null}
    </div>
  );
}

function ViewButton({
  label,
  onClick,
  testId,
  title,
}: {
  label: string;
  onClick: () => void;
  testId: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={title ?? label}
      onClick={onClick}
      className={cn(
        "h-7 rounded-md border border-transparent px-2 text-[11px] text-paper transition-colors",
        "hover:border-gold/40 hover:bg-gold/10 hover:text-gold-bright",
      )}
    >
      {label}
    </button>
  );
}

function contextMessage(tool: Tool, plane: PlaneId): string | null {
  if (tool === "text") return "Clique e arraste na placa para posicionar o texto. Ele fica sobre a face, sem atravessar para baixo.";
  if (tool === "extrude") return "Puxe o perfil: arraste para cima ou para baixo. A altura fica editável na árvore.";
  if (tool === "fillet" || tool === "chamfer") return "Selecione uma aresta no sólido e confirme o raio no painel.";
  if (tool === "move") return "Arraste o corpo selecionado. O esboço permanece no plano até você usar Mover.";
  if (tool === "hole") return "Informe diâmetro e posição no painel, ou ajuste depois na árvore.";
  if (isDrawing(tool)) return `Esboço no plano ${plane}. Arraste na grade. Esc cancela o comando.`;
  if (tool !== "select") return toolHint(tool);
  return null;
}

function isDrawing(tool: Tool): boolean {
  return tool === "line" || tool === "rectangle" || tool === "circle" || tool === "arc" || tool === "ellipse" || tool === "polygon";
}

export type { ViewName, PlaneId };
