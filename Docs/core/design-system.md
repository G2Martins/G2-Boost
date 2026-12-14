# Design system — grafite quente, um accent, motion curto

**Última revisão:** 2026-12-13 (§4.5 tamanho da janela) · 2026-12-13 (rodada 13: tema claro, movimento que responde, busca de qualquer função, instrumentos ao vivo e retrato da máquina; rodada 12: telas que abrem pela conclusão, gráficos de barras, busca Ctrl+K, logos) · 2026-11-20 (rodada 11: sino, pílula de job, check que se desenha, anel de progresso, ponto de atividade, linha do tempo) · 2026-10-25 (rodada 9: sidebar agrupada, marcas que deslizam, Meter, toast, pôster, botão tátil, tela antes do UAC) · 2026-10-22 (mark G²) · 2026-10-18 (fase 3A: "tirar a cara de IA") · **Fonte de tokens:** `src/index.css` (`:root` HSL + `@theme inline` do Tailwind 4) · **Referência de convenção:** `Valerium-Portal/apps/dashboard/src/styles/app.css` (route-enter, home-tile, pulse-panel) — mesmo mecanismo: HSL em CSS custom properties, consumo via classes Tailwind, zero hex em componente.

Direção: app de diagnóstico, não "gaming dashboard" genérico. Neutros quentes (grafite, texto cor de papel), **um** accent ("brasa", herdado da marca), status com parcimônia. Cards são **poços** — mais escuros que a página, com um filete de luz de 1px no topo: no hover eles clareiam (vêm à tona), nunca "flutuam". Aplicar com a skill `frontend-design`.

## 1. Paleta — tokens canônicos (HSL, sem `hsl()`)

Consumir via Tailwind (`bg-background`, `text-muted-foreground`, `border-border-strong`, `bg-primary`…) ou `hsl(var(--token) / alpha)`. **Nunca** hex literal num componente (canvas lê o token via `getComputedStyle`). Dark-only na v1.

| Token | Valor | Uso |
|---|---|---|
| `--background` | `30 6% 6.5%` | página (com `.carbon`) |
| `--surface` | `30 6% 8.5%` | sidebar / topbar / banner / modal |
| `--card` | `30 7% 4.5%` | preenchimento sólido equivalente ao poço (o `.panel` usa preto 42% translúcido) |
| `--card-hover` | `30 6% 9.5%` | poço no hover (clareia) |
| `--border` / `--border-strong` | `30 6% 15%` / `30 6% 22%` | hairline / hairline em hover e controles |
| `--foreground` | `38 22% 91%` | texto (papel) |
| `--muted-foreground` | `32 7% 58%` | rótulos, eixos |
| `--primary` | `12 86% 56%` | **o** accent: CTA principal, marcador da sidebar, aba ativa, seleção, foco, fio de marca, série principal |
| `--success` / `--warning` / `--destructive` | `148 40% 52%` / `38 82% 60%` / `352 72% 63%` | só status (chip tingido, indicador, texto de erro) |
| `--ring` | `12 86% 62%` | focus ring |

Séries: `--chart-1` = accent, `--chart-2` = neutro claro quente, `--chart-3` = aço — legíveis pela luminância, não só pelo matiz. Gauges: download = gradiente do accent, upload = neutro. Treemap: `--class-*` categóricas dessaturadas.

**Chip tingido** (`<Badge tone>`): fundo 12% + texto + anel interno 25% da mesma cor (`neutral | accent | success | warning | danger`). Nada de `className` de cor solta em Badge.

**Toggle ligado** é monocromático (trilho claro, botão escuro): com muitos toggles na tela, o accent viraria ruído.

## 2. Tipografia
**Chakra Petch** (`font-display`) só em títulos de página/card e números grandes (KPI, gauge). Rótulos e botões em **Manrope** (`font-sans`), caixa normal — nada de "11px uppercase espaçado" em todo card (era o que dava cara de template gamer). Eyebrows de seção pequenos (10px uppercase) só onde agrupam dados. **JetBrains Mono** + `.num` (`tabular-nums`) para ms, MB, IPs. Tudo via `@fontsource` (offline).

