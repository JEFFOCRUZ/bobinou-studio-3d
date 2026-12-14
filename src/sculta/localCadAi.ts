/**
 * Assistente local do Bobinou — interpreta português e gera Sculta-Pipe
 * sem API, sem conta e sem Ollama. Roda 100% no navegador.
 */

export type LocalAiResult = {
  script: string;
  model: "assistente-local";
  note: string;
  intent: string;
};

function num(text: string, fallback: number): number {
  const m = text.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return fallback;
  return Number(m[1].replace(",", "."));
}

function allNums(text: string): number[] {
  return [...text.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(",", ".")));
}

function dim3(prompt: string, fallback: [number, number, number]): [number, number, number] {
  const p = prompt.toLowerCase();
  const cross = p.match(
    /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i,
  );
  if (cross) {
    return [
      Number(cross[1].replace(",", ".")),
      Number(cross[2].replace(",", ".")),
      Number(cross[3].replace(",", ".")),
    ];
  }
  const named = {
    l:
      num(p.match(/(?:comprimento|largura|length|comp\.?)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/)?.[0] ?? "", 0) ||
      null,
    w: num(p.match(/(?:largura|width)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/)?.[0] ?? "", 0) || null,
    h: num(p.match(/(?:altura|height|espessura)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/)?.[0] ?? "", 0) || null,
  };
  // Prefer explicit "comprimento … largura … altura …"
  const comp = p.match(/comprimento\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/);
  const larg = p.match(/largura\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/);
  const alt = p.match(/altura\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/);
  if (comp && larg && alt) {
    return [
      Number(comp[1].replace(",", ".")),
      Number(larg[1].replace(",", ".")),
      Number(alt[1].replace(",", ".")),
    ];
  }
  const nums = allNums(p).filter((n) => n >= 1 && n <= 500);
  if (nums.length >= 3) return [nums[0], nums[1], nums[2]];
  if (named.l && named.w && named.h) return [named.l, named.w, named.h];
  return fallback;
}

function wallThickness(prompt: string, fallback = 2): number {
  const m = prompt.match(/(?:parede|paredes|espessura(?:\s+da\s+parede)?)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/i);
  return m ? Number(m[1].replace(",", ".")) : fallback;
}

function holeSpec(prompt: string): { count: number; diameter: number } | null {
  const p = prompt.toLowerCase();
  if (!/furo|furos|orif[ií]cio/.test(p)) return null;

  // Contagem: "4 furos", "quatro furos" — NÃO usar "furos 3" (isso é diâmetro).
  const countDigits = p.match(/(\d+)\s*furos?\b/);
  let count = 1;
  if (countDigits) count = Number(countDigits[1]);
  else if (/quatro\s*furos?\b|\bfuros?\s*quatro\b/.test(p)) count = 4;
  else if (/tr[eê]s\s*furos?\b|\bfuros?\s*tr[eê]s\b/.test(p)) count = 3;
  else if (/dois\s*furos?\b|\bfuros?\s*dois\b/.test(p)) count = 2;
  else if (/um\s*furo\b|\bfuro\s*[úu]nico\b/.test(p)) count = 1;
  else if (/\bfuros\b/.test(p)) count = 4;
  if (count > 16) count = 4;

  const dia =
    num(p.match(/(?:furo|furos|orif[ií]cio).{0,40}?(\d+(?:[.,]\d+)?)\s*mm/)?.[0] ?? "", 0) ||
    num(p.match(/[øØ]\s*(\d+(?:[.,]\d+)?)/)?.[0] ?? "", 0) ||
    num(p.match(/di[aâ]metro\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/)?.[0] ?? "", 0) ||
    num(p.match(/furos?\s*(?:de\s*)?(\d+(?:[.,]\d+)?)/)?.[0] ?? "", 0) ||
    3;
  return { count, diameter: dia };
}

