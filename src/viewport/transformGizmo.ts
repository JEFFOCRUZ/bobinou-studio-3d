import * as THREE from "three";
import type { Vec3 } from "../cad/types";

export type GizmoHandle = "x" | "y" | "z" | "xy" | "rotZ";

const ARROW = 0xffffff;
const OUTLINE = 0x1a1d24;
const AXIS_X = 0xe26d66;
const AXIS_Y = 0x6faf5f;
const AXIS_Z = 0x5b8fe8;

/** Shapr-style move/rotate gizmo: axis arrows, center diamond, Z rotation arc. */
export function createTransformGizmo(): THREE.Group {
  const root = new THREE.Group();
  root.name = "transform-gizmo";
  root.renderOrder = 1000;

  const len = 1;
  root.add(axisArrow("x", new THREE.Vector3(1, 0, 0), AXIS_X, len));
  root.add(axisArrow("y", new THREE.Vector3(0, 1, 0), AXIS_Y, len));
  root.add(axisArrow("z", new THREE.Vector3(0, 0, 1), AXIS_Z, len));
  root.add(centerDiamond());
  root.add(rotationArc("rotZ", new THREE.Vector3(0, 0, 1)));

  return root;
}

export function setGizmoVisible(gizmo: THREE.Group, visible: boolean): void {
  gizmo.visible = visible;
}

export function placeGizmo(gizmo: THREE.Group, center: Vec3, size: number): void {
  gizmo.position.set(...center);
  const scale = Math.max(size * 0.22, 8);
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

  const shaftGeo = new THREE.CylinderGeometry(0.035, 0.035, len * 0.72, 8);
  const shaft = new THREE.Mesh(shaftGeo, mat(color));
  shaft.position.copy(dir.clone().multiplyScalar(len * 0.36));
  alignY(shaft, dir);
  shaft.userData = { handle };

  const headGeo = new THREE.ConeGeometry(0.1, 0.22, 10);
  const head = new THREE.Mesh(headGeo, mat(ARROW));
  head.position.copy(dir.clone().multiplyScalar(len * 0.86));
  alignY(head, dir);
  head.userData = { handle };

  const rim = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 10), mat(OUTLINE));
  rim.position.copy(head.position);
  alignY(rim, dir);
  rim.scale.setScalar(1.08);
  rim.userData = { handle };
  rim.renderOrder = -1;

  group.add(rim, shaft, head);
  return group;
}

function centerDiamond(): THREE.Mesh {
  const geo = new THREE.OctahedronGeometry(0.12, 0);
  const mesh = new THREE.Mesh(geo, mat(ARROW));
  mesh.userData = { handle: "xy" satisfies GizmoHandle };
  mesh.rotation.set(0, 0, Math.PI / 4);
  return mesh;
}

function rotationArc(handle: GizmoHandle, axis: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.userData = { handle };

  const curve = new THREE.EllipseCurve(0, 0, 0.72, 0.72, Math.PI * 0.15, Math.PI * 0.85, false, 0);
  const points = curve.getPoints(32).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: OUTLINE, linewidth: 2 }),
  );
  line.userData = { handle };

  // Arc in XY → rotate around Z; align local Z to axis.
  if (Math.abs(axis.z) < 0.9) {
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.clone().normalize());
  }

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), mat(ARROW));
  const mid = points[Math.floor(points.length / 2)].clone();
  if (Math.abs(axis.z) < 0.9) mid.applyQuaternion(line.quaternion);
  knob.position.copy(mid);
  knob.userData = { handle };

  const knobRim = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), mat(OUTLINE));
  knobRim.position.copy(knob.position);
  knobRim.userData = { handle };
  knobRim.renderOrder = -1;

  group.add(line, knobRim, knob);
  return group;
}

function mat(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.98,
  });
}

function alignY(object: THREE.Object3D, dir: THREE.Vector3): void {
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
}
