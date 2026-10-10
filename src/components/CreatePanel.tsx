import { useEffect, useState } from "react";
import { uid } from "../cad/id";
import { loadCadFont, textProfiles } from "../cad/textOutline";
import type { ExtrudeOp, PlaneId, Tool } from "../cad/types";
import { parseMm } from "../lib/format";
import { lastBodyId, ORIGIN, useEditor, useLastBodyId } from "../store/editor";
import { Button } from "./ui/button";
import { Field } from "./Field";
import { PlaneSwitch } from "./PlaneSwitch";

export function CreatePanel({ tool }: { tool: Tool }) {
  if (tool === "rectangle" || tool === "circle" || tool === "line") return <SketchForm tool={tool} />;
  if (tool === "extrude") return <ExtrudeForm />;
  if (tool === "hole") return <HoleForm />;
  if (tool === "box") return <BoxForm />;
  if (tool === "cylinder") return <CylinderForm />;
  if (tool === "sphere") return <SphereForm />;
  if (tool === "move") return <MoveForm />;
  if (tool === "rotate") return <RotateForm />;
  if (tool === "slice") return <SliceForm />;
  if (tool === "fillet") return <EdgeForm kind="fillet" />;
  if (tool === "chamfer") return <EdgeForm kind="chamfer" />;
  if (tool === "shell") return <ShellForm />;
  if (tool === "revolve") return <RevolveForm />;
  if (tool === "mirror") return <MirrorForm />;
  if (tool === "pattern") return <PatternForm />;
  if (tool === "circular") return <CircularForm />;
  if (tool === "polygon") return <PolygonForm />;
  if (tool === "ellipse") return <EllipseForm />;
  if (tool === "arc") return <ArcForm />;
  if (tool === "angle") return <AngleForm />;
  if (tool === "loft") return <LoftForm />;
  if (tool === "text") return <TextForm />;
  return null;
}

function SketchForm({ tool }: { tool: "rectangle" | "circle" | "line" }) {
  const plane = useEditor((state) => state.plane);
  const setPlane = useEditor((state) => state.setPlane);
  const addSketchEntity = useEditor((state) => state.addSketchEntity);
  const finishSketch = useEditor((state) => state.finishSketch);
  const [width, setWidth] = useState(tool === "rectangle" ? "60" : "20");
  const [height, setHeight] = useState(tool === "rectangle" ? "40" : "10");
  const [x, setX] = useState("0");
  const [y, setY] = useState("0");
  const [x2, setX2] = useState("30");
  const [y2, setY2] = useState("0");
  const [length, setLength] = useState("30");
  const [angle, setAngle] = useState("0");
  const [lineMode, setLineMode] = useState<"points" | "polar">("points");
  const [error, setError] = useState("");

  function create() {
    if (tool === "rectangle") {
      const size = pair(width, height);
      const center = pair(x, y);
      if (!size || size[0] <= 0 || size[1] <= 0 || !center) {
        setError("Informe largura e altura maiores que zero.");
        return;
      }
      addSketchEntity(plane, { kind: "rectangle", width: size[0], height: size[1], centerX: center[0], centerY: center[1] });
    } else if (tool === "circle") {
      const diameter = parseMm(width);
      const center = pair(x, y);
      if (diameter == null || diameter <= 0 || !center) {
        setError("Informe um diâmetro maior que zero.");
        return;
      }
      addSketchEntity(plane, { kind: "circle", radius: diameter / 2, cx: center[0], cy: center[1] });
    } else if (lineMode === "polar") {
      const start = pair(x, y);
      const len = parseMm(length);
      const ang = parseMm(angle) ?? 0;
      if (!start || len == null || len <= 0) {
        setError("Informe origem, comprimento e ângulo.");
        return;
      }
      const rad = (ang * Math.PI) / 180;
      addSketchEntity(plane, {
        kind: "line",
        x1: start[0],
        y1: start[1],
        x2: start[0] + Math.cos(rad) * len,
        y2: start[1] + Math.sin(rad) * len,
      });
    } else {
      const start = pair(x, y);
      const end = pair(x2, y2);
      if (!start || !end) {
        setError("Informe as duas extremidades.");
        return;
      }
      addSketchEntity(plane, { kind: "line", x1: start[0], y1: start[1], x2: end[0], y2: end[1] });
    }
    setError("");
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <p className="text-xs leading-relaxed text-muted">
        {tool === "rectangle" ? "Retângulo no plano ativo. Também é possível arrastar na grade." : null}
        {tool === "circle" ? "Círculo pelo diâmetro. O centro usa as coordenadas do plano." : null}
        {tool === "line" ? "Linha por dois pontos ou por comprimento + ângulo." : null}
      </p>
      <PlaneSwitch value={plane} onChange={setPlane} />
      {tool === "rectangle" ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Largura" value={width} onChange={setWidth} testId="input-width" />
          <Field label="Altura" value={height} onChange={setHeight} testId="input-height" />
          <Field label="Centro X" value={x} onChange={setX} testId="input-cx" />
          <Field label="Centro Y" value={y} onChange={setY} testId="input-cy" />
        </div>
      ) : null}
      {tool === "circle" ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Diâmetro" value={width} onChange={setWidth} testId="input-diameter" />
          <span />
          <Field label="Centro X" value={x} onChange={setX} testId="input-cx" />
          <Field label="Centro Y" value={y} onChange={setY} testId="input-cy" />
        </div>
      ) : null}
      {tool === "line" ? (
        <>
          <div className="grid grid-cols-2 gap-1">
            <Toggle active={lineMode === "points"} onClick={() => setLineMode("points")} label="2 pontos" />
            <Toggle active={lineMode === "polar"} onClick={() => setLineMode("polar")} label="Comp. + ângulo" />
          </div>
          {lineMode === "points" ? (
            <div className="grid grid-cols-2 gap-2">
              <Field label="X1" value={x} onChange={setX} />
              <Field label="Y1" value={y} onChange={setY} />
              <Field label="X2" value={x2} onChange={setX2} />
              <Field label="Y2" value={y2} onChange={setY2} />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Origem X" value={x} onChange={setX} />
              <Field label="Origem Y" value={y} onChange={setY} />
              <Field label="Comprimento" value={length} onChange={setLength} />
              <Field label="Ângulo" value={angle} onChange={setAngle} suffix="°" />
            </div>
          )}
        </>
      ) : null}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button type="submit" variant="gold" data-testid="create-feature">
        Criar perfil
      </Button>
      <Button type="button" variant="line" data-testid="finish-sketch-panel" onClick={() => finishSketch()}>
        Concluir esboço
      </Button>
    </form>
  );
}

