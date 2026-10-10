# Progresso — BOBINOU STUDIO 3D

Atualizado em 10 de outubro de 2026. Última auditoria em `AUDITORIA_FUNCIONAL.md`.

## Estado

O MVP geométrico está implementado e o cenário obrigatório passa em teste automatizado no kernel Open CASCADE. A interface do editor está ligada a esse kernel. Há catálogo **Modelos** (chaveiro, placa, quadro, vaso, plaqueta e letreiro) com parâmetros editáveis antes de gerar o B-Rep. Atalhos, dicas e status bar profissionais. Tema claro com painéis flutuantes (Grupos, ferramentas, História), viewport cinza-claro e acento azul — sem alterar os recursos. Publicado em `bobinou-studio-3d` na Vercel (`jeffocruzs-projects`).

## Decisão de kernel

Pedido: OpenCascade.js com WebAssembly, e não usar só Three.js como motor CAD.

Escolha: `replicad` 1.1.0 + `replicad-opencascadejs` 1.1.0.

Motivo: o pacote `opencascade.js` completo tem cerca de 67 MB descompactados e uma API de sobrecargas instável. O build do replicad é o mesmo Open CASCADE, reduzido ao necessário para B-Rep, com cerca de 23 MB de WASM, malha com grupos de face, STL binário e STEP. A fonte da verdade continua sendo o sólido (`measureVolume`, caixa B-Rep, corte booleano). A malha é derivada depois, no worker.

Licença do WASM: LGPL-2.1. Ver `NOTICE`.

## O que foi verificado

`npm test` (Vitest, kernel real):

- Retângulo 60 × 40 mm extrudado 5 mm com furo passante Ø6 mm.
- Volume B-Rep igual a `60*40*5 - π*3²*5` (erro menor que 10⁻⁶ mm³).
- Caixa 60 × 40 × 5 mm.
- Edição da largura para 80 mm regenera volume e caixa.
- JSON serializado e reaberto produz o mesmo volume.
- STL binário fechado (arestas compartilhadas por dois triângulos), caixa e volume de malha compatíveis.
- STEP começa com `ISO-10303-21`.
- Perfil de linhas fechado, cubo, cilindro, esfera, booleano, extrusão no plano XZ, filete, chanfro, casca e erro de perfil aberto sem derrubar o sólido seguinte.
- Retângulo com círculo interno extruda a chapa e preserva o furo (`60×40×5 − π×3²×5`).
- Placa de fabricação 80 × 40 × 5 mm, quatro furos Ø6 mm e filete de 2 mm numa aresta. Ao reabrir o JSON e mudar a largura para 100 mm, o volume e a caixa são recalculados.
- Revolução de 360° no plano XZ em torno de Z, espelho no plano YZ e padrão linear de 3 cópias. Checklist em `CHECKLIST.md`.
- Suprimir um furo reconstrói a placa cheia. A cota de comprimento de uma linha move a extremidade e conserva a direção. A face de uma extrusão altera a distância ao ser puxada.
- Hexágono extrudado, padrão circular de 4 corpos e aviso de furo menor que 2 mm. Vista aramada no viewport.
- Empurrar a face +X de um retângulo 60 mm aumenta a largura para 70 mm e mantém a face oposta em x = −30. A extrusão e o furo que dependem do esboço são reconstruídos.
- Elipse extrudada, setor de 90° e loft entre círculos de 10 mm e 5 mm afastados 20 mm. Os volumes batem com as fórmulas.
- Pesquisa em `PESQUISA_CAD.md`. jsketcher, CADmium e o Sketcher do FreeCAD não entram no produto hospedado. O primeiro módulo próprio é o alinhamento horizontal/vertical da linha, em `src/cad/constraints.ts`, sem código de terceiros.

`npm run build` gera o worker e `replicad_single.wasm`.

## Arquitetura

