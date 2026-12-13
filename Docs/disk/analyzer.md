# Analisador de disco

**Última revisão:** 2026-12-13 (arquivo ou pasta em uso: sem a janela de erro do Windows quando elevado, com o nome do programa) · 2026-11-21 (Lixeira confere de novo cada caminho num handle logo antes de mandar e o segura durante a operação; pasta do Windows pela API) · 2026-11-20 (selos da Limpeza no mapa e nos maiores, Limpar só isso, chegada filtrada vinda da Limpeza, varredura longa na central de atividade) · 2026-10-22 (essenciais levam à limpeza de arquivos do sistema) · Código: `crates/core/src/disk.rs`, `safety.rs`; shell `src-tauri/src/lib.rs` (`DiskState`, `disk_*`); UI `src/pages/disk.tsx`, `src/components/disk/treemap.tsx` · Spec funcional de origem: [../references/spacesniffer.md](../references/spacesniffer.md) (clean-room).

## Varredura

`disk::scan` percorre a raiz em paralelo (rayon), **nunca segue reparse points** (junções/symlinks — evita contar duas vezes e laços como `All Users`), conta erros de permissão sem parar, aceita cancelamento (devolve a árvore parcial) e recusa raiz relativa ou UNC. Um `Node` por arquivo (~150 MB para 1,4 M arquivos; C: em ~64 s sem admin). A árvore fica no shell (`Arc<Node>`); a UI pede recortes (`disk_tree(ids, depth, max_children)`), identificados por **caminho de índices** (`ids`), estáveis durante uma varredura.

**Progresso real e mapa ao vivo (2026-10-18, pedido do dono):** cada filho direto da raiz tem um acumulador (`ScanProgress::top`, `LiveItem` com bytes atômicos e `done`), somado por todo arquivo da subárvore. O evento `disk:progress` (250 ms) traz os 60 maiores (`live_top`) e `expected` = espaço usado do volume quando a raiz é a unidade inteira (`GetDiskFreeSpaceExW` via `system::list_drives`; pasta = 0, barra indeterminada). A UI mostra **porcentagem** = bytes lidos ÷ usado, limitada a 99 % até acabar (cópias de sombra e pastas protegidas contam no "usado" mas não são lidas), **quanto falta ler** em GB (tempo restante foi descartado: os arquivos grandes vão primeiro e os milhões de pequenos do perfil ficam no fim, a estimativa errava muito; medido em 2026-10-18) e o **treemap montando** nível 1 enquanto lê (borda na cor de destaque = pasta ainda sendo lida). Teste: o live view termina igual à árvore final, tudo `done`.

## Treemap

Squarified (`d3-hierarchy`), canvas próprio, cor por classe de arquivo, duplo clique entra na pasta, breadcrumb. Na barra: **Mostrar na pasta** (pasta atual) e **Lixeira** (pasta atual, com confirmação).

**Sinergia com a Limpeza (2026-11-20, [smart-clean.md](../cleanup/smart-clean.md)):** `clean_owners(ids)` diz, para a pasta na tela e as subpastas diretas, que categoria do catálogo é dona dela (ou está dentro dela) e quais a última análise da Limpeza achou sem dono (comparação léxica contra as raízes reais, depois de `SafePath`). Subpasta com selo ganha um ponto verde no canto e a frase no hover; abaixo do caminho, uma faixa oferece **Limpar só isso** / **Limpar estes** (prévia, confirmação e token da Limpeza) e **Revisar em Apps** para pastas sem dono. Os tamanhos do mapa só mudam na próxima varredura (a faixa avisa).

## Arquivos e filtros

`disk::search(root, filtro, agora, n)` percorre a árvore uma vez: total de arquivos/bytes que casam + os `n` maiores (min-heap; caminho montado só para candidatos). Sintaxe (`parse_filter`, termos combinados com E; extensões com OU):

| Termo | Significado |
| --- | --- |
| `*.mp4` ou `.mp4` | extensão |
| `>1gb`, `<200mb` (b, kb, mb, gb, tb) | tamanho |
| `>6m`, `<7d` (d, w, m = meses, y) | sem modificação há mais de / modificado nos últimos (data desconhecida nunca casa) |
| qualquer palavra | nome contém |

Botões de exemplo na UI; resultado com caixa de seleção, **mostrar na pasta** por linha e **Enviar N para a Lixeira**. Arquivo dentro de uma pasta do catálogo ganha o selo "Limpeza: categoria" (`clean_owner_paths`).

**Chegada vinda da Limpeza:** `openDisk({tab, query, scan})` (`src/components/disk/intent.ts`) abre a página numa aba, com o filtro já escrito (ex.: `>500mb >6m` em Maiores) e, sem varredura na memória, começa a do disco pedido. Varredura que levou 15 s ou mais vira linha na central de atividade (`activity.clean.scan_done`, rota `disk`).

## Lixeira (`disk::recycle`)

