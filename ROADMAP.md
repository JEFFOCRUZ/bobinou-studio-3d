# Roadmap — BOBINOU STUDIO CAD

A equivalência com o Shapr3D é evolução. O MVP é o cenário da placa com furo, salvo e exportado em STL válido.

## Feito nesta rodada

- Snap do esboço a vértice, ponto médio e aresta, além da grade de 1 mm (com soft H/V no arraste).
- Puxar faces de extrusão e de caixa (âncora da face oposta).
- Exportação 3MF + relatório de impressão (parede / bico).
- Importação STEP (B-Rep em base64 no projeto).
- Seção em Z e transparência no viewport.
- Reverse: placa + furos + cavidades (pockets) + bosses com boolean.
- Constraints 2D, esboço na face, layout FluidCAD, marca BOBINOU STUDIO CAD.
- Filete/chanfro com mensagens de erro claras; UI de revolução / loft / espelho / padrão.

## Em seguida

- Liberar a memória nativa do Open CASCADE ao descartar o sólido anterior.
- Plano de trabalho afastado da origem e origem do esboço editável.
- Validar um STL/3MF real no fatiador além do teste de malha fechada.

## Persistência

- Ativar o projeto Supabase com o SQL em `supabase/schema.sql`.
- Sincronizar conflito quando o mesmo projeto muda em dois navegadores.
- Histórico de versões do JSON paramétrico.

## Ainda longe do Shapr3D

- Restrições de esboço e arraste com solução simultânea completa.
- Nervura, rosca. A casca com topo aberto já existe.
- Montagens e desenhos 2D.
- Seleção topológica estável entre regenerações (nome de face, não o id transitório).
- Gestos de toque no nível de um app de tablet.
- Histórico visual com supressão e reordenação de recursos.

## Não fazer de novo

- Não substituir o B-Rep por CSG de malha do Three.js.
- Não gravar chave de Supabase ou token da Vercel no repositório.
- Não tratar o STL como arquivo de projeto. O projeto é o JSON paramétrico.
