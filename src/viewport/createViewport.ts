import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ViewHelper } from "three/examples/jsm/helpers/ViewHelper.js";
import { planeNormal, snapMm, worldToPlane } from "../cad/planes";
import type { BBox, BodyMesh, PlaneId, Selection, Tool, Vec3 } from "../cad/types";
import type { ProfileBounds } from "../cad/sketch";
import type { PreviewSegment } from "../cad/preview";

export type ViewName = "front" | "top" | "right" | "iso";

export type ViewportHandlers = {
  tool: () => Tool;
  plane: () => PlaneId;
  onSelect: (selection: Selection | null) => void;
  onRectangle: (value: { centerX: number; centerY: number; width: number; height: number }) => void;
  onCircle: (value: { cx: number; cy: number; radius: number }) => void;
  onLine: (value: { x1: number; y1: number; x2: number; y2: number }) => void;
  onLabel: (label: { text: string; x: number; y: number } | null) => void;
  onMoveBody: (featureId: string, delta: Vec3) => void;
  onSketchPlane: (plane: PlaneId) => void;
  onContextMenu: (payload: { x: number; y: number; featureId: string | null }) => void;
  pullInfo: () => { plane: PlaneId; bounds: ProfileBounds; distance: number } | null;
  onPull: (distance: number) => void;
  onPlaceText: (position: [number, number]) => void;
  sketchPoints: () => [number, number][];
  wireframe: () => boolean;
  extrudeDistance: (featureId: string) => number | null;
  onPullFace: (featureId: string, value: number, normal: Vec3) => void;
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

const ORIGIN: Vec3 = [0, 0, 0];

export type ViewportApi = {
  setBodies: (bodies: BodyMesh[], selection: Selection | null) => void;
  setSketches: (segments: PreviewSegment[]) => void;
  setPlane: (plane: PlaneId, showPlanes: boolean) => void;
  setView: (view: ViewName) => void;
  fit: (bbox: BBox | null) => void;
  setOrtho: (enabled: boolean) => void;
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
  scene.add(bodyGroup, sketchGroup, draftGroup, planeGroup);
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
  let restore: ClickRestore | null = null;
  let frame = 0;
  let disposed = false;
  const clock = new THREE.Clock();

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
    controls.mouseButtons.LEFT = drawingTool(tool) ? null : THREE.MOUSE.ROTATE;
  }

  function planePoint(event: PointerEvent): [number, number] | null {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, active);
    const normal = new THREE.Vector3(...planeNormal(handlers.plane()));
    const denom = raycaster.ray.direction.dot(normal);
    if (Math.abs(denom) < 1e-6) return null;
    const origin = new THREE.Vector3();
    const t = origin.sub(raycaster.ray.origin).dot(normal) / denom;
    if (t < 0) return null;
    const world = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(t));
    const uv = worldToPlane(handlers.plane(), ORIGIN, [world.x, world.y, world.z]);
    return snapToSketch([snapMm(uv[0]), snapMm(uv[1])]);
  }

  function snapToSketch(uv: [number, number]): [number, number] {
    let best = uv;
    let bestDistance = 2;
    for (const point of handlers.sketchPoints()) {
      const distance = Math.hypot(point[0] - uv[0], point[1] - uv[1]);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = point;
      }
    }
    return best;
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
    const start = drag.start;
    if (drag.kind === "line") {
      replaceLines(draftGroup, [{ points: linePoints(plane, start, current), color: 0x2f6fed }]);
      const mid = screenOf(planeToWorldSafe(plane, [(start[0] + current[0]) / 2, (start[1] + current[1]) / 2]));
      const length = Math.hypot(current[0] - start[0], current[1] - start[1]);
      handlers.onLabel(mid ? { text: `${length.toFixed(0)} mm`, x: mid.x, y: mid.y } : null);
      return;
    }
    if (drag.kind === "circle") {
      const radius = Math.hypot(current[0] - start[0], current[1] - start[1]);
      replaceLines(draftGroup, [{ points: circlePoints(plane, start, radius), color: 0x2f6fed }]);
      const mid = screenOf(planeToWorldSafe(plane, start));
      handlers.onLabel(mid ? { text: `Ø ${ (radius * 2).toFixed(0) } mm`, x: mid.x, y: mid.y } : null);
      return;
    }
    replaceLines(draftGroup, [{ points: rectPoints(plane, start, current), color: 0x2f6fed }]);
    const center: [number, number] = [(start[0] + current[0]) / 2, (start[1] + current[1]) / 2];
    const mid = screenOf(planeToWorldSafe(plane, center));
    handlers.onLabel(mid ? { text: `${Math.abs(current[0] - start[0]).toFixed(0)} × ${Math.abs(current[1] - start[1]).toFixed(0)} mm`, x: mid.x, y: mid.y } : null);
  }

  function commitDrag(current: [number, number]) {
    if (!drag) return;
    const start = drag.start;
    if (drag.kind === "line") {
      if (Math.hypot(current[0] - start[0], current[1] - start[1]) >= 0.5) {
        handlers.onLine({ x1: start[0], y1: start[1], x2: current[0], y2: current[1] });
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
      const distance = featureId ? handlers.extrudeDistance(featureId) : null;
      const frame = faceFrame(hit);
      if (featureId && distance != null && frame) {
        facePull = { pointer: event.pointerId, featureId, startY: event.clientY, startDistance: distance, mmPerPx: millimetersPerPixel(), value: distance, moved: false, normal: frame.normal };
        controls.enabled = false;
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (hit && (handlers.tool() === "move" || handlers.tool() === "select")) {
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
    const material = new THREE.MeshStandardMaterial({ color: 0x9eb6d9, transparent: true, opacity: 0.45, roughness: 0.45, metalness: 0.06 });
    const mesh = new THREE.Mesh(geometry, material);
    const height = Math.max(distance, 0.2);
    if (plane === "XY") {
      mesh.scale.set(bounds.width, bounds.height, height);
      mesh.position.set(bounds.cx, bounds.cy, height / 2);
    } else if (plane === "XZ") {
      mesh.scale.set(bounds.width, height, bounds.height);
      mesh.position.set(bounds.cx, height / 2, bounds.cy);
    } else {
      mesh.scale.set(height, bounds.width, bounds.height);
      mesh.position.set(height / 2, bounds.cx, bounds.cy);
    }
    draftGroup.add(mesh);
  }

  function showTextMarker(uv: [number, number]) {
    const plane = handlers.plane();
    const arm = 8;
    replaceLines(draftGroup, [
      { points: [planeToWorldSafe(plane, [uv[0] - arm, uv[1]]), planeToWorldSafe(plane, [uv[0] + arm, uv[1]])], color: 0x2f6fed },
      { points: [planeToWorldSafe(plane, [uv[0], uv[1] - arm]), planeToWorldSafe(plane, [uv[0], uv[1] + arm])], color: 0x2f6fed },
    ]);
  }

  function onPointerMove(event: PointerEvent) {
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
    renderer.domElement.style.cursor = pullDrag ? "ns-resize" : bodyDrag ? "move" : drawingTool(tool) || tool === "text" ? "crosshair" : "default";
    if (helper.animating) {
      helper.update(delta);
      controls.target.copy(helper.center);
    }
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
        const material = new THREE.MeshStandardMaterial({
          color: selected ? 0x7aa4d9 : 0x8e949e,
          wireframe: handlers.wireframe(),
          roughness: 0.48,
          metalness: 0.08,
          emissive: selected ? 0x1a3a66 : 0x000000,
          emissiveIntensity: selected ? 0.18 : 0,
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

function planeToWorldSafe(plane: PlaneId, uv: [number, number]): Vec3 {
  if (plane === "XY") return [uv[0], uv[1], 0.15];
  if (plane === "XZ") return [uv[0], 0.15, uv[1]];
  return [0.15, uv[0], uv[1]];
}

function rectPoints(plane: PlaneId, a: [number, number], b: [number, number]): Vec3[] {
  const corners: [number, number][] = [a, [b[0], a[1]], b, [a[0], b[1]], a];
  return corners.map((uv) => planeToWorldSafe(plane, uv));
}

function linePoints(plane: PlaneId, a: [number, number], b: [number, number]): Vec3[] {
  return [planeToWorldSafe(plane, a), planeToWorldSafe(plane, b)];
}

function circlePoints(plane: PlaneId, center: [number, number], radius: number): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i <= 64; i += 1) {
    const angle = (i / 64) * Math.PI * 2;
    points.push(planeToWorldSafe(plane, [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius]));
  }
  return points;
}
