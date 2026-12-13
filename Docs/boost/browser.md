# PC Boost › Navegador

**Última revisão:** 2026-12-13 · Código: `crates/core/src/browser.rs`, UI `src/components/boost/browser-tab.tsx`, ajuste `browser_gpu_on` em `boost.rs`, achado `browser_no_gpu` em `advisor.rs`

Responde uma pergunta: **por que o navegador está lento, se a internet está boa?** Nasceu do PC do dono (2026-12-13): rede em 2 ms e 760 Mbps, Edge arrastado. A causa era a aceleração gráfica desligada, com o processador desenhando todas as páginas.

## O que lê

Só os processos em execução. **Nenhum arquivo do navegador é aberto:** o arquivo de configurações dele (`Local State`) também guarda a chave das senhas salvas, e um programa sem assinatura lendo esse arquivo tem cara de ladrão de senhas para um antivírus.

- **Linha de comando de cada processo** (`NtQueryInformationProcess`, classe 60, com `PROCESS_QUERY_LIMITED_INFORMATION`, sem admin). O Chromium diz a cada página como ela foi iniciada:
  - `--type=renderer` = uma página; com `--extension-process` = extensões;
  - `--disable-gpu-compositing` numa página = a placa de vídeo **não** está desenhando. Um só já basta. Sem página aberta, a resposta é "não dá para saber" (`gpu: null`).
- **Memória privada** somada por páginas, extensões e o próprio navegador.
- **Cache:** a mesma prévia da Limpeza (`cleanup::preview`), só leitura.
- **Instalado e fechado:** `App Paths` do registro.

Edge, Chrome, Brave, Opera, Vivaldi e Firefox. No Firefox a aceleração não aparece na linha de comando: o app mostra memória e cache e não opina.

## O que a tela mostra

1. **A conclusão em uma frase** (lento, bem, nenhum aberto) e, quando a placa está fora, os três passos com o endereço `edge://settings/system` para copiar.
2. **Um clique:** o ajuste `browser_gpu_on` (admin) grava a política `HardwareAccelerationModeEnabled = 1` do Edge, do Chrome e do Brave. Efeito colateral dito na tela: o navegador passa a mostrar "gerenciado pela organização". Reverte pelo backup, como todo ajuste.
3. **A rede, para tirar a dúvida:** ping ao vivo; abaixo de 60 ms a tela diz que a demora não vem da rede.
4. **Um cartão por navegador:** barras de memória (extensões em destaque), o interruptor "Abrir mais rápido" do Edge (o inverso do ajuste `edge_background_off`) e o cache com atalho para a Limpeza.

O mesmo achado aparece no Painel (conselheiro), no Diagnóstico de rede ("Navegador sem placa de vídeo", porque quem reclama de internet lenta costuma estar com este problema) e no MCP por `get_advisor_report`.

## Testes

Unit: classificação das linhas de comando, leitura da própria linha de comando, política no catálogo. Ao vivo: `cargo test -p g2boost-core -- browser --ignored --nocapture`. e2e: `e2e/guidance.spec.ts`.

**Pendente:** aplicar e reverter `browser_gpu_on` num app elevado de verdade.
