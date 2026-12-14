import { create } from "zustand";
import { lateralPatch, pushBoxFace } from "../cad/faceEdit";
import { uid } from "../cad/id";
import { createProject } from "../cad/project";
import { latestPullSketch } from "../cad/sketch";
import { buildPrintKeychain, buildPrintKeychainBatch, type PrintKeychainParams } from "../cad/printKeychain";
import { buildQrTag, type QrTagParams } from "../cad/qrTag";
import { buildTemplate, type TemplateId, type TemplateParams } from "../cad/templates";
import { parseObj } from "../cad/objImport";
import { parse3mf } from "../cad/threeMfImport";
import { bytesToBase64, looksLikeStep } from "../cad/stepImport";
import { placementFromFace, sketchPlacementFromFace } from "../cad/holePlace";
import { autoConstraintsForNewLine, solveSketch, type SketchConstraint } from "../cad/constraints";
import { featuresFromCadQueryCode } from "../cad/cadRecode";
import { importCadRecodeProgram } from "../cad/cadquery/parseCadRecode";
import { decomposeMeshToPrimitives } from "../cad/fit/meshDecompose";
import { analyzeMeshForReverse, featuresFromReverseAnalysis } from "../cad/reverseEngineer";
import { parseStlMesh } from "../cad/stlMesh";
import type { Feature, PlaneId, ProjectFile, RebuildResult, Selection, SketchEntity, SketchFeature, Tool, Vec3 } from "../cad/types";
import { downloadProjectFile } from "../persistence/file";
import { deleteStoredProject, restoreLastProject, setLastProjectId, upsertProject } from "../persistence/local";
import { pushProject } from "../persistence/supabase";

export type KernelPhase = {
  phase: "loading" | "ready" | "error";
  busy: boolean;
  message?: string;
  startedAt?: number;
};
export type Toast = { message: string; tone: "info" | "ok" | "error" } | null;
export type ContextMenuState = { x: number; y: number; featureId: string | null } | null;

type SketchDraft =
  | { kind: "rectangle"; centerX: number; centerY: number; width: number; height: number }
  | { kind: "circle"; cx: number; cy: number; radius: number }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "polygon"; cx: number; cy: number; radius: number; sides: number }
  | { kind: "ellipse"; cx: number; cy: number; major: number; minor: number }
  | { kind: "arc"; cx: number; cy: number; radius: number; startAngle: number; endAngle: number };

export type HoleDraft = {
  targetId: string;
  plane: PlaneId;
  origin: Vec3;
  position: [number, number];
  diameter: number;
  depth: number;
  through: boolean;
  direction: 1 | -1;
  normal: Vec3;
  anchor: Vec3;
};

type EditorState = {
  project: ProjectFile;
  past: ProjectFile[];
  future: ProjectFile[];
  dirty: boolean;
  selection: Selection | null;
  tool: Tool;
  wireframe: boolean;
  toggleWireframe: () => void;
  /** Body mesh opacity 0.15–1. */
  bodyOpacity: number;
  setBodyOpacity: (opacity: number) => void;
  /** Section cut at Z = height (mm). null = off. */
  sectionHeight: number | null;
  setSectionHeight: (height: number | null) => void;
  plane: PlaneId;
  /** UV-frame origin for the active sketch plane (sketch-on-face). */
  sketchOrigin: Vec3;
  model: RebuildResult | null;
  kernel: KernelPhase;
  toast: Toast;
  libraryOpen: boolean;
  modelsOpen: boolean;
  reverseOpen: boolean;
  accountOpen: boolean;
  panelOpen: boolean;
  /** Right dock: feature timeline, import/reverse, or properties. */
  sideTab: "timeline" | "import" | "sculta" | "properties";
  contextMenu: ContextMenuState;
  holeDraft: HoleDraft | null;
  confirm: { title: string; run: () => void } | null;
  setTool: (tool: Tool) => void;
  setReverseOpen: (open: boolean) => void;
  reverseFromStl: (mesh: { name: string; positions: number[]; indices: number[] }) => void;
  reverseSelectedMesh: (featureId: string) => void;
  fitPrimitivesFromMesh: (mesh: { name: string; positions: number[]; indices: number[] }) => void;
  applyCadQueryCode: (code: string, name?: string) => void;
  importStlFile: (buffer: ArrayBuffer, fileName: string) => void;
  openContextMenu: (menu: ContextMenuState) => void;
  closeContextMenu: () => void;
  rotateBody: (featureId: string, degrees: number) => void;
  sliceBody: (featureId: string, height: number, keep: "below" | "above" | "both") => void;
  beginHoleOnFace: (featureId: string, anchor: Vec3, normal: Vec3) => void;
  updateHoleDraft: (patch: Partial<HoleDraft>) => void;
  commitHoleDraft: () => void;
  cancelHoleDraft: () => void;
  finishSketch: () => void;
  importObjText: (source: string, fileName?: string) => void;
  importMeshFile: (buffer: ArrayBuffer, fileName: string) => void;
  importStepFile: (buffer: ArrayBuffer, fileName: string) => void;
  setPlane: (plane: PlaneId) => void;
  setSketchOrigin: (origin: Vec3) => void;
  startSketchOnFace: (featureId: string, anchor: Vec3, normal: Vec3, faceId?: number) => void;
  addConstraint: (sketchId: string, constraint: SketchConstraint) => void;
  removeConstraint: (sketchId: string, constraintId: string) => void;
  setSelection: (selection: Selection | null) => void;
  setPanelOpen: (open: boolean) => void;
  setSideTab: (tab: "timeline" | "import" | "sculta" | "properties") => void;
  setLibraryOpen: (open: boolean) => void;
  setModelsOpen: (open: boolean) => void;
  setAccountOpen: (open: boolean) => void;
  setModel: (model: RebuildResult) => void;
  setKernel: (kernel: KernelPhase) => void;
  flash: (message: string, tone?: "info" | "ok" | "error") => void;
  commit: (recipe: (project: ProjectFile) => ProjectFile) => void;
  undo: () => void;
  redo: () => void;
  rename: (name: string) => void;
  addSketchEntity: (plane: PlaneId, draft: SketchDraft) => void;
  updateEntity: (sketchId: string, entityId: string, patch: Record<string, number>) => void;
  updateFeature: (id: string, patch: Record<string, unknown>) => void;
  addFeature: (feature: Feature) => void;
  removeSelection: () => void;
  booleanOp: (operation: "fuse" | "cut") => void;
  textCursor: [number, number];
  moveBody: (featureId: string, delta: Vec3) => void;
  placeText: (position: [number, number]) => void;
  newProject: () => void;
  closeProject: () => void;
  openProject: (project: ProjectFile) => void;
  save: () => Promise<void>;
  pullExtrude: (distance: number) => void;
  applyTemplate: (kind: TemplateId, params?: TemplateParams & { replace?: boolean }) => Promise<void>;
  applyPrintKeychain: (params?: Partial<PrintKeychainParams> & { replace?: boolean }) => Promise<void>;
  applyPrintBatch: (names: string[], params?: Partial<PrintKeychainParams> & { replace?: boolean }) => Promise<void>;
  applyQrTag: (params?: Partial<QrTagParams> & { replace?: boolean }) => Promise<void>;
  pullFace: (featureId: string, distance: number, normal?: Vec3) => void;
  toggleSuppressed: (featureId: string) => void;
  deleteProject: (id: string) => void;
  ask: (title: string, run: () => void) => void;
  clearConfirm: () => void;
};

