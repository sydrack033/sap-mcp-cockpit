'use strict';

// Partes puras do lib/autologin.js e do lib/logins.js (o login de verdade roda
// numa janela do Electron).  node --test test/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const al = require('../lib/autologin');
const logins = require('../lib/logins');

const mem = (x) => Object.assign({ enviouSenha: false, usuarios: new Set(), host: 'acme.accounts.cloud.sap', kmsiFeito: false, paradoMs: 0 }, x || {});
const pag = (x) => Object.assign({ ehSap: false, confiavel: true, user: false, pass: false, passVal: false, kmsi: false }, x || {});

test('1. decidir: senha uma vez, recusada mostra, usuario repetido mostra, IdP estranho mostra, SAP espera', () => {
  assert.deepEqual(al.decidir(pag({ user: true }), mem()), { tipo: 'usuario' });
  assert.deepEqual(al.decidir(pag({ user: true }), mem({ usuarios: new Set(['acme.accounts.cloud.sap']) })), { tipo: 'mostrar', motivo: 'usuario' });
  assert.deepEqual(al.decidir(pag({ pass: true }), mem()), { tipo: 'senha' });
  assert.deepEqual(al.decidir(pag({ pass: true, passVal: false }), mem({ enviouSenha: true })), { tipo: 'mostrar', motivo: 'senha' });
  assert.deepEqual(al.decidir(pag({ confiavel: false }), mem({ paradoMs: 1000 })), { tipo: 'esperar' });
  assert.deepEqual(al.decidir(pag({ confiavel: false }), mem({ paradoMs: 5000 })), { tipo: 'mostrar', motivo: 'idp' });
  assert.deepEqual(al.decidir(pag({ ehSap: true }), mem()), { tipo: 'esperar' });
  assert.deepEqual(al.decidir(pag({ kmsi: true }), mem()), { tipo: 'kmsi' });
});

test('2. senha so em https de IdP conhecido', () => {
  assert.ok(al.paginaConfiavel(new URL('https://acme.accounts.cloud.sap/saml2/idp/sso')));
  assert.ok(al.paginaConfiavel(new URL('https://acme.accounts400.ondemand.com/x')));
  assert.ok(al.paginaConfiavel(new URL('https://login.microsoftonline.com/x')));
  assert.ok(!al.paginaConfiavel(new URL('http://acme.accounts.cloud.sap/x')));
  assert.ok(!al.paginaConfiavel(new URL('https://accounts.cloud.sap.evil.com/x')));
  assert.ok(!al.paginaConfiavel(new URL('https://my123.s4hana.cloud.sap/ui')));
});

test('3. jar: so cookies do host do SAP, sessao ganha 24h, cookie que vence ja fica de fora', () => {
  const agora = Date.UTC(2026, 11, 11, 12, 0, 0);
  const jar = al.jarNetscape([
    { domain: 'my123.s4hana.cloud.sap', name: 'SAP_SESSIONID_ABC_100', value: 's1', path: '/', secure: true },
    { domain: '.s4hana.cloud.sap', name: 'outro', value: 'x', path: '/' },
    { domain: 'acme.accounts.cloud.sap', name: 'JSESSIONID', value: 'idp', path: '/' },
    { domain: 'my123.s4hana.cloud.sap', name: 'lixo', value: 'v', expirationDate: agora / 1000 + 60 }
  ], 'my123.s4hana.cloud.sap', agora);
  const linhas = jar.split('\n').filter(l => l && !l.startsWith('#'));
  assert.equal(linhas.length, 2);
  const [dom, , , sec, prazo, nome, valor] = linhas[0].split('\t');
  assert.equal(dom, 'my123.s4hana.cloud.sap');
  assert.equal(sec, 'TRUE');
  assert.equal(Number(prazo), agora / 1000 + 24 * 3600);
  assert.equal(nome, 'SAP_SESSIONID_ABC_100');
  assert.equal(valor, 's1');
  assert.ok(!jar.includes('idp'));
});

// safeStorage falso: "cifra" invertendo e marcando, pra provar que o arquivo nao
// leva a senha em texto puro e que abrir devolve a original.
const cofre = (disponivel = true) => ({
  isEncryptionAvailable: () => disponivel,
  encryptString: (s) => Buffer.from('X' + s.split('').reverse().join('')),
  decryptString: (b) => { const s = b.toString(); if (s[0] !== 'X') throw new Error('nao abre'); return s.slice(1).split('').reverse().join(''); }
});

test('4. logins: salva selado, tela nunca recebe a senha, vazio mantem, renomear leva, esquecer apaga', () => {
  const ss = cofre();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-logins-'));
  const arq = path.join(dir, 'cockpit-logins.json');
  try {
    let d = logins.load(arq);
    assert.deepEqual(d.logins, {});
    assert.deepEqual(logins.saveLogin(ss, d, { id: 'acme-dev', user: 'eu@acme.com', newPassword: 'S3nha!' }), { ok: true, semDpapi: false });
    logins.save(arq, d);
    assert.ok(!fs.readFileSync(arq, 'utf8').includes('S3nha!'));

    d = logins.load(arq);
    assert.deepEqual(logins.forRenderer(d), { 'acme-dev': { user: 'eu@acme.com', hasPassword: true } });
    assert.deepEqual(logins.loginOf(ss, d, 'acme-dev'), { user: 'eu@acme.com', password: 'S3nha!' });

    // editar sem digitar senha mantem a guardada
    logins.saveLogin(ss, d, { id: 'acme-dev', user: 'eu@acme.com', newPassword: '' });
    assert.equal(logins.loginOf(ss, d, 'acme-dev').password, 'S3nha!');
    // trocar o usuario sem senha nova nao leva a senha do outro usuario
    logins.saveLogin(ss, d, { id: 'acme-dev', user: 'outro@acme.com', newPassword: '' });
    assert.equal(logins.loginOf(ss, d, 'acme-dev'), null);
    assert.deepEqual(logins.forRenderer(d)['acme-dev'], { user: 'outro@acme.com', hasPassword: false });

    // renomear a conexao leva o login
    logins.saveLogin(ss, d, { id: 'acme-dev', user: 'eu@acme.com', newPassword: 'Nova1' });
    logins.saveLogin(ss, d, { id: 'acme-qas', user: 'eu@acme.com', newPassword: '', renameFrom: 'acme-dev' });
    assert.equal(d.logins['acme-dev'], undefined);
    assert.equal(logins.loginOf(ss, d, 'acme-qas').password, 'Nova1');

    // usuario vazio = sem login automatico
    logins.saveLogin(ss, d, { id: 'acme-qas', user: '' });
    assert.deepEqual(d.logins, {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('5. logins: sem DPAPI a senha NAO e guardada (nunca texto puro), e senha que nao abre vira null', () => {
  const d = logins.load(path.join(os.tmpdir(), 'nao-existe-' + Date.now() + '.json'));
  assert.deepEqual(logins.saveLogin(cofre(false), d, { id: 'a-b', user: 'u', newPassword: 'p' }), { ok: true, semDpapi: true });
  assert.deepEqual(d.logins['a-b'], { user: 'u', password: null });
  d.logins['a-b'].password = { enc: 'dpapi', v: Buffer.from('lixo').toString('base64') };
  assert.equal(logins.loginOf(cofre(), d, 'a-b'), null);
  assert.equal(logins.saveLogin(cofre(), d, { id: '' }).ok, false);
});
