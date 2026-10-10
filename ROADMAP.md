# Roadmap — BOBINOU STUDIO 3D

A equivalência com o Shapr3D é evolução. O MVP é o cenário da placa com furo, salvo e exportado em STL válido.

## Agora

- Repetir o cenário obrigatório na interface publicada (não só no Vitest).
- Conferir órbita com Z para cima no build publicado, seleção de face e arraste de retângulo em desktop e em viewport estreita. O quadro preto do viewport (gizmo apagando a cena) já foi corrigido no editor local.
- Publicar na Vercel depois que o build de produção abrir o kernel.

## Em seguida

- Esboço na face plana de um sólido, não só nos planos de origem.
- Filete e chanfro na aresta selecionada, com raio que falha de forma clara quando não cabe.
- Cota dirigida no viewport: clicar a medida desenhada e digitar, como no Shapr3D.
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
- Casca, nervura, rosca, espelhamento e padrão.
- Montagens e desenhos 2D.
- Seleção topológica estável entre regenerações (nome de face, não o id transitório).
- Gestos de toque no nível de um app de tablet.
- Histórico visual com supressão e reordenação de recursos.

## Não fazer de novo

- Não substituir o B-Rep por CSG de malha do Three.js.
- Não gravar chave de Supabase ou token da Vercel no repositório.
- Não tratar o STL como arquivo de projeto. O projeto é o JSON paramétrico.
