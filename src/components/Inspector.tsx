import { useState } from "react";
import { uid } from "../cad/id";
import { alignLine, coincideStartToEnd, constraintLabel, lineLength } from "../cad/constraints";
import { lineWithLength } from "../cad/sketch";
import { loadCadFont, textProfiles } from "../cad/textOutline";
import { featureLabel } from "../cad/labels";
import { findFeature } from "../cad/project";
import type { Feature, FeatureError, SketchConstraint, SketchEntity } from "../cad/types";
import { lastBodyId, useEditor } from "../store/editor";
import { Button } from "./ui/button";

const noErrors: FeatureError[] = [];
import { CreatePanel } from "./CreatePanel";
import { NumberField } from "./Field";

/** Properties inspector for the side dock. Create commands live in FeatureDialog (under gizmo). */
export function Inspector({ mode = "auto" }: { mode?: "auto" | "properties" }) {
  const tool = useEditor((state) => state.tool);
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const creating = mode !== "properties" && tool !== "select" && tool !== "fuse" && tool !== "cut";

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-line/70 px-3 py-2.5">
        <div>
          <h2 className="text-[13px] font-semibold text-ink">{creating ? "Comando" : "Propriedades"}</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            {creating ? "Parâmetros do recurso" : "Medidas da seleção · setas no viewport para mover"}
          </p>
        </div>
        {creating ? (
          <span className="text-[10px] text-muted">Esc</span>
        ) : (
          <span className="rounded-lg border border-line px-2 py-1 text-[11px] text-muted">Selecionar</span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 scrollbar-thin">
        {creating ? <CreatePanel key={tool} tool={tool} /> : <SelectionProperties />}
        {!creating && selection ? (
          <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
            {hint(findFeature(project, selection.featureId))}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function hint(feature: Feature | undefined): string {
  if (!feature) return "Clique no sólido para selecionar uma face ou aresta. A geometria continua sendo o modelo B-Rep.";
  return featureLabel(feature);
}

function SelectionProperties() {
  const selection = useEditor((state) => state.selection);
  const project = useEditor((state) => state.project);
  const updateEntity = useEditor((state) => state.updateEntity);
  const updateFeature = useEditor((state) => state.updateFeature);
  const errors = useEditor((state) => state.model?.errors ?? noErrors);

  if (!selection) {
    return (
      <p className="text-sm leading-relaxed text-muted">
        Selecione um recurso na história para editar as medidas. O sólido é regenerado pelo kernel OpenCascade.
      </p>
    );
  }

  const feature = findFeature(project, selection.featureId);
  const error = errors.find((item) => item.featureId === selection.featureId || item.featureId === feature?.id);

  if (selection.kind === "entity") {
    const sketch = feature?.type === "sketch" ? feature : undefined;
    const entity = sketch?.entities.find((item) => item.id === selection.entityId);
    if (!sketch || !entity) return <p className="text-sm text-muted">Entidade removida.</p>;
    return (
      <div className="flex flex-col gap-3">
        <EntityFields sketchId={sketch.id} entity={entity} onChange={(patch) => updateEntity(sketch.id, entity.id, patch)} />
        <ConstraintPanel sketchId={sketch.id} entityId={entity.id} constraints={sketch.constraints ?? []} />
        {error ? <p className="text-xs text-danger">{error.message}</p> : null}
      </div>
    );
  }

  if (!feature || feature.type === "sketch") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted">
          Esboço {feature?.type === "sketch" ? feature.plane : ""}
          {feature?.type === "sketch" && feature.faceRef ? " · na face" : ""}. Selecione uma entidade para editar as cotas.
        </p>
        {feature?.type === "sketch" && (feature.constraints?.length ?? 0) > 0 ? (
          <ConstraintPanel sketchId={feature.id} entityId={null} constraints={feature.constraints ?? []} />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {selection.kind === "face" ? (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            size="sm"
            variant="gold"
            data-testid="sketch-on-face"
            onClick={() => {
              if (!selection.anchor || !selection.normal) {
                useEditor.getState().flash("Selecione a face no viewport (com ângulo).", "error");
                return;
              }
              useEditor.getState().startSketchOnFace(selection.featureId, selection.anchor, selection.normal, selection.faceId);
            }}
          >
            Esboço nesta face
          </Button>
          <p className="text-[11px] text-muted">Desenhe um perfil na face e extruda/corte a partir dela.</p>
        </div>
      ) : null}
      {selection.kind === "face" && feature?.type === "extrude" ? (
        <NumberField
          label={selection.normal && Math.abs(selection.normal[2]) < 0.6 ? "Deslocar face" : "Puxar face"}
          value={selection.normal && Math.abs(selection.normal[2]) < 0.6 ? 0 : feature.distance}
          testId="pull-face"
          onCommit={(value) => useEditor.getState().pullFace(feature.id, value, selection.kind === "face" ? selection.normal : undefined)}
        />
      ) : null}
      {selection.kind === "edge" ? <EdgeAction anchor={selection.anchor} featureId={selection.featureId} /> : null}
      <FeatureFields feature={feature} onChange={(patch) => updateFeature(feature.id, patch)} />
      {error ? <p className="text-xs text-danger">{error.message}</p> : null}
    </div>
  );
}

function ConstraintPanel({
  sketchId,
  entityId,
  constraints,
}: {
  sketchId: string;
  entityId: string | null;
  constraints: SketchConstraint[];
}) {
  const addConstraint = useEditor((state) => state.addConstraint);
  const removeConstraint = useEditor((state) => state.removeConstraint);
  const project = useEditor((state) => state.project);
  const sketch = project.features.find((feature) => feature.id === sketchId && feature.type === "sketch");
  const entity = entityId && sketch?.type === "sketch" ? sketch.entities.find((item) => item.id === entityId) : null;
  const related = constraints.filter((constraint) => {
    if (!entityId) return true;
    if ("entityId" in constraint && constraint.entityId === entityId) return true;
    if (constraint.type === "coincident") return constraint.a.entityId === entityId || constraint.b.entityId === entityId;
    if (constraint.type === "parallel" || constraint.type === "equal") return constraint.aId === entityId || constraint.bId === entityId;
    return false;
  });

  return (
    <div className="rounded-xl border border-line bg-elevated/50 p-2" data-testid="constraint-panel">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gold">Restrições</p>
      {entity?.kind === "line" ? (
        <div className="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            className="h-7 rounded-lg border border-line bg-white px-2 text-[11px]"
            data-testid="constraint-horizontal"
            onClick={() => addConstraint(sketchId, { id: uid(), type: "horizontal", entityId: entity.id })}
          >
            H
          </button>
          <button
            type="button"
            className="h-7 rounded-lg border border-line bg-white px-2 text-[11px]"
            data-testid="constraint-vertical"
            onClick={() => addConstraint(sketchId, { id: uid(), type: "vertical", entityId: entity.id })}
          >
            V
          </button>
          <button
            type="button"
            className="h-7 rounded-lg border border-line bg-white px-2 text-[11px]"
            data-testid="constraint-length"
            onClick={() =>
              addConstraint(sketchId, { id: uid(), type: "length", entityId: entity.id, value: lineLength(entity) })
            }
          >
            Comprimento
          </button>
          <button
            type="button"
            className="h-7 rounded-lg border border-line bg-white px-2 text-[11px]"
            data-testid="constraint-parallel"
            onClick={() => {
              const other =
                sketch?.type === "sketch"
                  ? [...sketch.entities].reverse().find((item) => item.kind === "line" && item.id !== entity.id)
                  : undefined;
              if (!other || other.kind !== "line") {
                useEditor.getState().flash("Precisa de outra linha no esboço para paralelo.", "error");
                return;
              }
              addConstraint(sketchId, { id: uid(), type: "parallel", aId: other.id, bId: entity.id });
            }}
          >
            Paralelo
          </button>
        </div>
      ) : null}
      {entity?.kind === "circle" ? (
        <div className="mt-2">
          <button
            type="button"
            className="h-7 rounded-lg border border-line bg-white px-2 text-[11px]"
            onClick={() => addConstraint(sketchId, { id: uid(), type: "radius", entityId: entity.id, value: entity.radius })}
          >
            Fixar raio
          </button>
        </div>
      ) : null}
      <ul className="mt-2 flex flex-col gap-1">
        {related.length === 0 ? <li className="text-[11px] text-muted">Nenhuma ainda. H/V e coincidência surgem ao desenhar.</li> : null}
        {related.map((constraint) => (
          <li key={constraint.id} className="flex items-center justify-between gap-2 text-[11px] text-ink">
            <span>{constraintLabel(constraint)}</span>
            <button type="button" className="text-muted hover:text-danger" onClick={() => removeConstraint(sketchId, constraint.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EntityFields({
  sketchId,
  entity,
  onChange,
}: {
  sketchId: string;
  entity: SketchEntity;
  onChange: (patch: Record<string, number>) => void;
}) {
  const addConstraint = useEditor((state) => state.addConstraint);

  if (entity.kind === "rectangle") {
    return (
      <div className="grid grid-cols-2 gap-2" data-sketch={sketchId}>
        <NumberField label="Largura" value={entity.width} min={0.01} testId="prop-width" onCommit={(width) => onChange({ width })} />
        <NumberField label="Altura" value={entity.height} min={0.01} testId="prop-height" onCommit={(height) => onChange({ height })} />
        <NumberField label="Centro X" value={entity.centerX} testId="prop-cx" onCommit={(centerX) => onChange({ centerX })} />
        <NumberField label="Centro Y" value={entity.centerY} testId="prop-cy" onCommit={(centerY) => onChange({ centerY })} />
      </div>
    );
  }
  if (entity.kind === "ellipse") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Maior" value={entity.major * 2} min={0.1} onCommit={(major) => onChange({ major: major / 2 })} />
        <NumberField label="Menor" value={entity.minor * 2} min={0.1} onCommit={(minor) => onChange({ minor: minor / 2 })} />
      </div>
    );
  }
  if (entity.kind === "arc") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Diâmetro" value={entity.radius * 2} min={0.1} onCommit={(diameter) => onChange({ radius: diameter / 2 })} />
        <NumberField label="Abertura" value={entity.endAngle - entity.startAngle} min={1} suffix="°" onCommit={(sweep) => onChange({ endAngle: entity.startAngle + sweep })} />
      </div>
    );
  }
  if (entity.kind === "polygon") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Lados" value={entity.sides} min={3} onCommit={(sides) => onChange({ sides: Math.round(sides) })} />
        <NumberField label="Diâmetro" value={entity.radius * 2} min={0.1} onCommit={(diameter) => onChange({ radius: diameter / 2 })} />
      </div>
    );
  }
  if (entity.kind === "circle") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Diâmetro" value={entity.radius * 2} min={0.01} testId="prop-diameter" onCommit={(diameter) => onChange({ radius: diameter / 2 })} />
        <span />
        <NumberField label="Centro X" value={entity.cx} onCommit={(cx) => onChange({ cx })} />
        <NumberField label="Centro Y" value={entity.cy} onCommit={(cy) => onChange({ cy })} />
      </div>
    );
  }
  const length = Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1);
  return (
    <div className="grid grid-cols-2 gap-2">
      <NumberField
        label="Comprimento"
        value={length}
        min={0.1}
        testId="prop-length"
        onCommit={(next) => {
          onChange(lineWithLength(entity, next));
          addConstraint(sketchId, { id: uid(), type: "length", entityId: entity.id, value: next });
        }}
      />
      <span className="col-span-2 flex flex-wrap gap-1">
        <button
          type="button"
          className="h-8 flex-1 rounded-xl border border-line bg-white text-xs text-ink"
          onClick={() => {
            onChange(alignLine(entity, "horizontal"));
            addConstraint(sketchId, { id: uid(), type: "horizontal", entityId: entity.id });
          }}
        >
          Horizontal
        </button>
        <button
          type="button"
          className="h-8 flex-1 rounded-xl border border-line bg-white text-xs text-ink"
          onClick={() => {
            onChange(alignLine(entity, "vertical"));
            addConstraint(sketchId, { id: uid(), type: "vertical", entityId: entity.id });
          }}
        >
          Vertical
        </button>
        <button
          type="button"
          className="h-8 flex-1 rounded-xl border border-line bg-white text-xs text-ink"
          onClick={() => {
            const sketch = useEditor.getState().project.features.find((feature) => feature.type === "sketch" && feature.entities.some((item) => item.id === entity.id));
            const previous = sketch?.type === "sketch" ? [...sketch.entities].reverse().find((item) => item.kind === "line" && item.id !== entity.id) : undefined;
            if (!previous || previous.kind !== "line") return;
            onChange(coincideStartToEnd(previous, entity));
            addConstraint(sketchId, {
              id: uid(),
              type: "coincident",
              a: { entityId: previous.id, end: "end" },
              b: { entityId: entity.id, end: "start" },
            });
          }}
        >
          Coincidir
        </button>
      </span>
      <NumberField label="X1" value={entity.x1} onCommit={(x1) => onChange({ x1 })} />
      <NumberField label="Y1" value={entity.y1} onCommit={(y1) => onChange({ y1 })} />
      <NumberField label="X2" value={entity.x2} onCommit={(x2) => onChange({ x2 })} />
      <NumberField label="Y2" value={entity.y2} onCommit={(y2) => onChange({ y2 })} />
    </div>
  );
}

function FeatureFields({ feature, onChange }: { feature: Feature; onChange: (patch: Record<string, unknown>) => void }) {
  if (feature.type === "extrude") {
    return (
      <div className="flex flex-col gap-2">
        <NumberField label="Distância" value={feature.distance} min={0.01} testId="prop-distance" onCommit={(distance) => onChange({ distance })} />
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className={`h-8 rounded-xl border text-xs ${feature.direction === 1 ? "border-gold bg-gold/10 text-gold-dim" : "border-line text-muted"}`} onClick={() => onChange({ direction: 1 })}>
            + Normal
          </button>
          <button type="button" className={`h-8 rounded-xl border text-xs ${feature.direction === -1 ? "border-gold bg-gold/10 text-gold-dim" : "border-line text-muted"}`} onClick={() => onChange({ direction: -1 })}>
            − Normal
          </button>
        </div>
      </div>
    );
  }
  if (feature.type === "hole") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Diâmetro" value={feature.diameter} min={0.01} testId="prop-diameter" onCommit={(diameter) => onChange({ diameter })} />
        <NumberField label="Profundidade" value={feature.depth} min={0.01} onCommit={(depth) => onChange({ depth, through: false })} />
        <NumberField label="Centro X" value={feature.position[0]} onCommit={(x) => onChange({ position: [x, feature.position[1]] })} />
        <NumberField label="Centro Y" value={feature.position[1]} onCommit={(y) => onChange({ position: [feature.position[0], y] })} />
      </div>
    );
  }
  if (feature.type === "box") {
    return (
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="Largura" value={feature.width} min={0.01} onCommit={(width) => onChange({ width })} />
        <NumberField label="Prof." value={feature.depth} min={0.01} onCommit={(depth) => onChange({ depth })} />
        <NumberField label="Altura" value={feature.height} min={0.01} onCommit={(height) => onChange({ height })} />
      </div>
    );
  }
  if (feature.type === "cylinder") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Diâmetro" value={feature.radius * 2} min={0.01} onCommit={(diameter) => onChange({ radius: diameter / 2 })} />
        <NumberField label="Altura" value={feature.height} min={0.01} onCommit={(height) => onChange({ height })} />
      </div>
    );
  }
  if (feature.type === "sphere") {
    return <NumberField label="Diâmetro" value={feature.radius * 2} min={0.01} onCommit={(diameter) => onChange({ radius: diameter / 2 })} />;
  }
  if (feature.type === "fillet") return <NumberField label="Raio" value={feature.radius} min={0.01} onCommit={(radius) => onChange({ radius })} />;
  if (feature.type === "chamfer") return <NumberField label="Distância" value={feature.distance} min={0.01} onCommit={(distance) => onChange({ distance })} />;
  if (feature.type === "transform") {
    return (
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="X" value={feature.translation[0]} onCommit={(x) => onChange({ translation: [x, feature.translation[1], feature.translation[2]] })} />
        <NumberField label="Y" value={feature.translation[1]} onCommit={(y) => onChange({ translation: [feature.translation[0], y, feature.translation[2]] })} />
        <NumberField label="Z" value={feature.translation[2]} onCommit={(z) => onChange({ translation: [feature.translation[0], feature.translation[1], z] })} />
        <NumberField label="RZ" value={feature.rotation[2]} suffix="°" onCommit={(rz) => onChange({ rotation: [feature.rotation[0], feature.rotation[1], rz] })} />
      </div>
    );
  }
  if (feature.type === "shell") {
    return <NumberField label="Espessura" value={feature.thickness} min={0.2} onCommit={(thickness) => onChange({ thickness })} />;
  }
  if (feature.type === "text") {
    return (
      <div className="flex flex-col gap-2">
        <NumberField
          label="Altura"
          value={feature.size}
          min={0.5}
          onCommit={(size) => {
            void loadCadFont().then((font) => {
              const profiles = textProfiles(font, feature.text, size, feature.position);
              onChange({ size, outers: profiles.outers, holes: profiles.holes });
            });
          }}
        />
        <NumberField label="Profundidade" value={feature.depth} min={0.05} onCommit={(depth) => onChange({ depth })} />
      </div>
    );
  }
  if (feature.type === "mesh-import") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted">Malha importada (OBJ/3MF). Ajuste escala e giro, ou arraste na mesa (Shift = Z).</p>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Escala" value={feature.scale ?? 1} min={0.05} suffix="×" testId="prop-mesh-scale" onCommit={(scale) => onChange({ scale })} />
          <NumberField
            label="Rotação Z"
            value={feature.rotation[2]}
            suffix="°"
            testId="prop-mesh-rotz"
            onCommit={(rz) => onChange({ rotation: [feature.rotation[0], feature.rotation[1], rz] })}
          />
          <NumberField
            label="X"
            value={feature.translation[0]}
            onCommit={(x) => onChange({ translation: [x, feature.translation[1], feature.translation[2]] })}
          />
          <NumberField
            label="Y"
            value={feature.translation[1]}
            onCommit={(y) => onChange({ translation: [feature.translation[0], y, feature.translation[2]] })}
          />
          <NumberField
            label="Z"
            value={feature.translation[2]}
            onCommit={(z) => onChange({ translation: [feature.translation[0], feature.translation[1], z] })}
          />
        </div>
      </div>
    );
  }
  if (feature.type === "step-import") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted">Sólido STEP (B-Rep). Mova/gire ou use booleanos; a geometria interna não é paramétrica.</p>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="X"
            value={feature.translation[0]}
            onCommit={(x) => onChange({ translation: [x, feature.translation[1], feature.translation[2]] })}
          />
          <NumberField
            label="Y"
            value={feature.translation[1]}
            onCommit={(y) => onChange({ translation: [feature.translation[0], y, feature.translation[2]] })}
          />
          <NumberField
            label="Z"
            value={feature.translation[2]}
            onCommit={(z) => onChange({ translation: [feature.translation[0], feature.translation[1], z] })}
          />
          <NumberField
            label="Rotação Z"
            value={feature.rotation[2]}
            suffix="°"
            onCommit={(rz) => onChange({ rotation: [feature.rotation[0], feature.rotation[1], rz] })}
          />
        </div>
      </div>
    );
  }
  if (feature.type === "boolean") return <p className="text-sm text-muted">Operação {feature.operation} entre dois sólidos. Exclua este recurso para restaurar os corpos.</p>;
  return null;
}

