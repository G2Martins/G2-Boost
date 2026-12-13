# Documentação — G2 Boost

**Última revisão:** 2026-12-13 (rodada 12)

Índice da documentação viva. Porta de entrada do agente: [../CLAUDE.md](../CLAUDE.md). Cada doc
traz `**Última revisão:**` no topo; ler **antes** de codar e atualizar no **mesmo** PR que muda o
comportamento.

## Por onde começar

| Quero… | Leia |
| --- | --- |
| Entender a arquitetura e o porquê do Tauri | [core/architecture.md](./core/architecture.md) |
| Saber as regras (segurança, testes, i18n, docs) | [core/global-rules.md](./core/global-rules.md) |
| Ver o que está feito e o que vem | [core/next-steps.md](./core/next-steps.md) |
| Mexer na interface | [core/design-system.md](./core/design-system.md) |
| Publicar uma versão | [release/distribution-and-trust.md](./release/distribution-and-trust.md) |

## core/ — Visão, arquitetura e engenharia

| Documento | Descrição |
| --- | --- |
| [architecture.md](./core/architecture.md) | Stack (Tauri 2: core Rust + UI React), alternativas avaliadas, processos e elevação, MCP, empacotamento, toolchain sem admin fora do C: (§8). |
| [global-rules.md](./core/global-rules.md) | **Fonte única das regras**: todo caller é hostil, destrutivo = prévia + confirmação + allowlist + log, nativo (sem shell), menor privilégio, TDD, docs vivas, i18n, GSD, checklist de fase. |
| [design-system.md](./core/design-system.md) | Tokens HSL, tipografia, componentes base, gráficos e gauges. |
| [next-steps.md](./core/next-steps.md) | Roadmap por fases, o que foi feito em cada sessão, backlog. |
| [ai-advisor.md](./core/ai-advisor.md) | Conselheiro local (achados de hardware, BIOS e temperatura), context pack sem dados pessoais, assistente no app (Claude/ChatGPT/Gemini, chave no Cofre do Windows, busca só em fontes confiáveis) com playbook de segurança, ações validadas, MCP só leitura via `--mcp`. |
| [connections.md](./core/connections.md) | Conexões (rodada 11): provedores de IA com teste de chave e seletor de modelo, skills da Luli (SKILL.md validado, zip lido no webview, bloco `<skills>` abaixo de SAFETY), mapa só leitura dos servidores MCP dos apps de IA do PC e conectar o G2 Boost a Cursor/VS Code. |

## Funcionalidades

