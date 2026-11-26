// Testes do segundo trabalho: gramática LL(1), árvore de derivação, modo pânico,
// geração de C, linha de comando e servidor da interface gráfica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compilar } from '../src/compilador.js';
import { GRAMATICA } from '../src/gramatica.js';
import { lerGramatica, analisarLL1, relatorioLL1 } from '../src/ll1.js';
import { Primeiro, Seguinte, Sincronizacao, ANALISE_LL1, GRAMATICA_LL1 } from '../src/recuperacao.js';
import { versaoGcc, compilarEExecutar } from '../src/gcc.js';
import { iniciarServidor } from '../src/servidor.js';

const ritual = fonte => `ritual principal { ${fonte} }`;
const ler = caminho => readFileSync(caminho, 'utf8');

// ---------- gramática e LL(1) ----------
test('src/gramatica.js é idêntica a docs/gramatica.bnf', () => {
  assert.equal(GRAMATICA, ler('docs/gramatica.bnf'));
});
test('gramática final é LL(1) e não tem recursão à esquerda', () => {
  assert.equal(ANALISE_LL1.ll1, true);
  assert.deepEqual(ANALISE_LL1.conflitos, []);
  assert.deepEqual(ANALISE_LL1.recursaoEsquerda, []);
});
test('etapa 1 (original) tem ambiguidade e recursão à esquerda', () => {
  const r = analisarLL1(lerGramatica(ler('docs/ll1/etapa1_original.bnf')));
  assert.equal(r.ll1, false);
  assert.ok(r.recursaoEsquerda.some(x => x.naoTerminal === '<expressao>' && x.direta));
  assert.ok(r.conflitos.some(c => c.naoTerminal === '<expressao>'));
});
test('etapa 2 resolve a precedência, mas mantém a recursão à esquerda', () => {
  const r = analisarLL1(lerGramatica(ler('docs/ll1/etapa2_precedencia.bnf')));
  assert.equal(r.ll1, false);
  assert.ok(r.recursaoEsquerda.some(x => x.naoTerminal === '<soma>'));
  assert.ok(!r.conflitos.some(c => c.naoTerminal === '<expressao>'));
});
test('etapa 3 elimina a recursão; restam só conflitos de prefixo comum', () => {
  const r = analisarLL1(lerGramatica(ler('docs/ll1/etapa3_sem_recursao.bnf')));
  assert.deepEqual(r.recursaoEsquerda, []);
  assert.deepEqual(r.conflitos.map(c => c.naoTerminal).sort(), ['<condicional>', '<variavel>']);
  assert.ok(r.conflitos.every(c => c.tipo === 'FIRST/FIRST'));
});
test('FIRST e FOLLOW conhecidos da gramática final', () => {
  assert.deepEqual([...Primeiro.tipo].sort(), ['agua', 'eter', 'luz', 'terra']);
  assert.deepEqual([...Seguinte.globais], ['ritual']);
  assert.deepEqual([...Seguinte['resto-soma']].sort(), [')', ',', ';', '<', '<=', '==', '>', '>=', '!=', '&&', '{', '||', 'vezes'].sort());
  assert.ok(ANALISE_LL1.primeiros.get('<inicializacao>').has('ε'));
});
test('conjuntos de sincronização = FIRST ∪ FOLLOW', () => {
  assert.deepEqual(new Set(Sincronizacao.comando), new Set([...Primeiro.comando, ...Seguinte.comando]));
  assert.ok(Sincronizacao.comando.contem('}'));
  assert.deepEqual([...Sincronizacao.globais].sort(), ['essencia', 'ingrediente', 'ritual']);
  assert.equal(String(Sincronizacao.cabecalho), '"{"');
});

