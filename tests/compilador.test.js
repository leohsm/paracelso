import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { compilar } from '../src/compilador.js';
import { analisarLexico } from '../src/lexer.js';

const ritual = fonte => `ritual principal { ${fonte} }`;
function valido(fonte) {
  const resultado = compilar(fonte);
  assert.deepEqual(resultado.erros.map(e => e.message), []);
  assert.ok(resultado.codigo);
  return resultado;
}
function executar(fonte) {
  const { codigo } = valido(fonte), linhas = [];
  vm.runInNewContext(codigo, { console: { log: (...args) => linhas.push(args.join(' ')) } }, { timeout: 1000 });
  return linhas;
}
function invalido(fonte, etapa, mensagem) {
  const resultado = compilar(fonte);
  assert.ok(resultado.erros.some(e => e.etapa === etapa && e.message.includes(mensagem)),
    resultado.erros.map(e => e.message).join('\n'));
  assert.equal(resultado.codigo, null);
  return resultado;
}

test('programa de referência compila e executa com os dois laços', () => {
  assert.deepEqual(executar(readFileSync('exemplos/valido.alq', 'utf8')), ['Transmutação realizada!', '10 3 0.95']);
});
test('declarações únicas, listas e valores padrão nos quatro tipos', () => {
  assert.deepEqual(executar(ritual(`
    ingrediente terra a; ingrediente terra b = 2;
    ingrediente terra c, d; ingrediente terra e = 3, f = e + b;
    ingrediente agua g; ingrediente eter h; ingrediente luz i;
    mostrar(a, b, c, d, e, f, g, h, i);
  `)), ['0 2 0 0 3 5 0  false']);
});
test('sintaxe de lista aceita inicializações mistas', () => {
  assert.deepEqual(executar(ritual('ingrediente terra a, b = 1, c; mostrar(a, b, c);')), ['0 1 0']);
});
test('precedência, associatividade e parênteses', () => {
  assert.deepEqual(executar(ritual('mostrar(2 + 3 * 4, (2 + 3) * 4, 10 - 3 - 2, 20 / 2 / 2, 10 % 3);')), ['14 20 5 5 1']);
});
test('operadores lógicos, relacionais e unários', () => {
  assert.deepEqual(executar(ritual('mostrar(!falso && 3 >= 2 || inativo, -2 + +3, 1 != 2, 2 <= 2, 1 == 1.0);')), ['true 1 true true true']);
});
test('concatenação de texto e escapes', () => {
  assert.deepEqual(executar(ritual('mostrar("Olá, " + "alquimista", "a\\tb", "\\\"\\\\");')), ['Olá, alquimista a\tb "\\']);
});
test('oráculo com e sem alternativa; blocos aninhados', () => {
  assert.deepEqual(executar(ritual('oraculo falso { mostrar(1); } senao { { mostrar(2); } } oraculo verdadeiro { mostrar(3); }')), ['2', '3']);
});
test('destilar avalia quantidade uma vez; zero e negativos não repetem', () => {
  assert.deepEqual(executar(ritual(`ingrediente terra n = 3, total;
    destilar n vezes { n = 0; total = total + 1; }
    destilar 0 vezes { total = 99; } destilar -1 vezes { total = 99; }
    mostrar(total);`)), ['3']);
});
test('laços podem ser aninhados sem colisão de contadores', () => {
  assert.deepEqual(executar(ritual('ingrediente terra n; destilar 2 vezes { destilar 3 vezes { n = n + 1; } } mostrar(n);')), ['6']);
});
test('escopo local pode sombrear global e inicializador vê o externo', () => {
  assert.deepEqual(executar('ingrediente terra x = 5; ritual principal { ingrediente terra x = x + 1; { ingrediente terra x = 9; mostrar(x); } mostrar(x); }'), ['9', '6']);
});
test('nomes de JavaScript e propriedades de objetos não colidem no código gerado', () => {
  assert.deepEqual(executar(ritual('ingrediente terra console = 1, let = 2, constructor = 3, __proto__ = 4, _i0 = 5; destilar 1 vezes { mostrar(console, let, constructor, __proto__, _i0); }')), ['1 2 3 4 5']);
});
test('constantes em lista e promoção de inteiro para real', () => {
  assert.deepEqual(executar(ritual('essencia agua A = 1, B = A + 0.5; ingrediente agua x = 2; mostrar(A, B, x);')), ['1 1.5 2']);
});
test('BOM, CRLF e comentários são aceitos preservando posições', () => {
  const r = analisarLexico('\uFEFF// teste\r\n# nota\r\n/* bloco\r\n*/ ritual principal {}');
  assert.equal(r.erros.length, 0);
  assert.deepEqual([r.tokens[0].linha, r.tokens[0].coluna], [4, 4]);
  valido('\uFEFFritual principal { /* nota */ mostrar("é"); }\r\n');
});
for (const [titulo, fonte, esperado] of [
  ['símbolo desconhecido', ritual('mostrar(@);'), 'Símbolo não pertence'],
  ['escape inválido', ritual('mostrar("\\q");'), 'Sequência de escape'],
  ['texto aberto', 'ritual principal { mostrar("abc', 'Texto não terminado'],
  ['texto com quebra literal', 'ritual principal { mostrar("abc\n"); }', 'Texto não terminado'],
  ['comentário aberto', 'ritual principal { /* abc', 'Comentário de bloco não terminado'],
  ['literal não finito', ritual(`mostrar(${'9'.repeat(400)});`), 'número finito'],
]) test(`erro léxico: ${titulo}`, () => invalido(fonte, 'léxico', esperado));

