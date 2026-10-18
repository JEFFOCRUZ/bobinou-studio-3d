import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ViewHelper } from "three/examples/jsm/helpers/ViewHelper.js";
import { softAxisSnap, snapUv, type SketchEdge } from "../cad/snap";
import { planeToWorld, planeNormal, snapMm, worldToPlane } from "../cad/planes";
import type { BBox, BodyMesh, PlaneId, Selection, Tool, Vec3 } from "../cad/types";
import type { ProfileBounds } from "../cad/sketch";
import type { PreviewSegment } from "../cad/preview";
import type { HoleDraft } from "../store/editor";
import { createTransformGizmo, pickGizmoHandle, placeGizmo, setGizmoVisible, type GizmoHandle } from "./transformGizmo";

export type ViewName = "front" | "top" | "right" | "iso";

export type ViewportHandlers = {
  tool: () => Tool;
  plane: () => PlaneId;
  sketchOrigin: () => Vec3;
  onSelect: (selection: Selection | null) => void;
  onRectangle: (value: { centerX: number; centerY: number; width: number; height: number }) => void;
  onCircle: (value: { cx: number; cy: number; radius: number }) => void;
  onLine: (value: { x1: number; y1: number; x2: number; y2: number }) => void;
  onLabel: (label: { text: string; x: number; y: number } | null) => void;
  onMoveBody: (featureId: string, delta: Vec3) => void;
  onRotateBody: (featureId: string, degrees: number) => void;
  onSketchPlane: (plane: PlaneId) => void;
  onContextMenu: (payload: { x: number; y: number; featureId: string | null }) => void;
  pullInfo: () => { plane: PlaneId; bounds: ProfileBounds; distance: number } | null;
  onPull: (distance: number) => void;
  onPlaceText: (position: [number, number]) => void;
  sketchPoints: () => [number, number][];
  sketchEdges: () => { vertices: [number, number][]; mids: [number, number][]; edges: SketchEdge[] };
  wireframe: () => boolean;
  bodyOpacity: () => number;
  sectionHeight: () => number | null;
  extrudeDistance: (featureId: string) => number | null;
  /** Distance for pullable faces — extrude height or box height along Z. */
  pullableDistance: (featureId: string) => number | null;
  onPullFace: (featureId: string, value: number, normal: Vec3) => void;
  holeDraft: () => HoleDraft | null;
  onBeginHole: (featureId: string, anchor: Vec3, normal: Vec3) => void;
  onUpdateHoleDraft: (patch: Partial<HoleDraft>) => void;
  onCommitHole: () => void;
  selectedBody: () => { featureId: string; center: Vec3; size: number } | null;
};

type Drag = { kind: "rectangle" | "circle" | "line"; start: [number, number]; pointer: number };
type BodyDrag = {
  featureId: string;
  pointer: number;
  plane: THREE.Plane;
  start: THREE.Vector3;
  group: THREE.Group;
  mode: "xy" | "z";
  startY: number;
  mmPerPx: number;
};
type PullDrag = { pointer: number; startY: number; startDistance: number; mmPerPx: number; distance: number };
type TextDrag = { pointer: number };
type FacePull = { pointer: number; featureId: string; startY: number; startDistance: number; mmPerPx: number; value: number; moved: boolean; normal: Vec3 };
type ClickRestore = { x: number; y: number; position: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3 };
type GizmoDrag = {
  pointer: number;
  handle: GizmoHandle;
  featureId: string;
  start: THREE.Vector3;
  origin: THREE.Vector3;
  mmPerPx: number;
  startAngle: number;
  startClientY: number;
  total: THREE.Vector3;
  totalRot: number;
  plane: THREE.Plane;
};
type HoleHandle = "move" | "diameter" | "depth";
type HoleDrag = {
  pointer: number;
  handle: HoleHandle;
  startUv: [number, number];
  startDiameter: number;
  startDepth: number;
  startClient: { x: number; y: number };
  mmPerPx: number;
};

export type ViewportApi = {
  setBodies: (bodies: BodyMesh[], selection: Selection | null) => void;
  setSketches: (segments: PreviewSegment[]) => void;
  setPlane: (plane: PlaneId, showPlanes: boolean) => void;
  setView: (view: ViewName) => void;
  fit: (bbox: BBox | null) => void;
  setOrtho: (enabled: boolean) => void;
  setSection: (height: number | null) => void;
  setBodyOpacity: (opacity: number) => void;
  dispose: () => void;
};

