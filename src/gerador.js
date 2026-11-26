const PADROES = { terra: '0', agua: '0', eter: '""', luz: 'false' };

/** Traduz a AST validada para JavaScript independente do compilador. */
export function gerarCodigo(ast) {
  let laço = 0;
  const nome = simbolo => `_v${simbolo.id}`;
  const expressao = e => {
    if (e.kind === 'Literal') return JSON.stringify(e.valor);
    if (e.kind === 'Variavel') return nome(e.simbolo);
    if (e.kind === 'Unaria') return `(${e.operador}${expressao(e.operando)})`;
    const op = { '==': '===', '!=': '!==' }[e.operador] ?? e.operador;
    return `(${expressao(e.esquerda)} ${op} ${expressao(e.direita)})`;
  };
  const bloco = (b, nivel) => `{
${b.comandos.map(c => comando(c, nivel + 1)).join('\n')}
${'  '.repeat(nivel)}}`;
  const comando = (c, nivel) => {
    const recuo = '  '.repeat(nivel);
    switch (c.kind) {
      case 'Declaracao': return c.itens.map(item =>
        `${recuo}${c.constante ? 'const' : 'let'} ${nome(item.simbolo)} = ${item.valor ? expressao(item.valor) : PADROES[c.tipo]};`).join('\n');
      case 'Atribuicao': return `${recuo}${nome(c.simbolo)} = ${expressao(c.valor)};`;
      case 'Saida': return `${recuo}console.log(${c.argumentos.map(expressao).join(', ')});`;
      case 'Condicional': return `${recuo}if (${expressao(c.condicao)}) ${bloco(c.entao, nivel)}` +
        (c.senao ? ` else ${bloco(c.senao, nivel)}` : '');
      case 'Enquanto': return `${recuo}while (${expressao(c.condicao)}) ${bloco(c.corpo, nivel)}`;
      case 'Destilar': {
        const id = laço++;
        return `${recuo}{\n${recuo}  const _n${id} = ${expressao(c.quantidade)};\n` +
          `${recuo}  for (let _i${id} = 0; _i${id} < _n${id}; _i${id}++) ${bloco(c.corpo, nivel + 1)}\n${recuo}}`;
      }
      case 'Bloco': return recuo + bloco(c, nivel);
      default: throw new Error(`Nó desconhecido: ${c.kind}`);
    }
  };
  return '// Gerado pelo compilador Paracelso para a linguagem Alquimia.\n"use strict";\n' +
    ast.globais.map(c => comando(c, 0)).join('\n') + '\n' + bloco(ast.principal, 0) + '\n';
}
