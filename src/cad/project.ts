import { uid } from "./id";
import { PROJECT_VERSION, type Feature, type ProjectFile, type SketchFeature } from "./types";

export function createProject(name = "Peça sem título"): ProjectFile {
  const now = new Date().toISOString();
  return {
    version: PROJECT_VERSION,
    id: uid(),
    name,
    units: "mm",
    features: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function isProjectFile(value: unknown): value is ProjectFile {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<ProjectFile>;
  return project.version === PROJECT_VERSION && typeof project.id === "string" && Array.isArray(project.features) && project.units === "mm";
}

export function findFeature(project: ProjectFile, id: string): Feature | undefined {
  return project.features.find((feature) => feature.id === id);
}

export function findSketch(project: ProjectFile, id: string): SketchFeature | undefined {
  const feature = findFeature(project, id);
  return feature?.type === "sketch" ? feature : undefined;
}

export function touch(project: ProjectFile, features: Feature[], name = project.name): ProjectFile {
  return { ...project, name, features, updatedAt: new Date().toISOString() };
}