export function createViewport(host: HTMLElement, handlers: ViewportHandlers): ViewportApi {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8eaed);

  const perspective = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);
  perspective.up.set(0, 0, 1);
  perspective.position.set(140, -160, 110);

  const ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 5000);
  ortho.up.set(0, 0, 1);
  ortho.position.copy(perspective.position);

  let active: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspective;
  let orthoEnabled = false;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: false,
  });
  if (!renderer.getContext()) {
    renderer.dispose();
    throw new Error("Não foi possível criar o contexto WebGL.");
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0xe8eaed, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  host.appendChild(renderer.domElement);

  const controls = new OrbitControls(active, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minDistance = 8;
  controls.maxDistance = 2500;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  controls.update();

  scene.add(new THREE.HemisphereLight(0xf5f7fa, 0x8a9099, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.55);
  key.position.set(90, -140, 180);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xd8dde6, 0.6);
  fill.position.set(-120, 90, 40);
  scene.add(fill);

  const gridMajor = makeGrid(10, 200, 0xb7bcc4, 0.95);
  const gridMinor = makeGrid(1, 200, 0xd5d8de, 0.9);
  scene.add(gridMajor, gridMinor);
  scene.add(makeAxes());

  const bodyGroup = new THREE.Group();
  const sketchGroup = new THREE.Group();
  const draftGroup = new THREE.Group();
  const planeGroup = new THREE.Group();
  const gizmo = createTransformGizmo();
  setGizmoVisible(gizmo, false);
  scene.add(bodyGroup, sketchGroup, draftGroup, planeGroup, gizmo);
  buildPlanes(planeGroup);

  const helper = new ViewHelper(active, renderer.domElement);
  helper.center.copy(controls.target);

  const raycaster = new THREE.Raycaster();
  let bodies: BodyMesh[] = [];
  let meshes: THREE.Mesh[] = [];
  let drag: Drag | null = null;
  let bodyDrag: BodyDrag | null = null;
  let pullDrag: PullDrag | null = null;
  let textDrag: TextDrag | null = null;
  let facePull: FacePull | null = null;
  let gizmoDrag: GizmoDrag | null = null;
  let holeDrag: HoleDrag | null = null;
  let restore: ClickRestore | null = null;
  let frame = 0;
  let disposed = false;
  const clock = new THREE.Clock();
  let lastSelection: Selection | null = null;
  let holePreviewKey = "";
  let sectionHeight: number | null = handlers.sectionHeight();
  let bodyOpacity = handlers.bodyOpacity();
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

  function resize() {
    const width = host.clientWidth || 1;
    const height = host.clientHeight || 1;
    perspective.aspect = width / height;
    perspective.updateProjectionMatrix();
    syncOrthoFrustum();
    renderer.setSize(width, height, false);
  }

  function syncOrthoFrustum() {
    const width = host.clientWidth || 1;
    const height = host.clientHeight || 1;
    const distance = Math.max(perspective.position.distanceTo(controls.target), 10);
    const span = 2 * Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)) * distance;
    ortho.top = span / 2;
    ortho.bottom = -span / 2;
    ortho.left = (-span / 2) * (width / height);
    ortho.right = (span / 2) * (width / height);
    ortho.updateProjectionMatrix();
  }

  function drawingTool(tool: Tool): tool is Drag["kind"] {
    return tool === "rectangle" || tool === "circle" || tool === "line";
  }

  function syncMouse(tool: Tool) {
    const drafting = drawingTool(tool) || tool === "hole" || tool === "extrude" || Boolean(gizmoDrag) || Boolean(holeDrag);
    controls.mouseButtons.LEFT = drafting ? null : THREE.MOUSE.ROTATE;
  }

  function refreshGizmo() {
    const tool = handlers.tool();
    const selected = handlers.selectedBody();
    const show = Boolean(selected) && (tool === "select" || tool === "move" || tool === "rotate") && !handlers.holeDraft();
    setGizmoVisible(gizmo, show);
    if (show && selected) placeGizmo(gizmo, selected.center, selected.size);
  }

  function showHolePreview(draft: HoleDraft) {
    clearGroup(draftGroup);
    const radius = Math.max(draft.diameter / 2, 0.2);
    const depth = draft.through ? Math.max(draft.depth, 12) : Math.max(draft.depth, 0.4);
    const normal = new THREE.Vector3(...draft.normal);
    const anchor = planeToWorld(draft.plane, draft.origin, draft.position);
    const start = new THREE.Vector3(...anchor).add(normal.clone().multiplyScalar(-0.05));
    const center = start.clone().add(normal.clone().multiplyScalar(depth / 2));

    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, depth, 32, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xe24b4b,
        transparent: true,
        opacity: 0.42,
        roughness: 0.55,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    cyl.position.copy(center);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
    draftGroup.add(cyl);

    const rim = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(radius - 0.15, 0.05), radius + 0.05, 48),
      new THREE.MeshBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }),
    );
    rim.position.set(...anchor);
    rim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
    draftGroup.add(rim);

    // Move handle (blue crosshair)
    const move = makeHandleDisc(0x2f6fed, 0.55);
    move.position.set(...anchor);
    move.quaternion.copy(rim.quaternion);
    move.userData = { holeHandle: "move" satisfies HoleHandle };
    draftGroup.add(move);

    // Diameter handle on rim
    const tangent = new THREE.Vector3(1, 0, 0);
    if (Math.abs(normal.dot(tangent)) > 0.9) tangent.set(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(normal, tangent).normalize().multiplyScalar(radius);
    const dia = makeHandleDisc(0xffffff, 0.4);
    dia.position.set(anchor[0] + side.x, anchor[1] + side.y, anchor[2] + side.z);
    dia.userData = { holeHandle: "diameter" satisfies HoleHandle };
    draftGroup.add(dia);

    // Depth arrow at far end
    const tip = start.clone().add(normal.clone().multiplyScalar(depth));
    const depthHandle = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.4, 10),
      new THREE.MeshBasicMaterial({ color: 0x8a9099, depthTest: false }),
    );
    depthHandle.position.copy(tip);
    depthHandle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
    depthHandle.userData = { holeHandle: "depth" satisfies HoleHandle };
    draftGroup.add(depthHandle);
  }

  function makeHandleDisc(color: number, radius: number): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.CircleGeometry(radius, 20),
      new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }),
    );
  }

  function pickHoleHandle(event: PointerEvent): HoleHandle | null {
    if (!handlers.holeDraft()) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    const hits = raycaster.intersectObjects(draftGroup.children, true);
    for (const hit of hits) {
      const handle = hit.object.userData.holeHandle as HoleHandle | undefined;
      if (handle) return handle;
    }
    return null;
  }

  function planePoint(event: PointerEvent): [number, number] | null {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    const plane = handlers.plane();
    const sketchOrigin = handlers.sketchOrigin();
    const normal = new THREE.Vector3(...planeNormal(plane));
    const denom = raycaster.ray.direction.dot(normal);
    if (Math.abs(denom) < 1e-6) return null;
    const planePointWorld = new THREE.Vector3(...sketchOrigin);
    const t = planePointWorld.clone().sub(raycaster.ray.origin).dot(normal) / denom;
    if (t < 0) return null;
    const world = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(t));
    const uv = worldToPlane(plane, sketchOrigin, [world.x, world.y, world.z]);
    return snapToSketch(uv);
  }

  function snapToSketch(uv: [number, number]): [number, number] {
    const targets = handlers.sketchEdges();
    const points = handlers.sketchPoints();
    const snapped = snapUv(uv, {
      vertices: targets.vertices.length > 0 ? targets.vertices : points,
      mids: targets.mids,
      edges: targets.edges,
      grid: 1,
      tol: 1.25,
    });
    return snapped.uv;
  }

  function screenOf(point: Vec3): { x: number; y: number } | null {
    const projected = new THREE.Vector3(...point).project(active);
    if (projected.z > 1) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    return { x: (projected.x * 0.5 + 0.5) * rect.width, y: (-projected.y * 0.5 + 0.5) * rect.height };
  }

  function replaceLines(group: THREE.Group, segments: { points: Vec3[]; color: number }[]) {
    clearGroup(group);
    for (const segment of segments) {
      const geometry = new THREE.BufferGeometry().setFromPoints(segment.points.map((point) => new THREE.Vector3(...point)));
      const material = new THREE.LineBasicMaterial({ color: segment.color, transparent: true, opacity: 0.95 });
      group.add(new THREE.Line(geometry, material));
    }
  }

  function updateDraft(current: [number, number]) {
    if (!drag) return;
    const plane = handlers.plane();
    const origin = handlers.sketchOrigin();
    const start = drag.start;
    if (drag.kind === "line") {
      const axis = softAxisSnap(start, current);
      replaceLines(draftGroup, [{ points: linePoints(plane, origin, start, axis), color: 0x2f6fed }]);
      const mid = screenOf(planeToWorldSafe(plane, origin, [(start[0] + axis[0]) / 2, (start[1] + axis[1]) / 2]));
      const length = Math.hypot(axis[0] - start[0], axis[1] - start[1]);
      const hv = axis[1] === start[1] ? " H" : axis[0] === start[0] ? " V" : "";
      handlers.onLabel(mid ? { text: `${length.toFixed(0)} mm${hv}`, x: mid.x, y: mid.y } : null);
      return;
    }
    if (drag.kind === "circle") {
      const radius = Math.hypot(current[0] - start[0], current[1] - start[1]);
      replaceLines(draftGroup, [{ points: circlePoints(plane, origin, start, radius), color: 0x2f6fed }]);
      const mid = screenOf(planeToWorldSafe(plane, origin, start));
      handlers.onLabel(mid ? { text: `Ø ${ (radius * 2).toFixed(0) } mm`, x: mid.x, y: mid.y } : null);
      return;
    }
    replaceLines(draftGroup, [{ points: rectPoints(plane, origin, start, current), color: 0x2f6fed }]);
    const center: [number, number] = [(start[0] + current[0]) / 2, (start[1] + current[1]) / 2];
    const mid = screenOf(planeToWorldSafe(plane, origin, center));
    handlers.onLabel(mid ? { text: `${Math.abs(current[0] - start[0]).toFixed(0)} × ${Math.abs(current[1] - start[1]).toFixed(0)} mm`, x: mid.x, y: mid.y } : null);
  }

  function commitDrag(current: [number, number]) {
    if (!drag) return;
    const start = drag.start;
    if (drag.kind === "line") {
      const end = softAxisSnap(start, current);
      if (Math.hypot(end[0] - start[0], end[1] - start[1]) >= 0.5) {
        handlers.onLine({ x1: start[0], y1: start[1], x2: end[0], y2: end[1] });
      }
    } else if (drag.kind === "circle") {
      const radius = Math.hypot(current[0] - start[0], current[1] - start[1]);
      if (radius >= 0.5) handlers.onCircle({ cx: start[0], cy: start[1], radius });
    } else {
      const width = Math.abs(current[0] - start[0]);
      const height = Math.abs(current[1] - start[1]);
      if (width >= 0.5 && height >= 0.5) {
        handlers.onRectangle({ centerX: (start[0] + current[0]) / 2, centerY: (start[1] + current[1]) / 2, width, height });
      }
    }
    clearGroup(draftGroup);
    handlers.onLabel(null);
  }

  function pick(event: PointerEvent) {
    if (helper.handleClick(event)) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    const edge = nearestEdge(event);
    if (edge && (!hit || edge.distance < 14)) {
      handlers.onSelect({ kind: "edge", featureId: edge.featureId, edgeId: edge.edgeId, anchor: edge.anchor });
      return;
    }
    const planeHit = raycaster.intersectObjects(planeGroup.children, false)[0];
    const planeIndex = planeHit ? planeGroup.children.indexOf(planeHit.object) : -1;
    if (planeIndex >= 0 && !hit) {
      const names: PlaneId[] = ["XY", "XZ", "YZ"];
      const tool = handlers.tool();
      if (tool === "select" || tool === "move" || tool === "rotate" || tool === "slice") {
        handlers.onSelect(null);
        return;
      }
      handlers.onSketchPlane(names[planeIndex]);
      return;
    }
    if (!hit || hit.faceIndex == null) {
      handlers.onSelect(null);
      return;
    }
    const mesh = hit.object as THREE.Mesh;
    const featureId = String(mesh.userData.featureId ?? "");
    const groups = (mesh.userData.faceGroups ?? []) as BodyMesh["faceGroups"];
    const indexStart = hit.faceIndex * 3;
    const group = groups.find((item) => indexStart >= item.start && indexStart < item.start + item.count);
    if (group && hit) {
      const frame = faceFrame(hit);
      handlers.onSelect({ kind: "face", featureId, faceId: group.faceId, anchor: frame?.anchor, normal: frame?.normal });
    }
    else handlers.onSelect({ kind: "feature", featureId });
  }

  function nearestEdge(event: PointerEvent): { featureId: string; edgeId: number; distance: number; anchor: Vec3 } | null {
    const rect = renderer.domElement.getBoundingClientRect();
    const click = new THREE.Vector2(event.clientX - rect.left, event.clientY - rect.top);
    let best: { featureId: string; edgeId: number; distance: number; anchor: Vec3 } | null = null;
    for (const body of bodies) {
      const positions = body.edgePositions;
      for (let index = 0; index < body.edgeIds.length; index += 1) {
        const ax = positions[index * 6];
        const ay = positions[index * 6 + 1];
        const az = positions[index * 6 + 2];
        const bx = positions[index * 6 + 3];
        const by = positions[index * 6 + 4];
        const bz = positions[index * 6 + 5];
        const a = screenOf([ax, ay, az]);
        const b = screenOf([bx, by, bz]);
        if (!a || !b) continue;
        const distance = pointSegmentDistance(click, a, b);
        if (!best || distance < best.distance) {
          best = { featureId: body.featureId, edgeId: body.edgeIds[index], distance, anchor: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2] };
        }
      }
    }
    return best && best.distance <= 16 ? best : null;
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    const tool = handlers.tool();
    syncMouse(tool);

    // Transform gizmo first
    {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, active);
      const handle = pickGizmoHandle(raycaster, gizmo);
      const selected = handlers.selectedBody();
      if (handle && selected && (tool === "select" || tool === "move" || tool === "rotate")) {
        const origin = new THREE.Vector3(...selected.center);
        const screen = screenOf(selected.center);
        gizmoDrag = {
          pointer: event.pointerId,
          handle,
          featureId: selected.featureId,
          start: new THREE.Vector3(),
          origin,
          mmPerPx: millimetersPerPixel(),
          startAngle: Math.atan2(
            event.clientY - rect.top - (screen?.y ?? 0),
            event.clientX - rect.left - (screen?.x ?? 0),
          ),
          startClientY: event.clientY,
          total: new THREE.Vector3(),
          totalRot: 0,
          plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), -origin.z),
        };
        const hitPoint = planeHit(event, gizmoDrag.plane) ?? origin.clone();
        gizmoDrag.start.copy(hitPoint);
        controls.enabled = false;
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
    }

    // Hole handles / place on face
    if (tool === "hole") {
      const draft = handlers.holeDraft();
      const holeHandle = pickHoleHandle(event);
      if (draft && holeHandle) {
        holeDrag = {
          pointer: event.pointerId,
          handle: holeHandle,
          startUv: [...draft.position] as [number, number],
          startDiameter: draft.diameter,
          startDepth: draft.depth,
          startClient: { x: event.clientX, y: event.clientY },
          mmPerPx: millimetersPerPixel(),
        };
        controls.enabled = false;
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
      const hit = raycastPointer(event)[0];
      if (hit) {
        const featureId = String((hit.object.parent as THREE.Object3D | null)?.userData.featureId ?? hit.object.userData.featureId ?? "");
        const frame = faceFrame(hit);
        if (featureId && frame) {
          handlers.onBeginHole(featureId, frame.anchor, frame.normal);
          return;
        }
      }
      return;
    }

    if (tool === "text") {
      const uv = planePoint(event);
      if (!uv) return;
      textDrag = { pointer: event.pointerId };
      showTextMarker(uv);
      controls.enabled = false;
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === "extrude") {
      const info = handlers.pullInfo();
      if (!info) {
        handlers.onLabel(null);
        return;
      }
      pullDrag = {
        pointer: event.pointerId,
        startY: event.clientY,
        startDistance: info.distance,
        mmPerPx: millimetersPerPixel(),
        distance: info.distance,
      };
      showPullPreview(info.plane, info.bounds, info.distance);
      controls.enabled = false;
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }
    if (drawingTool(tool)) {
      const uv = planePoint(event);
      if (!uv) return;
      drag = { kind: tool, start: uv, pointer: event.pointerId };
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }
    const hit = raycastPointer(event)[0];
    if (hit && tool === "select") {
      const featureId = String((hit.object.parent as THREE.Object3D | null)?.userData.featureId ?? hit.object.userData.featureId ?? "");
      const distance = featureId ? handlers.pullableDistance(featureId) : null;
      const frame = faceFrame(hit);
      if (featureId && distance != null && frame) {
        facePull = { pointer: event.pointerId, featureId, startY: event.clientY, startDistance: distance, mmPerPx: millimetersPerPixel(), value: distance, moved: false, normal: frame.normal };
        controls.enabled = false;
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (hit && (handlers.tool() === "move" || handlers.tool() === "select") && !event.shiftKey) {
      // Prefer gizmo; free-drag still available with Shift or when dragging the body without gizmo hit
      const group = hit.object.parent;
      if (group instanceof THREE.Group && group.userData.featureId) {
        const point = hit.point.clone();
        const mode = event.shiftKey ? "z" : "xy";
        bodyDrag = {
          featureId: String(group.userData.featureId),
          pointer: event.pointerId,
          plane: dragPlane(point),
          start: point,
          group,
          mode,
          startY: event.clientY,
          mmPerPx: millimetersPerPixel(),
        };
        if (handlers.tool() === "select") {
          handlers.onSelect({ kind: "feature", featureId: String(group.userData.featureId) });
        }
        controls.enabled = false;
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (hit && (handlers.tool() === "move" || handlers.tool() === "select") && event.shiftKey) {
      const group = hit.object.parent;
      if (group instanceof THREE.Group && group.userData.featureId) {
        const point = hit.point.clone();
        bodyDrag = {
          featureId: String(group.userData.featureId),
          pointer: event.pointerId,
          plane: dragPlane(point),
          start: point,
          group,
          mode: "z",
          startY: event.clientY,
          mmPerPx: millimetersPerPixel(),
        };
        controls.enabled = false;
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
    }
    restore = {
      x: event.clientX,
      y: event.clientY,
      position: active.position.clone(),
      target: controls.target.clone(),
      up: active.up.clone(),
    };
  }

  function raycastPointer(event: PointerEvent): THREE.Intersection[] {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    return raycaster.intersectObjects(meshes, false);
  }

  function dragPlane(point: THREE.Vector3): THREE.Plane {
    return new THREE.Plane(new THREE.Vector3(0, 0, 1), -Math.max(point.z, 0));
  }

  function planeHit(event: PointerEvent, plane: THREE.Plane): THREE.Vector3 | null {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    const point = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, point);
  }

  function millimetersPerPixel(): number {
    const height = host.clientHeight || 1;
    if (orthoEnabled) return Math.max((ortho.top - ortho.bottom) / height, 0.02);
    const distance = Math.max(active.position.distanceTo(controls.target), 10);
    const span = 2 * Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)) * distance;
    return Math.max(span / height, 0.02);
  }

  function showPullPreview(plane: PlaneId, bounds: ProfileBounds, distance: number) {
    clearGroup(draftGroup);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0x4b84f7, transparent: true, opacity: 0.38, roughness: 0.4, metalness: 0.06 });
    const mesh = new THREE.Mesh(geometry, material);
    const height = Math.max(distance, 0.2);
    const normal = new THREE.Vector3(...planeNormal(plane));
    const faceCenter = new THREE.Vector3(bounds.cx, bounds.cy, 0);
    if (plane === "XY") {
      mesh.scale.set(bounds.width, bounds.height, height);
      mesh.position.set(bounds.cx, bounds.cy, height / 2);
      faceCenter.set(bounds.cx, bounds.cy, 0);
    } else if (plane === "XZ") {
      mesh.scale.set(bounds.width, height, bounds.height);
      mesh.position.set(bounds.cx, height / 2, bounds.cy);
      faceCenter.set(bounds.cx, 0, bounds.cy);
    } else {
      mesh.scale.set(height, bounds.width, bounds.height);
      mesh.position.set(height / 2, bounds.cx, bounds.cy);
      faceCenter.set(0, bounds.cx, bounds.cy);
    }
    draftGroup.add(mesh);

    // Blue face highlight + distance arrow (Extrusão reference)
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(bounds.width, 1), Math.max(bounds.height, 1)),
      new THREE.MeshBasicMaterial({ color: 0x2f6fed, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false }),
    );
    face.position.copy(faceCenter).add(normal.clone().multiplyScalar(0.05));
    face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    draftGroup.add(face);

    const tip = faceCenter.clone().add(normal.clone().multiplyScalar(height));
    const arrow = new THREE.ArrowHelper(normal, faceCenter, height, 0x2f6fed, Math.min(4, height * 0.2), Math.min(2.5, height * 0.12));
    draftGroup.add(arrow);
    const mid = faceCenter.clone().add(normal.clone().multiplyScalar(height * 0.5));
    const screen = screenOf([mid.x, mid.y, mid.z]);
    if (screen) handlers.onLabel({ text: height.toFixed(2), x: screen.x + 18, y: screen.y });
    void tip;
  }

  function showTextMarker(uv: [number, number]) {
    const plane = handlers.plane();
    const origin = handlers.sketchOrigin();
    const arm = 8;
    replaceLines(draftGroup, [
      { points: [planeToWorldSafe(plane, origin, [uv[0] - arm, uv[1]]), planeToWorldSafe(plane, origin, [uv[0] + arm, uv[1]])], color: 0x2f6fed },
      { points: [planeToWorldSafe(plane, origin, [uv[0], uv[1] - arm]), planeToWorldSafe(plane, origin, [uv[0], uv[1] + arm])], color: 0x2f6fed },
    ]);
  }

  function onPointerMove(event: PointerEvent) {
    if (gizmoDrag && event.pointerId === gizmoDrag.pointer) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (gizmoDrag.handle === "rotZ") {
        const screen = screenOf([gizmoDrag.origin.x, gizmoDrag.origin.y, gizmoDrag.origin.z]);
        if (!screen) return;
        const angle = Math.atan2(event.clientY - rect.top - screen.y, event.clientX - rect.left - screen.x);
        gizmoDrag.totalRot = Math.round(((angle - gizmoDrag.startAngle) * 180) / Math.PI);
        handlers.onLabel({ text: `${gizmoDrag.totalRot}°`, x: event.clientX - rect.left, y: event.clientY - rect.top });
        return;
      }
      if (gizmoDrag.handle === "z") {
        gizmoDrag.total.set(0, 0, (gizmoDrag.startClientY - event.clientY) * gizmoDrag.mmPerPx);
        gizmo.position.set(gizmoDrag.origin.x, gizmoDrag.origin.y, gizmoDrag.origin.z + gizmoDrag.total.z);
        handlers.onLabel({
          text: `Z ${gizmoDrag.total.z.toFixed(1)} mm`,
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
        return;
      }
      const point = planeHit(event, gizmoDrag.plane);
      if (!point) return;
      const delta = point.clone().sub(gizmoDrag.start);
      if (gizmoDrag.handle === "x") gizmoDrag.total.set(delta.x, 0, 0);
      else if (gizmoDrag.handle === "y") gizmoDrag.total.set(0, delta.y, 0);
      else gizmoDrag.total.set(delta.x, delta.y, 0);
      gizmo.position.copy(gizmoDrag.origin).add(gizmoDrag.total);
      handlers.onLabel({
        text: `${gizmoDrag.total.x.toFixed(1)}, ${gizmoDrag.total.y.toFixed(1)}, ${gizmoDrag.total.z.toFixed(1)} mm`,
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
      return;
    }
    if (holeDrag && event.pointerId === holeDrag.pointer) {
      const draft = handlers.holeDraft();
      if (!draft) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (holeDrag.handle === "move") {
        // Project onto hole plane
        const normal = new THREE.Vector3(...draft.normal);
        const anchor = planeToWorld(draft.plane, draft.origin, draft.position);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(...anchor));
        const point = planeHit(event, plane);
        if (!point) return;
        const uv = worldToPlane(draft.plane, draft.origin, [point.x, point.y, point.z]);
        const next: [number, number] = [snapMm(uv[0], 0.5), snapMm(uv[1], 0.5)];
        handlers.onUpdateHoleDraft({ position: next, anchor: planeToWorld(draft.plane, draft.origin, next) });
        handlers.onLabel({ text: `${next[0].toFixed(1)}, ${next[1].toFixed(1)} mm`, x: event.clientX - rect.left, y: event.clientY - rect.top });
      } else if (holeDrag.handle === "diameter") {
        const delta = (event.clientX - holeDrag.startClient.x) * holeDrag.mmPerPx;
        const diameter = Math.max(1, Math.round((holeDrag.startDiameter + delta) * 2) / 2);
        handlers.onUpdateHoleDraft({ diameter });
        handlers.onLabel({ text: `Ø ${diameter.toFixed(1)} mm`, x: event.clientX - rect.left, y: event.clientY - rect.top });
      } else {
        const delta = (holeDrag.startClient.y - event.clientY) * holeDrag.mmPerPx;
        const depth = Math.max(0.5, Math.round((holeDrag.startDepth + delta) * 2) / 2);
        handlers.onUpdateHoleDraft({ depth, through: false });
        handlers.onLabel({ text: `Prof. ${depth.toFixed(1)} mm`, x: event.clientX - rect.left, y: event.clientY - rect.top });
      }
      return;
    }
    if (textDrag && event.pointerId === textDrag.pointer) {
      const uv = planePoint(event);
      if (!uv) return;
      showTextMarker(uv);
      const rect = renderer.domElement.getBoundingClientRect();
      handlers.onLabel({ text: `X ${uv[0].toFixed(1)}  Y ${uv[1].toFixed(1)}`, x: event.clientX - rect.left, y: event.clientY - rect.top });
      return;
    }
    if (facePull && event.pointerId === facePull.pointer) {
      const outward = (facePull.startY - event.clientY) * facePull.mmPerPx;
      const vertical = Math.abs(facePull.normal[2]) >= 0.6;
      const sign = Math.abs(facePull.normal[0]) >= Math.abs(facePull.normal[1]) ? Math.sign(facePull.normal[0]) || 1 : Math.sign(facePull.normal[1]) || 1;
      facePull.value = vertical ? Math.max(0.5, facePull.startDistance + outward) : outward * sign;
      facePull.moved = Math.abs(event.clientY - facePull.startY) > 4;
      const rect = renderer.domElement.getBoundingClientRect();
      handlers.onLabel({ text: vertical ? `Altura ${facePull.value.toFixed(1)} mm` : `Face ${facePull.value.toFixed(1)} mm`, x: event.clientX - rect.left, y: event.clientY - rect.top });
      return;
    }
    if (pullDrag && event.pointerId === pullDrag.pointer) {
      const info = handlers.pullInfo();
      if (!info) return;
      const next = Math.max(0.5, pullDrag.startDistance + (pullDrag.startY - event.clientY) * pullDrag.mmPerPx);
      pullDrag.distance = next;
      showPullPreview(info.plane, info.bounds, next);
      const rect = renderer.domElement.getBoundingClientRect();
      handlers.onLabel({ text: `${next.toFixed(1)} mm`, x: event.clientX - rect.left, y: event.clientY - rect.top });
      return;
    }
    if (bodyDrag && event.pointerId === bodyDrag.pointer) {
      if (bodyDrag.mode === "z") {
        const dz = (bodyDrag.startY - event.clientY) * bodyDrag.mmPerPx;
        bodyDrag.group.position.set(0, 0, dz);
        handlers.onLabel({
          text: `Z ${dz.toFixed(1)} mm`,
          x: event.clientX - renderer.domElement.getBoundingClientRect().left,
          y: event.clientY - renderer.domElement.getBoundingClientRect().top,
        });
        return;
      }
      const point = planeHit(event, bodyDrag.plane);
      if (!point) return;
      bodyDrag.group.position.copy(point.sub(bodyDrag.start));
      const moved = bodyDrag.group.position;
      handlers.onLabel({ text: `${moved.x.toFixed(1)}, ${moved.y.toFixed(1)}, ${moved.z.toFixed(1)} mm`, x: event.clientX - renderer.domElement.getBoundingClientRect().left, y: event.clientY - renderer.domElement.getBoundingClientRect().top });
      return;
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const uv = planePoint(event);
    if (uv) updateDraft(uv);
  }

  function onPointerUp(event: PointerEvent) {
    if (gizmoDrag && event.pointerId === gizmoDrag.pointer) {
      const dragState = gizmoDrag;
      gizmoDrag = null;
      controls.enabled = true;
      handlers.onLabel(null);
      if (dragState.handle === "rotZ") {
        if (Math.abs(dragState.totalRot) >= 1) handlers.onRotateBody(dragState.featureId, dragState.totalRot);
      } else if (Math.hypot(dragState.total.x, dragState.total.y, dragState.total.z) >= 0.4) {
        handlers.onMoveBody(dragState.featureId, [dragState.total.x, dragState.total.y, dragState.total.z]);
      }
      refreshGizmo();
      return;
    }
    if (holeDrag && event.pointerId === holeDrag.pointer) {
      holeDrag = null;
      controls.enabled = true;
      handlers.onLabel(null);
      return;
    }
    if (textDrag && event.pointerId === textDrag.pointer) {
      textDrag = null;
      controls.enabled = true;
      const uv = planePoint(event);
      clearGroup(draftGroup);
      handlers.onLabel(null);
      if (uv) handlers.onPlaceText(uv);
      return;
    }
    if (facePull && event.pointerId === facePull.pointer) {
      const pull = facePull;
      facePull = null;
      controls.enabled = true;
      handlers.onLabel(null);
      if (pull.moved) handlers.onPullFace(pull.featureId, pull.value, pull.normal);
      else pick(event);
      return;
    }
    if (pullDrag && event.pointerId === pullDrag.pointer) {
      const distance = pullDrag.distance;
      pullDrag = null;
      controls.enabled = true;
      clearGroup(draftGroup);
      handlers.onLabel(null);
      handlers.onPull(distance);
      return;
    }
    if (bodyDrag && event.pointerId === bodyDrag.pointer) {
      if (bodyDrag.mode !== "z") {
        const bounds = new THREE.Box3().setFromObject(bodyDrag.group);
        const lift = Math.max(0, -bounds.min.z);
        bodyDrag.group.position.z += lift;
      }
      const delta = bodyDrag.group.position;
      const featureId = bodyDrag.featureId;
      const moved: Vec3 = [delta.x, delta.y, delta.z];
      bodyDrag.group.position.set(0, 0, 0);
      bodyDrag = null;
      controls.enabled = true;
      handlers.onLabel(null);
      if (Math.hypot(...moved) >= 0.4) handlers.onMoveBody(featureId, moved);
      else if (handlers.tool() === "select") pick(event);
      return;
    }
    if (drag && event.pointerId === drag.pointer) {
      commitDrag(planePoint(event) ?? drag.start);
      drag = null;
      return;
    }
    if (!restore || event.button !== 0) return;
    const moved = Math.hypot(event.clientX - restore.x, event.clientY - restore.y);
    if (moved < 5 && handlers.tool() === "select") {
      active.position.copy(restore.position);
      active.up.copy(restore.up);
      controls.target.copy(restore.target);
      pick(event);
    }
    restore = null;
  }

  function onContextMenu(event: MouseEvent) {
    event.preventDefault();
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    let featureId: string | null = null;
    if (hit) {
      const group = hit.object.parent;
      featureId = String((group instanceof THREE.Group ? group.userData.featureId : hit.object.userData.featureId) ?? "");
      if (featureId) handlers.onSelect({ kind: "feature", featureId });
    }
    handlers.onContextMenu({ x: event.clientX, y: event.clientY, featureId });
  }

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("contextmenu", onContextMenu);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  function animate() {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const tool = handlers.tool();
    syncMouse(tool);
    renderer.domElement.style.cursor =
      pullDrag || holeDrag?.handle === "depth"
        ? "ns-resize"
        : bodyDrag || gizmoDrag || holeDrag
          ? "move"
          : drawingTool(tool) || tool === "text" || tool === "hole"
            ? "crosshair"
            : "default";
    if (helper.animating) {
      helper.update(delta);
      controls.target.copy(helper.center);
    }
    const draft = handlers.holeDraft();
    if (draft && !pullDrag && !drag) {
      const key = `${draft.position[0]}:${draft.position[1]}:${draft.diameter}:${draft.depth}:${draft.through}:${draft.plane}`;
      if (key !== holePreviewKey) {
        holePreviewKey = key;
        showHolePreview(draft);
      }
    } else if (!draft && holePreviewKey && !pullDrag && !drag && !textDrag) {
      holePreviewKey = "";
      if (tool !== "extrude") clearGroup(draftGroup);
    }
    refreshGizmo();
    controls.update();
    const span = orthoEnabled ? ortho.top - ortho.bottom : active.position.distanceTo(controls.target);
    gridMinor.visible = span < 260;
    renderScene();
  }

  function renderScene() {
    const width = host.clientWidth || 1;
    const height = host.clientHeight || 1;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.autoClear = true;
    renderer.render(scene, active);

    // Three r170+ applies tone mapping by blitting an internal target over the
    // whole canvas. ViewHelper.render() calls renderer.render() again, so that
    // blit replaces the model with a black frame. Draw the gizmo directly.
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    helper.render(renderer);
    renderer.autoClear = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setViewport(0, 0, width, height);
  }
  animate();

  return {
    setBodies(next, selection) {
      bodies = next;
      lastSelection = selection;
      clearGroup(bodyGroup);
      meshes = [];
      for (const body of next) {
        const group = new THREE.Group();
        group.userData = { featureId: body.featureId };
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(body.positions, 3));
        geometry.setAttribute("normal", new THREE.BufferAttribute(body.normals, 3));
        geometry.setIndex(new THREE.BufferAttribute(body.indices, 1));
        const selected = Boolean(selection && (selection.featureId === body.featureId || body.featureIds.includes(selection.featureId)));
        const opacity = Math.min(1, Math.max(0.15, bodyOpacity));
        const material = new THREE.MeshStandardMaterial({
          color: selected ? 0x7aa4d9 : 0x8e949e,
          wireframe: handlers.wireframe(),
          roughness: 0.48,
          metalness: 0.08,
          emissive: selected ? 0x1a3a66 : 0x000000,
          emissiveIntensity: selected ? 0.18 : 0,
          transparent: opacity < 0.999,
          opacity,
          depthWrite: opacity >= 0.999,
          clippingPlanes: sectionHeight != null ? [clipPlane] : [],
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.userData = { featureId: body.featureId, faceGroups: body.faceGroups };
        group.add(mesh);
        meshes.push(mesh);

        if (body.edgePositions.length > 0) {
          const edges = new THREE.BufferGeometry();
          edges.setAttribute("position", new THREE.BufferAttribute(body.edgePositions, 3));
          group.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: selected ? 0x2f6fed : 0x5c6370 })));
        }

        if (selection?.kind === "face" && selection.featureId === body.featureId) {
          const faceGroup = body.faceGroups.find((item) => item.faceId === selection.faceId);
          if (faceGroup) {
            const face = new THREE.BufferGeometry();
            face.setAttribute("position", new THREE.BufferAttribute(body.positions, 3));
            face.setAttribute("normal", new THREE.BufferAttribute(body.normals, 3));
            face.setIndex(new THREE.BufferAttribute(body.indices.slice(faceGroup.start, faceGroup.start + faceGroup.count), 1));
            group.add(new THREE.Mesh(face, new THREE.MeshStandardMaterial({
              color: 0x4b84f7,
              emissive: 0x1e4fbf,
              emissiveIntensity: 0.25,
              roughness: 0.35,
              metalness: 0.05,
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
            })));
          }
        }

        if (selection?.kind === "edge" && selection.featureId === body.featureId) {
          const points: number[] = [];
          for (let index = 0; index < body.edgeIds.length; index += 1) {
            if (body.edgeIds[index] !== selection.edgeId) continue;
            points.push(...body.edgePositions.slice(index * 6, index * 6 + 6));
          }
          if (points.length > 0) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
            group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x4b84f7 })));
          }
        }
        bodyGroup.add(group);
      }
      refreshGizmo();
      void lastSelection;
    },
    setSketches(segments) {
      replaceLines(sketchGroup, segments.map((segment) => ({ points: segment.points, color: segment.selected ? 0x4b84f7 : 0x2f6fed })));
    },
    setPlane(plane, showPlanes) {
      planeGroup.visible = showPlanes;
      planeGroup.children.forEach((child, index) => {
        const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        const names: PlaneId[] = ["XY", "XZ", "YZ"];
        const activePlane = names[index] === plane;
        material.opacity = activePlane ? 0.16 : 0.05;
        material.color.set(activePlane ? 0x2f6fed : 0x9aa1ab);
      });
    },
    setView(view) {
      const target = controls.target.clone();
      const distance = Math.max(active.position.distanceTo(target), 120);
      active.up.set(0, 0, 1);
      const direction = new THREE.Vector3(1, -1, 0.8);
      if (view === "front") direction.set(0, -1, 0);
      if (view === "right") direction.set(1, 0, 0);
      if (view === "top") {
        active.up.set(0, 1, 0);
        direction.set(0, 0, 1);
      }
      if (view === "iso") direction.set(1, -1.1, 0.85);
      direction.normalize();
      active.position.copy(target).add(direction.multiplyScalar(distance));
      active.lookAt(target);
      if (active === perspective) ortho.position.copy(perspective.position);
      else perspective.position.copy(ortho.position);
      controls.update();
    },
    fit(bbox) {
      const target = bbox
        ? new THREE.Vector3((bbox.min[0] + bbox.max[0]) / 2, (bbox.min[1] + bbox.max[1]) / 2, (bbox.min[2] + bbox.max[2]) / 2)
        : new THREE.Vector3();
      const size = bbox ? Math.max(bbox.max[0] - bbox.min[0], bbox.max[1] - bbox.min[1], bbox.max[2] - bbox.min[2], 30) : 80;
      const distance = (size * 0.85) / Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
      const direction = active.position.clone().sub(controls.target);
      if (direction.lengthSq() < 1) direction.set(1, -1, 0.75);
      direction.normalize().multiplyScalar(Math.max(distance * 1.45, 40));
      active.position.copy(target).add(direction);
      controls.target.copy(target);
      helper.center.copy(target);
      active.lookAt(target);
      perspective.near = 0.05;
      perspective.far = Math.max(4000, distance * 30);
      perspective.updateProjectionMatrix();
      syncOrthoFrustum();
      controls.update();
    },
    setOrtho(enabled) {
      orthoEnabled = enabled;
      if (enabled) {
        ortho.position.copy(perspective.position);
        ortho.up.copy(perspective.up);
        ortho.lookAt(controls.target);
        active = ortho;
      } else {
        perspective.position.copy(ortho.position);
        perspective.up.copy(ortho.up);
        active = perspective;
      }
      (controls as unknown as { object: THREE.Camera }).object = active;
      (helper as unknown as { camera: THREE.Camera }).camera = active;
      syncOrthoFrustum();
      controls.update();
    },
    setSection(height) {
      sectionHeight = height;
      if (height != null) clipPlane.constant = height;
      // Rebuild materials with/without clip by re-applying last bodies.
      this.setBodies(bodies, lastSelection);
    },
    setBodyOpacity(opacity) {
      bodyOpacity = Math.min(1, Math.max(0.15, opacity));
      for (const mesh of meshes) {
        const material = mesh.material as THREE.MeshStandardMaterial;
        material.transparent = bodyOpacity < 0.999;
        material.opacity = bodyOpacity;
        material.depthWrite = bodyOpacity >= 0.999;
        material.needsUpdate = true;
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      controls.dispose();
      helper.dispose();
      clearGroup(bodyGroup);
      clearGroup(sketchGroup);
      clearGroup(draftGroup);
      clearGroup(planeGroup);
      scene.remove(gizmo);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

function makeGrid(step: number, extent: number, color: number, opacity: number): THREE.LineSegments {
  const positions: number[] = [];
  const count = Math.round(extent / step);
  for (let i = -count; i <= count; i += 1) {
    const value = i * step;
    if (value === 0) continue;
    positions.push(-extent, value, 0, extent, value, 0, value, -extent, 0, value, extent, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

function makeAxes(): THREE.LineSegments {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 45, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 0, 0, 0, 45], 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute([0.85, 0.35, 0.32, 0.85, 0.35, 0.32, 0.4, 0.7, 0.38, 0.4, 0.7, 0.38, 0.35, 0.55, 0.9, 0.35, 0.55, 0.9], 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true }));
}

function buildPlanes(group: THREE.Group) {
  const geometry = new THREE.PlaneGeometry(90, 90);
  const xy = new THREE.Mesh(geometry, planeMaterial());
  xy.scale.set(2.8, 2.8, 1);
  xy.userData = { plane: "XY" };
  const xz = new THREE.Mesh(geometry, planeMaterial());
  xz.rotation.x = -Math.PI / 2;
  xz.userData = { plane: "XZ" };
  const yz = new THREE.Mesh(geometry, planeMaterial());
  yz.rotation.y = Math.PI / 2;
  yz.userData = { plane: "YZ" };
  group.add(xy, xz, yz);
}

function planeMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: 0x8eb4cc, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
}

function clearGroup(group: THREE.Group) {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeObject(child);
  }
}