function ExtrudeForm() {
  const project = useEditor((state) => state.project);
  const addFeature = useEditor((state) => state.addFeature);
  const flash = useEditor((state) => state.flash);
  const sketches = project.features.filter((feature) => feature.type === "sketch");
  const [sketchId, setSketchId] = useState(sketches.at(-1)?.id ?? "");
  const [distance, setDistance] = useState("5");
  const direction = 1 as const;
  const [operation, setOperation] = useState<ExtrudeOp>("new");
  const [error, setError] = useState("");

  function create() {
    const value = parseMm(distance);
    if (!sketchId) {
      setError("Desenhe um perfil fechado antes de extrudar.");
      return;
    }
    if (value == null || value <= 0) {
      setError("A distância deve ser maior que zero.");
      return;
    }
    const targetId = operation === "new" ? undefined : lastBodyId();
    if (operation !== "new" && !targetId) {
      flash("Não há sólido para adicionar ou subtrair. A extrusão criará um novo corpo.", "info");
    }
    addFeature({
      type: "extrude",
      id: uid(),
      name: "Extrusão",
      sketchId,
      distance: value,
      direction,
      operation: operation !== "new" && !targetId ? "new" : operation,
      targetId,
    });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.16em] text-muted">
        Esboço
        <select
          data-testid="input-sketch"
          value={sketchId}
          onChange={(event) => setSketchId(event.target.value)}
          className="h-9 rounded-xl border border-line bg-white px-2 font-sans text-sm normal-case tracking-normal text-ink outline-none focus:border-gold"
        >
          {sketches.length === 0 ? <option value="">Nenhum esboço</option> : null}
          {sketches.map((sketch) => (
            <option key={sketch.id} value={sketch.id}>
              {sketch.name}
            </option>
          ))}
        </select>
      </label>
      <Field label="Distância" value={distance} onChange={setDistance} testId="input-distance" />
      <p className="text-xs text-muted">Face azul + seta de distância na viewport. A peça sobe a partir da placa.</p>
      <div className="grid grid-cols-3 gap-1">
        <Toggle active={operation === "new"} onClick={() => setOperation("new")} label="Novo" />
        <Toggle active={operation === "add"} onClick={() => setOperation("add")} label="Unir" />
        <Toggle active={operation === "cut"} onClick={() => setOperation("cut")} label="Cortar" />
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <p className="text-xs text-muted">Puxe na viewport (E) ou informe a distância aqui.</p>
      <Button type="submit" variant="gold" data-testid="create-feature">
        Extrudar
      </Button>
    </form>
  );
}

