import { Download, FolderOpen, HardDriveDownload, PanelRight, Redo2, Save, Undo2, UserRound } from "lucide-react";
import { useRef } from "react";
import { parseProjectFile } from "../persistence/file";
import { Logo } from "./Logo";
import { Button } from "./ui/button";
import { guardUnsaved, useEditor } from "../store/editor";

export function TopBar({
  onExportStl,
  onExportStep,
}: {
  onExportStl: () => void;
  onExportStep: () => void;
}) {
  const name = useEditor((state) => state.project.name);
  const dirty = useEditor((state) => state.dirty);
  const rename = useEditor((state) => state.rename);
  const undo = useEditor((state) => state.undo);
  const redo = useEditor((state) => state.redo);
  const canUndo = useEditor((state) => state.past.length > 0);
  const canRedo = useEditor((state) => state.future.length > 0);
  const save = useEditor((state) => state.save);
  const newProject = useEditor((state) => state.newProject);
  const closeProject = useEditor((state) => state.closeProject);
  const setLibraryOpen = useEditor((state) => state.setLibraryOpen);
  const setAccountOpen = useEditor((state) => state.setAccountOpen);
  const setPanelOpen = useEditor((state) => state.setPanelOpen);
  const panelOpen = useEditor((state) => state.panelOpen);
  const busy = useEditor((state) => state.kernel.busy);
  const openProject = useEditor((state) => state.openProject);
  const flash = useEditor((state) => state.flash);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <Logo />
      <div className="mx-1 hidden h-6 w-px bg-line sm:block" />
      <input
        data-testid="project-name"
        aria-label="Nome do projeto"
        value={name}
        onChange={(event) => rename(event.target.value)}
        className="hidden h-8 min-w-0 max-w-56 flex-1 rounded-md border border-transparent bg-transparent px-2 text-sm text-paper outline-none hover:border-line focus:border-gold sm:block"
      />
      {dirty ? <span className="hidden text-[10px] uppercase tracking-[0.14em] text-gold sm:inline">alterado</span> : null}
      <div className="ml-auto flex items-center gap-1">
        <Button size="icon" variant="ghost" aria-label="Desfazer" disabled={!canUndo} onClick={undo}>
          <Undo2 className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Refazer" disabled={!canRedo} onClick={redo}>
          <Redo2 className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" data-testid="new-project" onClick={() => guardUnsaved(newProject)}>
          Novo
        </Button>
        <Button size="sm" variant="ghost" data-testid="open-library" onClick={() => setLibraryOpen(true)}>
          <FolderOpen className="size-4" />
          <span className="hidden md:inline">Biblioteca</span>
        </Button>
        <Button size="sm" variant="ghost" data-testid="open-file" onClick={() => fileRef.current?.click()}>
          <HardDriveDownload className="size-4" />
          <span className="hidden lg:inline">Abrir arquivo</span>
        </Button>
        <input
          ref={fileRef}
          data-testid="project-file"
          type="file"
          accept=".json,.bobinou.json,application/json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void file.text().then((text) => {
              try {
                const project = parseProjectFile(text);
                guardUnsaved(() => {
                  openProject(project);
                  flash(`Projeto “${project.name}” aberto do computador.`, "ok");
                });
              } catch (error) {
                flash(error instanceof Error ? error.message : "Não foi possível abrir o arquivo.", "error");
              }
            });
          }}
        />
        <Button size="sm" variant="ghost" data-testid="close-project" onClick={() => guardUnsaved(closeProject)}>
          Fechar
        </Button>
        <Button size="sm" variant="line" data-testid="save-project" onClick={() => void save()}>
          <Save className="size-4" />
          Salvar arquivo
        </Button>
        <Button size="sm" variant="gold" data-testid="export-stl" disabled={busy} onClick={onExportStl}>
          <Download className="size-4" />
          STL
        </Button>
        <Button size="sm" variant="line" data-testid="export-step" className="hidden lg:inline-flex" disabled={busy} onClick={onExportStep}>
          STEP
        </Button>
        <Button size="icon" variant="ghost" aria-label="Conta" onClick={() => setAccountOpen(true)}>
          <UserRound className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" className="md:hidden" aria-label="Painel" onClick={() => setPanelOpen(!panelOpen)}>
          <PanelRight className="size-4" />
        </Button>
      </div>
    </header>
  );
}