// ---------- árvore de derivação ----------
function folhas(no, lista = []) {
  if (no.terminal) lista.push(no);
  else (no.filhos ?? []).forEach(f => folhas(f, lista));
  return lista;
}
/** Verifica se cada nó interno corresponde exatamente a uma produção da gramática. */
function conferirProducoes(no) {
  if (no.terminal || no.vazio) return;
  const filhos = no.filhos.filter(f => !f.vazio).map(f => f.rotulo);
  const existe = GRAMATICA_LL1.producoes.some(p => p.esquerda === no.rotulo && p.direita.join(' ') === filhos.join(' '));
  assert.ok(existe, `${no.rotulo} -> ${filhos.join(' ')} não é produção da gramática`);
  no.filhos.forEach(conferirProducoes);
}
test('árvore de derivação segue exatamente as produções da gramática', () => {
  const fonte = ler('exemplos/valido.alq');
  const r = compilar(fonte);
  assert.equal(r.arvore.rotulo, '<programa>');
  const raiz = { rotulo: '<raiz>', filhos: [r.arvore] };
  // <programa> é seguido do EOF, que o parser também anexa ao nó raiz.
  const semEof = { ...r.arvore, filhos: r.arvore.filhos.filter(f => f.rotulo !== 'EOF') };
  conferirProducoes(semEof);
  assert.deepEqual(folhas(raiz).map(f => f.lexema), r.tokens.map(t => t.lexema));
});
test('árvore com erro contém nó ERRO com os tokens descartados', () => {
  const r = compilar(ritual('ingrediente texto a; mostrar(1);'));
  const erros = [];
  (function buscar(no) { if (no.erro) erros.push(no); (no.filhos ?? []).forEach(buscar); })(r.arvore);
  assert.equal(erros.length, 1);
  assert.deepEqual(erros[0].filhos.map(f => f.lexema), ['texto', 'a', ';']);
  assert.deepEqual(r.descartados.map(t => t.lexema), ['texto', 'a', ';']);
});

// ---------- modo pânico ----------
test('exemplo de pânico: quatro erros, sem cascata', () => {
  const r = compilar(ler('exemplos/invalido_panico.alq'));
  assert.deepEqual(r.erros.map(e => [e.token.linha, e.token.coluna]), [[3, 13], [7, 5], [7, 11], [11, 31]]);
  assert.ok(r.erros.every(e => e.etapa === 'sintático'));
});
test('rastro segue o formato do consumeUntil do código de referência', () => {
  const r = compilar(ritual('ciclo a < 3 { }'));
  assert.deepEqual(r.rastro.slice(0, 2), ['*** <comando> ***', `     Conjunto de sincronização: ${Sincronizacao.comando}`]);
  assert.ok(r.rastro.includes('     Ignorando o token: "a" (identificador)'));
  assert.ok(r.rastro.includes('     Encontrado token de sincronização: "{" (delimitador)'));
});
test('fim de arquivo durante a sincronização encerra a análise (ParseEOFException)', () => {
  const r = compilar('ritual principal { ciclo enquanto verdadeiro { mostrar(1);');
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0].message, /encontrado fim do arquivo; esperado "}"/);
  assert.match(r.rastro.at(-1), /Encontrei fim do arquivo onde não deveria/);
});
test('lixo no topo do programa é descartado até "ritual"', () => {
  const r = compilar('mostrar(1); ritual principal { }');
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0].message, /esperado "ingrediente", "essencia" ou "ritual"/);
});
test('cabeçalho incompleto sincroniza em "{" e analisa o bloco', () => {
  const r = compilar('ritual { mostrar(1) }');
  assert.deepEqual(r.erros.map(e => e.esperado), ['"principal"', '";"']);
});
test('erro de símbolo ausente informa o último token aceito', () => {
  const [erro] = compilar('ritual principal {\n  ingrediente terra a = 1\n  mostrar(a);\n}').erros;
  assert.equal(erro.token.lexema, 'mostrar');
  assert.equal(erro.anterior.lexema, '1');
  assert.equal(erro.anterior.linha, 2);
});
test('entradas aleatórias não travam o parser e toda rejeição tem mensagem', () => {
  const pedacos = ['ritual', 'principal', '{', '}', 'ingrediente', 'terra', 'a', '=', ';', ',', '(', ')', '1',
    '+', '<', 'oraculo', 'senao', 'ciclo', 'enquanto', 'destilar', 'vezes', 'mostrar', 'essencia'];
  let semente = 7;
  const aleatorio = n => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente % n; };
  for (let i = 0; i < 2000; i++) {
    let fonte = aleatorio(2) ? 'ritual principal { ' : '';
    for (let j = aleatorio(30); j >= 0; j--) fonte += `${pedacos[aleatorio(pedacos.length)]} `;
    const r = compilar(fonte);
    if (r.etapa === 'sintático') assert.ok(r.erros.length > 0, fonte);
  }
});

