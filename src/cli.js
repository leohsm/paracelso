import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compilar } from './compilador.js';
import { analisarLexico } from './lexer.js';
import { relatorioLL1 } from './ll1.js';
import { GRAMATICA } from './gramatica.js';
import { compilarArquivoC, extensaoExecutavel } from './gcc.js';

const AJUDA = `Paracelso — compilador da linguagem Alquimia

Uso: node src/cli.js [arquivo.alq] [opção]
Sem arquivo, lê o código-fonte pela entrada padrão até EOF.

Opções (escolha uma):
  --tokens            Mostra tokens em JSON; executa somente análise léxica.
  --arvore            Mostra a árvore de derivação (sintática) em texto.
  --ast               Mostra a AST em JSON após todas as verificações.
  --panico            Mostra o rastro do modo pânico (sincronização) junto com os erros.
  --gerar arquivo     Grava JavaScript executável; use - para saída padrão.
  --gerar-c arquivo   Grava o programa traduzido para C; use - para saída padrão.
  --executavel nome   Traduz para C e chama o gcc para gerar um executável.
  --ll1 [gram.bnf]    Calcula FIRST, FOLLOW, seleção e conflitos LL(1) da gramática
                      (sem arquivo, usa a gramática final da linguagem).
  --ajuda             Mostra esta mensagem.

Interface gráfica: node src/servidor.js

Códigos de saída: 0 = sucesso, 1 = erro no código-fonte, 2 = erro de uso ou E/S.
`;
const MODOS = ['--tokens', '--arvore', '--ast', '--panico', '--gerar', '--gerar-c', '--executavel', '--ll1'];
const COM_DESTINO = ['--gerar', '--gerar-c', '--executavel'];

/** Desenha a árvore de derivação com caracteres de caixa. */
function arvoreEmTexto(no, prefixo = '', ultimo = true, raiz = true) {
  const rotulo = no.terminal ? `${no.rotulo === no.lexema ? '' : `${no.rotulo} `}"${no.lexema}"`
    : no.erro ? `ERRO — tokens descartados pelo modo pânico` : no.rotulo;
  const linha = raiz ? rotulo : `${prefixo}${ultimo ? '└─ ' : '├─ '}${rotulo}`;
  const filhos = no.filhos ?? [];
  const novoPrefixo = raiz ? '' : prefixo + (ultimo ? '   ' : '│  ');
  return [linha, ...filhos.map((f, i) => arvoreEmTexto(f, novoPrefixo, i === filhos.length - 1, false))].join('\n');
}

function gravar(destino, conteudo) {
  try { writeFileSync(destino, conteudo, 'utf8'); }
  catch { throw new Error(`Não foi possível gravar o arquivo ${destino}.`); }
}

function main(args) {
  if (args.includes('--ajuda')) { process.stdout.write(AJUDA); return; }
  let arquivo = null, modo = null, destino = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (MODOS.includes(arg)) {
      if (modo) throw new Error('Escolha somente uma opção de saída.');
      modo = arg;
      if (COM_DESTINO.includes(arg)) {
        destino = args[++i];
        if (!destino || (destino.startsWith('--'))) throw new Error(`Informe o arquivo de saída após ${arg}.`);
      }
    } else if (arg.startsWith('-')) throw new Error(`Opção desconhecida: ${arg}. Use --ajuda.`);
    else {
      if (arquivo) throw new Error('Informe somente um arquivo-fonte.');
      arquivo = arg;
    }
  }
  if (arquivo && destino && destino !== '-') {
    const alvos = modo === '--executavel' ? [destino, `${destino}.c`, `${destino}${extensaoExecutavel}`] : [destino];
    if (alvos.some(a => resolve(arquivo).toLowerCase() === resolve(a).toLowerCase())) {
      throw new Error('O arquivo de saída deve ser diferente do arquivo-fonte.');
    }
  }

  if (modo === '--ll1') {
    let texto = GRAMATICA;
    if (arquivo) {
      try { texto = readFileSync(arquivo, 'utf8'); }
      catch { throw new Error(`Não foi possível ler o arquivo ${arquivo}.`); }
    }
    const r = relatorioLL1(texto);
    process.stdout.write(r.texto);
    process.exitCode = r.ll1 ? 0 : 1;
    return;
  }

  let fonte;
  try { fonte = readFileSync(arquivo ?? 0, 'utf8'); }
  catch { throw new Error(`Não foi possível ler ${arquivo ? `o arquivo ${arquivo}` : 'a entrada padrão'}.`); }
  const resultado = modo === '--tokens' ? analisarLexico(fonte) : compilar(fonte);

  if (modo === '--panico') {
    const rastro = resultado.rastro.length ? resultado.rastro.join('\n') : 'Nenhuma sincronização foi necessária.';
    process.stdout.write(`${rastro}\n`);
  }
  if (modo === '--arvore' && resultado.arvore) process.stdout.write(arvoreEmTexto(resultado.arvore) + '\n');
  if (resultado.erros.length) {
    for (const erro of resultado.erros) process.stderr.write(erro.message + '\n');
    process.stderr.write(`Programa rejeitado: ${resultado.erros.length} erro(s).\n`);
    process.exitCode = 1;
    return;
  }

  if (modo === '--tokens') process.stdout.write(JSON.stringify(resultado.tokens, null, 2) + '\n');
  else if (modo === '--ast') process.stdout.write(JSON.stringify(resultado.ast, (k, v) => (k === 'simbolo' ? undefined : v), 2) + '\n');
  else if (modo === '--gerar' || modo === '--gerar-c') {
    const codigo = modo === '--gerar' ? resultado.codigo : resultado.codigoC;
    if (destino === '-') process.stdout.write(codigo);
    else {
      gravar(destino, codigo);
      process.stdout.write(`Compilação concluída. ${modo === '--gerar' ? 'JavaScript' : 'Código C'} gravado em ${destino}.\n`);
    }
  } else if (modo === '--executavel') {
    const fonteC = `${destino}.c`, exe = destino.endsWith(extensaoExecutavel) ? destino : `${destino}${extensaoExecutavel}`;
    gravar(fonteC, resultado.codigoC);
    const r = compilarArquivoC(fonteC, exe);
    if (r.mensagens) process.stderr.write(r.mensagens + '\n');
    if (!r.ok) throw new Error('O gcc não conseguiu gerar o executável.');
    process.stdout.write(`Executável gerado: ${exe} (código C em ${fonteC}).\n`);
  } else if (modo !== '--arvore' && modo !== '--panico') {
    process.stdout.write('Programa aceito: análises léxica, sintática e semântica sem erros.\n');
  }
}

try { main(process.argv.slice(2)); }
catch (erro) { process.stderr.write(`Erro: ${erro.message}\n`); process.exitCode = 2; }
