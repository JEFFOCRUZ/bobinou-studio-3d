import type { LucideIcon } from "lucide-react";
import {
  ArrowUpFromLine,
  Box,
  Circle,
  CircleDot,
  Combine,
  Copy,
  Cylinder,
  FlipHorizontal2,
  Globe,
  Hexagon,
  Layers,
  MousePointer2,
  Move3d,
  Orbit,
  Radius,
  RotateCw,
  Scissors,
  Slash,
  Spline,
  Square,
  Triangle,
  Type,
} from "lucide-react";
import type { Tool } from "../cad/types";

export type ToolMeta = {
  id: Tool;
  label: string;
  group: "select" | "sketch" | "build" | "modify";
  icon: LucideIcon;
  shortcut?: string;
  hint: string;
};

export const TOOL_META: ToolMeta[] = [
  {
    id: "select",
    label: "Selecionar",
    group: "select",
    icon: MousePointer2,
    shortcut: "V",
    hint: "Gizmo X/Y/Z + arco de giro. Arraste a peça; Shift+arrastar sobe/desce. Botão direito abre o menu.",
  },
  {
    id: "line",
    label: "Linha",
    group: "sketch",
    icon: Slash,
    shortcut: "L",
    hint: "Desenhe uma linha no plano ativo ou informe as cotas. Depois: Concluir esboço.",
  },
  {
    id: "rectangle",
    label: "Retângulo",
    group: "sketch",
    icon: Square,
    shortcut: "R",
    hint: "Arraste na grade ou digite largura e altura em mm. Conclua o esboço para extrudar.",
  },
  {
    id: "circle",
    label: "Círculo",
    group: "sketch",
    icon: Circle,
    shortcut: "C",
    hint: "Círculo pelo diâmetro no plano ativo. Conclua o esboço para extrudar.",
  },
  {
    id: "arc",
    label: "Arco",
    group: "sketch",
    icon: Spline,
    hint: "Setor circular para extrusão ou perfil.",
  },
  {
    id: "angle",
    label: "Ângulo",
    group: "sketch",
    icon: Triangle,
    hint: "Duas linhas a partir de um vértice, com ângulo e comprimento.",
  },
  {
    id: "ellipse",
    label: "Elipse",
    group: "sketch",
    icon: Circle,
    hint: "Elipse com eixos maior e menor.",
  },
  {
    id: "polygon",
    label: "Polígono",
    group: "sketch",
    icon: Hexagon,
    hint: "Polígono regular pelo número de lados.",
  },
  {
    id: "extrude",
    label: "Extrusão",
    group: "build",
    icon: ArrowUpFromLine,
    shortcut: "E",
    hint: "Puxe o perfil: face azul, seta e distância na viewport. Altura editável na árvore.",
  },
  {
    id: "revolve",
    label: "Revolução",
    group: "build",
    icon: Orbit,
    hint: "Gira um perfil em torno de um eixo.",
  },
  {
    id: "loft",
    label: "Loft",
    group: "build",
    icon: Orbit,
    hint: "Liga dois contornos em alturas diferentes.",
  },
  {
    id: "hole",
    label: "Furo",
    group: "build",
    icon: CircleDot,
    shortcut: "H",
    hint: "Clique numa face: preview vermelho, mover centro, Ø e profundidade. Enter confirma.",
  },
  {
    id: "shell",
    label: "Casca",
    group: "build",
    icon: Layers,
    hint: "Esvazia o sólido com espessura de parede.",
  },
  {
    id: "box",
    label: "Cubo",
    group: "build",
    icon: Box,
    hint: "Paralelepípedo paramétrico.",
  },
  {
    id: "cylinder",
    label: "Cilindro",
    group: "build",
    icon: Cylinder,
    hint: "Cilindro pelo diâmetro e altura.",
  },
  {
    id: "sphere",
    label: "Esfera",
    group: "build",
    icon: Globe,
    hint: "Esfera pelo diâmetro.",
  },
  {
    id: "fillet",
    label: "Arredondar",
    group: "modify",
    icon: Spline,
    shortcut: "F",
    hint: "Selecione uma aresta e aplique o raio.",
  },
  {
    id: "chamfer",
    label: "Chanfro",
    group: "modify",
    icon: Triangle,
    hint: "Chanfro na aresta selecionada.",
  },
  {
    id: "fuse",
    label: "Unir",
    group: "modify",
    icon: Combine,
    hint: "Une os dois últimos sólidos em um só.",
  },
  {
    id: "cut",
    label: "Subtrair",
    group: "modify",
    icon: Scissors,
    hint: "Subtrai o último sólido do anterior.",
  },
  {
    id: "move",
    label: "Mover",
    group: "modify",
    icon: Move3d,
    shortcut: "M",
    hint: "Gizmo estilo Shapr: setas X/Y/Z, losango e arco. Shift+arrastar = Z.",
  },
  {
    id: "rotate",
    label: "Girar",
    group: "modify",
    icon: RotateCw,
    shortcut: "G",
    hint: "Gire pelo arco do gizmo ou informe o ângulo no painel (±90°).",
  },
  {
    id: "slice",
    label: "Cortar / dividir",
    group: "modify",
    icon: Scissors,
    hint: "Corta numa altura Z — manter abaixo, acima, ou dividir em dois corpos.",
  },
  {
    id: "mirror",
    label: "Espelhar",
    group: "modify",
    icon: FlipHorizontal2,
    hint: "Espelha o sólido em um plano.",
  },
  {
    id: "pattern",
    label: "Padrão linear",
    group: "modify",
    icon: Copy,
    hint: "Repete o sólido ao longo de um eixo.",
  },
  {
    id: "circular",
    label: "Padrão circular",
    group: "modify",
    icon: Radius,
    hint: "Repete o sólido em torno de um eixo.",
  },
  {
    id: "text",
    label: "Texto",
    group: "modify",
    icon: Type,
    shortcut: "T",
    hint: "Posicione o texto na placa e ajuste altura e profundidade.",
  },
];

export const TOOL_BY_ID = Object.fromEntries(TOOL_META.map((tool) => [tool.id, tool])) as Record<Tool, ToolMeta>;

export const TOOL_GROUPS: { id: ToolMeta["group"]; title: string; tools: ToolMeta[] }[] = [
  { id: "sketch", title: "Esboço", tools: TOOL_META.filter((tool) => tool.group === "sketch") },
  { id: "build", title: "Construir", tools: TOOL_META.filter((tool) => tool.group === "build") },
  { id: "modify", title: "Modificar", tools: TOOL_META.filter((tool) => tool.group === "modify") },
];

export function toolHint(tool: Tool): string {
  return TOOL_BY_ID[tool]?.hint ?? "Escolha um comando na barra lateral.";
}
