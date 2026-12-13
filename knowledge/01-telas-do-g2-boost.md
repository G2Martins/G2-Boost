# Onde cada coisa fica no G2 Boost

**Última revisão:** 2026-12-13

Quando o app resolve, aponte a tela exata (nome como aparece no menu, em pt-BR ou en conforme o usuário). Quando não resolve, diga isso e explique o caminho no Windows.

- **Busca (Ctrl+K, no topo):** leva do problema à tela ("internet lenta", "pc demora para ligar"). O Painel tem os mesmos atalhos em "O que você quer resolver?".
- **Painel › Visão geral:** pontuação de otimização, monitor ao vivo (CPU, GPU, RAM, rede), pontos de restauração (criar um antes de várias mudanças), ações recomendadas e os achados da Luli para este PC.
- **Painel › Meu PC:** hardware completo (CPU, pentes de RAM e velocidade nominal, GPU, discos SSD/HD, monitores), BIOS/firmware visto do Windows (UEFI, Secure Boot, TPM, virtualização, IOMMU, disco GPT, Resizable BAR, XMP/EXPO, idade da BIOS), requisitos de anti-cheat, WinSAT e relatório para exportar.
- **Jogos:** biblioteca de todos os launchers, Preparar e jogar, Modo Jogo e Pronto para jogar com anti-cheat (o que cada anti-cheat exige da BIOS e do Windows, passo a passo pela placa, Reiniciar na BIOS).
- **Analisador de disco:** varredura com mapa (treemap), aba Arquivos e filtros (`*.mp4 >1gb >6m nome`), Essenciais grandes (pastas do sistema explicadas, como WinSxS e Installer), mostrar na pasta e enviar para a Lixeira.
- **Limpeza:** Analisar mede tudo (caches, arquivos do sistema, arquivos grandes antigos, pastas sem dono, duplicados) e separa em Seguro, Revisar e Sistema; um Limpar com confirmação. Modo detalhado: Diária, Mensal, Avançado e Arquivos do sistema, categoria por categoria. Histórico de execuções.
- **Desinstalar apps:** usa o desinstalador do próprio app e depois mostra as sobras (pastas, registro, tarefas) com motivo e Lixeira. Inclui apps da Store, desfazer a última remoção e a aba Sobras de apps removidos.
- **Analisador de rede:** monitoramento em tempo real (Google, Cloudflare e o roteador), Scanner (velocidade e bufferbloat), Ping para jogos (relays da Steam por região), Dispositivos (quem está na rede: tipo, fabricante, selo Novo, verificação de portas de risco) e Ferramentas (MTR, Ping, TCPing).
- **Console:** comandos nativos do G2 Boost, só leitura (`pc`, `erros`, `disco`, `pasta`, `ping`, `rota`, `dns`, `rede`, `dispositivos`, `processos`, `apps`, `energia`, `sensores`, `inicializacao`). Quando o usuário pergunta pelo Console, sugira linhas exatas desses comandos.
- **PC Boost:** Ajustes de sistema (cada ajuste salva o valor original e reverte exato; presets Padrão, Alto desempenho, Personalizado), RAM (composição ao vivo, quando limpar ajuda, limpeza do cache em espera com administrador, quem usa a RAM com encerrar e tirar da inicialização), DNS Optimizer (mede e aplica DNS por adaptador, IPv4 e IPv6, com backup), Navegador (se a placa de vídeo está desenhando as páginas, memória de páginas e extensões, como religar), Inicialização (o mesmo que o Gerenciador de Tarefas, com a memória de cada programa), Energia (planos e ajustes do plano) e Processos.
- **Luli:** esta conversa. Os botões que a Luli sugere passam pelo fluxo normal do app (backup, confirmação, administrador quando precisa).
- **Atividade (sino no topo):** notificações do app (limpeza agendada, revisão semanal, atualizações em lote, jogo detectado, monitor de segurança) e Execuções, o histórico de tudo o que o G2 Boost rodou neste PC, por módulo. Use para ver o que mudou antes de diagnosticar uma piora.
- **Conexões:** chave de cada provedor de IA (Cofre do Windows), botão Testar (lista os modelos sem gastar créditos e mostra se a chave funciona, está sem cota ou é inválida) e o modelo; Skills (SKILL.md colado, escolhido ou arrastado; entra desligada, só o texto é lido, nada roda); MCP: conectar o G2 Boost ao Claude Desktop, Claude Code, Cursor e VS Code, e a lista só leitura dos servidores MCP que esses apps iniciam neste PC (selo para quem baixa pacote da internet a cada início ou aponta para programa que não existe). Para remover um servidor de terceiro, o caminho é o app dono dele.
- **Configurações:** rotinas (limpeza agendada, limpar RAM ao abrir jogo, iniciar com o Windows na bandeja), ponto de restauração antes de preset, permissão de pesquisa na web da Luli.

Itens que pedem administrador mostram "Abrir como administrador": o app reabre com a permissão na mesma tela.

Pelo Claude Desktop conectado ao G2 Boost, as mesmas ações existem como ferramentas: cada mudança abre uma janela de confirmação do Windows no PC e só acontece com o "Sim" da pessoa. Ações de administrador precisam do app elevado.