function disposeObject(child: THREE.Object3D) {
  if (child instanceof THREE.Group) {
    for (const nested of [...child.children]) disposeObject(nested);
    return;
  }
  if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.LineSegments) {
    child.geometry.dispose();
    const material = child.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material.dispose();
  }
}

function faceFrame(hit: THREE.Intersection): { anchor: Vec3; normal: Vec3 } | null {
  const mesh = hit.object;
  if (!(mesh instanceof THREE.Mesh) || hit.faceIndex == null) return null;
  const position = mesh.geometry.getAttribute("position");
  const index = mesh.geometry.getIndex();
  if (!position || !index) return null;
  const read = (vertex: number): Vec3 => [position.getX(vertex), position.getY(vertex), position.getZ(vertex)];
  const a = read(index.getX(hit.faceIndex * 3));
  const b = read(index.getX(hit.faceIndex * 3 + 1));
  const c = read(index.getX(hit.faceIndex * 3 + 2));
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cross: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const length = Math.hypot(...cross) || 1;
  return {
    anchor: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3],
    normal: [cross[0] / length, cross[1] / length, cross[2] / length],
  };
}

function pointSegmentDistance(point: THREE.Vector2, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const length = abx * abx + aby * aby;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby) / length));
  return Math.hypot(point.x - (a.x + abx * t), point.y - (a.y + aby * t));
}

function planeToWorldSafe(plane: PlaneId, origin: Vec3, uv: [number, number]): Vec3 {
  const lift = 0.15;
  const world = planeToWorld(plane, origin, uv);
  const n = planeNormal(plane);
  return [world[0] + n[0] * lift, world[1] + n[1] * lift, world[2] + n[2] * lift];
}

function rectPoints(plane: PlaneId, origin: Vec3, a: [number, number], b: [number, number]): Vec3[] {
  const corners: [number, number][] = [a, [b[0], a[1]], b, [a[0], b[1]], a];
  return corners.map((uv) => planeToWorldSafe(plane, origin, uv));
}

function linePoints(plane: PlaneId, origin: Vec3, a: [number, number], b: [number, number]): Vec3[] {
  return [planeToWorldSafe(plane, origin, a), planeToWorldSafe(plane, origin, b)];
}

function circlePoints(plane: PlaneId, origin: Vec3, center: [number, number], radius: number): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i <= 64; i += 1) {
    const angle = (i / 64) * Math.PI * 2;
    points.push(planeToWorldSafe(plane, origin, [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius]));
  }
  return points;
}