function holePositions(count: number, sx: number, sy: number, margin = 10): string {
  if (count <= 1) return "(0, 0, 0)";
  if (count === 2) return `[(-${(sx / 2 - margin).toFixed(1)}, 0, 0), (${(sx / 2 - margin).toFixed(1)}, 0, 0)]`;
  if (count === 3) {
    return `[(-${(sx / 2 - margin).toFixed(1)}, 0, 0), (0, 0, 0), (${(sx / 2 - margin).toFixed(1)}, 0, 0)]`;
  }
  // 4+ → retângulo nos cantos (usa 4)
  const x = (sx / 2 - margin).toFixed(1);
  const y = (sy / 2 - margin).toFixed(1);
  return `[(-${x},-${y},0), (-${x},${y},0), (${x},-${y},0), (${x},${y},0)]`;
}

function material(prompt: string): string {
  const p = prompt.toLowerCase();
  if (/petg/.test(p)) return `mat("petg", color=(0.35, 0.7, 0.45))`;
  if (/abs/.test(p)) return `mat("abs", color=(0.55, 0.55, 0.58))`;
  if (/tpu|flex/.test(p)) return `mat("tpu", color=(0.2, 0.2, 0.2))`;
  return `mat("pla", color=(0.25, 0.55, 0.78))`;
}

