import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sketchPreview } from "../cad/preview";
import { latestPullSketch } from "../cad/sketch";
import type { PlaneId, Tool } from "../cad/types";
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

  return (
    <div className="relative min-h-0 min-w-0 flex-1 bg-[#e8eaed]" data-testid="viewport">
      <div ref={hostRef} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.38))]" />
      {label ? (
        <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-8 rounded-md border border-gold/40 bg-ink/90 px-2 py-1 font-mono text-xs text-gold-bright" style={{ left: label.x, top: label.y }}>
          {label.text}
        </div>
      ) : null}
      {tool === "text" ? (
        <div className="absolute left-3 top-3 z-10 max-w-sm rounded-md border border-gold/40 bg-ink/90 px-3 py-2 text-xs text-paper">
          Clique e arraste na placa para posicionar o texto. Ele fica sobre a face, sem atravessar para baixo.
        </div>
      ) : tool === "extrude" ? (
        <div className="absolute left-3 top-3 z-10 max-w-sm rounded-md border border-gold/40 bg-ink/90 px-3 py-2 text-xs text-paper">
          Puxe o perfil: arraste para cima ou para baixo. A altura fica editável na árvore.
        </div>
      ) : isDrawing(tool) ? (
        <div className="absolute left-3 top-3 z-10 max-w-sm rounded-md border border-gold/40 bg-ink/90 px-3 py-2 text-xs text-paper">
          Esboço no plano {plane}. Arraste na grade. A peça só se move com a ferramenta Mover.
        </div>
      ) : (
        <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1">
          <ViewButton testId="start-sketch" label="Novo esboço" onClick={() => { useEditor.getState().setTool("rectangle"); useEditor.getState().flash("Esboço aberto. Arraste na grade ou preencha as medidas."); }} />
          <ViewButton testId="start-text" label="Texto" onClick={() => useEditor.getState().setTool("text")} />
          <ViewButton testId="start-edge" label="Bordas" onClick={() => useEditor.getState().setTool("fillet")} />
          <ViewButton testId="template-keychain" label="Chaveiro" onClick={() => useEditor.getState().applyTemplate("keychain")} />
          <ViewButton testId="template-frame" label="Quadro" onClick={() => useEditor.getState().applyTemplate("frame")} />
        </div>
      )}
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap gap-1">
        <ViewButton testId="view-front" label="Frente" onClick={() => apiRef.current?.setView("front")} />
        <ViewButton testId="view-top" label="Topo" onClick={() => apiRef.current?.setView("top")} />
        <ViewButton testId="view-right" label="Lateral" onClick={() => apiRef.current?.setView("right")} />
        <ViewButton testId="view-iso" label="Iso" onClick={() => apiRef.current?.setView("iso")} />
        <ViewButton testId="view-fit" label="Ajustar" onClick={() => apiRef.current?.fit(model?.bbox ?? null)} />
        <ViewButton testId="view-wire" label={wireframe ? "Sólido" : "Aramado"} onClick={() => useEditor.getState().toggleWireframe()} />
        <ViewButton
          testId="view-ortho"
          label={ortho ? "Perspectiva" : "Ortográfica"}
          onClick={() => {
            const next = !ortho;
            setOrtho(next);
            apiRef.current?.setOrtho(next);
          }}
        />
      </div>
      {kernel.phase === "ready" && (model?.bodies.length ?? 0) === 0 && !isDrawing(tool) ? (
        <div className="pointer-events-none absolute bottom-16 left-1/2 w-[min(100%-2rem,28rem)] -translate-x-1/2 text-center">
          <p className="text-sm text-paper/90">Nenhum sólido no espaço.</p>
          <p className="mt-1 text-xs text-muted">Clique em Novo esboço e arraste na grade, ou clique num plano colorido. A grade está em milímetros.</p>
        </div>
      ) : null}
      {kernel.phase === "loading" ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#e8eaed]/80">
          <div className="text-center">
            <LoaderCircle className="mx-auto size-6 animate-spin text-gold" />
            <p className="mt-3 text-sm text-paper">Carregando o kernel OpenCascade</p>
            <p className="mt-1 text-xs text-muted">O modelo B-Rep é calculado em WebAssembly, fora da malha visual.</p>
          </div>
        </div>
      ) : null}
      {kernel.phase === "error" ? (
        <div className="absolute inset-x-3 top-3 z-20 rounded-md border border-danger/40 bg-ink/90 px-3 py-2 text-sm text-danger">
          {kernel.message || "O kernel geométrico não iniciou."}
        </div>
      ) : null}
    </div>
  );
}

function ViewButton({ label, onClick, testId }: { label: string; onClick: () => void; testId: string }) {
  return (
    <button type="button" data-testid={testId} onClick={onClick} className="h-7 rounded-md border border-line bg-ink/80 px-2 text-[11px] text-paper hover:border-gold/50">
      {label}
    </button>
  );
}

function isDrawing(tool: Tool): boolean {
  return tool === "line" || tool === "rectangle" || tool === "circle";
}

export type { ViewName, PlaneId };