## 3. Superfície
- `.panel`: poço translúcido + `--shadow-card` (filete de luz no topo + anel de 1px).
- `.panel-hover` (cards interativos): no hover o fundo clareia, `::before` sobe um gradiente do accent de baixo e `::after` cresce um fio de 1px do centro (550 ms). Filhos ficam acima dos pseudo-elementos (`isolation`).
- `.halo`: brilho radial que segue o ponteiro (KPIs). Um único listener em `App.tsx` escreve `--mx/--my`; a intensidade é `@property --halo` (animável) num `background-image` — convive com o `.panel-hover`.
- `.rule-accent`: fio de marca (segmento accent curto em repouso, cresce no hover do card pai).
- `.grain` global no shell (feTurbulence a 2%, sem rede) e `.carbon` (grade 28 px) na página.
- `.press`: tudo clicável que não é `Button` desce 1px ao pressionar (nav, abas, segmentados).

## 4. Motion
Tokens: `--motion-fast` 200 ms · `--motion-base` 350 ms · `--motion-slow` 550 ms · `--ease-out-expo` `cubic-bezier(.16,1,.3,1)` (utilitário `ease-out-expo`).

| Peça | Como |
|---|---|
| Entrada de rota | `.route-enter` no wrapper com `key={route}` (só o conteúdo, não o shell): 200 ms, 4 px, **sem fill-mode** |
| Lista de cards | `className="animate-rise" style={rise(i)}` → `--i`; atraso `min(i,8) × 60 ms`, 550 ms; `translate` (não `transform`, não briga com hover) |
| Números | `<CountUp value format>` / `KpiCard count+format` / `Gauge format`: rAF, ease-out cúbico, 600 ms; o 1º valor conta a partir de 0, os seguintes a partir do que está na tela; `null` = skeleton (nunca um 0 provisório) |
| Gráficos | linhas com `pathLength=1` + `.draw-line` (desenha em 700 ms, +260 ms) quando há dados; área sob a 1ª série com `.fade-late` (+520 ms) |
| Loading | `<Skeleton>` (shimmer 2,5 s; cor de repouso dentro dos stops do gradiente) e `<LoadingScope loading>` (todo `MetricRow` dentro vira skeleton) — toda rota tem skeleton |
| Modal | `<Modal>` sobre `<dialog>` nativo (foco preso, Esc, página inerte): abre 300 ms, fecha 200 ms, fundo com blur 4 px |
| Monitor ao vivo | `LiveLine` com `seq`: o grupo de dados remonta um passo à direita a cada amostra e volta em 1 s linear (`.live-scroll`, recorte nas bordas), então a linha rola sem pular. `Gauge`: ponteiro por `transform: rotate` e arco por `stroke-dasharray` do arco inteiro, mesma transição (`.gauge-anim`, 700 ms); `x2/y2` e `d` não animam de forma confiável. |

**Segurança das animações:** o estado de repouso é sempre o visível — `opacity: 0` só dentro de `@keyframes`. Tudo que se move vive em `@media (prefers-reduced-motion: no-preference)`; em `reduce` nada desloca, desenha ou brilha (cor ainda muda no hover). O único `fill-mode` é o `backwards` do stagger (segura o 1º quadro só durante o atraso, ≤ 480 ms).

### 4.1 Rodada 9 (2026-10-25)

| Peça | Como |
|---|---|
| Sidebar | grupos Principal / Otimizar / Ferramentas / Sistema com rótulos (`NAV` em `app-shell.tsx`); recolhe para o trilho de ícones (botão no rodapé, guardado em `localStorage`, automático abaixo de 1240 px) com tooltip estilizado (`.tip`). **Uma** pílula (`.nav-pill`, filete accent à esquerda) desliza até o item ativo (medido; `translate` + `height` 320 ms, só depois do 1º posicionamento). Topbar mostra grupo › página. |
| Abas | `TabsList` desenha uma tinta (`.tab-ink`) que desliza até a aba ativa (MutationObserver + ResizeObserver); a aba ativa só escurece o fundo. |
| Título | `.title-rise` (máscara que sobe) + `.title-rule` (fio accent de 72 px que cresce da esquerda). |
| `Meter` | barra com degradê profundo → claro e ponta acesa de 2 px (`.meter`, tom por `tone-*`), cresce no mount; substitui barras soltas. |
| `toast()` / `<Toaster>` | canto inferior direito, borda de status de 3 px, ação opcional ("Desfazer"), entra deslizando 12 px, sai em 200 ms. |
| Botão tátil | `<Button variant="primary" tactile>`: face sobre uma base, desce 1 px no hover e 3 px ao pressionar. **Um** por página (o CTA principal). |
| `.poster` | capa 2:3 com scrim inferior, brilho que segue o ponteiro e inclinação ≤ 4,5° (`--rx/--ry` do listener global do `App.tsx`), só com ponteiro fino. |
| `.frame-ticks` | quatro cantos de 10 px em instrumentos (velocímetro, árvore de sensores). |
| Tela antes do UAC | `admin-gate.tsx`: marca G² num poço com anel accent que respira (`.admin-gate-mark`), três garantias com ícone, estado "aguardando" e "modo limitado". |
| Ícones | Lucide com traço 1,5 para o app inteiro (`LucideProvider` no `App.tsx`); nada de glifo de texto (✓ ✕ !) nem o ícone de "brilho" de IA. |