let toastTimer = 0;

function sameOrigin(a: Vec3, b: Vec3, eps = 1e-6): boolean {
  return Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps && Math.abs(a[2] - b[2]) <= eps;
}

function reusableSketch(project: ProjectFile, plane: PlaneId, origin: Vec3): SketchFeature | undefined {
  for (let index = project.features.length - 1; index >= 0; index -= 1) {
    const feature = project.features[index];
    if (feature.type !== "sketch" || feature.plane !== plane) continue;
    if (!sameOrigin(feature.origin, origin)) continue;
    const consumed = project.features.slice(index + 1).some((item) => item.type === "extrude" && item.sketchId === feature.id);
    if (!consumed) return feature;
  }
  return undefined;
}

function withoutFeature(project: ProjectFile, id: string): Feature[] {
  const removed = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const feature of project.features) {
      if (removed.has(feature.id)) continue;
      const depends =
        (feature.type === "extrude" && removed.has(feature.sketchId)) ||
        ("targetId" in feature && typeof feature.targetId === "string" && removed.has(feature.targetId)) ||
        (feature.type === "boolean" && (removed.has(feature.targetId) || removed.has(feature.toolId)));
      if (depends) {
        removed.add(feature.id);
        grew = true;
      }
    }
  }
  return project.features.filter((feature) => !removed.has(feature.id));
}

const restored = typeof localStorage === "undefined" ? null : restoreLastProject();

