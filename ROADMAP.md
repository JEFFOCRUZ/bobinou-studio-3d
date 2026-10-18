# Roadmap — BOBINOU STUDIO 3D

A equivalência com o Shapr3D é evolução. O MVP é o cenário da placa com furo, salvo e exportado em STL válido.

## Agora

- Snap do esboço a vértice e ao ponto médio, além da grade de 1 mm.
- Puxar faces laterais, não só a distância da extrusão. A face de uma extrusão já altera a cota.
- Publicar na Vercel e repetir o cenário da placa no build publicado.

## Feito nesta rodada

- Esboço na face plana (origem + plano a partir da normal; extrusão vira corte).
- Solver 2D: horizontal, vertical, coincidente, comprimento, paralelo, raio (com auto H/V ao desenhar).
- Reverse placa+furos → árvore sketch → extrude → holes.

## Em seguida

- Revolução de 360° em torno de um eixo, usando o `revolve` já existente no replicad.
- Liberar a memória nativa do Open CASCADE ao descartar o sólido anterior.
- Plano de trabalho afastado da origem e origem do esboço editável.
- Snap a vértice, ponto médio e aresta, além da grade de 1 mm.

## Persistência

- Ativar o projeto Supabase com o SQL em `supabase/schema.sql`.
- Sincronizar conflito quando o mesmo projeto muda em dois navegadores.
- Histórico de versões do JSON paramétrico.

## Exportação e impressão

- STEP como intercâmbio estável, com um sólido por corpo e unidade milímetro explícita.
- Relatório de parede mínima e de furo menor que o bico, sem virar um fatiador.
- Validar um STL real no fatiador (PrusaSlicer ou Cura) além do teste de malha fechada.

## Ainda longe do Shapr3D

- Restrições de esboço e arraste com solução simultânea.
- Empurrar/puxar uma face mantendo o histórico.
- Nervura, rosca, espelhamento e padrão. A casca com topo aberto já existe.
- Montagens e desenhos 2D.
- Seleção topológica estável entre regenerações (nome de face, não o id transitório).
- Gestos de toque no nível de um app de tablet.
- Histórico visual com supressão e reordenação de recursos.

## Não fazer de novo

- Não substituir o B-Rep por CSG de malha do Three.js.
- Não gravar chave de Supabase ou token da Vercel no repositório.
- Não tratar o STL como arquivo de projeto. O projeto é o JSON paramétrico.