Tudo o que se move continua dentro de `prefers-reduced-motion: no-preference`; em `reduce`, nada desliza, cresce ou respira.

### 4.2 Rodada 11 (2026-11-20): atividade e feedback

Seção `r11:activity` no fim do `index.css`; peças em `components/shell/activity.tsx` e no fim de `primitives.tsx`. Doc: [activity.md](./activity.md).

| Peça | Como |
|---|---|
| Sino | Botão na topbar; contador = chip accent de 15 px com anel da cor da topbar, re-montado pela contagem (`.bell-count`, `count-pop` 350 ms); o sino balança uma vez quando chega linha nova (`.bell-ring`, 700 ms, re-montado pelo id). Popover nativo (`[popover]`, `.bell-pop`): fecha com clique fora e Esc, entra 200 ms (6 px + escala 0,98). |
| Linha do sino | Poço do ícone do módulo (rota → ícone da sidebar), frase, "há 5 minutos"; barrinha de 2 px no tom da linha (`.line-row::before`), não lida = fundo 3,5% mais claro + ponto accent. |
| `ProgressRing` | Anel de 36 de viewBox, arco = `--v` (0..1) com `stroke-dasharray` (transição 350 ms); sem total = arco de 22% girando (`ring-turn` 1,1 s linear). Cor = `--tone` do pai. |
| `DoneMark` | Círculo a 35% + check (ou X) com `pathLength=1` que se desenha em 420 ms (`draw`). Fim de job, `ActionNote`. |
| `ActionNote` | Resultado inline de um clique: anel girando enquanto roda, `DoneMark` no fim; `role="status"`. Re-chavear pelo texto para desenhar de novo. |
| Pílula de job | Cápsula `surface` 94% + blur 8 px, borda forte, brilho do tom por baixo (`.job-pill`); entra 350 ms (14 px + escala 0,96), sai 200 ms nos últimos 220 ms dos 2,4 s de "Concluído". Centro inferior da coluna de conteúdo, acima do conteúdo (z 40), abaixo dos toasts. |
| Ponto de atividade | 6 px accent com halo que pulsa (`.nav-busy`, 1,6 s) no item da sidebar do módulo com job rodando; no trilho recolhido, canto inferior direito. |
| Linha do tempo | `.run-rail` (fio de 1 px que esmaece para baixo) + `.run-node` (poço redondo de 35 px com o ícone e um ponto de 9 px no tom do resultado); dias com eyebrow ("Hoje", "Ontem", data). |
| Spinners | Em `reduce`, `.animate-spin` para (regra global): o ícone fica, o botão desabilitado continua dizendo "ocupado". |

Em `reduce`: sino não balança, contador não pula, pílula entra e sai sem deslizar, anel não gira (arco fixo), check aparece pronto, ponto não pulsa (o e2e confere `animationName: none` e opacidade 1).

### 4.3 Rodada 12 (2026-12-13): a conclusão primeiro

Regra de tela: **a primeira linha responde, o gráfico prova, o detalhe abre se a pessoa quiser.** Nada de card que só descreve a tela.

