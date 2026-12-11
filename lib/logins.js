'use strict';

// ---------------------------------------------------------------------------
// Usuario + senha do login automatico das conexoes Public (lib/autologin.js).
//
// Arquivo PROPRIO (cockpit-logins.json no userData), nunca o clients.json: la a
// senha ficaria em texto puro, e o SAP MCP Hub le e regrava aquele arquivo. O
// Hub tem o login automatico dele (no hub.json, outro arquivo), e nenhum dos
// dois le o do outro: a senha e selada pelo DPAPI com a chave de CADA app (o
// Local State do userData de cada um), entao a de um nao abriria no outro.
//
// A senha nunca vai pro renderer: a tela recebe { user, hasPassword } e manda
// newPassword. O safeStorage do Electron chega por parametro (teste com node).
//
// { version: 1, logins: { <profileId>: { user, password: { enc, v } | null } } }
// ---------------------------------------------------------------------------

const fs = require('fs');
const path = require('path');

const VERSION = 1;

function load(file) {
  let d;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { d = null; }
  const logins = (d && d.logins && typeof d.logins === 'object') ? d.logins : {};
  return { version: VERSION, logins };
}

function save(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: VERSION, logins: data.logins || {} }, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

// { enc: 'dpapi', v: <base64> }. Sem DPAPI (nao deveria acontecer no Windows)
// a senha NAO e guardada: melhor sem login automatico que senha em texto puro.
function seal(safeStorage, text) {
  const s = String(text || '');
  if (!s || !safeStorage || !safeStorage.isEncryptionAvailable()) return null;
  return { enc: 'dpapi', v: safeStorage.encryptString(s).toString('base64') };
}

function open(safeStorage, sealed) {
  if (!sealed || sealed.enc !== 'dpapi' || !safeStorage) return '';
  try { return safeStorage.decryptString(Buffer.from(sealed.v, 'base64')); } catch (e) { return ''; }
}

function forRenderer(data) {
  const out = {};
  for (const [id, l] of Object.entries((data && data.logins) || {})) {
    if (l && l.user) out[id] = { user: l.user, hasPassword: !!l.password };
  }
  return out;
}

// Usuario e senha (aberta) de uma conexao, ou null se nao ha login completo
// (ou a senha nao abre neste Windows).
function loginOf(safeStorage, data, profileId) {
  const l = data && data.logins && data.logins[profileId];
  if (!l || !l.user || !l.password) return null;
  const password = open(safeStorage, l.password);
  return password ? { user: l.user, password } : null;
}

// Aplica o que o formulario da conexao mandou. Muda `data`.
//   { id, user, newPassword, forget, renameFrom }
// Senha vazia = manter a guardada. Usuario vazio (ou forget) = sem login
// automatico. renameFrom: a conexao mudou de nome (cliente/ambiente) e leva o
// login junto. Devolve { ok, semDpapi? }.
function saveLogin(safeStorage, data, p) {
  const logins = data.logins = (data.logins && typeof data.logins === 'object') ? data.logins : {};
  const id = String((p && p.id) || '');
  if (!id) return { ok: false };
  if (p.renameFrom && p.renameFrom !== id && logins[p.renameFrom]) {
    if (!logins[id]) logins[id] = logins[p.renameFrom];
    delete logins[p.renameFrom];
  }
  const user = String(p.user || '').trim();
  if (p.forget || !user) { delete logins[id]; return { ok: true }; }

  const atual = logins[id];
  let password = (atual && atual.user === user) ? atual.password || null : null;
  let semDpapi = false;
  if (p.newPassword) {
    password = seal(safeStorage, p.newPassword);
    semDpapi = !password;
  }
  logins[id] = { user, password };
  return { ok: true, semDpapi };
}

module.exports = { load, save, seal, open, forRenderer, loginOf, saveLogin };