export const useEditor = create<EditorState>((set, get) => ({
  project: restored ?? createProject(),
  past: [],
  future: [],
  dirty: false,
  selection: null,
  tool: "select",
  wireframe: false,
  bodyOpacity: 1,
  sectionHeight: null,
  plane: "XY",
  sketchOrigin: [0, 0, 0],
  textCursor: [0, 0],
  model: null,
  kernel: { phase: "loading", busy: false },
  toast: null,
  libraryOpen: false,
  modelsOpen: false,
  reverseOpen: false,
  accountOpen: false,
  panelOpen: true,
  sideTab: "sculta",
  contextMenu: null,
  holeDraft: null,
  confirm: null,
  setBodyOpacity: (opacity) => set({ bodyOpacity: Math.min(1, Math.max(0.15, opacity)) }),
  setSectionHeight: (height) => set({ sectionHeight: height }),
  setTool: (tool) =>
    set({
      tool,
      panelOpen: true,
      // Keep history dock visible; create params open under the viewport gizmo.
      sideTab: tool === "select" ? get().sideTab : get().sideTab === "import" ? "timeline" : get().sideTab,
      contextMenu: null,
      ...(tool === "hole" ? {} : { holeDraft: null }),
    }),
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: null }),
  toggleWireframe: () => set((state) => ({ wireframe: !state.wireframe })),
  setPlane: (plane) => set({ plane, sketchOrigin: plane === get().plane ? get().sketchOrigin : [0, 0, 0] }),
  setSketchOrigin: (sketchOrigin) => set({ sketchOrigin }),
  startSketchOnFace: (featureId, anchor, normal, faceId) => {
    const placed = sketchPlacementFromFace(anchor, normal);
    set({
      plane: placed.plane,
      sketchOrigin: placed.origin,
      tool: "rectangle",
      panelOpen: true,
      sideTab: "timeline",
      selection: { kind: "face", featureId, faceId: faceId ?? 0, anchor, normal },
    });
    get().flash(`Esboço na face (${placed.plane}). Desenhe o perfil; a extrusão sai da face.`, "ok");
  },
  addConstraint: (sketchId, constraint) => {
    get().commit((project) => ({
      ...project,
      updatedAt: new Date().toISOString(),
      features: project.features.map((feature) => {
        if (feature.type !== "sketch" || feature.id !== sketchId) return feature;
        const constraints = [...(feature.constraints ?? []), constraint];
        const entities = solveSketch(feature.entities, constraints);
        return { ...feature, constraints, entities };
      }),
    }));
  },
  removeConstraint: (sketchId, constraintId) => {
    get().commit((project) => ({
      ...project,
      updatedAt: new Date().toISOString(),
      features: project.features.map((feature) => {
        if (feature.type !== "sketch" || feature.id !== sketchId) return feature;
        return { ...feature, constraints: (feature.constraints ?? []).filter((item) => item.id !== constraintId) };
      }),
    }));
  },
  setSelection: (selection) => {
    const patch: Partial<EditorState> = {
      selection,
      panelOpen: selection ? true : get().panelOpen,
    };
    if (selection?.kind === "feature" || selection?.kind === "entity") {
      const feature = get().project.features.find((item) => item.id === selection.featureId);
      if (feature?.type === "sketch") {
        patch.plane = feature.plane;
        patch.sketchOrigin = [...feature.origin] as Vec3;
      }
    }
    set(patch);
  },
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  setSideTab: (sideTab) => set({ sideTab, panelOpen: true }),
  setLibraryOpen: (libraryOpen) => set({ libraryOpen }),
  setModelsOpen: (modelsOpen) => set({ modelsOpen }),
  setReverseOpen: (reverseOpen) => set({ reverseOpen, ...(reverseOpen ? { sideTab: "import" as const, panelOpen: true } : {}) }),
  setAccountOpen: (accountOpen) => set({ accountOpen }),
  reverseFromStl: (mesh) => {
    try {
      const analysis = analyzeMeshForReverse(mesh.positions, mesh.indices, mesh.name);
      const features = featuresFromReverseAnalysis(analysis, mesh, { keepMesh: analysis.strategy === "mesh" });
      get().commit((project) => ({
        ...project,
        name: project.features.length === 0 ? mesh.name : project.name,
        updatedAt: new Date().toISOString(),
        features: [...project.features, ...features],
      }));
      set({
        tool: "select",
        selection: { kind: "feature", featureId: features[0].id },
        reverseOpen: false,
        panelOpen: true,
        sideTab: "timeline",
      });
      get().flash(`Modelo gerado: ${analysis.summary}`, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Não foi possível gerar o sólido a partir do STL.", "error");
    }
  },
  reverseSelectedMesh: (featureId) => {
    const feature = get().project.features.find((item) => item.id === featureId);
    if (!feature || feature.type !== "mesh-import") {
      get().flash("Selecione uma malha importada (OBJ/3MF/STL).", "error");
      return;
    }
    try {
      const analysis = analyzeMeshForReverse(feature.positions, feature.indices, feature.name);
      const built = featuresFromReverseAnalysis(
        analysis,
        { name: feature.name, positions: feature.positions, indices: feature.indices },
        { keepMesh: false },
      );
      get().commit((project) => ({
        ...project,
        updatedAt: new Date().toISOString(),
        features: [...project.features.filter((item) => item.id !== featureId), ...built],
      }));
      set({ tool: "select", selection: { kind: "feature", featureId: built[0].id }, reverseOpen: false, sideTab: "timeline", panelOpen: true });
      get().flash(`Malha convertida: ${analysis.summary}`, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Falha ao converter a malha.", "error");
    }
  },
  fitPrimitivesFromMesh: (mesh) => {
    try {
      const report = decomposeMeshToPrimitives(mesh.positions, mesh.indices, mesh.name);
      if (report.features.length === 0) {
        get().flash(report.summary || "Fit não encontrou primitivos. Tentando geração simples…", "info");
        get().reverseFromStl(mesh);
        return;
      }
      get().commit((project) => ({
        ...project,
        name: project.features.length === 0 ? mesh.name : project.name,
        updatedAt: new Date().toISOString(),
        features: [...project.features, ...report.features],
      }));
      set({
        tool: "select",
        selection: { kind: "feature", featureId: report.features[0].id },
        reverseOpen: false,
        panelOpen: true,
        sideTab: "timeline",
      });
      get().flash(report.summary, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Falha no fit de primitivos.", "error");
    }
  },
  applyCadQueryCode: (code, name = "CadQuery") => {
    try {
      const report = importCadRecodeProgram(code, name);
      const features = report.features;
      get().commit((project) => ({
        ...project,
        name: project.features.length === 0 ? name : project.name,
        updatedAt: new Date().toISOString(),
        features: [...project.features, ...features],
      }));
      set({
        tool: "select",
        selection: { kind: "feature", featureId: features[0].id },
        reverseOpen: false,
        panelOpen: true,
        sideTab: "timeline",
      });
      get().flash(report.summary, "ok");
    } catch (error) {
      // fallback to thin wrapper
      try {
        const features = featuresFromCadQueryCode(code, name);
        get().commit((project) => ({
          ...project,
          name: project.features.length === 0 ? name : project.name,
          updatedAt: new Date().toISOString(),
          features: [...project.features, ...features],
        }));
        set({
          tool: "select",
          selection: { kind: "feature", featureId: features[0].id },
          reverseOpen: false,
          panelOpen: true,
          sideTab: "timeline",
        });
        get().flash(`Código CAD importado (${features.length} recursos).`, "ok");
      } catch {
        get().flash(error instanceof Error ? error.message : "Código CadQuery inválido.", "error");
      }
    }
  },
  importStlFile: (buffer, fileName) => {
    try {
      const mesh = parseStlMesh(buffer, fileName);
      // Fluxo principal do modelador: STL → sólido paramétrico editável.
      get().reverseFromStl(mesh);
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Falha ao importar STL.", "error");
    }
  },
  setModel: (model) => set({ model }),
  setKernel: (kernel) => set({ kernel }),
  flash: (message, tone = "info") => {
    window.clearTimeout(toastTimer);
    set({ toast: { message, tone } });
    toastTimer = window.setTimeout(() => set({ toast: null }), 4600);
  },
  commit: (recipe) =>
    set((state) => ({
      past: [...state.past, state.project].slice(-80),
      future: [],
      dirty: true,
      project: recipe(state.project),
    })),
  undo: () =>
    set((state) => {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return { past: state.past.slice(0, -1), future: [state.project, ...state.future], project: previous, dirty: true, selection: null };
    }),
  redo: () =>
    set((state) => {
      const next = state.future[0];
      if (!next) return state;
      return { future: state.future.slice(1), past: [...state.past, state.project].slice(-80), project: next, dirty: true, selection: null };
    }),
  rename: (name) => set((state) => ({ dirty: true, project: { ...state.project, name, updatedAt: new Date().toISOString() } })),
  addSketchEntity: (plane, draft) => {
    const entityId = uid();
    const origin = get().sketchOrigin;
    const existing = reusableSketch(get().project, plane, origin);
    const sketchId = existing?.id ?? uid();
    let entity = { ...draft, id: entityId } as SketchEntity;
    const selection = get().selection;
    const faceRef =
      selection?.kind === "face"
        ? { featureId: selection.featureId, faceId: selection.faceId, normal: selection.normal ?? ([0, 0, 1] as Vec3) }
        : existing?.faceRef;

    get().commit((project) => {
      if (existing) {
        let constraints = existing.constraints ?? [];
        if (entity.kind === "line") {
          const autos = autoConstraintsForNewLine(existing.entities, entity, constraints);
          constraints = [...constraints, ...autos];
          entity = solveSketch([...existing.entities, entity], constraints).find((item) => item.id === entityId) ?? entity;
        }
        const entities =
          entity.kind === "line"
            ? solveSketch([...existing.entities, entity], constraints)
            : [...existing.entities, entity];
        return {
          ...project,
          updatedAt: new Date().toISOString(),
          features: project.features.map((feature) =>
            feature.id === sketchId && feature.type === "sketch"
              ? { ...feature, entities, constraints, faceRef: feature.faceRef ?? faceRef }
              : feature,
          ),
        };
      }
      let constraints: SketchConstraint[] = [];
      if (entity.kind === "line") {
        constraints = autoConstraintsForNewLine([], entity, []);
        entity = solveSketch([entity], constraints)[0] ?? entity;
      }
      const onFace = faceRef ? ` · face` : "";
      const sketch: SketchFeature = {
        type: "sketch",
        id: sketchId,
        name: `Esboço ${plane}${onFace}`,
        plane,
        origin: [...origin] as Vec3,
        entities: [entity],
        constraints,
        faceRef,
      };
      return { ...project, updatedAt: new Date().toISOString(), features: [...project.features, sketch] };
    });
    set({ selection: { kind: "entity", featureId: sketchId, entityId } });
  },
  updateEntity: (sketchId, entityId, patch) => {
    get().commit((project) => ({
      ...project,
      updatedAt: new Date().toISOString(),
      features: project.features.map((feature) => {
        if (feature.type !== "sketch" || feature.id !== sketchId) return feature;
        const constraints = feature.constraints ?? [];
        const entities = solveSketch(feature.entities, constraints, { entityId, patch });
        // Keep length constraints in sync with edited length
        const nextConstraints = constraints.map((constraint) => {
          if (constraint.type !== "length" || constraint.entityId !== entityId) return constraint;
          const line = entities.find((item) => item.id === entityId);
          if (!line || line.kind !== "line") return constraint;
          const value = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
          return { ...constraint, value };
        });
        return { ...feature, entities, constraints: nextConstraints };
      }),
    }));
  },
  updateFeature: (id, patch) => {
    get().commit((project) => ({
      ...project,
      updatedAt: new Date().toISOString(),
      features: project.features.map((feature) => (feature.id === id ? ({ ...feature, ...patch } as Feature) : feature)),
    }));
  },
  addFeature: (feature) => {
    get().commit((project) => ({ ...project, updatedAt: new Date().toISOString(), features: [...project.features, feature] }));
    set({ selection: { kind: "feature", featureId: feature.id }, tool: "select" });
  },
  removeSelection: () => {
    const selection = get().selection;
    if (!selection) return;
    if (selection.kind === "face" || selection.kind === "edge") {
      get().flash("Selecione o recurso na árvore para excluí-lo.");
      return;
    }
    if (selection.kind === "entity") {
      get().commit((project) => ({
        ...project,
        updatedAt: new Date().toISOString(),
        features: project.features.map((feature) =>
          feature.type === "sketch" && feature.id === selection.featureId
            ? { ...feature, entities: feature.entities.filter((entity) => entity.id !== selection.entityId) }
            : feature,
        ),
      }));
    } else {
      get().commit((project) => ({ ...project, updatedAt: new Date().toISOString(), features: withoutFeature(project, selection.featureId) }));
    }
    set({ selection: null });
  },
  moveBody: (featureId, delta) => {
    const snapped = delta.map((value) => Math.round(value * 2) / 2) as Vec3;
    if (snapped.every((value) => value === 0)) return;
    const current = get().project.features.find((feature) => feature.id === featureId);
    get().commit((project) => {
      if (current && (current.type === "box" || current.type === "cylinder" || current.type === "sphere")) {
        return {
          ...project,
          updatedAt: new Date().toISOString(),
          features: project.features.map((feature) => {
            if (feature.id !== featureId || (feature.type !== "box" && feature.type !== "cylinder" && feature.type !== "sphere")) return feature;
            const position = feature.position.map((value, index) => value + snapped[index]) as Vec3;
            return { ...feature, position };
          }),
        };
      }
      if (current?.type === "mesh-import") {
        return {
          ...project,
          updatedAt: new Date().toISOString(),
          features: project.features.map((feature) => {
            if (feature.id !== featureId || feature.type !== "mesh-import") return feature;
            return {
              ...feature,
              translation: feature.translation.map((value, index) => value + snapped[index]) as Vec3,
            };
          }),
        };
      }
      if (current?.type === "text") {
        const dx = snapped[0];
        const dy = snapped[1];
        if (dx === 0 && dy === 0 && snapped[2] === 0) return project;
        const shift = (loops: [number, number][][]) => loops.map((loop) => loop.map(([x, y]) => [x + dx, y + dy] as [number, number]));
        return {
          ...project,
          updatedAt: new Date().toISOString(),
          features: project.features.map((feature) => {
            if (feature.id !== featureId || feature.type !== "text") return feature;
            return {
              ...feature,
              position: [feature.position[0] + dx, feature.position[1] + dy] as [number, number],
              outers: shift(feature.outers),
              holes: shift(feature.holes),
            };
          }),
        };
      }
      return {
        ...project,
        updatedAt: new Date().toISOString(),
        features: [
          ...project.features,
          { type: "transform", id: uid(), name: "Mover", targetId: featureId, translation: [snapped[0], snapped[1], snapped[2]], rotation: [0, 0, 0] },
        ],
      };
    });
  },
  rotateBody: (featureId, degrees) => {
    const angle = Math.round(degrees * 10) / 10;
    if (!angle) return;
    const current = get().project.features.find((feature) => feature.id === featureId);
    get().commit((project) => {
      if (current && (current.type === "box" || current.type === "cylinder")) {
        return {
          ...project,
          updatedAt: new Date().toISOString(),
          features: project.features.map((feature) => {
            if (feature.id !== featureId || (feature.type !== "box" && feature.type !== "cylinder")) return feature;
            return { ...feature, rotation: [feature.rotation[0], feature.rotation[1], feature.rotation[2] + angle] as Vec3 };
          }),
        };
      }
      if (current?.type === "mesh-import") {
        return {
          ...project,
          updatedAt: new Date().toISOString(),
          features: project.features.map((feature) => {
            if (feature.id !== featureId || feature.type !== "mesh-import") return feature;
            return { ...feature, rotation: [feature.rotation[0], feature.rotation[1], feature.rotation[2] + angle] as Vec3 };
          }),
        };
      }
      return {
        ...project,
        updatedAt: new Date().toISOString(),
        features: [
          ...project.features,
          { type: "transform", id: uid(), name: "Girar", targetId: featureId, translation: [0, 0, 0], rotation: [0, 0, angle] },
        ],
      };
    });
    get().flash(`Girou ${angle}°.`, "ok");
  },
  sliceBody: (featureId, height, keep) => {
    get().addFeature({
      type: "slice",
      id: uid(),
      name: keep === "both" ? "Dividir corpo" : "Corte de altura",
      targetId: featureId,
      height,
      keep,
    });
    const label =
      keep === "both" ? "dividiu em dois corpos" : keep === "below" ? "manteve abaixo" : "manteve acima";
    get().flash(`Corte em Z = ${height.toFixed(1)} mm (${label}).`, "ok");
  },
  beginHoleOnFace: (featureId, anchor, normal) => {
    const placed = placementFromFace(anchor, normal);
    const draft: HoleDraft = {
      targetId: featureId,
      plane: placed.plane,
      origin: placed.origin,
      position: [Math.round(placed.position[0] * 10) / 10, Math.round(placed.position[1] * 10) / 10],
      diameter: 6,
      depth: 8,
      through: true,
      direction: placed.direction,
      normal: placed.normal,
      anchor: placed.anchor,
    };
    set({ holeDraft: draft, plane: placed.plane, panelOpen: true, tool: "hole" });
    get().flash("Furo na face. Arraste o centro, o Ø ou a profundidade. Enter confirma.", "ok");
  },
  updateHoleDraft: (patch) => {
    const current = get().holeDraft;
    if (!current) return;
    set({ holeDraft: { ...current, ...patch } });
  },
  commitHoleDraft: () => {
    const draft = get().holeDraft;
    if (!draft) return;
    if (draft.diameter <= 0) {
      get().flash("O diâmetro do furo deve ser maior que zero.", "error");
      return;
    }
    if (!draft.through && draft.depth <= 0) {
      get().flash("Informe a profundidade do furo.", "error");
      return;
    }
    get().addFeature({
      type: "hole",
      id: uid(),
      name: "Furo",
      diameter: draft.diameter,
      plane: draft.plane,
      origin: draft.origin,
      position: draft.position,
      through: draft.through,
      depth: draft.depth,
      targetId: draft.targetId,
      direction: draft.direction,
    });
    set({ holeDraft: null, tool: "select" });
    get().flash(
      draft.through
        ? `Furo passante Ø${draft.diameter.toFixed(1)} mm.`
        : `Furo Ø${draft.diameter.toFixed(1)} × ${draft.depth.toFixed(1)} mm.`,
      "ok",
    );
  },
  cancelHoleDraft: () => set({ holeDraft: null }),
  finishSketch: () => {
    const pull = latestPullSketch(get().project);
    if (!pull) {
      get().flash("Desenhe um perfil fechado antes de concluir o esboço.", "error");
      return;
    }
    set({ tool: "extrude", panelOpen: true });
    get().flash("Esboço concluído. Puxe a extrusão (E) arrastando para cima.", "ok");
  },
  importObjText: (source, fileName) => {
    try {
      const mesh = parseObj(source, fileName);
      get().addFeature({
        type: "mesh-import",
        id: uid(),
        name: mesh.name,
        positions: mesh.positions,
        indices: mesh.indices,
        translation: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: 1,
      });
      get().flash(`OBJ “${mesh.name}” importado. Arraste para mover; Shift+arrastar sobe/desce.`, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Falha ao importar OBJ.", "error");
    }
  },
  importMeshFile: (buffer, fileName) => {
    try {
      const lower = fileName.toLowerCase();
      if (lower.endsWith(".stl")) {
        get().importStlFile(buffer, fileName);
        return;
      }
      if (lower.endsWith(".step") || lower.endsWith(".stp")) {
        get().importStepFile(buffer, fileName);
        return;
      }
      const mesh = lower.endsWith(".3mf")
        ? parse3mf(buffer, fileName)
        : parseObj(new TextDecoder().decode(buffer), fileName);
      get().addFeature({
        type: "mesh-import",
        id: uid(),
        name: mesh.name,
        positions: mesh.positions,
        indices: mesh.indices,
        translation: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: 1,
      });
      get().flash(`“${mesh.name}” importado. Edite escala/giro no painel ou arraste na mesa.`, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Falha ao importar a malha.", "error");
    }
  },
  importStepFile: (buffer, fileName) => {
    try {
      const bytes = new Uint8Array(buffer);
      if (!looksLikeStep(bytes)) {
        get().flash("O arquivo não parece um STEP (ISO-10303-21).", "error");
        return;
      }
      const name = fileName.replace(/\.(step|stp)$/i, "") || "STEP importado";
      get().addFeature({
        type: "step-import",
        id: uid(),
        name,
        data: bytesToBase64(bytes),
        translation: [0, 0, 0],
        rotation: [0, 0, 0],
      });
      set({ sideTab: "timeline", panelOpen: true });
      get().flash(`STEP “${name}” importado como sólido B-Rep editável (mover/girar/boolean).`, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Falha ao importar STEP.", "error");
    }
  },
  placeText: (position) => {
    const snapped: [number, number] = [Math.round(position[0] * 2) / 2, Math.round(position[1] * 2) / 2];
    set({ textCursor: snapped });
    const project = get().project;
    const selected = get().selection;
    const chosen =
      project.features.find((feature) => feature.type === "text" && selected?.featureId === feature.id) ??
      [...project.features].reverse().find((feature) => feature.type === "text");
    if (!chosen || chosen.type !== "text") return;
    const dx = snapped[0] - chosen.position[0];
    const dy = snapped[1] - chosen.position[1];
    if (dx === 0 && dy === 0) return;
    const shift = (loops: [number, number][][]) => loops.map((loop) => loop.map(([x, y]) => [x + dx, y + dy] as [number, number]));
    get().updateFeature(chosen.id, { position: snapped, outers: shift(chosen.outers), holes: shift(chosen.holes) });
  },
  booleanOp: (operation) => {
    const bodies = get().model?.bodies ?? [];
    if (bodies.length < 2) {
      get().flash("Crie dois sólidos antes de unir ou subtrair.", "error");
      return;
    }
    const owners = bodies.map((body) => body.featureId);
    const selected = get().selection?.featureId;
    const targetId = selected && owners.includes(selected) ? selected : owners[owners.length - 2];
    const toolId = [...owners].reverse().find((id) => id !== targetId);
    if (!toolId) return;
    get().addFeature({
      type: "boolean",
      id: uid(),
      name: operation === "fuse" ? "União" : "Subtração",
      operation,
      targetId,
      toolId,
    });
  },
  newProject: () => {
    setLastProjectId(null);
    set({
      project: createProject(),
      past: [],
      future: [],
      dirty: false,
      selection: null,
      model: null,
      tool: "select",
      sideTab: "sculta",
      panelOpen: true,
      plane: "XY",
      sketchOrigin: [0, 0, 0],
    });
  },
  closeProject: () => {
    setLastProjectId(null);
    set({
      project: createProject(),
      past: [],
      future: [],
      dirty: false,
      selection: null,
      model: null,
      tool: "select",
      sideTab: "sculta",
      panelOpen: true,
      plane: "XY",
      sketchOrigin: [0, 0, 0],
    });
    get().flash("Projeto fechado. A cópia salva continua na biblioteca.");
  },
  openProject: (project) => {
    setLastProjectId(project.id);
    set({
      project,
      past: [],
      future: [],
      dirty: false,
      selection: null,
      model: null,
      libraryOpen: false,
      tool: "select",
      sideTab: project.features.length > 0 ? "timeline" : "import",
      panelOpen: true,
    });
  },
  save: async () => {
    const project = { ...get().project, updatedAt: new Date().toISOString() };
    set({ project });
    upsertProject(project);
    setLastProjectId(project.id);
    set({ dirty: false });
    downloadProjectFile(project);
    const cloud = await pushProject(project);
    if (cloud.status === "saved") get().flash("Arquivo .bobinou.json baixado. Também ficou neste navegador e na nuvem.", "ok");
    else if (cloud.status === "error") get().flash(`Arquivo .bobinou.json baixado. Nuvem: ${cloud.message}`, "error");
    else get().flash("Arquivo .bobinou.json baixado. Guarde-o no computador. Uma cópia ficou neste navegador.", "ok");
  },
  pullExtrude: (distance) => {
    const height = Math.max(0.5, Math.round(distance * 10) / 10);
    const project = get().project;
    const pull = latestPullSketch(project);
    if (!pull) {
      get().flash("Desenhe um retângulo, círculo ou perfil fechado antes de puxar.", "error");
      return;
    }
    const faceRef = pull.sketch.faceRef;
    const op = faceRef ? "cut" : "new";
    const existing = project.features.find(
      (feature) => feature.type === "extrude" && feature.sketchId === pull.sketch.id && feature.operation === op,
    );
    if (existing && existing.type === "extrude") {
      get().updateFeature(existing.id, { distance: height });
      get().flash(`Extrusão puxada para ${height.toFixed(1)} mm.`, "ok");
      return;
    }
    // Into the solid when sketching on a face: cut along −normal.
    let direction: 1 | -1 = 1;
    if (faceRef?.normal) {
      const n = faceRef.normal;
      const planeN =
        pull.sketch.plane === "XY" ? ([0, 0, 1] as Vec3) : pull.sketch.plane === "XZ" ? ([0, 1, 0] as Vec3) : ([1, 0, 0] as Vec3);
      const into = n[0] * planeN[0] + n[1] * planeN[1] + n[2] * planeN[2];
      direction = into > 0 ? -1 : 1;
    }
    get().addFeature({
      type: "extrude",
      id: uid(),
      name: faceRef ? "Corte na face" : "Extrusão",
      sketchId: pull.sketch.id,
      distance: height,
      direction,
      operation: op,
      targetId: faceRef?.featureId,
    });
    get().flash(
      faceRef
        ? `Corte de ${height.toFixed(1)} mm a partir da face.`
        : `Perfil puxado ${height.toFixed(1)} mm. A medida continua editável.`,
      "ok",
    );
  },
  pullFace: (featureId, distance, normal) => {
    const project = get().project;
    const feature = project.features.find((item) => item.id === featureId);
    if (!feature) {
      get().flash("Selecione uma face de extrusão ou caixa.", "error");
      return;
    }
    if (feature.type === "box") {
      const n = normal ?? ([0, 0, 1] as Vec3);
      const vertical = Math.abs(n[2]) >= 0.6;
      const delta = vertical ? distance - feature.height : distance;
      const patch = pushBoxFace(feature, n, delta);
      if (!patch) {
        get().flash("Não deu para deslocar essa face da caixa.", "error");
        return;
      }
      get().updateFeature(featureId, patch);
      return;
    }
    if (feature.type !== "extrude") {
      get().flash("Esta face não pertence a uma extrusão ou caixa editável.", "error");
      return;
    }
    const vertical = !normal || Math.abs(normal[2]) >= 0.6;
    if (vertical) {
      const next = Math.max(0.5, Math.round(distance * 10) / 10);
      get().updateFeature(featureId, { distance: next });
      return;
    }
    const sketch = project.features.find((item) => item.id === feature.sketchId && item.type === "sketch");
    const rect = sketch?.type === "sketch" ? sketch.entities.find((entity) => entity.kind === "rectangle") : undefined;
    if (!sketch || sketch.type !== "sketch" || sketch.plane !== "XY" || !rect || rect.kind !== "rectangle") {
      get().flash("A face lateral só empurra um retângulo no plano XY.", "error");
      return;
    }
    const patch = lateralPatch(rect, normal, distance);
    if (!patch) {
      get().flash("Não deu para deslocar essa face.", "error");
      return;
    }
    get().updateEntity(sketch.id, rect.id, patch);
  },
  toggleSuppressed: (featureId) => {
    get().commit((project) => ({
      ...project,
      updatedAt: new Date().toISOString(),
      features: project.features.map((feature) => (feature.id === featureId ? { ...feature, suppressed: !feature.suppressed } : feature)),
    }));
  },
  applyTemplate: async (kind, params) => {
    try {
      const { replace, ...rest } = params ?? {};
      const built = await buildTemplate(kind, rest);
      const empty = get().project.features.length === 0;
      const useReplace = Boolean(replace) || empty;
      get().commit((project) => ({
        ...project,
        name: useReplace ? built.name : project.name,
        updatedAt: new Date().toISOString(),
        features: useReplace ? built.features : [...project.features, ...built.features],
      }));
      set({
        tool: "select",
        selection: {
          kind: "feature",
          featureId: built.features.find((f) => f.type === "extrude" || f.type === "box")?.id ?? built.features[0].id,
        },
        modelsOpen: false,
        panelOpen: true,
        sideTab: "timeline",
      });
      get().flash(built.summary, "ok");
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Não foi possível gerar o modelo.", "error");
    }
  },
  applyPrintKeychain: async (params) => {
    try {
      const { replace, ...rest } = params ?? {};
      const built = await buildPrintKeychain(rest);
      applyPrintBuilt(get, set, built, Boolean(replace));
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Não foi possível gerar o chaveiro.", "error");
    }
  },
  applyPrintBatch: async (names, params) => {
    try {
      const { replace, ...rest } = params ?? {};
      const built = await buildPrintKeychainBatch(names, rest);
      applyPrintBuilt(get, set, built, Boolean(replace));
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Não foi possível gerar o lote.", "error");
    }
  },
  applyQrTag: async (params) => {
    try {
      const { replace, ...rest } = params ?? {};
      const built = await buildQrTag(rest);
      applyPrintBuilt(get, set, built, Boolean(replace));
    } catch (error) {
      get().flash(error instanceof Error ? error.message : "Não foi possível gerar o QR.", "error");
    }
  },
  deleteProject: (id) => {
    deleteStoredProject(id);
    if (get().project.id === id) get().newProject();
  },
  ask: (title, run) => set({ confirm: { title, run } }),
  clearConfirm: () => set({ confirm: null }),
}));

function applyPrintBuilt(
  get: () => {
    project: ProjectFile;
    commit: (fn: (project: ProjectFile) => ProjectFile) => void;
    flash: (message: string, tone?: "info" | "ok" | "error") => void;
  },
  set: (partial: Record<string, unknown>) => void,
  built: { name: string; features: Feature[]; summary: string },
  replace: boolean,
): void {
  const empty = get().project.features.length === 0;
  const useReplace = replace || empty;
  get().commit((project) => ({
    ...project,
    name: useReplace ? built.name : project.name,
    updatedAt: new Date().toISOString(),
    features: useReplace ? built.features : [...project.features, ...built.features],
  }));
  set({
    tool: "select",
    selection: {
      kind: "feature",
      featureId:
        built.features.find((f) => f.type === "extrude" || f.type === "text" || f.type === "box")?.id ??
        built.features[0].id,
    },
    modelsOpen: false,
    panelOpen: true,
    sideTab: "timeline",
  });
  get().flash(built.summary, "ok");
}

export function guardUnsaved(run: () => void): void {
  const { dirty, ask } = useEditor.getState();
  if (!dirty) {
    run();
    return;
  }
  ask("Há alterações não salvas. Deseja descartá-las e continuar?", run);
}

const BODY_FEATURE_TYPES = new Set([
  "extrude",
  "box",
  "cylinder",
  "sphere",
  "revolve",
  "loft",
  "boolean",
  "text",
  "shell",
  "fillet",
  "chamfer",
  "mirror",
  "pattern",
  "circular-pattern",
  "transform",
  "hole",
  "step-import",
]);

/** Prefer mesh body id; fall back to the last solid-producing feature in the tree. */
export function lastBodyId(): string | undefined {
  const state = useEditor.getState();
  const fromMesh = state.model?.bodies.at(-1)?.featureId;
  if (fromMesh) return fromMesh;
  for (let index = state.project.features.length - 1; index >= 0; index -= 1) {
    const feature = state.project.features[index];
    if (feature.suppressed) continue;
    if (BODY_FEATURE_TYPES.has(feature.type) && feature.type !== "sketch") {
      if (feature.type === "hole" || feature.type === "fillet" || feature.type === "chamfer" || feature.type === "shell" || feature.type === "mirror" || feature.type === "pattern" || feature.type === "circular-pattern" || feature.type === "transform") {
        if ("targetId" in feature && feature.targetId) return feature.targetId;
      }
      return feature.id;
    }
  }
  return undefined;
}

/** Reactive body target for create panels (re-renders when the mesh or tree changes). */
export function useLastBodyId(): string | undefined {
  const meshId = useEditor((state) => state.model?.bodies.at(-1)?.featureId);
  const featureFallback = useEditor((state) => {
    for (let index = state.project.features.length - 1; index >= 0; index -= 1) {
      const feature = state.project.features[index];
      if (feature.suppressed) continue;
      if (feature.type === "extrude" || feature.type === "box" || feature.type === "cylinder" || feature.type === "sphere" || feature.type === "revolve" || feature.type === "loft" || feature.type === "boolean" || feature.type === "text") {
        return feature.id;
      }
      if (
        (feature.type === "shell" || feature.type === "fillet" || feature.type === "chamfer" || feature.type === "mirror" || feature.type === "pattern" || feature.type === "circular-pattern" || feature.type === "transform" || feature.type === "hole") &&
        "targetId" in feature
      ) {
        return feature.targetId;
      }
    }
    return undefined;
  });
  return meshId ?? featureFallback;
}

export const ORIGIN: Vec3 = [0, 0, 0];
