# Analisador de rede e DNS Optimizer

**Última revisão:** 2026-12-13 (DNS nos dois endereços, IPv4 e IPv6; só recomenda trocar com ganho perceptível; telas abrem pela conclusão) · 2026-11-21 (sair da aba Diagnóstico ou Velocidade encerra a execução) · 2026-11-14 (aba Diagnóstico: internet lenta em 7 passos; `nicpower.rs`; `dns::Adapter.kind/vpn`) · 2026-10-23 (Reparar conexão) · 2026-10-18 · Código: `crates/core/src/network.rs`, `dns.rs`, `devices.rs` (+ `data/oui.tsv`, gerado por `tools/oui.py`), `netrepair.rs`, UI `src/components/network/devices-tab.tsx`, `src/components/network/repair-connection.tsx`; shell `src-tauri/src/lib.rs` (`ping_host`, `trace_host`, `tcping_host`, `dns_*`, `net_dhcp_adapters`, `net_renew`, `net_flush_dns`, `net_open_reset`); UI `src/pages/network.tsx`, `src/pages/boost.tsx` (aba DNS), `src/lib/speedtest.ts`.

## Monitor de conexão

ICMP por `IcmpSendEcho2` (iphlpapi): **sem admin e sem raw socket**. Alvos: Google (8.8.8.8), Cloudflare (1.1.1.1) e o **gateway** do adaptador principal (de `dns::adapters`) — separa "minha rede local/Wi-Fi" de "internet". Latência, jitter, perda e picos em janela deslizante. A tela abre com o veredito: conexão boa, problema entre o PC e o roteador, ou problema do roteador para fora (o gateway responde bem e os outros não).

## Teste de velocidade

Cloudflare (`speed.cloudflare.com/__down` e `__up`, CORS liberado): download, upload, latência ociosa × sob carga (**bufferbloat**), ISP/cidade dos cabeçalhos `cf-meta-*`. Roda no próprio webview.

- **A latência é ICMP** (`pickProbe` em `src/lib/speedtest.ts`, 1.1.1.1 pelo `ping_host`), parada e com a linha cheia. Até a 0.10.2 era um `fetch`, que divide a conexão HTTP/2 com o próprio teste e espera na fila atrás do que ele envia: no PC do dono deu 517 ms e nota ruim numa linha com 2 ms medidos por fora sob a mesma carga (2026-12-13). Sem resposta ICMP na rede, volta ao `fetch`. Eco perdido com a linha cheia conta 2000 ms.
- **Teto do upload:** o webview manda tudo por uma conexão só, que para perto de 130 Mbps aqui, com qualquer número de fluxos ou tamanho (quatro conexões separadas chegam a 300). Serve para achar upload lento, não para conferir plano acima disso. Se precisar, enviar pelo core em várias conexões.

Alternativa avaliada para o futuro: M-Lab NDT7 (aberto, servidores próprios); o speedtest da Ookla é proprietário e fica fora.

## Diagnóstico: "minha internet está lenta" (aba Diagnóstico, primeira da página Rede; 2026-11-14)

UI `src/components/network/diagnosis-tab.tsx`; shell `src-tauri/src/netdiag_cmds.rs`; core `nicpower.rs`, `dns.rs` (`kind`, `vpn`), `wmi::call`. Sete passos com checklist que vai marcando; os passos 1 a 5 só leem, nada muda antes da resposta do passo 6.

