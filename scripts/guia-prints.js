'use strict';

// ---------------------------------------------------------------------------
// Tira os prints do guia "Conexao Public" (guia/img/*.png) com a tela de verdade.
//
//   npx electron scripts/guia-prints.js
//
// SEGURO NA MAQUINA DE QUEM DESENVOLVE: appData e userData vao pra uma pasta
// temporaria ANTES do require do main.js. Com o appData real, a migracao do
// steampunk-manager copiaria os clientes de verdade e o boot regeraria o
// CLAUDE.md das pastas deles. A conexao de exemplo, o login e o MCP habilitado
// existem so na memoria da tela: nada e salvo, nada vai pro ~/.claude.json.
//
// Rode de novo quando a tela mudar. O guia (guia/GUIA-Public.html) e montado
// pelo scripts/guia.js, que poe estas imagens dentro do HTML.
// ---------------------------------------------------------------------------

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'guia', 'img');
const VERSAO = require(path.join(RAIZ, 'package.json')).version;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-guia-'));
const appData = path.join(tmp, 'AppData');
const dados = path.join(appData, 'sap-mcp-cockpit');
fs.mkdirSync(dados, { recursive: true });
fs.writeFileSync(path.join(dados, 'settings.json'), JSON.stringify({ lang: 'pt' }));
fs.writeFileSync(path.join(dados, 'clients.json'), JSON.stringify({ environments: [], groups: [] }));
app.setPath('appData', appData);
app.setPath('userData', dados);

require(path.join(RAIZ, 'main.js'));

const esperar = (ms) => new Promise(r => setTimeout(r, ms));

// Dados de exemplo: nada de cliente de verdade no guia.
const EX = {
  cliente: 'Cliente Exemplo', ambiente: 'DEV', url: 'https://my000000.s4hana.cloud.sap',
  mandante: '080', usuario: 'seu.nome@empresa.com', pasta: 'C:\\Users\\seu.usuario\\SAP\\Cliente Exemplo'
};

// Na pagina: destaque (contorno laranja) e achar elemento pelo texto.
const AJUDA = `
  if (!document.getElementById('guia-estilo')) {
    const s = document.createElement('style'); s.id = 'guia-estilo';
    s.textContent = '.guia-destaque { outline: 3px solid #f5a623 !important; outline-offset: 3px; border-radius: 6px; box-shadow: 0 0 0 7px rgba(245,166,35,.28) !important; }';
    document.head.appendChild(s);
  }
  window.__destacar = (els) => {
    document.querySelectorAll('.guia-destaque').forEach(e => e.classList.remove('guia-destaque'));
    (els || []).filter(Boolean).forEach(e => e.classList.add('guia-destaque'));
  };
  window.__botao = (texto, raiz) => [...(raiz || document).querySelectorAll('button')]
    .find(b => b.offsetParent && b.textContent.trim().startsWith(texto));
  window.__campo = (id) => document.getElementById(id).closest('.field') || document.getElementById(id);
  true;
`;

