# BOBINOU STUDIO CAD

Modelador CAD no navegador para peças de impressão 3D. Além do B-Rep (Open CASCADE / WebAssembly), o Studio inclui o motor **Sculta** (WASM) com modelagem por texto e IA gratuita.

**Descreva. Modele. Imprima.**

## Modelagem Sculta + IA (pelo site)

Aba **Sculta** (painel direito):

1. Descreva a peça em português → **Gerar e modelar**.
2. O script Sculta-Pipe roda no navegador (WASM real, não preview fake).
3. Exporte STL / 3MF / GLB / OBJ / STEP.

**IA sem pagar / sem cadastro:**

| Provedor | Como usar |
|---|---|
| **Assistente local** (padrão) | Já vem no site. Entende português + medidas (caixa, placa, furos, esfera…). Zero API. |
| **Ollama no PC** | Instale [ollama.com](https://ollama.com), rode `ollama pull llama3.2`, na aba Sculta escolha Ollama. |
| **Groq / Gemini** | Opcional, se um dia tiver chave grátis. |
| **Servidor** | Opcional: `GROQ_API_KEY` / `GEMINI_API_KEY` → `/api/sculta-ai` |

Também dá para gerar o script no ChatGPT (botão **Prompt ChatGPT**) e colar no editor.

## O que já funciona

- **Sculta WASM:** solidificação, booleanos, shell, bevel, exportações CAD/print.
- **Impressão 3D (aba Impressão):** catálogo de módulos (chaveiro 2 cores / gravado / **texto flutuante com stroke**, placa, plaqueta, crachá, **tag QR**, letreiro, moldura, vaso). Personalizar nome, **lote de nomes**, 3MF com **slots AMS** (`model_settings.config`). Score de imprimibilidade + overhang. STL/scan recolhido no painel.
- **Modelador principal:** STL/scan → **Fit primitivos** (plano/caixa/cilindro/esfera, +/−) → código CadQuery → sólido editável. Inspirado em [BlenderMesh2STEP](https://github.com/DingoOz/BlenderMesh2STEP), [CAD-Recode](https://github.com/filaPro/cad-recode) e [reverscad](https://github.com/Shugar86/reverscad). **Importar tudo** do código CadQuery.
- Viewport com órbita, zoom, pan, grade em milímetros e vistas frontal, superior, lateral e isométrica.
- Seleção de sólido, face e aresta.
- Esboço: linha, retângulo e círculo, com cotas numéricas e desenho na grade.
- Cubo, cilindro e esfera.
- Extrusão, furo passante, união, subtração, mover/girar, filete e chanfro.
- Árvore de recursos e edição das medidas, com regeneração do sólido.
- Desfazer e refazer.
- Projetos paramétricos em JSON, salvos neste navegador.
- Nuvem opcional via Supabase.
- Exportação STL binária (milímetros), STEP e 3MF; importação STEP B-Rep.
- Checklist de imprimibilidade (furos, paredes, relevo, mesa).
- Snap a vértice/meio/aresta, seção em Z, transparência, puxar faces de caixa.

## Rodar localmente

```bash
npm install
npm run dev
```

O servidor de desenvolvimento sobe em [http://127.0.0.1:4317](http://127.0.0.1:4317).

```bash
npm test
npm run build
```

`npm test` executa o cenário obrigatório no kernel: retângulo 60 × 40 mm, extrusão de 5 mm, furo passante de 6 mm, edição da largura, reabertura do JSON, STL fechado e STEP.

## Cenário no editor

1. Retângulo — largura 60, altura 40, centro 0, 0 — Criar perfil.
2. Extrudar — distância 5 — Extrudar.
3. Furo — diâmetro 6, passante, centro 0, 0 — Criar furo.
4. Na árvore, abra o retângulo e altere uma cota. A barra de status mostra a caixa e o volume vindos do B-Rep.
5. Salvar. Fechar. Abrir de novo na biblioteca.
6. STL. O diálogo informa se a malha está fechada e qual é a caixa delimitadora.

O projeto salvo é o JSON paramétrico, não a malha. O STL é uma exportação para o fatiador; confirme a unidade em milímetros.

## Nuvem

Sem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, Salvar grava em `localStorage`. Para ativar a conta:

1. Copie `.env.example` para `.env.local`.
2. Execute `supabase/schema.sql` no projeto Supabase.
3. Preencha a URL e a chave anônima. Não commite o `.env.local`.

## Publicação

O build é o Vite estático (`dist/`). `vercel.json` já aponta o framework, o comando e o tipo do WebAssembly (~23 MB). Publique pela Vercel quando o ambiente estiver autorizado. Não é necessário servidor Node em produção: o kernel roda no navegador.

## Kernel

A decisão está registrada em `PROGRESSO.md`. O pacote `replicad-opencascadejs` é um build WASM do Open CASCADE usado pelo worker. Three.js não executa booleano, extrusão nem o STL.

## Retomar o desenvolvimento

Leia `PROGRESSO.md` e `ROADMAP.md` antes de continuar.
