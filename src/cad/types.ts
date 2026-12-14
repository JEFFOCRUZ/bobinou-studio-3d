export const PROJECT_VERSION = 1 as const;

export type Vec3 = [number, number, number];
export type PlaneId = "XY" | "XZ" | "YZ";
export type BooleanOp = "fuse" | "cut" | "common";
export type ExtrudeOp = "new" | "add" | "cut";

export type LineEntity = {
  kind: "line";
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type RectangleEntity = {
  kind: "rectangle";
  id: string;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
};

export type CircleEntity = {
  kind: "circle";
  id: string;
  cx: number;
  cy: number;
  radius: number;
};

export type PolygonEntity = {
  kind: "polygon";
  id: string;
  cx: number;
  cy: number;
  radius: number;
  sides: number;
};

export type EllipseEntity = {
  kind: "ellipse";
  id: string;
  cx: number;
  cy: number;
  major: number;
  minor: number;
};

export type ArcEntity = {
  kind: "arc";
  id: string;
  cx: number;
  cy: number;
  radius: number;
  startAngle: number;
  endAngle: number;
};

export type SketchEntity = LineEntity | RectangleEntity | CircleEntity | PolygonEntity | EllipseEntity | ArcEntity;

export type SketchConstraint =
  | { id: string; type: "horizontal"; entityId: string }
  | { id: string; type: "vertical"; entityId: string }
  | { id: string; type: "length"; entityId: string; value: number }
  | { id: string; type: "radius"; entityId: string; value: number }
  | {
      id: string;
      type: "coincident";
      a: { entityId: string; end: "start" | "end" };
      b: { entityId: string; end: "start" | "end" };
    }
  | { id: string; type: "parallel"; aId: string; bId: string }
  | { id: string; type: "equal"; aId: string; bId: string };

export type SketchFeature = {
  type: "sketch";
  id: string;
  name: string;
  plane: PlaneId;
  origin: Vec3;
  entities: SketchEntity[];
  /** 2D constraints solved when entities change. */
  constraints?: SketchConstraint[];
  /** Optional solid face this sketch was started on (for UI / rebuild origin). */
  faceRef?: { featureId: string; faceId?: number; normal: Vec3 };
};

export type ExtrudeFeature = {
  type: "extrude";
  id: string;
  name: string;
  sketchId: string;
  distance: number;
  direction: 1 | -1;
  operation: ExtrudeOp;
  targetId?: string;
};

export type HoleFeature = {
  type: "hole";
  id: string;
  name: string;
  diameter: number;
  plane: PlaneId;
  origin: Vec3;
  position: [number, number];
  through: boolean;
  depth: number;
  targetId?: string;
  /** Cut direction along the plane normal. Default 1. Use -1 when placing from an outward face. */
  direction?: 1 | -1;
};

export type BoxFeature = {
  type: "box";
  id: string;
  name: string;
  width: number;
  depth: number;
  height: number;
  position: Vec3;
  rotation: Vec3;
};

export type CylinderFeature = {
  type: "cylinder";
  id: string;
  name: string;
  radius: number;
  height: number;
  position: Vec3;
  rotation: Vec3;
};

export type SphereFeature = {
  type: "sphere";
  id: string;
  name: string;
  radius: number;
  position: Vec3;
};

export type BooleanFeature = {
  type: "boolean";
  id: string;
  name: string;
  operation: BooleanOp;
  targetId: string;
  toolId: string;
};

export type TransformFeature = {
  type: "transform";
  id: string;
  name: string;
  targetId: string;
  translation: Vec3;
  rotation: Vec3;
};

export type FilletFeature = {
  type: "fillet";
  id: string;
  name: string;
  targetId: string;
  radius: number;
  /** Midpoint of the edge to round. Absent means every edge. */
  anchor?: Vec3;
};

export type ChamferFeature = {
  type: "chamfer";
  id: string;
  name: string;
  targetId: string;
  distance: number;
  anchor?: Vec3;
};

export type RevolveFeature = {
  type: "revolve";
  id: string;
  name: string;
  sketchId: string;
  axis: "X" | "Y" | "Z";
  /** Graus. 360 é uma volta completa. */
  angle: number;
};

export type MirrorFeature = {
  type: "mirror";
  id: string;
  name: string;
  targetId: string;
  plane: PlaneId;
  keepOriginal: boolean;
};

export type PatternFeature = {
  type: "pattern";
  id: string;
  name: string;
  targetId: string;
  axis: "X" | "Y" | "Z";
  count: number;
  spacing: number;
};

export type LoftFeature = {
  type: "loft";
  id: string;
  name: string;
  baseSketchId: string;
  topSketchId: string;
};

export type CircularPatternFeature = {
  type: "circular-pattern";
  id: string;
  name: string;
  targetId: string;
  axis: "X" | "Y" | "Z";
  count: number;
};

export type ShellFeature = {
  type: "shell";
  id: string;
  name: string;
  targetId: string;
  thickness: number;
  openTop: boolean;
};

export type TextFeature = {
  type: "text";
  id: string;
  name: string;
  text: string;
  size: number;
  depth: number;
  plane: PlaneId;
  position: [number, number];
  operation: "new" | "add" | "cut";
  targetId?: string;
  outers: [number, number][][];
  holes: [number, number][][];
  /** Padding around glyph bbox to build a plate (mm). 0 = letters only. */
  border?: number;
  /** Diameter of keychain ring hole when border > 0. */
  borderHole?: number;
};

/** Cut a solid with a horizontal plane at Z = height. keep "both" = dividir corpo. */
export type SliceFeature = {
  type: "slice";
  id: string;
  name: string;
  targetId: string;
  height: number;
  keep: "below" | "above" | "both";
};

/** Imported triangle mesh (OBJ/3MF). Not a B-Rep solid — move/rotate/scale/export STL only. */
export type MeshImportFeature = {
  type: "mesh-import";
  id: string;
  name: string;
  positions: number[];
  indices: number[];
  translation: Vec3;
  rotation: Vec3;
  /** Uniform scale. Defaults to 1. */
  scale?: number;
};

/** Imported STEP solid (B-Rep). Bytes stored as base64; rebuilt each regeneration. */
export type StepImportFeature = {
  type: "step-import";
  id: string;
  name: string;
  data: string;
  translation: Vec3;
  rotation: Vec3;
};

export type Feature = (
  | SketchFeature
  | ExtrudeFeature
  | HoleFeature
  | BoxFeature
  | CylinderFeature
  | SphereFeature
  | BooleanFeature
  | TransformFeature
  | FilletFeature
  | ChamferFeature
  | ShellFeature
  | RevolveFeature
  | MirrorFeature
  | PatternFeature
  | CircularPatternFeature
  | LoftFeature
  | TextFeature
  | SliceFeature
  | MeshImportFeature
  | StepImportFeature
) & { suppressed?: boolean };

export type ProjectFile = {
  version: typeof PROJECT_VERSION;
  /** Arquivo de projeto editável. O STL é só a malha de impressão. */
  format?: "bobinou-studio";
  id: string;
  name: string;
  units: "mm";
  features: Feature[];
  /** Script Sculta-Pipe (motor WASM) — fonte editável da peça gerada por IA/colar. */
  scultaScript?: string;
  /** Histórico de scripts Sculta para desfazer iterações no painel. */
  scultaHistory?: string[];
  /** Último log do motor (WT/NM/volume). */
  scultaLastLog?: string;
  createdAt: string;
  updatedAt: string;
};

export type FaceGroup = { start: number; count: number; faceId: number };

export type BodyMesh = {
  featureId: string;
  name: string;
  featureIds: string[];
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  faceGroups: FaceGroup[];
  edgePositions: Float32Array;
  edgeIds: Int32Array;
};

export type BBox = { min: Vec3; max: Vec3 };

export type FeatureError = { featureId: string; message: string };

export type RebuildResult = {
  bodies: BodyMesh[];
  bbox: BBox | null;
  volume: number;
  errors: FeatureError[];
};

export type Selection =
  | { kind: "feature"; featureId: string }
  | { kind: "entity"; featureId: string; entityId: string }
  | { kind: "face"; featureId: string; faceId: number; anchor?: Vec3; normal?: Vec3 }
  | { kind: "edge"; featureId: string; edgeId: number; anchor: Vec3 };

export type Tool =
  | "select"
  | "line"
  | "rectangle"
  | "circle"
  | "extrude"
  | "hole"
  | "box"
  | "cylinder"
  | "sphere"
  | "fuse"
  | "cut"
  | "move"
  | "rotate"
  | "fillet"
  | "chamfer"
  | "shell"
  | "revolve"
  | "mirror"
  | "pattern"
  | "circular"
  | "polygon"
  | "ellipse"
  | "arc"
  | "angle"
  | "loft"
  | "text"
  | "slice";

export type EvalResult = {
  bbox: BBox | null;
  volume: number;
  errors: FeatureError[];
  bodyCount: number;
  bodyIds: string[];
};