app.whenReady().then(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  await esperar(2500);
  const win = BrowserWindow.getAllWindows()[0];
  win.setContentSize(1280, 800);
  win.center();
  await esperar(800);
  const js = (c) => win.webContents.executeJavaScript(c, true);
  const print = async (nome) => {
    await esperar(500);
    win.show(); win.moveTop();
    for (let i = 0; i < 8; i++) {
      try {
        win.webContents.invalidate();
        await esperar(250);
        fs.writeFileSync(path.join(SAIDA, nome + '.png'), (await win.webContents.capturePage()).toPNG());
        console.log('print', nome);
        return;
      } catch (e) { await esperar(500); }
    }
    throw new Error('nao consegui capturar ' + nome);
  };

  try {
    await js(AJUDA);
    // a versao do rodape: rodando por este script o Electron informa a dele
    await js(`$('app-version').textContent = 'v${VERSAO}'; true`);

    // 1. Configuracoes: vsp ja vem embutido, engine padrao vsp. O caminho real
    // aqui e o da pasta temporaria: na tela vai o de um usuario comum.
    await js(`document.querySelector('.nav-item[data-view=settings]').click();
      $('set-vsp').value = 'C:/Users/seu.usuario/AppData/Roaming/sap-mcp-cockpit/vsp/vsp.exe';
      __destacar([document.querySelector('.nav-item[data-view=settings]'), __campo('set-engine'), __campo('set-vsp')]); true`);
    await print('01-configuracoes');

    // 2. + Cliente: o nome (a pasta o Windows pergunta em seguida)
    await js(`document.querySelector('.nav-item[data-view=conns]').click();
      appPrompt(t('group.newTitle'), t('group.newLabel'));
      $('confirm-input').value = ${JSON.stringify(EX.cliente)};
      __destacar([__botao('+ Cliente'), $('confirm-input'), $('confirm-ok')]); true`);
    await print('02-novo-cliente');

    // 3. cliente criado com a pasta (so na memoria: setFolderOf gravaria e
    // geraria arquivos na pasta de exemplo)
    await js(`$('confirm-cancel').click();
      clients.groups = [${JSON.stringify(EX.cliente)}];
      clients.folders = { [${JSON.stringify(EX.cliente)}]: ${JSON.stringify(EX.pasta)} };
      render(); setStatus(t('group.createdWithFolder', ${JSON.stringify(EX.cliente)}, ${JSON.stringify(EX.pasta)}), 'ok');
      __destacar([document.querySelector('.group-folder'), $('status')]); true`);
    await print('03-pasta-cliente');

    // 4. + na linha do cliente (ou + Conexao)
    await js(`__destacar([document.querySelector('.group-add:not(.group-folder)'), __botao('+ Conexão')]); true`);
    await print('04-nova-conexao');

    // 5. formulario: cliente, ambiente, pasta e tipo Public
    await js(`__destacar([]); openModal(-1, { prefill: { client_name: ${JSON.stringify(EX.cliente)} } }); setAuthType('cloud');
      const por = (id, v) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      if (!$('f-client').value) por('f-client', ${JSON.stringify(EX.cliente)}); por('f-env', ${JSON.stringify(EX.ambiente)});
      window.__pastaVeio = $('f-folder').value; if (!$('f-folder').value) por('f-folder', ${JSON.stringify(EX.pasta)});
      por('f-url', ${JSON.stringify(EX.url)}); por('f-sapclient', ${JSON.stringify(EX.mandante)});
      por('f-cl-user', ${JSON.stringify(EX.usuario)}); $('f-cl-pass').value = 'senha-de-exemplo';
      document.querySelector('.modal-body').scrollTop = 0; true`);
    await js(`__destacar([__campo('f-client'), __campo('f-env'), __campo('f-folder'),
      document.querySelector('input[name=auth][value=cloud]').closest('label')]); true`);
    await print('05-form-cliente');

    // 6. URL, mandante e o login automatico
    await js(`$('f-url').scrollIntoView({ block: 'start' }); document.querySelector('.modal-body').scrollTop -= 12;
      __destacar([__campo('f-url'), __campo('f-sapclient'), __campo('f-cl-user'), __campo('f-cl-pass'),
        __botao('Salvar conexão')]); true`);
    await print('06-form-login');

    // 7. conexao salva (so na memoria da tela)
    await js(`$('f-cl-pass').value = ''; closeModal();
      const env = { client_name: ${JSON.stringify(EX.cliente)}, env_name: ${JSON.stringify(EX.ambiente)}, auth_type: 'cloud',
        url: ${JSON.stringify(EX.url)}, sap_client: ${JSON.stringify(EX.mandante)}, mode: 'focused' };
      clients.environments.push(env);
      window.__id = profileId(env);
      autoLogins.set(__id, { user: ${JSON.stringify(EX.usuario)}, hasPassword: true });
      selectedId = __id; render(); setStatus(t('msg.envSaved', __id), 'ok');
      __destacar([__botao('Login SSO')]); true`);
    await print('07-conexao-salva');

    // 8. depois do Login SSO: sessao ativa, sem abrir navegador
    await js(`cookieState.set(__id, { state: 'valid', expiresAt: Math.floor(Date.now() / 1000) + 24 * 3600 });
      render(); setStatus('✓ ' + t('be.autoLoginOk', 'cookies-' + __id + '.txt'), 'ok');
      const linha = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && e.textContent.trim() === t('detail.cookie'));
      __destacar([__botao('✓ Login OK'), linha, linha && linha.nextElementSibling, document.getElementById('status')]); true`);
    await print('08-login-ok');

    // 9. Habilitar MCP
    await js(`globalProfiles.add(__id); render();
      setStatus('✓ ' + t('be.globalAdded', __id, '~/.claude.json'), 'ok');
      __destacar([__botao('✓ MCP habilitado')]); true`);
    await print('09-mcp');

    // 10. Testar
    await js(`setStatus('✓ ' + t('be.testOk', __id), 'ok');
      __destacar([__botao('Testar'), document.getElementById('status')]); true`);
    await print('10-testar');

    // 11. Abrir em > Claude Code
    await js(`__botao('Abrir em').click();
      const item = [...document.querySelectorAll('.menu-item')].find(b => b.offsetParent && b.textContent.trim() === 'Claude Code');
      __destacar([item]); true`);
    await print('11-abrir-em');
    console.log('pasta veio do cliente no formulario:', JSON.stringify(await js('window.__pastaVeio')));
  } catch (e) {
    console.error(e.stack || String(e));
    process.exitCode = 1;
  }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* o Chromium ainda segura arquivos: fica no temp */ }
  app.exit(process.exitCode || 0);
});
