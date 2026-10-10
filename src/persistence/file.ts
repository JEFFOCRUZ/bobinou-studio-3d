import { isProjectFile } from "../cad/project";
import type { ProjectFile } from "../cad/types";
import { downloadText, fileSlug } from "../lib/format";

export function projectDocument(project: ProjectFile): ProjectFile {
  return { ...project, format: "bobinou-studio", units: "mm" };
}

export function projectFilename(project: ProjectFile): string {
  return `${fileSlug(project.name)}.bobinou.json`;
}

export function downloadProjectFile(project: ProjectFile): void {
  const document = projectDocument(project);
  downloadText(`${JSON.stringify(document, null, 2)}\n`, projectFilename(document));
}

export function parseProjectFile(text: string): ProjectFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  if (!isProjectFile(parsed)) {
    throw new Error("Este arquivo não é um projeto BOBINOU. Use um .bobinou.json.");
  }
  if (parsed.format && parsed.format !== "bobinou-studio") {
    throw new Error("Formato de projeto desconhecido.");
  }
  return { ...parsed, format: "bobinou-studio", units: "mm" };
}