function EdgeAction({ anchor, featureId }: { anchor: [number, number, number]; featureId: string }) {
  const addFeature = useEditor((state) => state.addFeature);
  const [radius, setRadius] = useState("1.5");
  const targetId = featureId || lastBodyId();

  function apply(kind: "fillet" | "chamfer") {
    const value = Number(radius.replace(",", "."));
    if (!targetId || !Number.isFinite(value) || value <= 0) return;
    addFeature(
      kind === "fillet"
        ? { type: "fillet", id: uid(), name: "Borda", targetId, radius: value, anchor }
        : { type: "chamfer", id: uid(), name: "Chanfro", targetId, distance: value, anchor },
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-gold/25 bg-gold/5 p-2.5">
      <p className="text-xs text-gold-dim">Borda selecionada. O raio vale só para esta aresta.</p>
      <NumberField label="Raio" value={Number(radius.replace(",", ".")) || 1.5} min={0.1} testId="edge-radius" onCommit={(value) => setRadius(String(value))} />
      <div className="grid grid-cols-2 gap-1">
        <Button type="button" variant="gold" data-testid="round-edge" onClick={() => apply("fillet")}>Arredondar</Button>
        <Button type="button" variant="line" data-testid="chamfer-edge" onClick={() => apply("chamfer")}>Chanfrar</Button>
      </div>
    </div>
  );
}
