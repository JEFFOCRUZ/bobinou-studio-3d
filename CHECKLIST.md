# Checklist — BOBINOU STUDIO 3D

Atualizado em 10 de outubro de 2026. Não marque como concluído sem teste.

## Feito e testado

- [x] Viewport Three.js, grade mm, órbita, vistas, ortográfica
- [x] Kernel B-Rep replicad/Open CASCADE no worker
- [x] Linha, retângulo, círculo, snap de 1 mm e snap a vértice/centro/meio
- [x] Extrusão, inclusive perfil interno como furo
- [x] Furo passante e cego
- [x] União e subtração
- [x] Cubo, cilindro, esfera
- [x] Filete, chanfro, casca com topo aberto
- [x] Revolução, espelho, padrão linear e padrão circular
- [x] Polígono, elipse e arco em setor no esboço
- [x] Loft entre dois círculos em alturas diferentes
- [x] Vista aramada
- [x] Checagem de furo pequeno e parede fina, sem fatiar
- [x] Texto gravado ou em relevo
- [x] Mover no plano, desfazer/refazer
- [x] `.bobinou.json`, STL, STEP
- [x] Chaveiro e quadro
- [x] Placa 80×40×5, quatro furos Ø6, filete e mudança de largura

## Parcial

- [ ] Seleção de face e aresta estável depois de regenerar
- [x] Puxar a extrusão pela face de cima e empurrar a face lateral de um retângulo no plano XY. A face oposta permanece. Outros perfis ainda não.
- [x] Suprimir uma etapa do histórico e reconstruir o sólido sem ela
- [x] Comprimento de linha como cota, mantendo a direção
- [ ] Esboço só nos planos da origem
- [ ] Supabase pronto no código, desligado sem credencial
- [ ] Histórico é a lista de recursos, sem suprimir etapa

## Ainda não

- [ ] Arco, spline, elipse, polígono, offset, trim, extend
- [ ] Solver de restrições
- [ ] Esboço na face do sólido
- [ ] Sweep e loft
- [ ] Padrão circular
- [ ] Furo escareado e porca
- [ ] 3MF, DXF, SVG, GLB
- [ ] Vista em seção, aramado, transparência
- [ ] Relatório de parede fina para impressão
- [ ] Publicação conferida na Vercel

Retomar pelo primeiro item de “Parcial” ou “Ainda não” que tenha dependência já pronta. O próximo útil é puxar a face superior da extrusão.
