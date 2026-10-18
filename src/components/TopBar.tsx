import {
  ChevronDown,
  FolderOpen,
  HardDriveDownload,
  LayoutTemplate,
  PanelRight,
  Redo2,
  Save,
  Share2,
  Undo2,
  Upload,
  UserRound,
} from "lucide-react";
import { useRef, type ReactNode } from "react";
import { parseProjectFile } from "../persistence/file";
import { guardUnsaved, useEditor } from "../store/editor";
import { Logo } from "./Logo";
import { Button } from "./ui/button";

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
  const setModelsOpen = useEditor((state) => state.setModelsOpen);
  const setReverseOpen = useEditor((state) => state.setReverseOpen);
  const setAccountOpen = useEditor((state) => state.setAccountOpen);
  const setPanelOpen = useEditor((state) => state.setPanelOpen);
  const panelOpen = useEditor((state) => state.panelOpen);
  const busy = useEditor((state) => state.kernel.busy);
  const openProject = useEditor((state) => state.openProject);
  const importMeshFile = useEditor((state) => state.importMeshFile);
  const flash = useEditor((state) => state.flash);
  const fileRef = useRef<HTMLInputElement>(null);
  const objRef = useRef<HTMLInputElement>(null);

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center gap-1 border-b border-black/5 bg-white/85 px-3 backdrop-blur-xl">
      <Logo compact />
      <div className="mx-1 hidden h-5 w-px bg-line sm:block" />

      <label className="flex min-w-0 items-center gap-1 rounded-lg px-1.5 py-1 hover:bg-black/[0.03]">
        <input
          data-testid="project-name"
          aria-label="Nome do projeto"
          value={name}
          onChange={(event) => rename(event.target.value)}
          className="min-w-0 max-w-44 truncate bg-transparent text-sm font-medium text-ink outline-none"
        />
        <ChevronDown className="size-3.5 shrink-0 text-muted" />
        {dirty ? <span className="ml-1 size-1.5 rounded-full bg-gold" title="Alterado" /> : null}
      </label>

      <nav className="ml-1 hidden items-center gap-0.5 text-[13px] text-muted lg:flex">
        <MenuLabel>Arquivo</MenuLabel>
        <MenuLabel>Editar</MenuLabel>
        <button type="button" className="rounded-lg px-2 py-1 hover:bg-black/[0.04] hover:text-ink" onClick={() => setModelsOpen(true)}>
          Item
        </button>
        <MenuLabel>Visualização</MenuLabel>
        <MenuLabel>Ajuda</MenuLabel>
      </nav>

      <div className="mx-auto hidden items-center gap-2 rounded-full bg-elevated/80 px-3 py-1 text-xs text-muted xl:flex">
        <span>Modelagem no navegador</span>
        <button type="button" className="font-medium text-gold hover:text-gold-dim" onClick={() => setModelsOpen(true)}>
          Abrir modelos
        </button>
      </div>

      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
        <ToolbarGroup>
          <Button size="icon" variant="ghost" aria-label="Desfazer (Ctrl+Z)" title="Desfazer · Ctrl+Z" disabled={!canUndo} onClick={undo}>
            <Undo2 className="size-4" />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Refazer (Ctrl+Y)" title="Refazer · Ctrl+Y" disabled={!canRedo} onClick={redo}>
            <Redo2 className="size-4" />
          </Button>
        </ToolbarGroup>

        <Divider />

        <ToolbarGroup>
          <Button size="sm" variant="ghost" data-testid="new-project" title="Novo projeto" onClick={() => guardUnsaved(newProject)}>
            Novo
          </Button>
          <Button size="sm" variant="ghost" data-testid="open-models" title="Modelos para personalizar" onClick={() => setModelsOpen(true)}>
            <LayoutTemplate className="size-4" />
            <span className="hidden md:inline">Modelos</span>
          </Button>
          <Button size="sm" variant="ghost" data-testid="open-reverse" title="ReverseCAD — STL → editável" onClick={() => setReverseOpen(true)}>
            <Upload className="size-4 rotate-180" />
            <span className="hidden md:inline">Reverse</span>
          </Button>
          <Button size="sm" variant="ghost" data-testid="open-library" title="Biblioteca local" onClick={() => setLibraryOpen(true)}>
            <FolderOpen className="size-4" />
            <span className="hidden xl:inline">Biblioteca</span>
          </Button>
          <Button size="sm" variant="ghost" data-testid="open-file" title="Abrir .bobinou.json" onClick={() => fileRef.current?.click()}>
            <HardDriveDownload className="size-4" />
            <span className="hidden xl:inline">Abrir</span>
          </Button>
          <Button size="sm" variant="ghost" data-testid="import-obj" title="Importar .OBJ, .3MF ou .STL" onClick={() => objRef.current?.click()}>
            <Upload className="size-4" />
            <span className="hidden xl:inline">Importar</span>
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
          <input
            ref={objRef}
            data-testid="obj-file"
            type="file"
            accept=".obj,.3mf,.stl,model/obj,model/3mf,model/stl,application/vnd.ms-package.3dmanufacturing-3dmodel+xml"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void file.arrayBuffer().then((buffer) => importMeshFile(buffer, file.name));
            }}
          />
          <Button size="sm" variant="ghost" data-testid="close-project" title="Fechar projeto" onClick={() => guardUnsaved(closeProject)}>
            Fechar
          </Button>
        </ToolbarGroup>

        <Divider />

        <ToolbarGroup>
          <Button size="sm" variant="ghost" data-testid="save-project" title="Salvar · Ctrl+S" onClick={() => void save()}>
            <Save className="size-4" />
            <span className="hidden sm:inline">Salvar</span>
          </Button>
          <Button size="sm" variant="line" data-testid="export-step" className="hidden lg:inline-flex" disabled={busy} title="Exportar STEP" onClick={onExportStep}>
            STEP
          </Button>
          <Button size="sm" variant="gold" data-testid="export-stl" disabled={busy} title="Exportar STL" onClick={onExportStl}>
            <Share2 className="size-4" />
            Exportar
          </Button>
        </ToolbarGroup>

        <Divider />

        <Button size="icon" variant="ghost" aria-label="Conta" title="Conta e nuvem" onClick={() => setAccountOpen(true)}>
          <UserRound className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" className="md:hidden" aria-label="Painel" title="História" onClick={() => setPanelOpen(!panelOpen)}>
          <PanelRight className="size-4" />
        </Button>
      </div>
    </header>
  );
}

function MenuLabel({ children }: { children: ReactNode }) {
  return <span className="cursor-default rounded-lg px-2 py-1">{children}</span>;
}

function ToolbarGroup({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-0.5">{children}</div>;
}

function Divider() {
  return <div className="mx-0.5 hidden h-5 w-px bg-line sm:block" aria-hidden />;
}
