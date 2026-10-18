import { ChevronDown, LoaderCircle, Printer, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  PRINT_GROUPS,
  PRINT_KEYCHAIN_DEFAULTS,
  PRINT_STARTERS,
  type HoleSide,
  type LetterStyle,
  type PrintKeychainParams,
  type PrintStarter,
} from "../cad/printKeychain";
import { cn } from "../lib/cn";
import { useEditor } from "../store/editor";
import { Field } from "./Field";
import { Button } from "./ui/button";

/**
 * Print modules dock — catalog first, personalize on demand.
 * Layout adapted to FluidCAD side panel (one-click ready pieces).
 */
export function PrintCustomizer() {
  const applyPrintKeychain = useEditor((state) => state.applyPrintKeychain);
  const applyTemplate = useEditor((state) => state.applyTemplate);
  const [text, setText] = useState(PRINT_KEYCHAIN_DEFAULTS.text);
  const [textSize, setTextSize] = useState(String(PRINT_KEYCHAIN_DEFAULTS.textSize));
  const [thickness, setThickness] = useState(String(PRINT_KEYCHAIN_DEFAULTS.thickness));
  const [letterDepth, setLetterDepth] = useState(String(PRINT_KEYCHAIN_DEFAULTS.letterDepth));
  const [margin, setMargin] = useState(String(PRINT_KEYCHAIN_DEFAULTS.margin));
  const [hole, setHole] = useState(String(PRINT_KEYCHAIN_DEFAULTS.hole));
  const [holeSide, setHoleSide] = useState<HoleSide>(PRINT_KEYCHAIN_DEFAULTS.holeSide);
  const [style, setStyle] = useState<LetterStyle>(PRINT_KEYCHAIN_DEFAULTS.style);
  const [dualColor, setDualColor] = useState(PRINT_KEYCHAIN_DEFAULTS.dualColor);
  const [busy, setBusy] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  function paramsFromForm(overrides: Partial<PrintKeychainParams> = {}): PrintKeychainParams {
    return {
      text: (overrides.text ?? text).trim() || "NOME",
      textSize: num(overrides.textSize ?? textSize, PRINT_KEYCHAIN_DEFAULTS.textSize),
      thickness: num(overrides.thickness ?? thickness, PRINT_KEYCHAIN_DEFAULTS.thickness),
      letterDepth: num(overrides.letterDepth ?? letterDepth, PRINT_KEYCHAIN_DEFAULTS.letterDepth),
      margin: num(overrides.margin ?? margin, PRINT_KEYCHAIN_DEFAULTS.margin),
      hole: num(overrides.hole ?? hole, PRINT_KEYCHAIN_DEFAULTS.hole),
      holeSide: overrides.holeSide ?? holeSide,
      style: overrides.style ?? style,
      dualColor: overrides.dualColor ?? dualColor,
    };
  }

  async function generate(overrides: Partial<PrintKeychainParams> = {}) {
    setBusy(true);
    try {
      await applyPrintKeychain({ ...paramsFromForm(overrides), replace: true });
    } finally {
      setBusy(false);
    }
  }

  async function launch(starter: PrintStarter) {
    if (starter.kind === "keychain-custom") {
      const next = starter.params ?? {};
      if (next.text) setText(next.text);
      if (next.style) setStyle(next.style);
      if (next.dualColor != null) setDualColor(next.dualColor);
      if (next.hole != null) setHole(String(next.hole));
      await generate(next);
      return;
    }
    if (starter.templateId) {
      setBusy(true);
      try {
        await applyTemplate(starter.templateId, { replace: true });
      } finally {
        setBusy(false);
      }
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="print-customizer">
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="size-3.5 text-gold" />
          <h3 className="text-[12px] font-semibold text-ink">Módulos prontos</h3>
        </div>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          Um clique na mesa — depois edite na História ou exporte STL/3MF.
        </p>
      </div>

      {PRINT_GROUPS.map((group) => {
        const items = PRINT_STARTERS.filter((s) => s.group === group.id);
        if (items.length === 0) return null;
        return (
          <div key={group.id} data-testid={`print-group-${group.id}`}>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">{group.label}</p>
            <div className="grid grid-cols-2 gap-1.5" data-testid="print-starters">
              {items.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  data-testid={`print-starter-${starter.id}`}
                  disabled={busy}
                  onClick={() => void launch(starter)}
                  className="rounded-xl border border-line bg-white/95 px-2 py-2.5 text-left transition-colors hover:border-gold/50 hover:bg-gold/5 disabled:opacity-60"
                >
                  <span className="block text-[12px] font-medium leading-tight text-ink">{starter.name}</span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-muted">{starter.blurb}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <div className="rounded-xl border border-line bg-elevated/50">
        <button
          type="button"
          data-testid="print-customize-toggle"
          className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
          onClick={() => setCustomizeOpen((open) => !open)}
        >
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <Printer className="size-3.5 text-gold" />
            Personalizar nome
          </span>
          <ChevronDown className={cn("size-3.5 text-muted transition-transform", customizeOpen && "rotate-180")} />
        </button>

        {customizeOpen ? (
          <div className="border-t border-line/80 px-2.5 pb-2.5 pt-2" data-testid="print-customize-panel">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-[0.14em] text-muted">Nome</span>
              <input
                data-testid="print-text"
                value={text}
                maxLength={24}
                onChange={(event) => setText(event.target.value)}
                className="h-9 rounded-xl border border-line bg-white px-2 text-sm text-ink outline-none focus:border-gold"
                placeholder="Seu nome"
              />
            </label>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="Altura texto" value={textSize} onChange={setTextSize} testId="print-text-size" />
              <Field label="Espessura" value={thickness} onChange={setThickness} testId="print-thickness" />
              <Field label="Relevo" value={letterDepth} onChange={setLetterDepth} testId="print-letter-depth" />
              <Field label="Margem" value={margin} onChange={setMargin} testId="print-margin" />
              <Field label="Furo Ø" value={hole} onChange={setHole} testId="print-hole" />
            </div>

            <div className="mt-2 flex flex-wrap gap-1">
              <Chip active={style === "raised"} onClick={() => setStyle("raised")} testId="print-style-raised">
                Relevo
              </Chip>
              <Chip active={style === "engraved"} onClick={() => setStyle("engraved")} testId="print-style-engraved">
                Gravado
              </Chip>
              <Chip active={holeSide === "left"} onClick={() => setHoleSide("left")} testId="print-hole-left">
                Furo Esq.
              </Chip>
              <Chip active={holeSide === "right"} onClick={() => setHoleSide("right")} testId="print-hole-right">
                Furo Dir.
              </Chip>
            </div>

            <label className="mt-2 flex items-center gap-2 text-[12px] text-ink">
              <input
                type="checkbox"
                checked={dualColor && style === "raised"}
                disabled={style !== "raised"}
                data-testid="print-dual-color"
                onChange={(event) => setDualColor(event.target.checked)}
              />
              3MF em 2 cores (base + letras)
            </label>

            <Button
              type="button"
              size="sm"
              variant="gold"
              className="mt-2 w-full"
              data-testid="print-generate"
              disabled={busy || !text.trim()}
              onClick={() => void generate()}
            >
              {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <Printer className="size-3.5" />}
              Gerar na mesa
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "rounded-lg px-2 py-1 text-[11px] font-medium transition-colors",
        active ? "bg-gold/15 text-gold-dim" : "bg-elevated text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function num(raw: string | number, fallback: number): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : fallback;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}
