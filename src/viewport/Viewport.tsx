import { BoxSelect, Eye, Grid3x3, LoaderCircle, Maximize2, Square } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { sketchPreview } from "../cad/preview";
import { sketchEdgesFromEntities } from "../cad/snap";
import { latestPullSketch } from "../cad/sketch";
import type { PlaneId, Tool } from "../cad/types";
import { FeatureDialog } from "../components/FeatureDialog";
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
  const [glError, setGlError] = useState<string | null>(null);

  const tool = useEditor((state) => state.tool);
  const wireframe = useEditor((state) => state.wireframe);
  const bodyOpacity = useEditor((state) => state.bodyOpacity);
  const sectionHeight = useEditor((state) => state.sectionHeight);
  const plane = useEditor((state) => state.plane);
  const model = useEditor((state) => state.model);
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const kernel = useEditor((state) => state.kernel);

  handlers.current = {
    tool: () => useEditor.getState().tool,
    plane: () => useEditor.getState().plane,
    sketchOrigin: () => useEditor.getState().sketchOrigin,
    onSelect: (next) => useEditor.getState().setSelection(next),
    onRectangle: (value) => useEditor.getState().addSketchEntity(useEditor.getState().plane, { kind: "rectangle", ...value }),
    onCircle: (value) => useEditor.getState().addSketchEntity(useEditor.getState().plane, { kind: "circle", ...value }),
    onLine: (value) => useEditor.getState().addSketchEntity(useEditor.getState().plane, { kind: "line", ...value }),
    onLabel: setLabel,
    onMoveBody: (featureId, delta) => useEditor.getState().moveBody(featureId, delta),
    onRotateBody: (featureId, degrees) => useEditor.getState().rotateBody(featureId, degrees),
    onSketchPlane: (next) => {
      const editor = useEditor.getState();
      editor.setPlane(next);
      editor.setSketchOrigin([0, 0, 0]);
      // Só entra em esboço se o usuário já escolheu uma ferramenta de desenho.
      if (editor.tool === "select" || editor.tool === "move" || editor.tool === "rotate") return;
      if (editor.tool === "rectangle" || editor.tool === "circle" || editor.tool === "line") {
        editor.flash(`Esboço no plano ${next}. Arraste na grade para desenhar.`);
      }
    },
    onContextMenu: (payload) => useEditor.getState().openContextMenu(payload),
    pullInfo: () => {
      const pull = latestPullSketch(useEditor.getState().project);
      if (!pull) return null;
      return { plane: pull.sketch.plane, bounds: pull.bounds, distance: pull.distance };
    },
    onPull: (distance) => useEditor.getState().pullExtrude(distance),
    onPlaceText: (position) => useEditor.getState().placeText(position),
    wireframe: () => useEditor.getState().wireframe,
    bodyOpacity: () => useEditor.getState().bodyOpacity,
    sectionHeight: () => useEditor.getState().sectionHeight,
    extrudeDistance: (featureId) => {
      const feature = useEditor.getState().project.features.find((item) => item.id === featureId);
      return feature?.type === "extrude" ? feature.distance : null;
    },
    pullableDistance: (featureId) => {
      const feature = useEditor.getState().project.features.find((item) => item.id === featureId);
      if (feature?.type === "extrude") return feature.distance;
      if (feature?.type === "box") return feature.height;
      return null;
    },
    onPullFace: (featureId, value, normal) => useEditor.getState().pullFace(featureId, value, normal),
    holeDraft: () => useEditor.getState().holeDraft,
    onBeginHole: (featureId, anchor, normal) => useEditor.getState().beginHoleOnFace(featureId, anchor, normal),
    onUpdateHoleDraft: (patch) => useEditor.getState().updateHoleDraft(patch),
    onCommitHole: () => useEditor.getState().commitHoleDraft(),
    selectedBody: () => {
      const state = useEditor.getState();
      const selection = state.selection;
      if (!selection || !state.model) return null;
      const body =
        state.model.bodies.find((item) => item.featureId === selection.featureId) ??
        state.model.bodies.find((item) => item.featureIds.includes(selection.featureId));
      if (!body || body.positions.length < 3) return null;
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;
      for (let i = 0; i < body.positions.length; i += 3) {
        minX = Math.min(minX, body.positions[i]);
        minY = Math.min(minY, body.positions[i + 1]);
        minZ = Math.min(minZ, body.positions[i + 2]);
        maxX = Math.max(maxX, body.positions[i]);
        maxY = Math.max(maxY, body.positions[i + 1]);
        maxZ = Math.max(maxZ, body.positions[i + 2]);
      }
      return {
        featureId: body.featureId,
        center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
        size: Math.max(maxX - minX, maxY - minY, maxZ - minZ, 10),
      };
    },
    sketchPoints: () => {
      const state = useEditor.getState();
      const points: [number, number][] = [];
      for (const feature of state.project.features) {
        if (feature.type !== "sketch" || feature.plane !== state.plane) continue;
        const geom = sketchEdgesFromEntities(feature.entities);
        points.push(...geom.vertices, ...geom.mids);
      }
      return points;
    },
    sketchEdges: () => {
      const state = useEditor.getState();
      const vertices: [number, number][] = [];
      const mids: [number, number][] = [];
      const edges: [[number, number], [number, number]][] = [];
      for (const feature of state.project.features) {
        if (feature.type !== "sketch" || feature.plane !== state.plane) continue;
        const geom = sketchEdgesFromEntities(feature.entities);
        vertices.push(...geom.vertices);
        mids.push(...geom.mids);
        edges.push(...geom.edges);
      }
      return { vertices, mids, edges };
    },
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !handlers.current) return;
    try {
      const api = createViewport(host, handlers.current);
      apiRef.current = api;
      setGlError(null);
      return () => {
        api.dispose();
        apiRef.current = null;
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "WebGL indisponível";
      setGlError(message);
      return undefined;
    }
  }, []);

  useEffect(() => {
    apiRef.current?.setBodies(model?.bodies ?? [], selection);
  }, [model, selection, wireframe, bodyOpacity, sectionHeight]);

  useEffect(() => {
    apiRef.current?.setSection(sectionHeight);
  }, [sectionHeight]);

  useEffect(() => {
    apiRef.current?.setBodyOpacity(bodyOpacity);
  }, [bodyOpacity]);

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
    <div className="absolute inset-0 bg-[#eef0f3]" data-testid="viewport">
      <div ref={hostRef} className="absolute inset-0" />

      {glError ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-[#eef0f3]">
          <div className="max-w-sm rounded-2xl glass-panel px-5 py-4 text-center">
            <p className="text-sm font-medium text-ink">Viewport 3D indisponível</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Este ambiente não criou um contexto WebGL. O restante do editor continua utilizável.
            </p>
          </div>
        </div>
      ) : null}

      {label ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-9 rounded-xl border border-line bg-white/95 px-2.5 py-1 font-mono text-xs text-ink shadow-lg"
          style={{ left: label.x, top: label.y }}
        >
          {label.text}
        </div>
      ) : null}

      {contextHint ? (
        <div className="absolute left-1/2 top-3 z-10 w-[min(100%-2rem,20rem)] -translate-x-1/2 max-md:left-3 max-md:translate-x-0">
          <div className="rounded-xl border border-line bg-panel/95 px-3 py-2 text-xs leading-relaxed text-ink shadow-float">
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-gold">Mesa</div>
            {contextHint}
          </div>
        </div>
      ) : null}

      {/* FluidCAD-style viewport chrome: views + camera, top-right */}
      <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1.5">
        <div className="flex gap-0.5 rounded-xl border border-line bg-panel/95 p-1 shadow-float">
          <ViewButton testId="view-iso" label="Iso" title="Vista isométrica" onClick={() => apiRef.current?.setView("iso")} />
          <ViewButton testId="view-front" label="F" title="Frente" onClick={() => apiRef.current?.setView("front")} />
          <ViewButton testId="view-top" label="T" title="Topo" onClick={() => apiRef.current?.setView("top")} />
          <ViewButton testId="view-right" label="L" title="Lateral" onClick={() => apiRef.current?.setView("right")} />
        </div>
        <div className="flex gap-0.5 rounded-xl border border-line bg-panel/95 p-1 shadow-float">
          <IconView
            testId="view-fit"
            title="Enquadrar modelo"
            onClick={() => apiRef.current?.fit(model?.bbox ?? null)}
            icon={<Maximize2 className="size-3.5" />}
          />
          <IconView
            testId="view-wire"
            title={wireframe ? "Sólido" : "Aramado"}
            onClick={() => useEditor.getState().toggleWireframe()}
            icon={wireframe ? <BoxSelect className="size-3.5" /> : <Square className="size-3.5" />}
          />
          <IconView
            testId="view-ortho"
            title={ortho ? "Perspectiva" : "Ortográfica"}
            onClick={() => {
              const next = !ortho;
              setOrtho(next);
              apiRef.current?.setOrtho(next);
            }}
            icon={<Grid3x3 className="size-3.5" />}
          />
          <IconView
            testId="view-section"
            title={sectionHeight != null ? "Desligar seção" : "Seção Z"}
            active={sectionHeight != null}
            onClick={() => {
              const editor = useEditor.getState();
              if (editor.sectionHeight != null) {
                editor.setSectionHeight(null);
                return;
              }
              const mid = model?.bbox ? (model.bbox.min[2] + model.bbox.max[2]) / 2 : 5;
              editor.setSectionHeight(Math.round(mid * 10) / 10);
            }}
            icon={<Eye className="size-3.5" />}
          />
          <ViewButton
            testId="view-opacity"
            label={bodyOpacity < 0.99 ? "Opaco" : "α"}
            title="Transparência"
            onClick={() => {
              const editor = useEditor.getState();
              editor.setBodyOpacity(editor.bodyOpacity < 0.99 ? 1 : 0.45);
            }}
          />
        </div>
        <div className="rounded-lg border border-line bg-panel/95 px-2 py-1 text-[10px] uppercase tracking-[0.1em] text-muted shadow-float">
          snap · <span className="text-ink">{plane}</span>
          {sectionHeight != null ? <span className="ml-1 text-gold">Z={sectionHeight}</span> : null}
        </div>
      </div>

      {/* Quick actions — left of modeling table (templates live in Modelos) */}
      {!contextHint && tool === "select" ? (
        <div className="absolute bottom-3 left-3 z-10 flex flex-col gap-1 max-md:bottom-16">
          <div className="flex flex-wrap gap-0.5 rounded-xl border border-line bg-panel/95 p-1 shadow-float">
            <ViewButton
              testId="start-sketch"
              label="Esboço"
              title="Novo esboço (R)"
              onClick={() => {
                useEditor.getState().setTool("rectangle");
                useEditor.getState().flash("Esboço: arraste na mesa ou use o painel sob o gizmo.");
              }}
            />
            <ViewButton
              testId="finish-sketch"
              label="Extrudir"
              title="Concluir esboço (E)"
              onClick={() => useEditor.getState().finishSketch()}
            />
            <ViewButton testId="start-edge" label="Filete" title="Arredondar (F)" onClick={() => useEditor.getState().setTool("fillet")} />
            <ViewButton
              testId="open-models-viewport"
              label="Modelos"
              title="Biblioteca"
              onClick={() => useEditor.getState().setModelsOpen(true)}
            />
            <ViewButton
              testId="open-reverse-viewport"
              label="STL"
              title="Importar STL"
              onClick={() => useEditor.getState().setSideTab("import")}
            />
          </div>
          <p className="px-1 text-[10px] text-muted">Selecione o sólido → setas X/Y/Z para mover · arco para girar</p>
        </div>
      ) : null}

      {/* FluidCAD: feature params dock under the gizmo / modeling table */}
      <FeatureDialog />

      {kernel.phase === "ready" && (model?.bodies.length ?? 0) === 0 && !isDrawing(tool) && tool === "select" ? (
        <div className="pointer-events-none absolute left-1/2 top-1/2 w-[min(100%-2rem,26rem)] -translate-x-1/2 -translate-y-1/2 text-center max-md:top-[38%]">
          <div className="rounded-xl border border-line bg-panel/95 px-6 py-5 shadow-float">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-gold">BOBINOU STUDIO CAD</p>
            <p className="mt-2 text-base font-semibold text-ink">Comece pelo modelo</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Use a aba <span className="font-medium text-ink">Importar</span> à direita para um STL,
              ou desenhe com <kbd className="rounded border border-line bg-elevated px-1 font-mono text-[10px]">R</kbd>{" "}
              e extruda com <kbd className="rounded border border-line bg-elevated px-1 font-mono text-[10px]">E</kbd>.
            </p>
          </div>
        </div>
      ) : null}

      {kernel.busy && kernel.phase === "ready" ? (
        <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full glass-panel px-3 py-1 text-xs text-gold-dim">
          <LoaderCircle className="size-3.5 animate-spin" />
          Recalculando B-Rep…
        </div>
      ) : null}

      {kernel.phase === "loading" ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#eef0f3]/90 backdrop-blur-[2px]">
          <div className="text-center">
            <LoaderCircle className="mx-auto size-6 animate-spin text-gold" />
            <p className="mt-3 text-sm text-ink">Carregando o kernel OpenCascade</p>
            <p className="mt-1 text-xs text-muted">
              Baixa e compila ~22 MB de WebAssembly na primeira abertura — pode levar de alguns segundos a um minuto.
            </p>
          </div>
        </div>
      ) : null}

      {kernel.phase === "error" ? (
        <div className="absolute inset-x-3 top-3 z-20 rounded-2xl border border-danger/30 bg-white/95 px-3 py-2 text-sm text-danger shadow-lg">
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
        "h-7 rounded-lg border border-transparent px-2 text-[11px] text-ink transition-colors",
        "hover:bg-gold/10 hover:text-gold-dim",
      )}
    >
      {label}
    </button>
  );
}

