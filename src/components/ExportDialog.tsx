import type { StlReport } from "../cad/stl";
import { formatFixed } from "../lib/format";
import { Modal } from "./ui/dialog";

export function ExportDialog({ report, onClose }: { report: StlReport | null; onClose: () => void }) {
  return (
    <Modal open={report !== null} onOpenChange={(open) => { if (!open) onClose(); }} title="STL exportado" testId="stl-report">
      {report ? (
        <div className="flex flex-col gap-2 text-sm">
          <Row label="Formato" value={report.format === "binary" ? "Binário" : "ASCII"} />
          <Row label="Triângulos" value={String(report.triangles)} />
          <Row label="Caixa" value={`${formatFixed(report.size[0])} × ${formatFixed(report.size[1])} × ${formatFixed(report.size[2])} mm`} />
          <Row label="Volume da malha" value={`${formatFixed(report.meshVolume, 2)} mm³`} />
          <Row label="Integridade" value={report.watertight ? "Malha fechada" : `Malha aberta (${report.openEdges} arestas)`} />
          <p className="pt-2 text-xs leading-relaxed text-muted">
            O arquivo usa milímetros. No fatiador, confirme a unidade antes de imprimir. O cabeçalho identifica o BOBINOU STUDIO 3D.
          </p>
        </div>
      ) : null}
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2">
      <span className="text-muted">{label}</span>
      <span className="font-mono text-paper">{value}</span>
    </div>
  );
}