test('operadores compostos e fronteiras de palavras reservadas', () => {
  const { tokens, erros } = analisarLexico('ouro<=10 && verdadeiro || ouro!=0 ingredienteX');
  assert.equal(erros.length, 0);
  assert.deepEqual(tokens.map(t => t.tipo), ['IDENTIFICADOR', '<=', 'INTEIRO', '&&', 'verdadeiro', '||', 'IDENTIFICADOR', '!=', 'INTEIRO', 'IDENTIFICADOR', 'EOF']);
});
test('diagnóstico sintático inclui token encontrado, esperado, linha e coluna', () => {
  const r = invalido(readFileSync('exemplos/invalido_sintatico.alq', 'utf8'), 'sintático', 'esperado ";"');
  assert.equal(r.erros[0].message, 'Erro sintático na linha 3, coluna 5: encontrado "mostrar" (palavra reservada); esperado ";".');
});
test('mensagens descrevem a categoria do token em português', () => {
  const mensagem = fonte => compilar(fonte).erros[0].message;
  assert.match(mensagem(ritual('mostrar(1)')), /encontrado "}" \(delimitador\)/);
  assert.match(mensagem(ritual('ingrediente terra a = 1 +;')), /encontrado ";" \(delimitador\)/);
  assert.match(mensagem(ritual('ingrediente terra a = 1 2;')), /encontrado "2" \(número inteiro\)/);
  assert.match(mensagem(ritual('ingrediente terra a = 1 < < 2;')), /encontrado "<" \(operador\)/);
  assert.match(mensagem('ritual principal {'), /encontrado fim do arquivo; esperado "}"/);
  assert.doesNotMatch(mensagem('ritual principal {'), /EOF/);
});
test('identificador acentuado gera um único erro léxico explicativo', () => {
  const r = invalido(ritual('ingrediente terra ação = 1;'), 'léxico', 'encontrado "ação" (lexema inválido)');
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0].message, /Acentos e "ç"/);
});
for (const [titulo, fonte] of [
  ['tipo desconhecido', 'ingrediente texto a;'],
  ['ciclo sem enquanto', 'ciclo a < 3 { }'],
  ['comando iniciado por literal', '5 = a;'],
  ['vírgula ausente em lista', 'ingrediente terra a, b c;'],
]) test(`recuperação sintática não gera erros em cascata: ${titulo}`, () => {
  const r = invalido(ritual(fonte), 'sintático', 'esperado');
  assert.equal(r.erros.length, 1, r.erros.map(e => e.message).join('\n'));
});
test('recuperação retoma em atribuição após um erro', () => {
  const r = invalido(ritual('ingrediente texto a; b = 1 2;'), 'sintático', 'esperado');
  assert.equal(r.erros.length, 2, r.erros.map(e => e.message).join('\n'));
});
test('recuperação sintática encontra mais de um erro e prossegue no bloco', () => {
  const r = invalido(ritual('ingrediente terra = 2; mostrar(1) ingrediente eter nome = "x";'), 'sintático', 'identificador');
  assert.equal(r.erros.length, 2);
});
for (const [titulo, fonte, esperado] of [
  ['tipo obrigatório', ritual('ingrediente ouro = 1;'), 'tipo "terra"'],
  ['constante sem valor', ritual('essencia terra A;'), 'inicialização da essência'],
  ['fechamento de bloco', 'ritual principal {', 'esperado "}"'],
  ['fechamento de expressão', ritual('mostrar((1 + 2);'), 'esperado ")"'],
  ['programa sem ritual', '', 'esperado "ritual"'],
  ['lixo depois do programa', 'ritual principal {} mostrar(1);', 'fim do arquivo'],
  ['destilação sem vezes', ritual('destilar 3 { mostrar(1); }'), 'esperado "vezes"'],
]) test(`erro sintático: ${titulo}`, () => invalido(fonte, 'sintático', esperado));