function HoleForm() {
  const plane = useEditor((state) => state.plane);
  const setPlane = useEditor((state) => state.setPlane);
  const addFeature = useEditor((state) => state.addFeature);
  const holeDraft = useEditor((state) => state.holeDraft);
  const updateHoleDraft = useEditor((state) => state.updateHoleDraft);
  const commitHoleDraft = useEditor((state) => state.commitHoleDraft);
  const cancelHoleDraft = useEditor((state) => state.cancelHoleDraft);
  const [diameter, setDiameter] = useState("6");
  const [x, setX] = useState("0");
  const [y, setY] = useState("0");
  const [depth, setDepth] = useState("5");
  const [through, setThrough] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!holeDraft) return;
    setDiameter(String(holeDraft.diameter));
    setX(String(holeDraft.position[0]));
    setY(String(holeDraft.position[1]));
    setDepth(String(holeDraft.depth));
    setThrough(holeDraft.through);
  }, [holeDraft]);

  function create() {
    if (holeDraft) {
      commitHoleDraft();
      return;
    }
    const targetId = lastBodyId();
    const size = parseMm(diameter);
    const position = pair(x, y);
    const holeDepth = parseMm(depth);
    if (!targetId) {
      setError("Crie um sólido antes de furar.");
      return;
    }
    if (size == null || size <= 0 || !position || (!through && (holeDepth == null || holeDepth <= 0))) {
      setError("Informe um diâmetro válido.");
      return;
    }
    addFeature({
      type: "hole",
      id: uid(),
      name: "Furo",
      diameter: size,
      plane,
      origin: ORIGIN,
      position,
      through,
      depth: holeDepth ?? size,
      targetId,
    });
  }

  function syncDraftNumber(key: "diameter" | "depth" | "x" | "y", raw: string) {
    const value = parseMm(raw);
    if (value == null) return;
    if (!holeDraft) return;
    if (key === "x") updateHoleDraft({ position: [value, holeDraft.position[1]] });
    else if (key === "y") updateHoleDraft({ position: [holeDraft.position[0], value] });
    else if (key === "diameter") updateHoleDraft({ diameter: value });
    else updateHoleDraft({ depth: value, through: false });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <p className="text-xs text-muted">
        {holeDraft
          ? "Preview vermelho na viewport. Arraste centro, Ø e profundidade — ou ajuste aqui."
          : "Clique numa face na viewport, ou informe diâmetro e posição. Passante atravessa o sólido."}
      </p>
      {holeDraft ? null : <PlaneSwitch value={plane} onChange={(next: PlaneId) => setPlane(next)} />}
      <Field
        label="Diâmetro"
        value={diameter}
        onChange={(value) => {
          setDiameter(value);
          syncDraftNumber("diameter", value);
        }}
        testId="input-diameter"
      />
      <div className="grid grid-cols-2 gap-2">
        <Field
          label="Centro X"
          value={x}
          onChange={(value) => {
            setX(value);
            syncDraftNumber("x", value);
          }}
          testId="input-hole-x"
        />
        <Field
          label="Centro Y"
          value={y}
          onChange={(value) => {
            setY(value);
            syncDraftNumber("y", value);
          }}
          testId="input-hole-y"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          data-testid="hole-through"
          type="checkbox"
          checked={through}
          onChange={(event) => {
            setThrough(event.target.checked);
            if (holeDraft) updateHoleDraft({ through: event.target.checked });
          }}
        />
        Passante
      </label>
      {through ? null : (
        <Field
          label="Profundidade"
          value={depth}
          onChange={(value) => {
            setDepth(value);
            syncDraftNumber("depth", value);
          }}
        />
      )}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <div className="flex gap-2">
        {holeDraft ? (
          <Button type="button" variant="line" onClick={() => cancelHoleDraft()}>
            Cancelar
          </Button>
        ) : null}
        <Button type="submit" variant="gold" data-testid="create-feature" className="flex-1">
          {holeDraft ? "Confirmar furo" : "Criar furo"}
        </Button>
      </div>
    </form>
  );
}

function BoxForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const flash = useEditor((state) => state.flash);
  const [width, setWidth] = useState("40");
  const [depth, setDepth] = useState("30");
  const [height, setHeight] = useState("20");
  const [error, setError] = useState("");

  function create() {
    const size = [parseMm(width), parseMm(depth), parseMm(height)];
    if (size.some((value) => value == null || value <= 0)) {
      setError("Informe largura, profundidade e altura maiores que zero.");
      return;
    }
    setError("");
    addFeature({
      type: "box",
      id: uid(),
      name: "Cubo",
      width: size[0]!,
      depth: size[1]!,
      height: size[2]!,
      position: ORIGIN,
      rotation: ORIGIN,
    });
    flash(`Cubo ${size[0]} × ${size[1]} × ${size[2]} mm criado.`, "ok");
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <p className="text-xs leading-relaxed text-muted">Paralelepípedo paramétrico na origem. Bom ponto de partida para casca e chanfro.</p>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Largura" value={width} onChange={setWidth} testId="input-box-w" />
        <Field label="Prof." value={depth} onChange={setDepth} testId="input-box-d" />
        <Field label="Altura" value={height} onChange={setHeight} testId="input-box-h" />
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button type="button" variant="gold" data-testid="create-feature" onClick={create}>
        Criar cubo
      </Button>
    </form>
  );
}

function CylinderForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const [diameter, setDiameter] = useState("16");
  const [height, setHeight] = useState("20");
  return (
    <form
      className="grid grid-cols-2 gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const size = parseMm(diameter);
        const length = parseMm(height);
        if (size == null || length == null || size <= 0 || length <= 0) return;
        addFeature({ type: "cylinder", id: uid(), name: "Cilindro", radius: size / 2, height: length, position: ORIGIN, rotation: ORIGIN });
      }}
    >
      <Field label="Diâmetro" value={diameter} onChange={setDiameter} />
      <Field label="Altura" value={height} onChange={setHeight} />
      <Button className="col-span-2" type="submit" variant="gold" data-testid="create-feature">
        Criar cilindro
      </Button>
    </form>
  );
}

function SphereForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const [diameter, setDiameter] = useState("20");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const size = parseMm(diameter);
        if (size == null || size <= 0) return;
        addFeature({ type: "sphere", id: uid(), name: "Esfera", radius: size / 2, position: ORIGIN });
      }}
    >
      <Field label="Diâmetro" value={diameter} onChange={setDiameter} />
      <Button type="submit" variant="gold" data-testid="create-feature">
        Criar esfera
      </Button>
    </form>
  );
}

function MoveForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const selection = useEditor((state) => state.selection);
  const [x, setX] = useState("10");
  const [y, setY] = useState("0");
  const [z, setZ] = useState("0");
  const bodyId = useLastBodyId();
  const targetId = selection?.featureId ?? bodyId;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!targetId) return;
        addFeature({
          type: "transform",
          id: uid(),
          name: "Mover",
          targetId,
          translation: [parseMm(x) ?? 0, parseMm(y) ?? 0, parseMm(z) ?? 0],
          rotation: [0, 0, 0],
        });
      }}
    >
      <p className="text-xs text-muted">Arraste a peça na mesa. Segure Shift e arraste para cima/baixo (eixo Z).</p>
      <div className="grid grid-cols-3 gap-2">
        <Field label="X" value={x} onChange={setX} />
        <Field label="Y" value={y} onChange={setY} />
        <Field label="Z" value={z} onChange={setZ} />
      </div>
      <Button type="submit" variant="gold" disabled={!targetId} data-testid="create-feature">
        Aplicar
      </Button>
    </form>
  );
}

function RotateForm() {
  const rotateBody = useEditor((state) => state.rotateBody);
  const selection = useEditor((state) => state.selection);
  const [rz, setRz] = useState("90");
  const bodyId = useLastBodyId();
  const targetId = selection?.featureId ?? bodyId;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!targetId) return;
        rotateBody(targetId, parseMm(rz) ?? 0);
      }}
    >
      <p className="text-xs text-muted">Gira a peça ou malha em torno do eixo Z. Use o botão direito para atalhos ±90°.</p>
      <Field label="Ângulo Z" value={rz} onChange={setRz} suffix="°" testId="input-rotate-z" />
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="line" disabled={!targetId} onClick={() => targetId && rotateBody(targetId, 90)}>
          +90°
        </Button>
        <Button type="button" variant="line" disabled={!targetId} onClick={() => targetId && rotateBody(targetId, -90)}>
          −90°
        </Button>
      </div>
      <Button type="submit" variant="gold" disabled={!targetId} data-testid="create-feature">
        Girar
      </Button>
    </form>
  );
}

