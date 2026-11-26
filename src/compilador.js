import { analisarLexico } from './lexer.js';
import { Parser } from './parser.js';
import { AnalisadorSemantico } from './semantico.js';
import { gerarCodigo } from './gerador.js';
import { gerarCodigoC } from './gerador_c.js';

/**
 * Executa as etapas em sequência; uma etapa só começa se a anterior não tiver erros.
 * `etapa` indica a última etapa executada: 'léxico', 'sintático' ou 'semântico'.
 */
export function compilar(fonte) {
  const vazio = { ast: null, arvore: null, rastro: [], descartados: [], codigo: null, codigoC: null };
  const { tokens, erros: lexicos } = analisarLexico(fonte);
  if (lexicos.length) return { ...vazio, tokens, erros: lexicos, etapa: 'léxico' };
  const { ast, arvore, erros: sintaticos, rastro, descartados } = new Parser(tokens).analisar();
  const sintatico = { ...vazio, tokens, ast, arvore, rastro, descartados };
  if (sintaticos.length) return { ...sintatico, erros: sintaticos, etapa: 'sintático' };
  const erros = new AnalisadorSemantico().analisar(ast);
  const ok = erros.length === 0;
  return {
    ...sintatico, erros, etapa: 'semântico',
    codigo: ok ? gerarCodigo(ast) : null,
    codigoC: ok ? gerarCodigoC(ast) : null,
  };
}