1. Interface React em `src/components` e `src/viewport`.
2. Comandos e estado em `src/store/editor.ts` (Zustand), com desfazer/refazer.
3. Projeto paramétrico em `src/cad/types.ts`. O arquivo `.bobinou.json` é o documento editável.
4. Kernel em `src/cad/kernel/rebuild.ts`, executado no worker `src/cad/worker`.
5. Triangulação via `shape.mesh()` / `meshEdges()`, com `faceId` e `edgeId` do B-Rep.
6. Three.js só renderiza essa malha, a grade e o esboço 2D.
7. Persistência local em `src/persistence/local.ts`. Nuvem em `src/persistence/supabase.ts`.
8. STL e STEP saem do sólido, não da malha da viewport. `src/cad/stl.ts` confere fechamento, caixa e volume.

## Como continuar

```bash
npm install
npm test
npm run dev
```

Abra http://127.0.0.1:4317. O próximo incremento deve ser um item do `ROADMAP.md`, sem reescrever o kernel.

Se a sessão cair no meio de uma operação: o último commit compilável é a referência. Não deixe o worker e o `rebuild.ts` divergirem — os dois importam a mesma função.

## Arquivo no computador

Salvar arquivo grava uma cópia no navegador e baixa `nome.bobinou.json`. Esse JSON é o projeto editável, em milímetros. Abrir arquivo lê esse formato de volta. STL continua sendo só a malha de impressão.

## Modelos

Chaveiro 70 × 28 × 4 mm com furo de 5 mm. Quadro 160 × 110 × 10 mm com borda de 14 mm. A extrusão também pode ser puxada arrastando na tela com a ferramenta Extrudar.

## Uso direto

Novo esboço, Texto e Bordas ficam no canto do viewport, além da barra. Clicar num plano colorido abre o esboço. Arrastar a peça move o sólido. Clicar numa aresta permite arredondar ou chanfrar só aquela borda. O texto usa a fonte Lato e pode gravar, fazer relevo ou ficar solto.

## Viewport

O sólido e a grade chegaram a ficar invisíveis: o centro da tela era `#000000`, embora o volume B-Rep e o STL estivessem corretos. Causa: no Three.js r170+ o tone mapping ACES compõe um alvo interno sobre o canvas inteiro. `ViewHelper.render()` chama `renderer.render()` de novo e essa composição substituía a cena por um quadro preto, restando só o gizmo. O passe do gizmo agora desliga o tone mapping e o auto clear. Conferido no Chrome em http://127.0.0.1:4317: grade e eixos visíveis; cubo 20 mm iluminado; placa 60 × 40 × 5 mm com furo Ø6 mm visível em isométrica, topo e frente; barra `60,0 × 40,0 × 5,0 mm` e `11.858,63 mm³`.

## Problemas conhecidos

- Não havia imagens de referência no workspace. A identidade (grafite, dourado, wordmark BOBINOU STUDIO 3D) segue o briefing escrito.
- `faceId` e `edgeId` mudam a cada regeneração. A seleção de face não sobrevive a uma edição.
- Filete e chanfro atuam em todas as arestas do sólido. Não há seleção de aresta para o raio.
- Esboço apenas nos planos XY, XZ e YZ passando pela origem. Ainda não há esboço na face de um sólido.
- Não há solucionador de restrições (coincidência, paralelismo, cota dirigida). As medidas são parâmetros do recurso.
- O STL é unitless; o número está em milímetros e o cabeçalho diz isso. O fatiador precisa estar em mm.
- Supabase fica inativo até existirem URL, chave anônima e a tabela de `supabase/schema.sql`.
- O WASM leva alguns segundos na primeira carga (~23 MB).
- Memória nativa do Open CASCADE não é liberada explicitamente a cada rebuild. Em sessões muito longas pode crescer.
- Equivalência com o Shapr3D não é o estado atual. Ver o roadmap.

## Publicação

Não publicar uma versão e chamá-la de final antes do cenário obrigatório ser repetido no build publicado. O build local já gera o artefato da Vercel. A publicação em si fica para o fluxo Publish, com autorização do ambiente.
