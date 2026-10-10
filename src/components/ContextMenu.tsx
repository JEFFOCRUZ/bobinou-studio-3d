import { useEditor } from "../store/editor";

export function ContextMenu() {
  const menu = useEditor((state) => state.contextMenu);
  const close = useEditor((state) => state.closeContextMenu);
  const setTool = useEditor((state) => state.setTool);
  const rotateBody = useEditor((state) => state.rotateBody);
  const removeSelection = useEditor((state) => state.removeSelection);
  const bbox = useEditor((state) => state.model?.bbox ?? null);
  const sliceBody = useEditor((state) => state.sliceBody);
  const flash = useEditor((state) => state.flash);

  if (!menu) return null;

  const featureId = menu.featureId;

  function run(action: () => void) {
    action();
    close();
  }

  const midZ = bbox ? (bbox.min[2] + bbox.max[2]) / 2 : 5;

  return (
    <>
      <button type="button" className="fixed inset-0 z-40 cursor-default" aria-label="Fechar menu" onClick={close} />
      <div
        data-testid="context-menu"
        className="fixed z-50 min-w-[200px] overflow-hidden rounded-2xl border border-line bg-white py-1 shadow-xl"
        style={{ left: Math.min(menu.x, window.innerWidth - 220), top: Math.min(menu.y, window.innerHeight - 280) }}
      >
        <MenuItem
          label="Selecionar"
          onClick={() =>
            run(() => {
              setTool("select");
            })
          }
        />
        <MenuItem
          label="Mover"
          hint="M · Shift = Z"
          disabled={!featureId}
          onClick={() =>
            run(() => {
              setTool("move");
              flash("Arraste a peça. Segure Shift para subir ou descer.");
            })
          }
        />
        <MenuItem
          label="Girar 90°"
          disabled={!featureId}
          onClick={() =>
            run(() => {
              if (featureId) rotateBody(featureId, 90);
            })
          }
        />
        <MenuItem
          label="Girar −90°"
          disabled={!featureId}
          onClick={() =>
            run(() => {
              if (featureId) rotateBody(featureId, -90);
            })
          }
        />
        <MenuItem
          label="Girar…"
          disabled={!featureId}
          onClick={() =>
            run(() => {
              setTool("rotate");
            })
          }
        />
        <div className="my-1 border-t border-line" />
        <MenuItem
          label="Cortar na metade"
          disabled={!featureId || !bbox}
          onClick={() =>
            run(() => {
              if (featureId) sliceBody(featureId, midZ, "below");
            })
          }
        />
        <MenuItem
          label="Cortar altura…"
          disabled={!featureId}
          onClick={() =>
            run(() => {
              setTool("slice");
            })
          }
        />
        <div className="my-1 border-t border-line" />
        <MenuItem
          label="Novo esboço (retângulo)"
          onClick={() =>
            run(() => {
              setTool("rectangle");
            })
          }
        />
        <MenuItem
          label="Texto / borda"
          onClick={() =>
            run(() => {
              setTool("text");
            })
          }
        />
        <MenuItem
          label="Excluir"
          danger
          disabled={!featureId}
          onClick={() =>
            run(() => {
              removeSelection();
            })
          }
        />
      </div>
    </>
  );
}

function MenuItem({
  label,
  hint,
  onClick,
  disabled,
  danger,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm disabled:opacity-40 ${
        danger ? "text-danger hover:bg-danger/10" : "text-ink hover:bg-black/[0.04]"
      }`}
    >
      <span>{label}</span>
      {hint ? <span className="text-[10px] text-muted">{hint}</span> : null}
    </button>
  );
}
