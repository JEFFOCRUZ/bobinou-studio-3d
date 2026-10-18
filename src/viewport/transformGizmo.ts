import * as THREE from "three";
import type { Vec3 } from "../cad/types";

export type GizmoHandle = "x" | "y" | "z" | "xy" | "rotZ";

/** FluidCAD / classic CAD axis colors */
const AXIS_X = 0xe53935;
const AXIS_Y = 0x43a047;
const AXIS_Z = 0x1e88e5;
const CENTER = 0xf5f7fa;
const RING = 0x546e7a;

/** Move/rotate gizmo: colored axis arrows + center plane + Z rotation arc. */
export function createTransformGizmo(): THREE.Group {
  const root = new THREE.Group();
  root.name = "transform-gizmo";
  root.renderOrder = 1000;

  const len = 1;
  root.add(axisArrow("x", new THREE.Vector3(1, 0, 0), AXIS_X, len));
  root.add(axisArrow("y", new THREE.Vector3(0, 1, 0), AXIS_Y, len));
  root.add(axisArrow("z", new THREE.Vector3(0, 0, 1), AXIS_Z, len));
  root.add(centerPlane());
  root.add(rotationArc("rotZ"));

  return root;
}

export function setGizmoVisible(gizmo: THREE.Group, visible: boolean): void {
  gizmo.visible = visible;
}

export function placeGizmo(gizmo: THREE.Group, center: Vec3, size: number): void {
  gizmo.position.set(...center);
  const scale = Math.max(size * 0.28, 10);
  gizmo.scale.setScalar(scale);
}

export function pickGizmoHandle(
  raycaster: THREE.Raycaster,
  gizmo: THREE.Group,
): GizmoHandle | null {
  if (!gizmo.visible) return null;
  const hits = raycaster.intersectObjects(gizmo.children, true);
  for (const hit of hits) {
    let current: THREE.Object3D | null = hit.object;
    while (current) {
      const handle = current.userData.handle as GizmoHandle | undefined;
      if (handle) return handle;
      current = current.parent;
    }
  }
  return null;
}

function axisArrow(handle: GizmoHandle, dir: THREE.Vector3, color: number, len: number): THREE.Group {
  const group = new THREE.Group();
  group.userData = { handle };

  const shaftGeo = new THREE.CylinderGeometry(0.045, 0.045, len * 0.7, 10);
  const shaft = new THREE.Mesh(shaftGeo, mat(color));
  shaft.position.copy(dir.clone().multiplyScalar(len * 0.35));
  alignY(shaft, dir);
  shaft.userData = { handle };

  const headGeo = new THREE.ConeGeometry(0.12, 0.26, 12);
  const head = new THREE.Mesh(headGeo, mat(color));
  head.position.copy(dir.clone().multiplyScalar(len * 0.84));
  alignY(head, dir);
  head.userData = { handle };

  // Soft outline for contrast on light gray solids
  const rim = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 12), mat(0xffffff, 0.35));
  rim.position.copy(head.position);
  alignY(rim, dir);
  rim.scale.setScalar(1.12);
  rim.userData = { handle };
  rim.renderOrder = -1;

  group.add(rim, shaft, head);
  return group;
}

function centerPlane(): THREE.Group {
  const group = new THREE.Group();
  group.userData = { handle: "xy" satisfies GizmoHandle };

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.28),
    mat(CENTER, 0.92),
  );
  plate.userData = { handle: "xy" };

  const border = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.28, 0.28)),
    new THREE.LineBasicMaterial({ color: RING, depthTest: false, transparent: true, opacity: 0.9 }),
  );
  border.userData = { handle: "xy" };

  group.add(plate, border);
  return group;
}

function rotationArc(handle: GizmoHandle): THREE.Group {
  const group = new THREE.Group();
  group.userData = { handle };

  const curve = new THREE.EllipseCurve(0, 0, 0.78, 0.78, Math.PI * 0.12, Math.PI * 0.88, false, 0);
  const points = curve.getPoints(40).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.028, 6, false);
  const arc = new THREE.Mesh(tube, mat(RING));
  arc.userData = { handle };

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 14), mat(RING));
  const mid = points[Math.floor(points.length / 2)].clone();
  knob.position.copy(mid);
  knob.userData = { handle };

  group.add(arc, knob);
  return group;
}

function mat(color: number, opacity = 0.98): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
  });
}

function alignY(object: THREE.Object3D, dir: THREE.Vector3): void {
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
}