for (const [titulo, fonte, esperado] of [
  ['declaração duplicada', 'ingrediente terra a, a;', 'Declaração duplicada'],
  ['nome inexistente', 'mostrar(ouro);', 'Ingrediente não declarado'],
  ['uso antes da declaração', 'mostrar(a); ingrediente terra a;', 'Ingrediente não declarado'],
  ['autorreferência sem externo', 'ingrediente terra a = a;', 'Ingrediente não declarado'],
  ['escopo fechado', '{ ingrediente terra a; } mostrar(a);', 'Ingrediente não declarado'],
  ['constante alterada', 'essencia terra A = 1; A = 2;', 'Essências não podem'],
  ['inicialização incompatível', 'ingrediente terra a = "texto";', 'Inicialização incompatível'],
  ['atribuição incompatível', 'ingrediente terra a; a = 2.0;', 'Atribuição incompatível'],
  ['divisão produz real', 'ingrediente terra a = 4 / 2;', 'Inicialização incompatível'],
  ['oráculo numérico', 'oraculo 1 {}', 'A condição do oráculo'],
  ['ciclo numérico', 'ciclo enquanto 1 {}', 'A condição do ciclo'],
  ['destilação real', 'destilar 2.5 vezes {}', 'quantidade de destilações'],
  ['soma mista', 'mostrar("texto" + 1);', 'Operação + incompatível'],
  ['lógica numérica', 'mostrar(1 && verdadeiro);', 'Operação lógica'],
  ['ordem de textos', 'mostrar("a" < "b");', 'Comparação de ordem'],
  ['igualdade de tipos distintos', 'mostrar(1 == "1");', 'Comparação de igualdade'],
  ['resto com reais', 'mostrar(1.0 % 2);', 'Resto de divisão'],
  ['negação numérica', 'mostrar(!1);', 'operando do tipo luz'],
  ['sinal em texto', 'mostrar(-"a");', 'operando numérico'],
]) test(`erro semântico: ${titulo}`, () => invalido(ritual(fonte), 'semântico', esperado));

test('todas as ramificações são analisadas mesmo que não sejam executadas', () => {
  invalido(ritual('oraculo falso { mostrar(x); }'), 'semântico', 'Ingrediente não declarado');
});
test('exemplo inválido semântico produz quatro diagnósticos', () => {
  const r = compilar(readFileSync('exemplos/invalido_semantico.alq', 'utf8'));
  assert.equal(r.erros.length, 4);
  assert.ok(r.erros.every(e => e.etapa === 'semântico'));
});

const cli = (...args) => spawnSync(process.execPath, ['src/cli.js', ...args], { encoding: 'utf8', input: 'ritual principal { mostrar(42); }' });
test('CLI aceita entrada padrão e tokens em JSON', () => {
  const r = cli('--tokens');
  assert.equal(r.status, 0); assert.equal(JSON.parse(r.stdout)[0].tipo, 'ritual');
  assert.equal(cli().status, 0);
});
test('CLI mostra AST validada e gera código pela saída padrão', () => {
  const r = cli('--ast'); assert.equal(r.status, 0); assert.equal(JSON.parse(r.stdout).kind, 'Programa');
  assert.ok(cli('--gerar', '-').stdout.includes('console.log(42)'));
});
test('CLI retorna 1 em erro de fonte e 2 em uso inválido ou arquivo ausente', () => {
  assert.equal(cli('exemplos/invalido_lexico.alq').status, 1);
  assert.equal(cli('--nao-existe').status, 2);
  assert.equal(cli('--gerar').status, 2);
  assert.equal(cli('--ast', '--tokens').status, 2);
  assert.equal(cli('arquivo_inexistente.alq').status, 2);
});
test('CLI grava programa executável e impede sobrescrita do fonte', () => {
  const diretorio = mkdtempSync(join(tmpdir(), 'alquimia-'));
  try {
    const fonte = join(diretorio, 'fonte.alq'), destino = join(diretorio, 'saida.js');
    writeFileSync(fonte, ritual('mostrar(42);'));
    const r = cli(fonte, '--gerar', destino); assert.equal(r.status, 0, r.stderr);
    assert.equal(spawnSync(process.execPath, [destino], { encoding: 'utf8' }).stdout.trim(), '42');
    assert.equal(cli(fonte, '--gerar', resolve(fonte)).status, 2);
    assert.equal(readFileSync(fonte, 'utf8'), ritual('mostrar(42);'));
  } finally { rmSync(diretorio, { recursive: true, force: true }); }
});