function SliceForm() {
  const sliceBody = useEditor((state) => state.sliceBody);
  const selection = useEditor((state) => state.selection);
  const bbox = useEditor((state) => state.model?.bbox ?? null);
  const bodyId = useLastBodyId();
  const targetId = selection?.featureId ?? bodyId;
  const defaultHeight = bbox ? ((bbox.min[2] + bbox.max[2]) / 2).toFixed(1) : "5";
  const [height, setHeight] = useState(defaultHeight);
  const [keep, setKeep] = useState<"below" | "above" | "both">("below");

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const value = parseMm(height);
        if (!targetId || value == null) return;
        sliceBody(targetId, value, keep);
      }}
    >
      <p className="text-xs text-muted">
        Corta o sólido numa altura Z. “Dividir” mantém os dois corpos (como Dividir corpo).
      </p>
      <Field label="Altura Z" value={height} onChange={setHeight} testId="input-slice-height" />
      <div className="grid grid-cols-3 gap-1">
        <Toggle active={keep === "below"} onClick={() => setKeep("below")} label="Abaixo" />
        <Toggle active={keep === "above"} onClick={() => setKeep("above")} label="Acima" />
        <Toggle active={keep === "both"} onClick={() => setKeep("both")} label="Dividir" />
      </div>
      {bbox ? (
        <p className="text-[11px] text-muted">
          Peça de Z {bbox.min[2].toFixed(1)} a {bbox.max[2].toFixed(1)} mm
        </p>
      ) : null}
      <Button type="submit" variant="gold" disabled={!targetId} data-testid="create-feature">
        {keep === "both" ? "Dividir corpo" : "Cortar"}
      </Button>
    </form>
  );
}

function AngleForm() {
  const plane = useEditor((state) => state.plane);
  const setPlane = useEditor((state) => state.setPlane);
  const addSketchEntity = useEditor((state) => state.addSketchEntity);
  const [x, setX] = useState("0");
  const [y, setY] = useState("0");
  const [length, setLength] = useState("30");
  const [angle, setAngle] = useState("45");
  const [heading, setHeading] = useState("0");
  const [error, setError] = useState("");

  function create() {
    const origin = pair(x, y);
    const len = parseMm(length);
    const ang = parseMm(angle);
    const head = parseMm(heading) ?? 0;
    if (!origin || len == null || ang == null || len <= 0) {
      setError("Informe o vértice, o comprimento e o ângulo.");
      return;
    }
    const radA = (head * Math.PI) / 180;
    const radB = ((head + ang) * Math.PI) / 180;
    addSketchEntity(plane, {
      kind: "line",
      x1: origin[0],
      y1: origin[1],
      x2: origin[0] + Math.cos(radA) * len,
      y2: origin[1] + Math.sin(radA) * len,
    });
    addSketchEntity(plane, {
      kind: "line",
      x1: origin[0],
      y1: origin[1],
      x2: origin[0] + Math.cos(radB) * len,
      y2: origin[1] + Math.sin(radB) * len,
    });
    setError("");
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <p className="text-xs text-muted">Duas linhas a partir do mesmo vértice, com o ângulo entre elas.</p>
      <PlaneSwitch value={plane} onChange={setPlane} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Vértice X" value={x} onChange={setX} />
        <Field label="Vértice Y" value={y} onChange={setY} />
        <Field label="Comprimento" value={length} onChange={setLength} />
        <Field label="Ângulo" value={angle} onChange={setAngle} suffix="°" testId="input-angle" />
        <Field label="Direção 1ª" value={heading} onChange={setHeading} suffix="°" />
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button type="submit" variant="gold" data-testid="create-feature">
        Criar ângulo
      </Button>
    </form>
  );
}

