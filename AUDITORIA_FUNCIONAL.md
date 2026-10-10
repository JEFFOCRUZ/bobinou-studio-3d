# Auditoria funcional — BOBINOU STUDIO 3D

Atualizado em 10 de outubro de 2026. Commit de referência: o último da branch `main` após esta auditoria.

Estados: **validada** (teste automático ou navegador com número conferido), **implementada** (existe no código e passou no uso básico), **parcial**, **não iniciada**.

| Ferramenta | Arquivo | Estado | Teste | Problema conhecido | Próxima ação |
|---|---|---|---|---|---|
| Viewport, órbita, grade mm | `src/viewport/createViewport.ts` | validada | navegador | — | vista traseira |
| Vistas frente, topo, lateral, iso, ajustar, ortográfica | `src/viewport/Viewport.tsx` | implementada | navegador | sem vista traseira nem enquadrar só a seleção | acrescentar traseira |
| Kernel Open CASCADE / replicad | `src/cad/kernel/rebuild.ts` | validada | `tests/scenario.test.ts` | `faceId` muda a cada rebuild | referência geométrica estável |
| Esboço linha, retângulo, círculo | `src/cad/sketch.ts`, viewport | validada | kernel + navegador | sem arco, spline, elipse, offset, trim | snap a vértice |
| Perfil interno vira furo na extrusão | `rebuild.ts` `combineProfiles` | validada | teste do círculo dentro do retângulo | só um nível simples de contenção | regiões clicáveis |
| Extrusão e puxar na tela | viewport + store | validada | kernel + navegador | sem extrusão até face nem inclinação | puxar a face selecionada |
| Furo passante e cego | `rebuild.ts` | validada | placa 60×40×5 Ø6 | sem escareado nem porca | ferramenta maker |
| Booleana unir/subtrair | `rebuild.ts` | validada | teste de corte | sem interseção na interface | botão interseção |
| Cubo, cilindro, esfera | `rebuild.ts` | validada | volumes | esfera apoia na placa | — |
| Filete e chanfro | `rebuild.ts` | validada | teste de raio e de uma aresta | aresta some se o raio não cabe; id instável | mensagem mais clara |
| Casca | `rebuild.ts` `applyShell` | validada | vaso Ø40 × 16 mm, parede 2 mm | só abre a face de cima | abrir face escolhida |
| Texto gravar/relevo | `src/cad/textOutline.ts` | implementada | navegador | arraste só com a ferramenta Texto | — |
| Mover peça | store `moveBody` | implementada | navegador | só com a ferramenta Mover; sem gizmo | gizmo |
| Seleção face/aresta | viewport | parcial | navegador | não sobrevive à regeneração | âncora geométrica |
| Desfazer/refazer | `src/store/editor.ts` | implementada | manual | distinto do histórico, sem teste de UI | teste de atalho |
| Arquivo `.bobinou.json` | `src/persistence/file.ts` | validada | roundtrip do chaveiro | sem migração de versão futura | esquema v2 quando precisar |
| STL e STEP | `src/cad/stl.ts`, kernel | validada | STL fechado e STEP ISO | sem 3MF, DXF, SVG, GLB | 3MF |
| Biblioteca local | `src/persistence/local.ts` | implementada | navegador | não é nuvem | Supabase |
| Supabase | `src/persistence/supabase.ts` | parcial | — | inativo sem env | não gravar segredo |
| Chaveiro e quadro | `src/cad/templates.ts` | validada | volumes no teste | — | — |
| Restrições de esboço | — | não iniciada | — | cotas são parâmetros, não um solver | solver 2D separado |
| Esboço na face | — | não iniciada | — | só planos da origem | plano na face |
| Revolve, sweep, loft | — | não iniciada | replicad tem `revolve` | não ligado à interface | revolução 360° |
| Espelho e padrão | — | não iniciada | — | — | padrão linear |
| 3MF e checagem de impressão | — | não iniciada | STL já confere malha fechada | sem parede mínima | relatório maker |
| Vista em seção, aramado, transparência | — | não iniciada | — | — | depois do puxar face |

## Limitações que mais atrapalham modelar

1. Não há solver de restrições. Mudar 60 para 80 funciona porque a largura é um parâmetro do retângulo, não porque as outras linhas obedecem a coincidência.
2. Não dá para desenhar na face de um sólido.
3. Puxar vale para o perfil do esboço, não para qualquer face.
4. `faceId` e `edgeId` do Open CASCADE não são estáveis. O filete de uma aresta guarda o ponto médio, não o índice.

## Como retomar

```bash
npm test
npm run lint
npm run build
npm run dev
```

O próximo incremento deve ser um item da etapa B ou C do `ROADMAP.md`: snap no esboço ou puxar a face superior de uma extrusão, com teste de volume.
