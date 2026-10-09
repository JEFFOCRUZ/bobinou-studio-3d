import { useEffect, useState } from "react";
import { isProjectFile } from "../cad/project";
import type { ProjectFile } from "../cad/types";
import { formatDate } from "../lib/format";
import { deleteStoredProject, loadLibrary, upsertProject } from "../persistence/local";
import { cloudConfigured, pullProjects } from "../persistence/supabase";
import { useEditor } from "../store/editor";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";

export function LibraryDialog() {
  const open = useEditor((state) => state.libraryOpen);
  const setOpen = useEditor((state) => state.setLibraryOpen);
  const openProject = useEditor((state) => state.openProject);
  const deleteProject = useEditor((state) => state.deleteProject);
  const flash = useEditor((state) => state.flash);
  const dirty = useEditor((state) => state.dirty);
  const ask = useEditor((state) => state.ask);
  const [projects, setProjects] = useState<ProjectFile[]>([]);
  const [cloudNote, setCloudNote] = useState("");

  function refresh() {
    setProjects(loadLibrary());
  }

  useEffect(() => {
    if (open) refresh();
  }, [open]);

  async function sync() {
    const result = await pullProjects();
    if (result.error) {
      setCloudNote(result.error);
      return;
    }
    for (const project of result.projects) {
      const local = loadLibrary().find((item) => item.id === project.id);
      if (!local || project.updatedAt > local.updatedAt) upsertProject(project);
    }
    refresh();
    setCloudNote(result.projects.length ? "Projetos da nuvem mesclados com a biblioteca local." : "Nenhum projeto na nuvem.");
  }

  function choose(project: ProjectFile) {
    const run = () => openProject(project);
    if (dirty) ask("Há alterações não salvas. Deseja abrir outro projeto?", run);
    else run();
  }

  return (
    <Modal open={open} onOpenChange={setOpen} title="Biblioteca" description="Projetos paramétricos salvos neste navegador." testId="library-dialog">
      <div className="mb-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="line"
          onClick={() => document.getElementById("import-project")?.click()}
        >
          Importar JSON
        </Button>
        <input
          id="import-project"
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            try {
              const parsed: unknown = JSON.parse(await file.text());
              if (!isProjectFile(parsed)) {
                flash("Arquivo inválido para o BOBINOU STUDIO 3D.", "error");
                return;
              }
              upsertProject(parsed);
              refresh();
              flash("Projeto importado para a biblioteca.", "ok");
            } catch {
              flash("Não foi possível ler o JSON.", "error");
            }
          }}
        />
        {cloudConfigured ? (
          <Button size="sm" variant="line" onClick={() => void sync()}>
            Sincronizar nuvem
          </Button>
        ) : (
          <span className="self-center text-xs text-muted">Nuvem desligada. Os projetos ficam neste navegador.</span>
        )}
      </div>
      {cloudNote ? <p className="mb-3 text-xs text-gold">{cloudNote}</p> : null}
      <ul className="flex max-h-80 flex-col gap-2">
        {projects.length === 0 ? <li className="text-sm text-muted">Nenhum projeto salvo.</li> : null}
        {projects.map((project) => (
          <li key={project.id} data-testid="library-item" className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-paper">{project.name}</p>
              <p className="text-[11px] text-muted">{formatDate(project.updatedAt)} · {project.features.length} recursos</p>
            </div>
            <Button size="sm" variant="gold" data-testid="library-open" onClick={() => choose(project)}>
              Abrir
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `${project.name}.bobinou.json`;
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              JSON
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                deleteStoredProject(project.id);
                deleteProject(project.id);
                refresh();
              }}
            >
              Excluir
            </Button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