function EdgeForm({ kind }: { kind: "fillet" | "chamfer" }) {
  const addFeature = useEditor((state) => state.addFeature);
  const flash = useEditor((state) => state.flash);
  const project = useEditor((state) => state.project);
  const bbox = useEditor((state) => state.model?.bbox ?? null);
  const [amount, setAmount] = useState("0.8");
  const [error, setError] = useState("");
  const targetId = useLastBodyId();
  const openShell = targetId
    ? [...project.features].reverse().find((feature) => feature.type === "shell" && !feature.suppressed && feature.openTop && feature.targetId === targetId)
    : undefined;

  function create() {
    const value = parseMm(amount);
    if (!targetId) {
      setError("Crie um sólido antes de chanfrar ou arredondar.");
      return;
    }
    if (value == null || value <= 0) {
      setError("Informe uma medida maior que zero.");
      return;
    }
    setError("");
    // Após casca aberta, chanfro em todas as arestas costuma falhar no OCCT — usa a aresta do topo externo.
    const anchor =
      openShell && bbox
        ? ([((bbox.min[0] + bbox.max[0]) / 2), bbox.min[1], bbox.max[2]] as [number, number, number])
        : undefined;
    addFeature(
      kind === "fillet"
        ? { type: "fillet", id: uid(), name: "Filete", targetId, radius: value, anchor }
        : { type: "chamfer", id: uid(), name: "Chanfro", targetId, distance: value, anchor },
    );
    flash(
      kind === "fillet"
        ? `Filete de ${value} mm aplicado${anchor ? " na borda do topo" : ""}.`
        : `Chanfro de ${value} mm aplicado${anchor ? " na borda do topo" : ""}.`,
      "ok",
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <p className="text-xs text-muted">
        {openShell
          ? "Há uma casca com topo aberto: o comando aplica o corte na borda do topo (mais estável). Para outra aresta, clique nela com Selecionar."
          : "Aplica em todas as bordas do sólido. Para uma borda só, clique nela com Selecionar e use o painel."}
      </p>
      <Field label={kind === "fillet" ? "Raio" : "Distância"} value={amount} onChange={setAmount} testId="input-edge-amount" />
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {!targetId ? <p className="text-xs text-gold">Aguardando um sólido no modelo…</p> : null}
      <Button type="button" variant="gold" disabled={!targetId} data-testid="create-feature" onClick={create}>
        {kind === "fillet" ? "Arredondar bordas" : openShell ? "Chanfrar topo" : "Chanfrar bordas"}
      </Button>
    </form>
  );
}

function RevolveForm() {
  const project = useEditor((state) => state.project);
  const addFeature = useEditor((state) => state.addFeature);
  const sketches = project.features.filter((feature) => feature.type === "sketch");
  const sketchId = sketches.at(-1)?.id ?? "";
  const [axis, setAxis] = useState<"X" | "Y" | "Z">("Z");
  const [angle, setAngle] = useState("360");
  const [error, setError] = useState("");
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const degrees = parseMm(angle);
      if (!sketchId || degrees == null || degrees <= 0 || degrees > 360) {
        setError("Escolha um esboço e um ângulo de 1 a 360°. O perfil não pode cruzar o eixo.");
        return;
      }
      setError("");
      addFeature({ type: "revolve", id: uid(), name: "Revolução", sketchId, axis, angle: degrees });
    }}>
      <p className="text-xs text-muted">Gira o perfil em torno do eixo. O esboço precisa estar num plano que contenha o eixo e não pode cruzá-lo. Exemplo: retângulo no plano XZ, eixo Z.</p>
      <Field label="Ângulo" value={angle} onChange={setAngle} suffix="°" />
      <div className="grid grid-cols-3 gap-1">
        {(["X", "Y", "Z"] as const).map((item) => <Toggle key={item} active={axis === item} onClick={() => setAxis(item)} label={item} />)}
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button type="submit" variant="gold" disabled={!sketchId} data-testid="create-feature">Revolver</Button>
    </form>
  );
}

function MirrorForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const [plane, setPlane] = useState<PlaneId>("YZ");
  const targetId = useLastBodyId();
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      if (!targetId) return;
      addFeature({ type: "mirror", id: uid(), name: "Espelho", targetId, plane, keepOriginal: true });
    }}>
      <p className="text-xs text-muted">Espelha o sólido e mantém o original. O plano YZ inverte X.</p>
      <div className="grid grid-cols-3 gap-1">
        {(["XY", "XZ", "YZ"] as const).map((item) => <Toggle key={item} active={plane === item} onClick={() => setPlane(item)} label={item} />)}
      </div>
      <Button type="submit" variant="gold" disabled={!targetId} data-testid="create-feature">Espelhar</Button>
    </form>
  );
}

function PatternForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const [axis, setAxis] = useState<"X" | "Y" | "Z">("X");
  const [count, setCount] = useState("3");
  const [spacing, setSpacing] = useState("30");
  const targetId = useLastBodyId();
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const copies = parseMm(count);
      const gap = parseMm(spacing);
      if (!targetId || copies == null || gap == null || copies < 2 || gap === 0) return;
      addFeature({ type: "pattern", id: uid(), name: "Padrão", targetId, axis, count: Math.round(copies), spacing: gap });
    }}>
      <p className="text-xs text-muted">Repete o sólido ao longo de um eixo. A quantidade e o espaçamento continuam editáveis.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Quantidade" value={count} onChange={setCount} suffix="" />
        <Field label="Espaço" value={spacing} onChange={setSpacing} />
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(["X", "Y", "Z"] as const).map((item) => <Toggle key={item} active={axis === item} onClick={() => setAxis(item)} label={item} />)}
      </div>
      <Button type="submit" variant="gold" disabled={!targetId} data-testid="create-feature">Repetir</Button>
    </form>
  );
}

function CircularForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const [count, setCount] = useState("4");
  const [axis, setAxis] = useState<"X" | "Y" | "Z">("Z");
  const targetId = useLastBodyId();
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const copies = parseMm(count);
      if (!targetId || copies == null || copies < 2) return;
      addFeature({ type: "circular-pattern", id: uid(), name: "Padrão circular", targetId, axis, count: Math.round(copies) });
    }}>
      <p className="text-xs text-muted">Repete o sólido em volta do eixo, fechando a volta. Afaste a peça do eixo para as cópias não se sobreporem.</p>
      <Field label="Quantidade" value={count} onChange={setCount} suffix="" />
      <div className="grid grid-cols-3 gap-1">
        {(["X", "Y", "Z"] as const).map((item) => <Toggle key={item} active={axis === item} onClick={() => setAxis(item)} label={item} />)}
      </div>
      <Button type="submit" variant="gold" disabled={!targetId} data-testid="create-feature">Repetir em volta</Button>
    </form>
  );
}

