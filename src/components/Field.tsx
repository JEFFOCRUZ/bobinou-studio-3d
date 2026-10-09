import { useEffect, useRef, useState } from "react";
import { formatMm, parseMm } from "../lib/format";

export function Field({
  label,
  value,
  onChange,
  testId,
  suffix = "mm",
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  testId?: string;
  suffix?: string;
  type?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-[0.16em] text-muted">{label}</span>
      <span className="relative">
        <input
          data-testid={testId}
          type={type}
          value={value}
          inputMode={type === "text" ? "decimal" : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-full rounded-md border border-line bg-ink px-2 pr-10 font-mono text-sm text-paper outline-none focus:border-gold"
        />
        {suffix ? <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">{suffix}</span> : null}
      </span>
    </label>
  );
}

export function NumberField({
  label,
  value,
  onCommit,
  testId,
  min,
  suffix = "mm",
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  testId?: string;
  min?: number;
  suffix?: string;
}) {
  const [text, setText] = useState(formatMm(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(formatMm(value));
  }, [value]);

  function commit() {
    const next = parseMm(text);
    if (next == null || (min != null && next < min)) {
      setText(formatMm(value));
      return;
    }
    onCommit(next);
  }

  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-[0.16em] text-muted">{label}</span>
      <span className="relative">
        <input
          data-testid={testId}
          value={text}
          inputMode="decimal"
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            focused.current = false;
            commit();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="h-9 w-full rounded-md border border-line bg-ink px-2 pr-10 font-mono text-sm text-paper outline-none focus:border-gold"
        />
        {suffix ? <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">{suffix}</span> : null}
      </span>
    </label>
  );
}