| Documento | Descrição |
| --- | --- |
| [boost/dashboard.md](./boost/dashboard.md) | Painel (pontuação por hardware, pontos de restauração, limpeza, RAM), monitor em tempo real, Meu PC (CPU, memória, GPU, monitores, discos, WinSAT), **BIOS/firmware** visível pelo Windows, sensores externos, recomendação por hardware. |
| [boost/tweaks.md](./boost/tweaks.md) | Catálogo de ajustes (registro, serviços, SPI, energia, DirectX), presets, efeitos visuais em 4 níveis, backup/revert, elevação, limpeza de RAM, **inicialização e processos**, o que foi avaliado e recusado. |
| [boost/browser.md](./boost/browser.md) | Navegador lento: aceleração gráfica vista pelos processos, memória de páginas e extensões, ajuste de um clique. |
| [boost/memory.md](./boost/memory.md) | Memória RAM: composição ao vivo (PDH), quando limpar o cache em espera ajuda, antes/depois da limpeza, quem usa a RAM com ícone real e as ações (gerenciador, encerrar, tirar da inicialização), `get_memory`. |
| [boost/debloat.md](./boost/debloat.md) | Página Debloat: níveis Essencial/Recomendado/Avançado, "Remover a IA do Windows" (políticas + recurso Recall pela DismApi), apps pré-instalados por allowlist com token, o que nunca é tocado. |
| [boost/profiles.md](./boost/profiles.md) | Perfis e restauração (perfis com nome, Sem IA, Padrão do Windows, exportar/importar, desfazer tudo, histórico) e Mouse e teclado (velocidade do ponteiro, repetição do teclado, atalhos que atrapalham no jogo). |
| [boost/hardware-monitor.md](./boost/hardware-monitor.md) | Monitor de hardware (árvore de sensores por dispositivo, mín./máx., CSV) e a aba Check-up do Meu PC. |
| [boost/overlay.md](./boost/overlay.md) | Overlay de jogo: FPS, tempo de quadro e 1% low por ETW (sem injeção), janela por cima e clicável através, atalho global, limites. |
| [core/tools.md](./core/tools.md) | Ferramentas: teste do mouse (polling e cliques), teste de monitor (pixels, níveis, movimento), perda de pacotes (atrasados, fora de ordem, CSV, rota). |
| [boost/routines.md](./boost/routines.md) | Iniciar com o Windows, limpeza agendada, RAM ao abrir jogo, bandeja, configurações validadas. |
| [cleanup/smart-clean.md](./cleanup/smart-clean.md) | Limpeza inteligente: análise de todas as fontes, baldes Seguro / Revisar / Sistema, progresso do disco ganhando espaço, selos da Limpeza no Analisador de disco, MCP `get_cleanup_plan`. |
| [cleanup/catalog.md](./cleanup/catalog.md) | Catálogo de limpeza com caminhos reais, prévia, token de confirmação, execução segura contra junções, histórico. |
| [cleanup/system-files.md](./cleanup/system-files.md) | Arquivos do sistema pelos handlers da Limpeza de Disco do Windows (WinSxS, Windows.old, drivers antigos, logs), allowlist e defesa contra handler plantado. |
| [core/maintenance.md](./core/maintenance.md) | Manutenção: DISM pela DismApi (verificar/reparar imagem), SFC e MRT pela exceção da §1.3, parsers do CBS.log/mrt.log, revisão semanal e reparo completo numa vaga só, consertos rápidos (Windows Update, impressora, áudio), passos de verificação elevada. |
| [core/activity.md](./core/activity.md) | Atividade: sino com notificações do core, página com Notificações e Execuções (históricos de todos os módulos numa linha do tempo), pílula do job em andamento, ponto na sidebar, notificação do Windows com a janela escondida. |
| [core/updates.md](./core/updates.md) | Atualizações: apps pelo winget (um pacote validado por vez, nunca `--all`; seleção, exclusões, token amarrado à lista, cancelar, histórico) e Windows Update pela API do Windows (procurar sem admin, instalar com admin, histórico, reiniciar só com confirmação). |
| [core/install-apps.md](./core/install-apps.md) | Apps › Instalar: catálogo curado de 166 apps do winget (allowlist, ids conferidos na fonte oficial), o que já está instalado (`winget list` + registro, ícones reais), lote em ordem com token amarrado à lista, parar entre pacotes, histórico, desinstalação pelo fluxo nativo e o preset de essenciais para o assistente pós-formatação. |
| [disk/analyzer.md](./disk/analyzer.md) | Varredura, treemap, filtros (`*.mp4 >1gb >6m`), mostrar na pasta, Lixeira com guarda, essenciais grandes. |
| [network/network.md](./network/network.md) | Monitor (gateway/DNS/jogos), speedtest + bufferbloat, ping Steam, MTR/Ping/TCPing, DNS Optimizer com aplicar/restaurar. |
| [boost/anticheat.md](./boost/anticheat.md) | Pronto para jogar com anti-cheat: requisitos de Vanguard, FACEIT, Battlefield 6 e Call of Duty (TPM, Secure Boot, UEFI/GPT, VBS, HVCI, IOMMU, versão do Windows), passos por fabricante, Reiniciar na BIOS, re-checagem depois do boot, aviso do `hvci_off`. |
| [boost/games.md](./boost/games.md) | Jogos: biblioteca de todos os launchers, Modo Jogo (energia, prioridade, RAM, rotinas; desfaz sozinho), rota até o servidor com análise honesta e Reotimizar. |
| [boost/privacy-health.md](./boost/privacy-health.md) | Privacidade (câmera/microfone), saúde dos discos, uso de rede por app, Wi-Fi, tempo de boot, prioridade fixa, apps pouco usados, duplicados. |
| [network/game-routes.md](./network/game-routes.md) | Jogos e conexões estilo ExitLag: o que dá sem servidores (lista de jogos, Modo Jogo, diagrama MTR, reotimizar honesto, QoS) e o que exigiria relays. Proposta. |
| [boost/gpu.md](./boost/gpu.md) | Página GPU: configurações 3D do driver NVIDIA (NVAPI DRS, global e por jogo, backup e desfazer, ids e valores verificados nesta placa) e AMD em beta (ADLX num processo auxiliar isolado); Intel em breve. |