1. **Velocidade**: o teste de velocidade da aba Velocidade (webview). Tabela contratado × medido × % do plano, ping, jitter, ping com a linha cheia (nota). O plano em Mbps fica no `localStorage` do webview (só exibição).
2. **Este PC** (`netdiag_pc`): adaptador da rota principal (`kind` = `wifi`/`ethernet`/`other` pelo `IfType`, link em Mbps), DNS e provedor, VPNs ligadas (`IfType` túnel/PPP ou descrição de cliente VPN: "vpn", "tap-windows", "wireguard", "wintun"…), economia de energia da placa (`nicpower::for_adapter`), `dns_rank(4)` e duas leituras de `net_usage` com 3 s de intervalo (taxa por app só elevado; "o que está fazendo" vem da taxa e dos sockets).
3. **Wi-Fi** (`wifi_report(true)`): sinal, canal, banda. No cabo o passo diz que não se aplica (e o 5 também).
4. **Aparelhos** (`devices_scan`): nome, tipo, fabricante, IP. Roteador e este PC marcados; os demais com "É meu" (grava `devices_known`) / "Não reconheço".
5. **Vizinhos**: redes, canal, sinal; quantas dividem o seu canal e o mais vazio (`best_channel`).
6. **Correções** em três grupos com contagem: *Neste computador* (automáticas: economia da placa, DNS mais rápido por 5 ms ou mais; passo a passo: VPN, apps baixando ≥ 1 MB/s, 2,4 → 5 GHz, sinal < 50 %, link do cabo abaixo do plano), *No roteador* (canal, QoS/SQM com nota C ou pior, WPA2/WPA3, < 50 % do plano = reiniciar e chamar a operadora, trocar a senha) com botão **Abrir a página do roteador** (`router_open`: `http://<gateway>/` do adaptador principal, só IPv4 privado; a senha o usuário digita lá; se o roteador só muda pelo app da operadora, o texto manda fazer pelo app), *Aparelhos no Wi-Fi* (bloquear os não reconhecidos). Pergunta: **Sim, fazer todas / Deixe-me escolher / Agora não**. O app nunca pausa, fecha ou bloqueia nada.
7. **Aplicar**: tabela "valores atuais, guardados para desfazer", depois `nic_power_off` e/ou `dns_apply` (cada um com o próprio backup no core), teste de novo e tabela antes × depois; botões Desfazer (`nic_power_restore`, `dns_restore`).

Sair da aba (ou da página) encerra o diagnóstico: o teste de velocidade é abortado, a sessão ETW do passo 2 fecha (`net_usage_stop`) e a execução para antes do passo seguinte (as chamadas do core não têm cancelamento próprio; a que já estava em curso termina sozinha). Assim, voltar e iniciar de novo não roda dois testes de velocidade ao mesmo tempo. O teste da aba Velocidade também é abortado ao sair dela.

### Economia de energia da placa (`nicpower.rs`)

Lê a chave do driver em `HKLM\SYSTEM\CurrentControlSet\Control\Class\{4d36e972-…}\NNNN` cujo `NetCfgInstanceId` é o GUID do adaptador: `*EEE`, `AdvancedEEE`, `EnableGreenEthernet`, `PowerSavingMode`, `GigaLite` (`"1"` = ligado; só os que o driver tem). Desligar (admin): backup `backups/nicpower.json` na primeira vez (o original fica), grava `"0"`, `MSFT_NetAdapter.Restart()` via WMI (sem `netsh`/PowerShell; o GUID validado é o único texto que entra no WQL; o método usa o `__RELPATH` que o WMI devolveu) e espera o gateway voltar (até 20 s). Restaurar valida o arquivo (só essas palavras-chave sob a classe de rede, `\NNNN`) antes de gravar. Achado do conselheiro `nic_power_saving`. Na máquina do dono (Realtek 2.5GbE, 2026-11-14): três modos ligados; desligar levou o jitter de 0,3 a 0,9 ms para 0,0 a 0,4 ms (Cloudflare 2,9 → 2,3 ms).
## Ping para jogos

Steam Datagram Relay (`ISteamApps/GetSDRConfig`, sem chave) via `tauri-plugin-http` (host na allowlist): POPs com IPs de relay de CS2, Dota 2 e Deadlock (`gru` = São Paulo), pingados por ICMP.

## Dispositivos (`devices.rs`, aba Dispositivos; Fase 21, 2026-10-18)

Quem está na rede, **sem driver, pcap, socket bruto nem admin** (o niv-on usado como referência de ideias depende de Npcap + admin; aqui não):