- **`Story`** (`ui/charts.tsx`): a conclusão em uma frase, com ícone no tom do resultado e no máximo uma linha de apoio.
- **`BarList`**: barras horizontais numa escala só, valor na ponta. Um accent para a barra de que a frase fala, as outras neutras; tom de alerta só com significado. `max` quando um gráfico se divide em várias listas. CSS `.bars`.
- **`Columns`**: colunas no tempo, da mais antiga para a mais nova; dica em cada coluna. CSS `.columns-chart`.
- **Finder** (`shell/finder.tsx`, Ctrl+K): leva de palavras do dia a dia ("internet lenta", "pc demora para ligar") à tela certa. Os destinos e sinônimos ficam em `src/data/destinations.ts`; tela ou aba nova entra lá (o teste `tests/finder.test.ts` cobra). O card "O que você quer resolver?" do Painel usa a mesma lista.
- **`PageBoundary`**: erro de uma página mostra a explicação e o botão de abrir de novo, sem derrubar o app.
- **Logos:** `BrandIcon` (empresa com marca própria: provedores de IA, DNS, lojas de jogos), `MakerIcon` (NVIDIA, AMD ou Intel a partir do nome da peça), `ExeIcon` (ícone do programa) e `ExeName` (nome do programa pela descrição do `.exe`, "Microsoft Edge" e não `msedge.exe`). Glifo genérico só quando não há marca.
- **`AdminBadge`**: "Precisa de administrador" some quando o app já está elevado. Em linha estreita, um cadeado com dica.
- **Instrumentos ao vivo** (rodada 13, `components/hw/shapes.tsx`, bloco `r13:hw` do CSS): uma folha de papel de um minuto por leitura, que desliza um passo por amostra (`.hw-paper`), com a caneta na borda. `Spark` (uma leitura), `Wave` (dois fluxos espelhados numa escala), `Scale` (onde o valor está, com marcas do menor e do maior), `Reading` (os dois juntos, e "sem leitura" hachurado quando não há sensor), `Tank` (um todo dividido), `ThreadTape` (fita de calor). Brasa só para a leitura principal e a ponta da caneta; as secundárias ficam em tinta; o tom de alerta toma a leitura inteira quando importa. Nada de contagem de número por quadro em tela que atualiza a cada segundo.
- **Um quadrado = uma unidade** (rodada 13, `components/mypc/portrait.tsx`): núcleo, GB de VRAM, segundo da fita. Quantidade se conta, tamanho vira área ou comprimento na mesma escala.
- Texto técnico (chave de registro, o que roda por baixo) vai para dica ou `<details>` fechado.

### 4.4 Rodada 13 (2026-12-13): tema claro, movimento e busca

**Tema.** Dois conjuntos de tokens em `src/index.css`: `:root` (escuro) e `:root[data-theme="light"]` ("papel quente"). No escuro o card é um poço mais fundo que a página; no claro ele é a folha, mais clara que a mesa. O que muda de sentido entre os dois tem token próprio: `--well` (fundo do card, classe `bg-well`), `--shade` + `--shade-k` (sombra), `--scrim` (véu do modal). Componente novo só usa tokens: nada de `black`, `white` ou hex. `tests/theme.test.ts` mede o contraste dos dois (4,5:1 em texto, 3:1 em marcas) e cobra que o claro redefina toda cor do escuro. Escolha em Configurações › Aparência (Escuro, Claro, Igual ao Windows) ou no botão da barra de cima; `lib/theme.ts` aplica antes do primeiro quadro e na barra de título. Canvas lê os tokens com `useTheme()` nas dependências. Logo preto ou branco (`INK` em `brand-icon.tsx`) é desenhado na cor do texto.

**Movimento** (bloco `r13` no fim do `index.css`). Responde a algo: rolar (cards sobem ao entrar na tela, `animation-timeline: view()`), passar o mouse (o ícone faz o gesto do botão: girar, baixar, abrir), abrir (`<details>` desliza, `.unfold`, `.pop-in`), escolher (chave acende, caixa salta), trocar de tema (íris a partir do botão, View Transitions). Nada em laço: o app fica aberto ao lado do jogo. Só `transform`, `opacity` e `filter`, tudo dentro de `prefers-reduced-motion: no-preference` e de `@supports` quando o recurso é novo.

**Busca** (`shell/finder.tsx`, Ctrl+K): campo sempre visível na barra de cima, resultados embaixo. O índice junta as tarefas em palavras do dia a dia (`data/destinations.ts`) e tudo que tem nome na tela (`data/features.ts`: abas, cards, chaves, ajustes, categorias de limpeza, verificações), com o próprio texto da tela e a explicação dele. Escolher abre a tela e a aba e `lib/spotlight.ts` rola até o item e contorna o card. Item novo: se for de um catálogo, entra sozinho; aba ou card novo entra em `features.ts`, e `tests/finder.test.ts` cobra.

