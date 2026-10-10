# Pesquisa técnica — CAD 3D para o BOBINOU STUDIO 3D

Data: 10 de outubro de 2026. Repositório: https://github.com/JEFFOCRUZ/bobinou-studio-3d

Nenhum código desses projetos foi copiado para o BOBINOU. A leitura foi de README, licença e arquitetura pública.

## Critério de reutilização

O BOBINOU é um CAD hospedado no navegador, com kernel Replicad/Open CASCADE já em produção. Uma biblioteca só entra se a licença permitir uso comercial num serviço online e se a integração não substituir o B-Rep que já passa nos testes.

## Projetos

### jsketcher — https://github.com/xibyte/jsketcher

- O que interessa: esboço 2D paramétrico e sólidos no browser, em JavaScript puro, com histórico de operações.
- Tecnologia: JavaScript, B-Rep próprio no cliente. Não é Open CASCADE.
- Licença: texto no `LICENSE` parece MIT, mas exige que toda modificação seja enviada à Autodrop3d LLC com cessão de copyright. Sem licença comercial paga, a permissão é revogada. SPDX: NOASSERTION.
- Reutilização comercial: não, no aplicativo hospedado, sem contrato com a Autodrop3d.
- Compatibilidade: outro kernel. Trocar o Replicad por ele jogaria fora os testes atuais.
- Esforço: alto e juridicamente bloqueado.
- Recomendação: não copiar. Só o princípio geral de separar esboço, operação e malha — o que o BOBINOU já faz.

### OpenZCAD — https://github.com/esaueng/OpenZCAD

- O que interessa: histórico reproduzível, cotas na tela, arraste de face, identidade topológica (ADRs públicos), STEP editável, 3MF.
- Tecnologia: React, Vite, worker, kernel próprio Remus (não Open CASCADE). Apache-2.0 no repositório.
- Licença: Apache-2.0. Uso comercial é permitido se o aviso de licença e as modificações forem preservados. O kernel Remus é outro projeto e precisa da licença dele antes de qualquer cópia.
- Reutilização comercial: o aplicativo inteiro não deve ser fundido. Copiar trechos grandes misturaria dois kernels.
- Compatibilidade: baixa. O documento, os identificadores de face e o sólido não são os do Replicad.
- Esforço: reescrever o BOBINOU em cima do Remus. Fora de escopo.
- Recomendação: ler os ADRs de linhagem topológica como referência conceitual. Não importar o código agora.

### CADmium — https://github.com/CADmium-Co/CADmium

- O que interessa: esboço com restrições, extrusão, revolução, JSON de projeto, Three.js.
- Tecnologia: Rust, kernel truck, WASM, SvelteKit. O próprio README marca o repositório como inativo.
- Licença: Elastic License 2.0. Permite uso interno. Proíbe oferecer o software como serviço a terceiros quando o serviço entrega um conjunto substancial das funções.
- Reutilização comercial: não. O BOBINOU é exatamente um CAD online para terceiros.
- Compatibilidade: outro kernel e outra UI.
- Esforço: bloqueado pela licença.
- Recomendação: não copiar, não linkar, não reempacotar.

### FreeCAD — https://github.com/FreeCAD/FreeCAD

- O que interessa: Sketcher com solver (Planegcs/SolveSpace), PartDesign, seleção nomeada, importação STEP.
- Tecnologia: C++/Python, Open CASCADE, LGPL-2.1 ou posterior.
- Licença: LGPL. Dá para linkar o OCCT. Copiar o Sketcher para dentro do bundle web exige cumprir a LGPL (código correspondente, relinkagem). O solver do SolveSpace usado pelo FreeCAD tem histórico de GPL; não tratar como MIT.
- Reutilização comercial: não copiar o Sketcher. O WASM do `replicad-opencascadejs` já é a via LGPL escolhida e está no `NOTICE`.
- Compatibilidade: o núcleo geométrico é o mesmo OCCT, mas a API é C++, não a do Replicad.
- Esforço: portar o Sketcher seria um produto novo.
- Recomendação: permanecer no Replicad. Solver 2D deve ser módulo nosso, em TypeScript, sem código do FreeCAD.

### replicad — https://github.com/sgenoud/replicad

- O que interessa: é o kernel atual. Esboço, extrusão, revolução, loft, sweep, casca, filete, booleana, malha, STL e STEP.
- Tecnologia: TypeScript em cima do Open CASCADE WASM.
- Licença: código JavaScript MIT (QuaroTech, 2023). O arquivo `replicad_single.wasm` é LGPL-2.1. Os dois convívem: o MIT não absorve o WASM.
- Reutilização comercial: sim, já integrado. Manter o aviso LGPL. Não é preciso trocar de versão nesta pesquisa.
- Compatibilidade: total. Os 20 testes do BOBINOU rodam nesse kernel.
- Esforço: já pago.
- Recomendação: continuar aqui. Sweep e loft avançados saem da API que já importamos, não de outro CAD.

## O que não foi reutilizado

| Necessidade | Fonte tentada | Decisão |
|---|---|---|
| Solver de restrições | jsketcher, CADmium, FreeCAD | Licença incompatível ou GPL/LGPL de solver alheio. Módulo próprio. |
| Identidade de face | OpenZCAD / Remus | Conceito útil, código de outro kernel. |
| App completo no browser | CADmium, OpenZCAD | Substituiria o Replicad. |

## Primeiro módulo implementado depois da pesquisa

`src/cad/constraints.ts`, escrito no BOBINOU, sem código de terceiros.

Ele alinha uma linha à horizontal ou à vertical e conserva o comprimento. A geometria muda: uma linha de (0,0) a (3,4) fica (0,0) a (5,0) se for horizontal. O painel do esboço chama isso nos botões Horizontal e Vertical. Não é um solver de várias restrições ao mesmo tempo. É a prova isolada de que a cota mexe no traço antes de um solver maior.

## Próximo passo seguro

Ampliar `constraints.ts` com distância entre dois pontos e coincidência de extremidades, ainda em TypeScript, com teste de sistema linear pequeno. Não importar Planegcs nem o solver do jsketcher.