## release/ e security/

| Documento | Descrição |
| --- | --- |
| [release/distribution-and-trust.md](./release/distribution-and-trust.md) | Assinatura de código e SmartScreen/Smart App Control, Tauri (signCommand, updater), Store e winget, falso positivo de antivírus, teste em máquina limpa, checklist até a v1, **estado atual e como instalar em outro PC**. |
| [security/kernel-driver-options.md](./security/kernel-driver-options.md) | Sensores de CPU sem driver próprio: v1 lê HWiNFO/LibreHardwareMonitor (feito), v2 PawnIO opt-in, v3 driver KMDF só leitura; WinRing0 proibido. |
| [security/exposure-audit.md](./security/exposure-audit.md) | Segurança › Exposição: RDP/NLA, Assistência Remota, WinRM, SMBv1, firewall, portas abertas no roteador (UPnP), apps de acesso remoto, escutas e conexões de entrada, sessões, tarefas/serviços sem assinatura; correções com backup e desfazer; monitor no laço de rotinas. Não é antivírus. |
| [security/antivirus.md](./security/antivirus.md) | Segurança › Antivírus: produtos da Central de Segurança, liberação do próprio exe no Defender (só em Program Files fechado a usuários, com leitura de volta e desfazer), guias por fabricante, aviso do SmartScreen. Nunca enfraquece o antivírus. |
| [security/protected-storage.md](./security/protected-storage.md) | O que o app elevado confia: backups e desfazer no store protegido `%ProgramData%\G2 Boost\secure` (DACL só SYSTEM/Administradores, pasta pré-criada posta de lado, migração única), DACL da pasta de instalação, tarefa de logon elevada só com o exe numa cadeia de pastas fechada. |
| [security/kaspersky-false-positive.md](./security/kaspersky-false-positive.md) | Por que antivírus marcaram os scripts antigos e como o app evita os mesmos padrões. |

## references/ — Pesquisa

| Documento | Descrição |
| --- | --- |
| [windows-services-research.md](./references/windows-services-research.md) | Serviços do Windows com fontes: o que fazem, padrão do Windows 11, efeitos colaterais, ganho real em jogos, mitos (Prefetch, Nagle, "limpadores de RAM", VBS/HVCI). Base dos presets. |
| [debloat-sources.md](./references/debloat-sources.md) | Fonte de cada chave do debloat e dos ajustes da rodada 9 (doc oficial ou o que Configurações grava), o que ficou de fora e por quê. |
| [legacy-bat-scripts.md](./references/legacy-bat-scripts.md) | Inventário dos scripts `.bat` antigos que viraram o catálogo de limpeza, com lições e bugs. |

Demais notas de pesquisa ficam em `references/` para uso interno da equipe e não acompanham o produto.

## Fora de `Docs/`

[README](../README.md) (visão do produto e desenvolvimento) · [SECURITY](../SECURITY.md) (modelo de ameaças e como reportar) · [LICENSE](../LICENSE) · [THIRD_PARTY_NOTICES](../THIRD_PARTY_NOTICES.md) · `.planning/` (GSD, local, fora do git).