1. Seleção vem como `ids` (nunca caminho cru da UI); entradas aninhadas em outra selecionada são descartadas; no máximo 500.
2. Para cada item: caminho reconstruído da árvore, `symlink_metadata` (existe, **não é reparse point**) e `recyclable()`: `SafePath::classify` precisa dar **perfil do usuário** ou **outro local** (bloqueia `C:\Windows`, System32/WinSxS, ProgramData, perfis de outros usuários, UNC, `..`) e o caminho não pode ser raiz de disco, `C:\Users`, `Program Files`/`(x86)`, a raiz do perfil nem `AppData`/`Local`/`Roaming`/`LocalLow` em si (o conteúdo abaixo pode).
3. Logo antes da operação, `shell_recycle` **prende** cada caminho de novo (`safety::pin`: aberto como ele mesmo, não é reparse point, o caminho final ainda é o caminho checado) e segura o handle durante a chamada; o que virou link ou passou a ser alcançado por um desde a checagem fica de fora e conta como falha. Vale para o mapa, para `recycle_validated` (MCP, duplicados) e para as sobras de desinstalação (`apps::remove_in`), que passam todos por aqui. A pasta do Windows usada pela guarda vem de `GetWindowsDirectoryW`, não de `%SystemRoot%` (o ambiente é do usuário).
4. `SHFileOperationW(FO_DELETE, FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING)`: vai para a Lixeira; **se algo não couber nela (ou o drive não tiver Lixeira), o próprio Windows pergunta antes de apagar de vez**. Arquivo em uso/cancelado = fica e é contado como falha.
   - **Elevado, com `FOF_NOERRORUI`:** para uma pasta em que algum programa tem algo aberto, o Windows mostra "você precisa de permissão de Administradores" (que já temos) e segura o lote inteiro até alguém responder. Sem a janela ele desiste do lote no primeiro erro, então `shell_delete` manda o que restou um por um. A pergunta de apagar de vez continua aparecendo (`quiet_still_asks_live`). **Sem admin a janela fica:** é por ela que o Windows oferece o UAC.
   - **Quem está usando** (`in_use`): `NtQueryInformationFile(FileProcessIdsUsingFileInformation)` na pasta e no que há dentro (pastas, depois programas e DLLs, depois o resto), até 4 s; responde também por pastas (pasta de trabalho, pasta vigiada), que o Restart Manager não conhece. Sai em `RecycleOutcome::in_use` com o nome que o programa se dá; no MCP o caminho vai sem o perfil.
5. O que sumiu é removido da árvore (tamanhos dos ancestrais atualizados) e registrado no histórico de limpeza (`trigger: disk_recycle`). A UI confirma antes (lista + total) e recarrega o recorte.

No shell, a árvore é retirada do estado durante a operação (os outros comandos não esperam um diálogo do Windows) e recusada durante uma varredura.

## Mostrar na pasta (`disk::reveal`)

`SHParseDisplayName` + `SHOpenFolderAndSelectItems` (COM no thread) — o Explorer abre com o item selecionado, sem spawn de `explorer.exe`.

## Essenciais grandes (`disk::essentials`)

Itens conhecidos relativos à raiz varrida — `pagefile.sys`, `hiberfil.sys`, `swapfile.sys`, `Windows\WinSxS`, `Windows.old`, `$Recycle.Bin`, `System Volume Information`, `Windows\SoftwareDistribution\Download`, `Windows\Installer`, `ProgramData\Package Cache` — com tamanho (0 = sem permissão para medir) e explicação i18n do que é e do **jeito seguro** de reduzir (desligar hibernação nas Opções de energia, limpeza de componentes, Windows Update cache, desinstalar o programa dono…). Nada aqui apaga; são ponteiros. Downloads do Windows Update e Lixeira têm **Limpar só isso** (categorias `wu_cache` e `recycle`). `WinSxS` e `Windows.old` têm o botão **Limpar com segurança**, que abre Limpeza → aba Arquivos do sistema (handlers do próprio Windows, [../cleanup/system-files.md](../cleanup/system-files.md)).

## Testes

**Sem `ConfirmToken` (decisão 2026-10-18):** no cleanup o token existe porque o MCP pode pedir prévia mas nunca mintar o token. Aqui não há caminho MCP, e o mesmo webview que confirmaria também emitiria o token — seria cerimônia. A guarda real: o recycle recebe **ids do scan em memória** (não caminhos), cada um é resolvido com `canonicalize` (junções/symlinks no meio do caminho) e passa por `recyclable` (SafePath). Teste `recycle_refuses_paths_through_a_junction` troca uma pasta por junção para `%SystemRoot%` depois do scan e prova a recusa.

Sandbox em pasta temporária: tamanhos, ordenação, recorte com "outros", maiores arquivos, cancelamento, raiz inválida; sintaxe do filtro; busca + caminho por `ids` + remoção com totais; guarda de reciclagem (permitidos × bloqueados, incluindo UNC e `..`); recusa da raiz e de `ids` inexistentes; essenciais por caminho relativo. `recycle_live` (ignorado, rodar à mão) leva dois arquivos descartáveis para a Lixeira de verdade — verificado em 2026-10-16.

## Pendente

MFT direto quando elevado (varredura muito mais rápida), snapshots/comparação, tamanho em disco × lógico (compressão/clusters), filtro por pasta (`\temp`).
