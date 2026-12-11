# SAP MCP Cockpit — instrucoes do repositorio

App Electron que gera as configs de MCP dos workspaces de cliente (`.vsp.json`,
`~/.claude.json`, `~/.codex/config.toml`, `CLAUDE.md`/`AGENTS.md`). Sem build
step: `npm start` roda, `npm run dist` empacota com o electron-builder.

## Todo release novo entra nos patch notes

O app tem a aba **Novidades**, alimentada por `renderer/patchnotes.js`.
**Nenhum release sai sem uma secao nova la.** O usuario ve a versao mudar
sozinha na barra de status (auto-update) e, sem a entrada, nao tem como saber o
que mudou — que e exatamente o problema que a aba existe pra resolver.

Ao subir a versao:

1. `package.json` → `version`.
2. `renderer/patchnotes.js` → entrada nova **no topo** do array, com essa mesma
   versao, a data em ISO (`aaaa-mm-dd`) e um item por mudanca:
   `{ t: 'feat' | 'fix', pt: '...', en: '...' }`.
3. Escreva o que mudou **pro usuario**, nos dois idiomas — nao a mensagem do
   commit. "Workbook vira `.md` na primeira leitura", nao "refactor do protocolo".
4. Commit do bump no padrao do repo: `chore: versao <x.y.z>`.

A entrada do topo tem que bater com o `version` do `package.json`: e ela que
recebe a marca **instalada** na aba, comparada com `app.getVersion()`.

Por que os patch notes moram em JS e nao num `.md`: so `renderer/**` entra no
pacote (`build.files` do `package.json`), e a aba e bilingue — um markdown na
raiz do repo nunca chegaria ao app instalado.

## Login automatico do Public, vsp embutido e zip portatil (2.5.3)

Pedido do dono em 11.12.2026: distribuir o Cockpit pra quem pede "so o vsp", com o
login automatico do Public trazido do SAP MCP Hub e um zip que abre e usa.

- **Login automatico** (`lib/autologin.js`, so o `entrar` do Hub, sem as VPNs):
  janela escondida que preenche o IAS/Entra ID e grava o jar do vsp. Senha so em
  https de IdP conhecido, UMA vez por login (o IAS bloqueia o usuario); recusada,
  a janela aparece e o app para. Teste: `npm test` (partes puras) e Electron
  contra SAP + IAS falsos locais passando `confiavel` -- nunca IAS de cliente.
- **Senha em `cockpit-logins.json`** (`lib/logins.js`), selada pelo DPAPI, nunca
  no `clients.json` (texto puro, e o Hub le e regrava aquele arquivo). O Hub tem o
  login dele no `hub.json`; a chave do `safeStorage` e de cada app (o `Local
  State` do userData), entao um nao abre a senha do outro. Sem DPAPI a senha nao
  e guardada. A tela recebe so `{ user, hasPassword }`.
- **vsp embutido**: `scripts/fetch-vsp.js` baixa a versao FIXA (sha256 conferido)
  pra `vendor/vsp`; o pacote leva em `resources/vsp` com a licenca MIT; o boot
  copia pro `<userData>/vsp/vsp.exe` e as settings usam esse quando o `vsp_path`
  nao existe. Copia, e nao o do pacote: o vsp rodando trava o arquivo e o
  instalador seguinte nao trocaria, e o zip pode ser movido ou apagado.
- **Zip portatil** (`npm run dist:zip`): sem `Uninstall SAP MCP Cockpit.exe` ao
  lado do exe = `PORTATIL`, e ai o auto-update fica desligado (baixaria o
  instalador e criaria uma segunda copia). O `latest.yml` que o build do zip
  deixa na pasta de saida NAO vai pra release: o da release e o do `npm run dist`.
- **Guia com prints** (`guia/`, pedido do dono no mesmo dia: "um guia com print de como
  usar ... so public", com a pasta nas Configuracoes e em cada cliente). Fonte em
  `guia/guia-public.html` + `guia/img/*.png`; o `npm run guia` (roda no `dist` e no
  `dist:zip`) poe as imagens dentro do HTML em `vendor/guia/GUIA-Conexao-Public.html`, que
  vai ao lado do exe. Os prints sao da tela de verdade: `npm run guia:prints` sobe o Cockpit
  com appData/userData temporarios e uma conexao de exemplo SO na memoria da tela (nada vai
  pro `~/.claude.json` nem pra pasta de exemplo). Mudou a tela? Rode de novo e confira os
  PNG: o destaque laranja acha botao pelo TEXTO em portugues.
- **Nao rode o Cockpit numa maquina com o Hub**: o `%APPDATA%/sap-mcp-cockpit` e o
  mesmo, e o boot regera o `CLAUDE.md` das pastas de cliente com o texto do
  Cockpit. Teste com `app.setPath('appData'|'userData')` numa pasta de teste antes
  de dar `require` no `main.js` (o appData tambem: a migracao do
  `steampunk-manager` copiaria os clientes reais).

## Onde as coisas ficam

| Arquivo | O que e |
|---|---|
| `main.js` | processo principal: settings, geracao dos workspaces, IPC, auto-update |
| `lib/engines/` | um modulo por engine (vsp, ARC-1): config gerada + instrucoes do agente |
| `lib/autologin.js` + `lib/logins.js` | login automatico do Public: a janela escondida e o cofre das senhas |
| `scripts/fetch-vsp.js` | baixa o vsp que vai embutido (versao e sha256 fixos) |
| `guia/` + `scripts/guia.js` + `scripts/guia-prints.js` | guia com prints da conexao Public que vai no zip/instalador, a montagem dele e os prints |
| `renderer/app.js` | toda a logica da UI |
| `renderer/i18n.js` | dicionario en/pt |
| `renderer/patchnotes.js` | historico de releases da aba Novidades |
| `TUTORIAL.md` | manual do usuario final |

Os `<script>` do renderer sao classicos e dividem o **mesmo escopo global**:
arquivo novo ali vai dentro de uma IIFE, expondo so `window.<algo>` — nome
top-level solto colide com o dos outros e derruba o app inteiro.

O texto que o Cockpit escreve no `CLAUDE.md` dos workspaces de cliente
(`protocoloChamados()` em `main.js`) e lido pelo agente em **toda sessao nova**:
cada linha custa token la, entao so entra o que muda o comportamento dele.
