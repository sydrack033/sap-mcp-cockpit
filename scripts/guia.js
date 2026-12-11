'use strict';

// ---------------------------------------------------------------------------
// Monta o guia de UM arquivo so pro zip e pro instalador:
//
//   guia/guia-public.html + guia/img/*.png  ->  vendor/guia/GUIA-Conexao-Public.html
//
// As imagens entram no HTML (data URI): a pessoa abre um arquivo e ve tudo,
// sem pasta de imagens ao lado pra se perder. {{VERSAO}} vira a do package.json.
// Os prints vem do scripts/guia-prints.js (rode quando a tela mudar).
// ---------------------------------------------------------------------------

const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const FONTE = path.join(RAIZ, 'guia', 'guia-public.html');
const DESTINO = path.join(RAIZ, 'vendor', 'guia', 'GUIA-Conexao-Public.html');
const versao = require(path.join(RAIZ, 'package.json')).version;

const faltando = [];
const html = fs.readFileSync(FONTE, 'utf8')
  .replace(/\{\{VERSAO\}\}/g, versao)
  .replace(/src="img\/([\w.-]+\.png)"/g, (trecho, nome) => {
    const arq = path.join(RAIZ, 'guia', 'img', nome);
    if (!fs.existsSync(arq)) { faltando.push(nome); return trecho; }
    return `src="data:image/png;base64,${fs.readFileSync(arq).toString('base64')}"`;
  });

if (faltando.length) {
  console.error('faltam prints em guia/img: ' + faltando.join(', '));
  console.error('rode: npx electron scripts/guia-prints.js');
  process.exit(1);
}

fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
fs.writeFileSync(DESTINO, html);
console.log(`guia pronto: ${path.relative(RAIZ, DESTINO)} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, v${versao})`);