1. **Varredura ICMP** do /24 deste PC (rede maior que /24 = só o /24 em volta; /31 e /32 = nada), 64 threads, 400 ms. Serve para o Windows resolver ARP e preencher a tabela de vizinhos (aparelho que bloqueia ping ainda responde ARP).
2. **`GetIpNetTable2`** na interface principal: IP ↔ MAC (estados Probe a Permanent; ignora MAC zerado, broadcast e multicast).
3. **mDNS / DNS-SD** (224.0.0.251:5353, bit de resposta unicast, socket efêmero ligado ao IP do PC): tipos de serviço, nome da instância só para serviços conhecidos (`_googlecast`, `_airplay`, `_ipp`…), hostname `.local`. Serviços com id aleatório em hex são descartados. Parser DNS próprio com limites (ponteiros só para trás, ≤ 32 rótulos, ≤ 256 registros); teste corta o pacote em todo tamanho sem pânico.
4. **SSDP / UPnP** (M-SEARCH `ssdp:all`): `SERVER`, `ST`; a descrição XML (`friendlyName`, `manufacturer`, `modelName`, `deviceType`) só é buscada se o `LOCATION` aponta para **o mesmo IP que respondeu**, `http://` puro, porta válida, caminho ASCII ≤ 200, 64 KB, timeouts curtos (anti-SSRF: um aparelho não consegue fazer o app buscar outro endereço).
5. **DNS reverso** (`GetNameInfoW` com `NI_NAMEREQD`) em paralelo.
6. **Fabricante** pelo registro público MA-L do IEEE (40 mil prefixos, 800 KB embutidos, nomes encurtados por `tools/oui.py`; baixar `oui.csv` em `D:\dev\oui` para regenerar). MAC administrado localmente = "aleatório" (celulares, Windows com endereço aleatório).
7. **Tipo provável** em ordem: este PC, roteador (gateway), serviços mDNS/UPnP, nomes (hostname, UPnP, modelo), fabricante, MAC aleatório (provável celular), desconhecido.
8. **Histórico** em `devices.json` (MAC → primeira/última vez, conhecido; chaves inválidas descartadas ao carregar; até 500): **Novo** só a partir da segunda varredura; "Conheço este" tira o selo.
9. **Portas de risco (opcional, por aparelho):** conexão TCP de 600 ms a 16 portas (Telnet 23/2323 e ADB 5555 = alto; FTP, SMB, RTSP, MQTT, RDP, VNC, TR-069 = médio; SSH, HTTP, NetBIOS, impressão = informativo), cada uma com explicação. **Só IPs da última varredura** (`LAST`): o app não vira scanner de endereço arbitrário.

Na máquina do dono (2026-10-18): 4 aparelhos em 7,2 s (roteador ZTE via UPnP IGD, este PC, dois celulares: um pelo hostname Android, outro pelo MAC aleatório). Também no Console (`dispositivos`) e no MCP (`get_network_devices`, sem MACs). A Luli lê o retrato da aba sem MACs. Backlog: mapeamentos de porta UPnP do roteador (o que está exposto à internet), alerta de aparelho novo pela rotina em segundo plano.

## Ferramentas

| Ferramenta | Como |
| --- | --- |
| Ping | `IcmpSendEcho2`, até 100 sondas, timeout e intervalo limitados no shell |
| MTR / traceroute | TTL incremental com `IcmpSendEcho2Ex` (sem driver), até 64 saltos |
| **TCPing** | `host:porta` (padrão 443): handshake TCP cronometrado (`network::tcping`, connect com timeout) — mede servidores que bloqueiam ICMP; mesmas estatísticas do ping |

Toda entrada é limitada no Rust (`clamp`), resolução só IPv4 por enquanto.

### Reparar conexão (`netrepair.rs`, cartão na aba Ferramentas; 2026-10-23)

Do mais leve ao mais forte, sem `ipconfig`/`netsh`:

| Ação | Como | Admin |
| --- | --- | --- |
| Limpar cache DNS | `DnsFlushResolverCache` (o mesmo `cleanup::dns_flush` do catálogo). Não derruba a conexão. | não |
| Renovar IP | `IpReleaseAddress` + `IpRenewAddress` (iphlpapi) no `IP_ADAPTER_INDEX_MAP` que o `GetInterfaceInfo` devolveu. Release que falha (sem concessão) não para: o renew decide. Bloqueia até o roteador responder. | sim (como o `ipconfig /release`; `needs_admin` antes de chamar) |
| Redefinição de rede | Abre a página do próprio Windows por `ShellExecuteExW("open")` com URI fixa: `ms-settings:network-advancedsettings` no 11, `ms-settings:network-status` no 10. O reset de winsock/pilha IP não tem API pública; o app não roda nada. | não (a página pede) |

