import { isProjectFile } from "../cad/project";
import type { ProjectFile } from "../cad/types";

const LIBRARY_KEY = "bobinou.studio.projects.v1";
const LAST_KEY = "bobinou.studio.last.v1";

export function loadLibrary(): ProjectFile[] {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isProjectFile).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function saveLibrary(projects: ProjectFile[]): void {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(projects));
}

export function upsertProject(project: ProjectFile): void {
  const projects = loadLibrary().filter((item) => item.id !== project.id);
  projects.unshift(project);
  saveLibrary(projects);
}

export function deleteStoredProject(id: string): void {
  saveLibrary(loadLibrary().filter((project) => project.id !== id));
  if (getLastProjectId() === id) setLastProjectId(null);
}

export function getLastProjectId(): string | null {
  return localStorage.getItem(LAST_KEY);
}

export function setLastProjectId(id: string | null): void {
  if (id) localStorage.setItem(LAST_KEY, id);
  else localStorage.removeItem(LAST_KEY);
}

export function restoreLastProject(): ProjectFile | null {
  const id = getLastProjectId();
  if (!id) return null;
  return loadLibrary().find((project) => project.id === id) ?? null;
}
