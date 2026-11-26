/**
 * Servidor local da interface gráfica do Paracelso (somente 127.0.0.1).
 * Uso: node src/servidor.js [--porta 5173] [--sem-navegador]
 * A análise roda no navegador com os mesmos módulos de src/; o servidor entrega
 * os arquivos e executa o gcc para a opção "Compilar com gcc e executar".
 */
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, normalize, sep, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { versaoGcc, compilarEExecutar, AJUDA_GCC } from './gcc.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PASTAS = ['gui', 'src', 'exemplos', 'docs'];
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.alq': 'text/plain; charset=utf-8',
  '.bnf': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

const enviar = (res, status, corpo, tipo = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof corpo === 'string' || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo));
};

async function lerCorpo(req, limite = 1_000_000) {
  let total = 0; const partes = [];
  for await (const parte of req) {
    total += parte.length;
    if (total > limite) throw new Error('Requisição muito grande.');
    partes.push(parte);
  }
  return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
}

async function listar(pasta, extensao) {
  const nomes = await readdir(join(RAIZ, pasta));
  return nomes.filter(n => n.endsWith(extensao)).sort().map(n => `${pasta}/${n}`);
}

let gccEmCache;
async function tratar(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const caminho = decodeURIComponent(url.pathname);

  if (req.method === 'GET' && caminho === '/api/exemplos') return enviar(res, 200, await listar('exemplos', '.alq'));
  if (req.method === 'GET' && caminho === '/api/gramaticas') {
    return enviar(res, 200, [...await listar('docs/ll1', '.bnf'), 'docs/gramatica.bnf']);
  }
  if (req.method === 'GET' && caminho === '/api/gcc') {
    gccEmCache ??= versaoGcc();
    return enviar(res, 200, { disponivel: Boolean(gccEmCache), versao: gccEmCache, ajuda: AJUDA_GCC });
  }
  if (req.method === 'POST' && caminho === '/api/executar-c') {
    const { codigo } = await lerCorpo(req);
    if (typeof codigo !== 'string') return enviar(res, 400, { erro: 'Código C ausente.' });
    return enviar(res, 200, compilarEExecutar(codigo));
  }
  if (req.method !== 'GET') return enviar(res, 405, { erro: 'Método não permitido.' });

  if (caminho === '/' || caminho === '/gui') {
    res.writeHead(302, { Location: '/gui/' });
    return res.end();
  }
  const relativo = caminho === '/gui/' ? 'gui/index.html' : normalize(caminho.slice(1));
  const permitido = PASTAS.some(p => relativo === p || relativo.startsWith(p + sep) || relativo.startsWith(p + '/'));
  if (!permitido || relativo.includes('..') || !TIPOS[extname(relativo)]) return enviar(res, 404, 'Não encontrado.', 'text/plain; charset=utf-8');
  try {
    enviar(res, 200, await readFile(join(RAIZ, relativo)), TIPOS[extname(relativo)]);
  } catch {
    enviar(res, 404, 'Não encontrado.', 'text/plain; charset=utf-8');
  }
}

export function iniciarServidor(porta = 5173, tentativas = 10) {
  return new Promise((resolver, rejeitar) => {
    const servidor = createServer((req, res) => tratar(req, res).catch(e => enviar(res, 500, { erro: e.message })));
    servidor.once('error', e => {
      if (e.code === 'EADDRINUSE' && tentativas > 1) resolver(iniciarServidor(porta + 1, tentativas - 1));
      else rejeitar(e);
    });
    servidor.listen(porta, '127.0.0.1', () => resolver(servidor));
  });
}

function abrirNavegador(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase()) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--porta');
  const porta = i >= 0 ? Number(args[i + 1]) : Number(process.env.PORTA ?? 5173);
  const servidor = await iniciarServidor(porta);
  const url = `http://127.0.0.1:${servidor.address().port}/`;
  console.log(`Paracelso — interface gráfica em ${url}`);
  console.log('Pressione Ctrl+C para encerrar.');
  if (!args.includes('--sem-navegador')) abrirNavegador(url);
}
