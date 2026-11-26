/**
 * Recuperação de erros em modo pânico, no mesmo modelo do código de referência
 * da disciplina (JavaCC): RecoverySet -> ConjuntoRecuperacao, First -> Primeiro,
 * ParseEOFException -> ErroFimDeArquivo e consumeUntil -> Parser.consumirAte.
 *
 * Diferente do código de referência, os conjuntos não são escritos à mão: são
 * calculados (FIRST e FOLLOW) a partir da gramática LL(1) em src/gramatica.js.
 */
import { GRAMATICA } from './gramatica.js';
import { lerGramatica, analisarLL1, EPSILON } from './ll1.js';

/** Conjunto de tipos de token (análogo a RecoverySet). Operações não alteram o original. */
export class ConjuntoRecuperacao extends Set {
  contem(tipo) { return this.has(tipo); }
  uniao(outro) { return new ConjuntoRecuperacao([...this, ...outro]); }
  remover(tipo) {
    const c = new ConjuntoRecuperacao(this);
    c.delete(tipo);
    return c;
  }
  toString() {
    return [...this].map(t => (t === 'EOF' ? 'fim-do-arquivo' : /^[A-Z]+$/.test(t) ? t : `"${t}"`)).join(' ');
  }
}

/** Fim de arquivo alcançado durante a sincronização (análogo a ParseEOFException). */
export class ErroFimDeArquivo extends Error {
  constructor() {
    super('Encontrei fim do arquivo onde não deveria.');
    this.name = 'ErroFimDeArquivo';
  }
}

export const GRAMATICA_LL1 = lerGramatica(GRAMATICA);
export const ANALISE_LL1 = analisarLL1(GRAMATICA_LL1);

const porNome = mapa => Object.fromEntries([...mapa].map(([nome, conjunto]) => [
  nome.slice(1, -1),
  new ConjuntoRecuperacao([...conjunto].filter(t => t !== EPSILON)),
]));

/** FIRST de cada não terminal, sem ε (análogo à classe First). Ex.: Primeiro.comando */
export const Primeiro = porNome(ANALISE_LL1.primeiros);
/** FOLLOW de cada não terminal. Ex.: Seguinte.comando */
export const Seguinte = porNome(ANALISE_LL1.seguintes);

/**
 * Conjuntos de sincronização usados pelo parser em cada ponto de captura de erro.
 * Regra geral: FIRST(A) ∪ FOLLOW(A) — recomeça em uma nova ocorrência de A ou
 * no que pode vir depois dela.
 */
export const Sincronizacao = {
  globais: Primeiro.declaracao.uniao(Seguinte.globais),
  cabecalho: Primeiro.bloco,
  programa: Seguinte.programa,
  declaracao: Primeiro.declaracao.uniao(Seguinte.declaracao),
  comandos: Primeiro.comando.uniao(Seguinte.comandos),
  comando: Primeiro.comando.uniao(Seguinte.comando),
};
