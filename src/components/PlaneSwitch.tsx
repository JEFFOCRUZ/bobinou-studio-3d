import type { PlaneId } from "../cad/types";
import { cn } from "../lib/cn";

const PLANES: PlaneId[] = ["XY", "XZ", "YZ"];

export function PlaneSwitch({ value, onChange }: { value: PlaneId; onChange: (plane: PlaneId) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1">
      {PLANES.map((plane) => (
        <button
          key={plane}
          type="button"
          data-testid={`plane-${plane}`}
          onClick={() => onChange(plane)}
          className={cn(
            "h-8 rounded-md border text-xs tracking-wide",
            value === plane ? "border-gold bg-gold/15 text-gold-bright" : "border-line text-muted hover:text-paper",
          )}
        >
          {plane}
        </button>
      ))}
    </div>
  );
}