function EllipseForm() {
  const plane = useEditor((state) => state.plane);
  const addSketchEntity = useEditor((state) => state.addSketchEntity);
  const [major, setMajor] = useState("30");
  const [minor, setMinor] = useState("16");
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const a = parseMm(major);
      const b = parseMm(minor);
      if (a == null || b == null || a <= 0 || b <= 0) return;
      addSketchEntity(plane, { kind: "ellipse", cx: 0, cy: 0, major: a / 2, minor: b / 2 });
    }}>
      <p className="text-xs text-muted">Elipse no plano {plane}. Os valores são os diâmetros maior e menor.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Maior" value={major} onChange={setMajor} />
        <Field label="Menor" value={minor} onChange={setMinor} />
      </div>
      <Button type="submit" variant="gold" data-testid="create-feature">Criar elipse</Button>
    </form>
  );
}

function ArcForm() {
  const plane = useEditor((state) => state.plane);
  const addSketchEntity = useEditor((state) => state.addSketchEntity);
  const [diameter, setDiameter] = useState("20");
  const [sweep, setSweep] = useState("90");
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const size = parseMm(diameter);
      const angle = parseMm(sweep);
      if (size == null || angle == null || size <= 0 || angle <= 1 || angle >= 360) return;
      addSketchEntity(plane, { kind: "arc", cx: 0, cy: 0, radius: size / 2, startAngle: 0, endAngle: angle });
    }}>
      <p className="text-xs text-muted">Setor circular fechado até o centro. A extrusão vira um sólido, não só uma linha.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Diâmetro" value={diameter} onChange={setDiameter} />
        <Field label="Abertura" value={sweep} onChange={setSweep} suffix="°" />
      </div>
      <Button type="submit" variant="gold" data-testid="create-feature">Criar arco</Button>
    </form>
  );
}

function LoftForm() {
  const project = useEditor((state) => state.project);
  const addFeature = useEditor((state) => state.addFeature);
  const sketches = project.features.filter((feature) => feature.type === "sketch");
  const [error, setError] = useState("");
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      if (sketches.length < 2) {
        setError("Desenhe dois círculos, cada um no seu esboço e em alturas diferentes.");
        return;
      }
      setError("");
      addFeature({
        type: "loft",
        id: uid(),
        name: "Loft",
        baseSketchId: sketches[sketches.length - 2].id,
        topSketchId: sketches[sketches.length - 1].id,
      });
    }}>
      <p className="text-xs text-muted">Liga os dois últimos círculos. Exemplo: um em Z = 0 e outro em Z = 20.</p>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button type="submit" variant="gold" disabled={sketches.length < 2} data-testid="create-feature">Criar loft</Button>
    </form>
  );
}

function PolygonForm() {
  const plane = useEditor((state) => state.plane);
  const addSketchEntity = useEditor((state) => state.addSketchEntity);
  const [sides, setSides] = useState("6");
  const [diameter, setDiameter] = useState("20");
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const count = parseMm(sides);
      const size = parseMm(diameter);
      if (count == null || size == null || count < 3 || size <= 0) return;
      addSketchEntity(plane, { kind: "polygon", cx: 0, cy: 0, radius: size / 2, sides: Math.round(count) });
    }}>
      <p className="text-xs text-muted">Polígono regular no plano {plane}. O diâmetro é o da circunferência que passa pelos vértices.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Lados" value={sides} onChange={setSides} suffix="" />
        <Field label="Diâmetro" value={diameter} onChange={setDiameter} />
      </div>
      <Button type="submit" variant="gold" data-testid="create-feature">Criar polígono</Button>
    </form>
  );
}

function ShellForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const flash = useEditor((state) => state.flash);
  const [thickness, setThickness] = useState("2");
  const [openTop, setOpenTop] = useState(true);
  const [error, setError] = useState("");
  const targetId = useLastBodyId();

  function create() {
    const wall = parseMm(thickness);
    if (!targetId || wall == null || wall <= 0) {
      setError("Crie um sólido e informe a espessura.");
      return;
    }
    setError("");
    addFeature({ type: "shell", id: uid(), name: "Casca", targetId, thickness: wall, openTop });
    flash(openTop ? `Casca de ${wall} mm com topo aberto.` : `Casca de ${wall} mm criada.`, "ok");
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create();
      }}
    >
      <p className="text-xs leading-relaxed text-muted">Escava o sólido e deixa uma parede. Com o topo aberto vira um vaso ou uma cuba.</p>
      <Field label="Espessura" value={thickness} onChange={setThickness} testId="input-shell-thickness" />
      <label className="flex items-center gap-2 text-sm text-ink">
        <input data-testid="shell-open" type="checkbox" checked={openTop} onChange={(event) => setOpenTop(event.target.checked)} />
        Abrir a face de cima
      </label>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {!targetId ? <p className="text-xs text-gold">Crie um cubo ou extrusão antes da casca.</p> : null}
      <Button type="button" variant="gold" disabled={!targetId} data-testid="create-feature" onClick={create}>
        Criar casca
      </Button>
    </form>
  );
}