- **Adaptadores** (`netrepair::adapters`): `GetAdaptersAddresses(AF_INET)` com `IfOperStatusUp`, sem loopback, com `IP_ADAPTER_DHCP_ENABLED` e presentes no `GetInterfaceInfo` (estático não tem o que renovar). Ao contrário do DNS, entra também adaptador sem gateway (é justamente o caso de IP 169.254 que o renew conserta). O principal (`GetBestInterface`) vem primeiro.
- **Validação**: `renew(index)` exige o índice na lista ao vivo (`unknown_adapter`); a UI confirma avisando que a conexão cai por alguns segundos (inclusive downloads e partidas). Volta o IP novo.
- **Testes**: URI fixa por versão, sem admin = `needs_admin` e elevado com índice inexistente = `unknown_adapter` (nunca libera nada), nomes `\DEVICE\TCPIP_{GUID}` do `GetInterfaceInfo`. `#[ignore]` só leitura: `live_dhcp_adapters`. Na máquina do dono (2026-10-23): 1 adaptador DHCP, Ethernet 2.5GbE (#16, 192.168.0.34, principal).

## DNS Optimizer (`dns.rs`, PC Boost › DNS)

- **Catálogo no core** (10 provedores: Cloudflare, Quad9, Google, NextDNS, OpenDNS, Control D, AdGuard, Verisign, Comodo, Neustar). A UI só manda o **id** — nunca um IP arbitrário.
- **Medição:** consulta DNS UDP montada à mão (`build_query`, id novo por consulta, validação de resposta `is_reply`) para nomes populares em rodízio (já em cache em todo resolver grande → mede ida e volta até o resolver, não recursão), N amostras por provedor em paralelo; mediana + perda; ordenado do mais rápido.
- **Adaptador:** `GetAdaptersAddresses` (ativo, com gateway, sem loopback) + `GetInterfaceDnsSettings` (servidores estáticos × automáticos); mostra provedor atual quando bate com o catálogo.
- **Compatibilidade:** `Get/Set/FreeInterfaceDnsSettings` só existem no Windows 10 2004+; são carregadas por `GetProcAddress` (`dns_api()`), então o app abre em builds antigos e aplicar responde `unsupported_windows` (a medição funciona em qualquer versão).
- **Adaptador:** `GetBestInterface` (rota para 8.8.8.8, nada é enviado) marca `primary` = o que carrega o tráfego; ele vem primeiro e a UI deixa escolher outro quando há vários (VPN, Wi-Fi + cabo).
- **Allowlist no core:** `dns::apply(guid, provider_id)` aceita só id de `PROVIDERS` — UI, MCP e rotinas passam pela mesma validação.
- **Aplicar (admin):** `SetInterfaceDnsSettings` no GUID do adaptador (precisa existir na lista ao vivo), backup do estado anterior em `dns_backup.json` no store protegido (`%ProgramData%\G2 Boost\secure`, [protected-storage.md](../security/protected-storage.md); só na primeira troca) e flush do cache DNS. **Restaurar** devolve exatamente o anterior (estático ou automático/DHCP); a tela de DNS e a janela do MCP mostram antes quais servidores voltam (2026-11-21).
- Medição real na máquina do dono (2026-10-15): NextDNS 4,1 ms, Cloudflare 4,3, Quad9 4,5, Google 33,8.
- **IPv6 (2026-12-13):** o Windows prefere IPv6, então trocar só o IPv4 deixava o roteador (`fe80::1`) respondendo. `apply` grava os dois (uma chamada com `DNS_SETTING_NAMESERVER` e outra com `DNS_SETTING_IPV6` somado), `restore` devolve os dois, e a aba avisa quando o adaptador ainda usa outro DNS no IPv6.
- **Quando recomendar (`src/lib/dns.ts`, `dnsVerdict`):** o ranking inclui o DNS em uso (`current`). Só vale trocar com 8 ms ou mais de ganho; abaixo disso a tela diz que o DNS já é rápido. A mesma regra vale no Diagnóstico e na rota dos jogos (antes a rota sempre mandava trocar).
- DNS não aumenta FPS: só encurta resolução de nomes (a IA é instruída a dizer isso).

## Testes

Pacote DNS e validação de resposta, adaptadores ao vivo, `NeedsAdmin` sem elevação, adaptador desconhecido recusado, ranking ao vivo (ignorado), TCPing contra listener local, estatísticas de latência, Reparar conexão (acima).

**Verificação elevada pendente (Reparar conexão):** no app elevado, Rede › Ferramentas › Renovar IP no adaptador principal (a conexão cai alguns segundos; o cartão mostra o IP novo) e Limpar cache DNS; Abrir no Windows abre a página certa no 11.

## Fora de escopo (v1)

Rotas otimizadas/multipath/túnel e limitador de tráfego — exigem rede de servidores própria. Limitador por QoS local e IPv6 nas ferramentas = backlog.
