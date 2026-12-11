'use strict';

// ---------------------------------------------------------------------------
// Baixa o vsp (vibing-steampunk, licenca MIT) para vendor/vsp/vsp.exe.
//
// Roda no BUILD: o electron-builder empacota em resources/vsp, junto com a
// licenca (licenses/vsp-LICENSE.txt), e o app copia pro userData no boot
// (ensureVspEmbutido no main.js). Assim quem instala ou descompacta o zip ja
// sai usando, sem baixar o vsp nem configurar caminho.
//
// A versao e FIXA de proposito: o engine do Cockpit (lib/engines/vsp.js) foi
// escrito e testado com ela. Subir a versao = trocar VERSAO, SHA256 e BYTES
// (o GitHub mostra o digest do asset: gh api repos/oisee/vibing-steampunk/
// releases/tags/<tag>) e testar login SSO + conexao antes de soltar.
//
// Uso:  node scripts/fetch-vsp.js [--force]
// ---------------------------------------------------------------------------

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const VERSAO = 'v2.38.1';
const URL_VSP = `https://github.com/oisee/vibing-steampunk/releases/download/${VERSAO}/vsp-windows-amd64.exe`;
const SHA256 = '02e1929e7e265e10c8979b27143c2badda668d0e5daa8dcce87227778dd9ac58';
const BYTES = 16362496;

const DESTINO = path.join(__dirname, '..', 'vendor', 'vsp', 'vsp.exe');

function sha256(arquivo) {
  return crypto.createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex');
}

// https.get sem seguir redirect nao serve: o GitHub manda pro storage dele.
function baixar(url, destino, saltos = 0) {
  return new Promise((resolve, reject) => {
    if (saltos > 5) return reject(new Error('redirects demais: ' + url));
    https.get(url, { headers: { 'User-Agent': 'sap-mcp-cockpit-build' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(baixar(new URL(res.headers.location, url).toString(), destino, saltos + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} em ${url}`));
      }
      const out = fs.createWriteStream(destino);
      res.pipe(out);
      out.on('finish', () => out.close(resolve));
      out.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  const forcar = process.argv.includes('--force');
  if (!forcar && fs.existsSync(DESTINO) && fs.statSync(DESTINO).size === BYTES && sha256(DESTINO) === SHA256) {
    console.log(`vsp ${VERSAO} ja esta em vendor/vsp (sha256 confere).`);
    return;
  }
  fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
  const tmp = DESTINO + '.download';
  console.log(`Baixando vsp ${VERSAO}...`);
  await baixar(URL_VSP, tmp);
  const h = sha256(tmp);
  if (h !== SHA256) {
    fs.rmSync(tmp, { force: true });
    throw new Error(`sha256 do vsp nao confere (esperado ${SHA256}, veio ${h}).`);
  }
  fs.renameSync(tmp, DESTINO);
  console.log(`vsp ${VERSAO} em vendor/vsp (sha256 conferido).`);
}

main().catch((e) => { console.error('fetch-vsp falhou:', e.message); process.exit(1); });