function TextForm() {
  const addFeature = useEditor((state) => state.addFeature);
  const plane = useEditor((state) => state.plane);
  const cursor = useEditor((state) => state.textCursor);
  const [text, setText] = useState("BOBINOU");
  const [size, setSize] = useState("8");
  const [depth, setDepth] = useState("1");
  const [border, setBorder] = useState("4");
  const [borderHole, setBorderHole] = useState("5");
  const [withBorder, setWithBorder] = useState(false);
  const [x, setX] = useState(String(cursor[0]));
  const [y, setY] = useState(String(cursor[1]));
  useEffect(() => {
    setX(String(cursor[0]));
    setY(String(cursor[1]));
  }, [cursor]);
  const [operation, setOperation] = useState<"cut" | "add" | "new">("cut");
  const [error, setError] = useState("");
  const targetId = useLastBodyId();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const height = parseMm(size);
        const thickness = parseMm(depth);
        const position = pair(x, y);
        const pad = parseMm(border) ?? 0;
        const hole = parseMm(borderHole) ?? 0;
        if (!text.trim() || height == null || thickness == null || !position || height <= 0 || thickness <= 0) {
          setError("Informe o texto, a altura e a profundidade.");
          return;
        }
        const op = withBorder ? "new" : operation;
        if (op !== "new" && !targetId) {
          setError("Crie um sólido antes de gravar ou relevar.");
          return;
        }
        setError("");
        void loadCadFont().then((font) => {
          const profiles = textProfiles(font, text, height, position);
          if (profiles.outers.length === 0) {
            setError("Esse texto não gerou contorno.");
            return;
          }
          addFeature({
            type: "text",
            id: uid(),
            name: withBorder ? "Chaveiro texto" : "Texto",
            text: text.trim(),
            size: height,
            depth: thickness,
            plane,
            position,
            operation: op === "new" || !targetId ? "new" : op,
            targetId: op === "new" ? undefined : targetId,
            outers: profiles.outers,
            holes: profiles.holes,
            border: withBorder ? Math.max(pad, 1) : 0,
            borderHole: withBorder ? Math.max(hole, 0) : 0,
          });
        });
      }}
    >
      <p className="text-xs leading-relaxed text-muted">
        Clique na placa para posicionar. Com borda, vira um chaveiro: placa + letras + furo para argola.
      </p>
      <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.16em] text-muted">
        Texto
        <input data-testid="input-text" value={text} onChange={(event) => setText(event.target.value)} className="h-9 rounded-xl border border-line bg-white px-2 font-sans text-sm normal-case tracking-normal text-ink outline-none focus:border-gold" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Altura" value={size} onChange={setSize} />
        <Field label="Profundidade" value={depth} onChange={setDepth} />
        <Field label="Centro X" value={x} onChange={setX} />
        <Field label="Centro Y" value={y} onChange={setY} />
      </div>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={withBorder} onChange={(event) => setWithBorder(event.target.checked)} data-testid="text-border" />
        Borda / chaveiro
      </label>
      {withBorder ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Borda" value={border} onChange={setBorder} testId="input-text-border" />
          <Field label="Furo argola" value={borderHole} onChange={setBorderHole} />
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          <Toggle active={operation === "cut"} onClick={() => setOperation("cut")} label="Gravar" />
          <Toggle active={operation === "add"} onClick={() => setOperation("add")} label="Relevo" />
          <Toggle active={operation === "new"} onClick={() => setOperation("new")} label="Solto" />
        </div>
      )}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button type="submit" variant="gold" data-testid="create-feature">{withBorder ? "Criar chaveiro" : "Colocar texto"}</Button>
    </form>
  );
}

function Toggle({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 rounded-xl border text-xs ${active ? "border-gold bg-gold/10 text-gold-dim" : "border-line text-muted"}`}
    >
      {label}
    </button>
  );
}

function pair(a: string, b: string): [number, number] | null {
  const x = parseMm(a);
  const y = parseMm(b);
  if (x == null || y == null) return null;
  return [x, y];
}