### 4.5 Tamanho da janela (2026-12-13)

Mínimo **560 × 480** (`tauri.conf.json`; `preventOverflow` não deixa abrir maior que a tela). Toda tela nova tem que caber nele: `e2e/window-size.spec.ts` abre todas e falha se algo passa da borda.

| Largura útil | O que muda |
| --- | --- |
| < 768 | `--page` 1rem; selo de administrador só com o ícone |
| < 864 | Meu PC em uma coluna, sem as trilhas |
| < 1024 (`lg`) | cabeçalho sem o caminho da tela (o título está logo abaixo), busca à esquerda; na Luli, a conversa primeiro e o histórico atrás do botão Conversas |
| < 1240 | barra lateral só com ícones (o item ativo rola para a vista) |
| > 1700 | zoom da página de 1 a 1,5 (`lib/ui-scale.ts`, passos de 0,05, segurado pela altura) |

- **Título e ações** (`PageHeader`, `CardTitle`): as ações que não cabem ao lado descem inteiras. Texto de botão não quebra.
- **Abas** (`TabsList`): não quebram nem encolhem; a fita rola (roda do mouse, teclado, clique), some no lado que tem mais e mantém a ativa à vista.
- **Espaço em volta da página:** `p-(--page)`, nunca `p-6`.
- **O zoom é o do WebView** (`setZoom`), não CSS `zoom`: media queries, canvas e menus flutuantes continuam certos. A conta usa o tamanho físico da janela, que o zoom não muda. `devicePixelRatio` inclui o zoom: tela que desenha pixel a pixel (Teste de monitor) fica em 1 (`useUiScale(true)`).

## 5. Estrutura — onde a UI vive
- `src/components/ui/primitives.tsx` — Button, Card/CardTitle, HelpHint, Tabs, Switch, StatusPill, Badge (tons), Skeleton, LoadingScope, MetricRow, Modal, EmptyState, `selectClass`; `count-up.tsx` — `useCountUp`/`CountUp`/`reducedMotion`; `gauge.tsx`, `live-line.tsx`, `kpi-card.tsx`. Reusar antes de criar.
- `AppShell`: sidebar de ícones (ativo = fundo neutro + marcador accent à esquerda) + topbar fina com a marca, o chip de elevação real (`AppInfo.elevated`) e o sino de atividade (rodada 11: só conta linhas reais do core, nunca enfeite).
- `PageHeader`: banner `surface` com brilho do accent a 12% + abas sublinhadas (ativa = borda accent).

### 5.1 Marca: mark "G²" (2026-10-22)
Linguagem da família Grovic/Valerium (letra geométrica grossa e arredondada, "bola" na ponta da haste como no V do Valerium, hexágono dividido na diagonal em dois tons como o da Grovic). **G** grosso com a ponta superior em bola, barra curta terminando num **núcleo hexagonal** bicolor (accent + accent escurecido) e o **2 em expoente** no accent, recortado do G por um vão (máscara, não cor de fundo, então funciona sem placa). Leitura: "G ao quadrado", potência.
- Fonte única: [src-tauri/icons/g2boost.svg](../../src-tauri/icons/g2boost.svg) (placa grafite arredondada, 1024). Ícones do app: renderizar o SVG em PNG 1024 (`node tools/render-svg.mjs src-tauri/icons/g2boost.svg <saida.png> 1024`, Edge via Playwright) e `./node_modules/.bin/tauri icon <png> -o src-tauri/icons`. `public/favicon.svg` = cópia do SVG.
- Na UI: `Logo` em [app-shell.tsx](../../src/components/shell/app-shell.tsx), mesma geometria sem placa, cores por token (`--foreground`, `--primary`, metade escura = `--primary` + `--background` a 38%), máscara com id de `useId`.
- Em 32 px o mark ainda lê (verificado no `32x32.png`); abaixo disso, só a placa com o G.

## 6. Regras
- Estado perigoso = confirmação (inline no card ou `<Modal>`); botão destrutivo só depois da prévia.
- Toda string via i18n; ícones Lucide.
- Antes de criar UI: (1) primitiva existente? (2) `Grovic-Components`? (3) inspiração `design-ref` — e re-amarrar nos tokens §1.