function editExisting(prompt: string, current: string): string | null {
  const p = prompt.toLowerCase();
  let next = current;

  const height = p.match(/(?:altura|height)\s*(?:para\s*|de\s*|=\s*)?(\d+(?:[.,]\d+)?)/);
  if (/(aumente|diminua|mude|altere|deixe|altura)/.test(p) && height) {
    const h = Number(height[1].replace(",", "."));
    const replaced = next.replace(/box\(\s*([^,]+),\s*([^,]+),\s*[^)]+\)/, `box($1, $2, ${h})`);
    if (replaced !== next) return replaced;
  }

  const scale = p.match(/(?:escala|scale)\s*(?:para\s*|de\s*)?(\d+(?:[.,]\d+)?)/);
  if (scale) {
    const s = Number(scale[1].replace(",", "."));
    if (!/\|\s*scale\(/.test(next)) return `${next.trim()}\n  | scale(${s}, ${s}, ${s})\n`;
  }

  if (/arredond|filete|bevel|chanfr/.test(p)) {
    const r = num(p, 1.5);
    if (!/\|\s*bevel\(/.test(next)) return `${next.trim()}\n  | bevel(vertical, ${r})\n`;
  }

  if (/furo.*centro|furo no centro|fa[cç]a um furo/.test(p)) {
    const d = holeSpec(p)?.diameter ?? 6;
    const r = (d / 2).toFixed(2);
    return `${next.trim()}\n  | cut(cyl(${r}, 200))\n`;
  }

  if (/dupliqu|copie|mirror|espelh/.test(p)) {
    return `${next.trim()}\n  | pattern_linear(2, step=(50, 0, 0))\n`;
  }

  return null;
}

/** Gera script Sculta a partir de português, sem rede. */
export function runLocalCadAi(prompt: string, currentScript?: string): LocalAiResult {
  const p = prompt.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const mat = material(p);

  if (currentScript?.trim()) {
    const edited = editExisting(p, currentScript);
    if (edited) {
      return {
        script: edited.endsWith("\n") ? edited : edited + "\n",
        model: "assistente-local",
        intent: "edicao",
        note: "Assistente local (sem internet/API) — editei o script atual.",
      };
    }
  }

  // Esfera
  if (/esfera|bola/.test(p)) {
    const d = allNums(p).find((n) => n >= 5) ?? 30;
    const script = `units("mm")
bola = sphere(${(d / 2).toFixed(2)}, segs=48)
  | ${mat}
`;
    return ok(script, "esfera");
  }

  // Cilindro / tubo
  if (/tubo|pipe|anel/.test(p) || (/cilindro/.test(p) && /oco|vazado|interno/.test(p))) {
    const nums = allNums(p);
    const outer = nums[0] ?? 20;
    const inner = nums[1] && nums[1] < outer ? nums[1] : Math.max(outer * 0.7, outer - 4);
    const h = nums[2] ?? nums[1] ?? 40;
    const script = `units("mm")
tubo = pipe(${(outer / 2).toFixed(2)}, ${(inner / 2).toFixed(2)}, ${h})
  | ${mat}
`;
    return ok(script, "tubo");
  }

  if (/cilindro/.test(p)) {
    const nums = allNums(p);
    const d = nums[0] ?? 20;
    const h = nums[1] ?? 30;
    const script = `units("mm")
cilindro = cyl(${(d / 2).toFixed(2)}, ${h})
  | ${mat}
`;
    return ok(script, "cilindro");
  }

  // Engrenagem
  if (/engrenagem|gear|dente/.test(p)) {
    const teeth = allNums(p).find((n) => n >= 8 && n <= 80) ?? 16;
    const script = `units("mm")
engrenagem = gear(${teeth}, module=2.0, h=8, bore=4)
  | ${mat}
`;
    return ok(script, "engrenagem");
  }

  // Flange
  if (/flange|flangeada/.test(p)) {
    const [sx, sy, sz] = dim3(p, [80, 40, 8]);
    const holes = holeSpec(p) ?? { count: 4, diameter: 5 };
    const r = holes.diameter / 2;
    const script = `units("mm")
flange = box(${sx}, ${sy}, ${sz})
  | cut(cyl(${Math.max(sx, sy) * 0.12}, ${sz * 3}))
  | cut(cyl(${r}, ${sz * 3}), at=${holePositions(holes.count, sx, sy, 12)})
  | ${mat}
`;
    return ok(script, "flange");
  }

  // Caixa oca / com tampa / paredes
  if (/caixa|box|recipiente|estojo|tampa|oca|vazad|hollow|shell|parede/.test(p)) {
    const [sx, sy, sz] = dim3(p, [100, 80, 40]);
    const t = wallThickness(p, 2);
    const holes = holeSpec(p);
    const openTop = !/fechad|tampa solida|tampa solida/.test(p);
    let script = `units("mm")
caixa = box(${sx}, ${sy}, ${sz})
  | shell(${t}, open_top=${openTop})
`;
    if (holes) {
      const r = holes.diameter / 2;
      const cutH = sz + 20;
      script += `  | cut(cyl(${r}, ${cutH}), at=${holePositions(holes.count, sx * 0.85, sy * 0.85, Math.min(sx, sy) * 0.12)})
`;
    }
    if (/arredond|filete|bevel/.test(p)) {
      script += `  | bevel(vertical, 1.5)
`;
    }
    script += `  | ${mat}
`;
    return ok(script, "caixa");
  }

  // Placa com furos
  if (/placa|chapa|base|suporte|bracket/.test(p) || holeSpec(p)) {
    const [sx, sy, sz] = dim3(p, [80, 40, 5]);
    const thick = sz <= 20 ? sz : 5;
    const holes = holeSpec(p) ?? { count: 4, diameter: 6 };
    const r = holes.diameter / 2;
    let script = `units("mm")
placa = box(${sx}, ${sy}, ${thick})
  | cut(cyl(${r}, ${thick * 4}), at=${holePositions(holes.count, sx, sy, Math.min(10, sx * 0.15))})
`;
    if (/arredond|filete|bevel|cantos/.test(p)) {
      script += `  | bevel(vertical, 1)
`;
    }
    script += `  | ${mat}
`;
    return ok(script, "placa");
  }

  // Cubo genérico
  if (/cubo/.test(p)) {
    const s = allNums(p)[0] ?? 20;
    const script = `units("mm")
cubo = box(${s}, ${s}, ${s})
  | ${mat}
`;
    return ok(script, "cubo");
  }

  // Cone
  if (/cone/.test(p)) {
    const nums = allNums(p);
    const r0 = (nums[0] ?? 20) / 2;
    const r1 = nums[1] ? nums[1] / 2 : 0;
    const h = nums[2] ?? nums[1] ?? 30;
    const script = `units("mm")
cone = cone(${r0}, ${r1}, ${h})
  | ${mat}
`;
    return ok(script, "cone");
  }

  // Default: bloco com cotas se houver
  const [sx, sy, sz] = dim3(p, [40, 30, 15]);
  const script = `units("mm")
peca = box(${sx}, ${sy}, ${sz})
  | bevel(vertical, ${Math.min(2, Math.min(sx, sy, sz) * 0.08).toFixed(2)})
  | ${mat}
`;
  return ok(script, "bloco");
}

function ok(script: string, intent: string): LocalAiResult {
  return {
    script: script.trim() + "\n",
    model: "assistente-local",
    intent,
    note: "Assistente local Bobinou — 100% no site, sem API e sem cadastro.",
  };
}