function IconView({
  testId,
  title,
  onClick,
  icon,
  active = false,
}: {
  testId: string;
  title: string;
  onClick: () => void;
  icon: ReactNode;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        "flex size-7 items-center justify-center rounded-lg transition-colors",
        active ? "bg-gold/15 text-gold-dim" : "text-ink hover:bg-gold/10 hover:text-gold-dim",
      )}
    >
      {icon}
    </button>
  );
}

function contextMessage(tool: Tool, plane: PlaneId): string | null {
  if (tool === "text") return "Clique e arraste na placa para posicionar o texto. Ele fica sobre a face, sem atravessar para baixo.";
  if (tool === "extrude") return "Puxe o perfil: face azul + seta de distância. Arraste para cima/baixo. Enter confirma.";
  if (tool === "fillet" || tool === "chamfer") return "Selecione uma aresta no sólido e confirme o raio no painel.";
  if (tool === "move") return "Use o gizmo: setas X/Y/Z, losango no centro, arco para girar. Shift+arrastar sobe no Z.";
  if (tool === "rotate") return "Arraste o arco do gizmo para girar no Z, ou use o painel (±90°).";
  if (tool === "hole") return "Clique numa face para colocar o furo. Arraste o centro (azul), o Ø na borda e a seta de profundidade. Enter confirma.";
  if (tool === "slice") return "Corta ou divide o corpo numa altura Z — mantenha abaixo, acima ou ambos.";
  if (isDrawing(tool)) {
    return `Esboço no plano ${plane}. Arraste na grade (snap + H/V auto). Concluir → Extrusão (E). Face selecionada → “Esboço nesta face”. Esc cancela.`;
  }
  if (tool !== "select") return toolHint(tool);
  return null;
}

function isDrawing(tool: Tool): boolean {
  return tool === "line" || tool === "rectangle" || tool === "circle" || tool === "arc" || tool === "ellipse" || tool === "polygon";
}

export type { ViewName, PlaneId };