// ---------- geração de C ----------
test('código C é gerado para programas aceitos', () => {
  const { codigoC } = compilar(ler('exemplos/valido.alq'));
  assert.match(codigoC, /int main\(void\)/);
  assert.match(codigoC, /alq_mostrar_eter\(alq_\d+_mensagem\)/);
  assert.match(codigoC, /for \(long long alq_i0 = 0;/);
  assert.equal(compilar(ler('exemplos/invalido_semantico.alq')).codigoC, null);
});
test('texto em C usa escapes octais para acentos e caracteres especiais', () => {
  const { codigoC } = compilar(ritual('mostrar("ação\\n\\"?");'));
  assert.ok(codigoC.includes('"a\\303\\247\\303\\243o\\012\\"\\?"'));
});
const gcc = versaoGcc();
test('executável gerado pelo gcc produz a mesma saída do JavaScript', { skip: !gcc && 'gcc não encontrado' }, () => {
  const r = compilarEExecutar(compilar(ler('exemplos/valido.alq')).codigoC);
  assert.equal(r.compilacao.ok, true, r.compilacao.mensagens);
  assert.equal(r.execucao.saida.replace(/\r\n/g, '\n'), 'Transmutação realizada!\n10 3 0.95\n');
});

// ---------- linha de comando ----------
const cli = (args, input = '') => spawnSync(process.execPath, ['src/cli.js', ...args], { encoding: 'utf8', input });
test('CLI --ll1 indica se a gramática é LL(1)', () => {
  const final = cli(['--ll1']);
  assert.equal(final.status, 0);
  assert.match(final.stdout, /a gramática é LL\(1\)/);
  const original = cli(['docs/ll1/etapa1_original.bnf', '--ll1']);
  assert.equal(original.status, 1);
  assert.match(original.stdout, /Recursão à esquerda/);
});
test('CLI --arvore, --panico e --gerar-c', () => {
  const arvore = cli(['--arvore'], ritual('mostrar(1);'));
  assert.equal(arvore.status, 0);
  assert.match(arvore.stdout, /^<programa>\n├─ <globais>/);
  const panico = cli(['--panico'], ritual('mostrar(1)'));
  assert.equal(panico.status, 1);
  assert.match(panico.stdout, /\*\*\* <comando> \*\*\*/);
  const c = cli(['--gerar-c', '-'], ritual('mostrar(42);'));
  assert.equal(c.status, 0);
  assert.match(c.stdout, /alq_mostrar_terra\(42LL\)/);
});
test('CLI --executavel informa quando o gcc não está disponível', { skip: Boolean(gcc) && 'gcc disponível' }, () => {
  const pasta = mkdtempSync(join(tmpdir(), 'alquimia-'));
  try {
    const r = cli(['exemplos/valido.alq', '--executavel', join(pasta, 'prog')]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /gcc não encontrado/);
  } finally { rmSync(pasta, { recursive: true, force: true }); }
});

// ---------- servidor da interface ----------
test('servidor entrega a interface, os módulos e as APIs, e bloqueia outros caminhos', async () => {
  const servidor = await iniciarServidor(0);
  const base = `http://127.0.0.1:${servidor.address().port}`;
  try {
    const raiz = await fetch(`${base}/`, { redirect: 'manual' });
    assert.equal(raiz.status, 302);
    assert.equal(raiz.headers.get('location'), '/gui/');
    const pagina = await fetch(`${base}/gui/`);
    assert.match(await pagina.text(), /<title>Paracelso/);
    assert.match((await fetch(`${base}/src/parser.js`)).headers.get('content-type'), /javascript/);
    assert.ok((await (await fetch(`${base}/api/exemplos`)).json()).includes('exemplos/valido.alq'));
    assert.ok((await (await fetch(`${base}/api/gramaticas`)).json()).includes('docs/gramatica.bnf'));
    assert.equal(typeof (await (await fetch(`${base}/api/gcc`)).json()).disponivel, 'boolean');
    assert.equal((await fetch(`${base}/package.json`)).status, 404);
    assert.equal((await fetch(`${base}/src/..%2F..%2Fpackage.json`)).status, 404);
  } finally {
    servidor.close();
  }
});
