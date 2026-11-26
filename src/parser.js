import { ErroCompilacao, categoria } from './diagnostico.js';
import { Primeiro, Sincronizacao, ErroFimDeArquivo } from './recuperacao.js';

/**
 * Analisador sintático descendente recursivo para a gramática LL(1) de
 * docs/gramatica.bnf. Cada não terminal corresponde a um método, a escolha da
 * produção usa somente o token atual (conjuntos Primeiro) e cada método
 * acrescenta seu nó à árvore de derivação. Em paralelo, constrói a AST usada
 * pela análise semântica e pela geração de código.
 */

const folha = t => ({
  rotulo: t.tipo, lexema: t.lexema, linha: t.linha, coluna: t.coluna, terminal: true,
});
const descrever = t => (t.tipo === 'EOF' ? 'fim do arquivo' : `"${t.lexema}" (${categoria(t.tipo)})`);

/** Níveis de precedência, do menor para o maior (regras <x> ::= <y> <resto-x>). */
const NIVEIS = [
  { nome: 'ou', resto: 'resto-ou' },
  { nome: 'e', resto: 'resto-e' },
  { nome: 'igualdade', resto: 'resto-igualdade', operador: 'op-igualdade' },
  { nome: 'relacao', resto: 'resto-relacao', operador: 'op-relacao' },
  { nome: 'soma', resto: 'resto-soma', operador: 'op-soma' },
  { nome: 'produto', resto: 'resto-produto', operador: 'op-produto' },
];
const LITERAIS = { INTEIRO: 'terra', REAL: 'agua', TEXTO: 'eter' };

export class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
    this.erros = [];
    this.rastro = [];        // mensagens do modo pânico (console do código de referência)
    this.descartados = [];   // tokens ignorados durante a sincronização
    this.ultimoErro = null;  // evita relatar dois erros no mesmo ponto (lastError)
  }

  // ---------- utilitários ----------
  atual() { return this.tokens[this.pos]; }
  proximo() { return this.tokens[Math.min(this.pos + 1, this.tokens.length - 1)]; }
  esta(...tipos) { return tipos.includes(this.atual().tipo); }
  abrir(nome, pai) {
    const no = { rotulo: `<${nome}>`, filhos: [] };
    pai.filhos.push(no);
    return no;
  }
  vazio(no) { no.filhos.push({ rotulo: 'ε', vazio: true }); }
  casar(no, tipo, esperado = JSON.stringify(tipo)) {
    const t = this.atual();
    if (t.tipo !== tipo) this.falhar(esperado);
    if (t.tipo !== 'EOF') this.pos++;
    no.filhos.push(folha(t));
    return t;
  }
  falhar(esperado) {
    const erro = new ErroCompilacao('sintático', this.atual(), esperado);
    // Último token aceito: se estiver em linha anterior, o símbolo esperado
    // provavelmente foi omitido no fim daquela linha (ex.: ";" esquecido).
    erro.anterior = this.pos > 0 ? this.tokens[this.pos - 1] : null;
    throw erro;
  }

  /**
   * Modo pânico (análogo a consumeUntil do código de referência): relata o erro
   * e descarta tokens até encontrar um token do conjunto de sincronização g.
   * Ajustes relativos à linguagem Alquimia:
   *  - ";" encerra o comando com erro: é consumido e a análise recomeça depois dele;
   *  - um identificador só sincroniza se iniciar uma atribuição (seguido de "="),
   *    pois na posição de erro ele costuma ser um nome de variável ou de tipo errado.
   */
  consumirAte(g, erro, metodo, no) {
    if (!(erro instanceof ErroCompilacao)) throw erro;
    this.rastro.push(`*** ${metodo} ***`, `     Conjunto de sincronização: ${g}`);
    const noErro = { rotulo: 'ERRO', erro: true, mensagem: erro.message, filhos: [] };
    no.filhos.push(noErro);
    let eof = false;
    for (;;) {
      const t = this.atual();
      if (g.contem(t.tipo) && this.podeSincronizar(t)) {
        this.rastro.push(`     Encontrado token de sincronização: ${descrever(t)}`);
        break;
      }
      if (t.tipo === 'EOF') { eof = true; break; }
      this.rastro.push(`     Ignorando o token: ${descrever(t)}`);
      this.descartados.push(t);
      noErro.filhos.push(folha(t));
      this.pos++;
      if (t.tipo === ';') {
        this.rastro.push('     ";" encerra o comando com erro; a análise recomeça no comando seguinte.');
        break;
      }
    }
    const tok = this.atual();
    if (tok !== this.ultimoErro) {
      this.erros.push(erro);
      this.ultimoErro = tok;
      this.rastro.push(`     ${erro.message}`);
    } else {
      this.rastro.push('     (erro não relatado: mesmo ponto de sincronização do erro anterior)');
    }
    if (eof) throw new ErroFimDeArquivo();
  }
  podeSincronizar(t) {
    return t.tipo !== 'IDENTIFICADOR' || this.proximo().tipo === '=';
  }

  analisar() {
    const arvore = { rotulo: '<programa>', filhos: [] };
    let ast = null;
    try { ast = this.programa(arvore); }
    catch (e) {
      if (!(e instanceof ErroFimDeArquivo)) throw e;
      this.rastro.push(`*** ${e.message} A análise sintática foi encerrada. ***`);
    }
    return { ast, arvore, erros: this.erros, rastro: this.rastro, descartados: this.descartados };
  }

  // ---------- programa e declarações ----------

  // <programa> ::= <globais> "ritual" "principal" <bloco>   (seguido de EOF)
  programa(no) {
    const globais = [];
    let principal = null;
    this.globais(no, globais);
    try { this.casar(no, 'ritual'); this.casar(no, 'principal'); }
    catch (e) { this.consumirAte(Sincronizacao.cabecalho, e, '<programa>', no); }
    try { principal = this.bloco(no); }
    catch (e) { this.consumirAte(Sincronizacao.programa, e, '<programa>', no); }
    try { this.casar(no, 'EOF', 'fim do arquivo'); }
    catch (e) { this.consumirAte(Sincronizacao.programa, e, '<programa>', no); }
    return { kind: 'Programa', globais, principal };
  }

  // <globais> ::= <declaracao> <globais> | ε
  globais(pai, lista) {
    const no = this.abrir('globais', pai);
    if (Primeiro.declaracao.contem(this.atual().tipo)) {
      lista.push(this.declaracao(no));
      this.globais(no, lista);
    } else if (this.esta('ritual', 'EOF')) {
      this.vazio(no);
    } else {
      try { this.falhar('"ingrediente", "essencia" ou "ritual"'); }
      catch (e) { this.consumirAte(Sincronizacao.globais, e, '<globais>', no); }
      this.globais(no, lista);
    }
  }

  // <declaracao> ::= "ingrediente" <tipo> <variaveis> ";" | "essencia" <tipo> <constantes> ";"
  declaracao(pai) {
    const no = this.abrir('declaracao', pai);
    const ast = { kind: 'Declaracao', token: this.atual(), tipo: null, constante: this.esta('essencia'), itens: [] };
    try {
      if (ast.constante) {
        this.casar(no, 'essencia');
        ast.tipo = this.tipo(no);
        this.constantes(no, ast.itens);
      } else {
        this.casar(no, 'ingrediente');
        ast.tipo = this.tipo(no);
        this.variaveis(no, ast.itens);
      }
      this.casar(no, ';');
    } catch (e) {
      this.consumirAte(Sincronizacao.declaracao, e, '<declaracao>', no);
    }
    return ast;
  }

  // <tipo> ::= "terra" | "agua" | "eter" | "luz"
  tipo(pai) {
    const no = this.abrir('tipo', pai);
    if (!Primeiro.tipo.contem(this.atual().tipo)) this.falhar('tipo "terra", "agua", "eter" ou "luz"');
    return this.casar(no, this.atual().tipo).lexema;
  }

  // <variaveis> ::= <variavel> <mais-variaveis>
  variaveis(pai, itens) {
    const no = this.abrir('variaveis', pai);
    this.variavel(no, itens);
    this.maisVariaveis(no, itens);
  }

  // <mais-variaveis> ::= "," <variavel> <mais-variaveis> | ε
  maisVariaveis(pai, itens) {
    const no = this.abrir('mais-variaveis', pai);
    if (!this.esta(',')) return this.vazio(no);
    this.casar(no, ',');
    this.variavel(no, itens);
    this.maisVariaveis(no, itens);
  }

  // <variavel> ::= IDENTIFICADOR <inicializacao>
  variavel(pai, itens) {
    const no = this.abrir('variavel', pai);
    const nome = this.casar(no, 'IDENTIFICADOR', 'identificador');
    itens.push({ nome, valor: this.inicializacao(no) });
  }

  // <inicializacao> ::= "=" <expressao> | ε
  inicializacao(pai) {
    const no = this.abrir('inicializacao', pai);
    if (!this.esta('=')) { this.vazio(no); return null; }
    this.casar(no, '=');
    return this.expressao(no);
  }

  // <constantes> ::= IDENTIFICADOR "=" <expressao> <mais-constantes>
  constantes(pai, itens) {
    const no = this.abrir('constantes', pai);
    this.constante(no, itens);
    this.maisConstantes(no, itens);
  }

  // <mais-constantes> ::= "," IDENTIFICADOR "=" <expressao> <mais-constantes> | ε
  maisConstantes(pai, itens) {
    const no = this.abrir('mais-constantes', pai);
    if (!this.esta(',')) return this.vazio(no);
    this.casar(no, ',');
    this.constante(no, itens);
    this.maisConstantes(no, itens);
  }

  // Trecho comum às duas regras acima: IDENTIFICADOR "=" <expressao>
  constante(no, itens) {
    const nome = this.casar(no, 'IDENTIFICADOR', 'identificador');
    this.casar(no, '=', '"=" e expressão de inicialização da essência');
    itens.push({ nome, valor: this.expressao(no) });
  }

  // ---------- blocos e comandos ----------

  // <bloco> ::= "{" <comandos> "}"
  bloco(pai) {
    const no = this.abrir('bloco', pai);
    const token = this.casar(no, '{');
    const comandos = [];
    this.comandos(no, comandos);
    this.casar(no, '}');
    return { kind: 'Bloco', token, comandos };
  }

  // <comandos> ::= <comando> <comandos> | ε
  comandos(pai, lista) {
    const no = this.abrir('comandos', pai);
    if (Primeiro.comando.contem(this.atual().tipo)) {
      const c = this.comando(no);
      if (c) lista.push(c);
      this.comandos(no, lista);
    } else if (this.esta('}', 'EOF')) {
      this.vazio(no);
    } else {
      try { this.falhar('declaração, atribuição, "oraculo", "ciclo", "destilar", "mostrar", "revelar", bloco ou "}"'); }
      catch (e) { this.consumirAte(Sincronizacao.comandos, e, '<comandos>', no); }
      this.comandos(no, lista);
    }
  }

  // <comando> ::= <declaracao> | <atribuicao> | <condicional> | <enquanto> | <destilar> | <saida> | <bloco>
  comando(pai) {
    const no = this.abrir('comando', pai);
    try {
      const t = this.atual().tipo;
      if (Primeiro.declaracao.contem(t)) return this.declaracao(no);
      if (Primeiro.atribuicao.contem(t)) return this.atribuicao(no);
      if (Primeiro.condicional.contem(t)) return this.condicional(no);
      if (Primeiro.enquanto.contem(t)) return this.enquanto(no);
      if (Primeiro.destilar.contem(t)) return this.destilar(no);
      if (Primeiro.saida.contem(t)) return this.saida(no);
      return this.bloco(no);
    } catch (e) {
      this.consumirAte(Sincronizacao.comando, e, '<comando>', no);
      return null;
    }
  }

  // <atribuicao> ::= <prefixo-atribuicao> IDENTIFICADOR "=" <expressao> ";"
  atribuicao(pai) {
    const no = this.abrir('atribuicao', pai);
    this.prefixoAtribuicao(no);
    const nome = this.casar(no, 'IDENTIFICADOR', 'identificador');
    this.casar(no, '=');
    const valor = this.expressao(no);
    this.casar(no, ';');
    return { kind: 'Atribuicao', token: nome, nome, valor };
  }

  // <prefixo-atribuicao> ::= "transmutar" | ε
  prefixoAtribuicao(pai) {
    const no = this.abrir('prefixo-atribuicao', pai);
    if (this.esta('transmutar')) this.casar(no, 'transmutar');
    else this.vazio(no);
  }

  // <condicional> ::= "oraculo" <expressao> <bloco> <alternativa>
  condicional(pai) {
    const no = this.abrir('condicional', pai);
    const token = this.casar(no, 'oraculo');
    const condicao = this.expressao(no);
    const entao = this.bloco(no);
    const senao = this.alternativa(no);
    return { kind: 'Condicional', token, condicao, entao, senao };
  }

  // <alternativa> ::= "senao" <bloco> | ε
  alternativa(pai) {
    const no = this.abrir('alternativa', pai);
    if (!this.esta('senao')) { this.vazio(no); return null; }
    this.casar(no, 'senao');
    return this.bloco(no);
  }

  // <enquanto> ::= "ciclo" "enquanto" <expressao> <bloco>
  enquanto(pai) {
    const no = this.abrir('enquanto', pai);
    const token = this.casar(no, 'ciclo');
    this.casar(no, 'enquanto');
    const condicao = this.expressao(no);
    return { kind: 'Enquanto', token, condicao, corpo: this.bloco(no) };
  }

  // <destilar> ::= "destilar" <expressao> "vezes" <bloco>
  destilar(pai) {
    const no = this.abrir('destilar', pai);
    const token = this.casar(no, 'destilar');
    const quantidade = this.expressao(no);
    this.casar(no, 'vezes');
    return { kind: 'Destilar', token, quantidade, corpo: this.bloco(no) };
  }

  // <saida> ::= <verbo-saida> "(" <argumentos> ")" ";"
  saida(pai) {
    const no = this.abrir('saida', pai);
    const verbo = this.abrir('verbo-saida', no);
    const token = this.casar(verbo, this.atual().tipo);
    this.casar(no, '(');
    const argumentos = [];
    this.argumentos(no, argumentos);
    this.casar(no, ')');
    this.casar(no, ';');
    return { kind: 'Saida', token, argumentos };
  }

  // <argumentos> ::= <expressao> <mais-argumentos>
  argumentos(pai, lista) {
    const no = this.abrir('argumentos', pai);
    lista.push(this.expressao(no));
    this.maisArgumentos(no, lista);
  }

  // <mais-argumentos> ::= "," <expressao> <mais-argumentos> | ε
  maisArgumentos(pai, lista) {
    const no = this.abrir('mais-argumentos', pai);
    if (!this.esta(',')) return this.vazio(no);
    this.casar(no, ',');
    lista.push(this.expressao(no));
    this.maisArgumentos(no, lista);
  }

  // ---------- expressões ----------

  // <expressao> ::= <ou>
  expressao(pai) {
    return this.nivel(this.abrir('expressao', pai), 0);
  }

  // <ou> ::= <e> <resto-ou>, <e> ::= <igualdade> <resto-e>, ... , <produto> ::= <unaria> <resto-produto>
  nivel(pai, i) {
    if (i === NIVEIS.length) return this.unaria(pai);
    const no = this.abrir(NIVEIS[i].nome, pai);
    const esquerda = this.nivel(no, i + 1);
    return this.resto(no, i, esquerda);
  }

  // <resto-x> ::= <op-x> <y> <resto-x> | ε   (associatividade à esquerda na AST)
  resto(pai, i, esquerda) {
    const { resto, operador } = NIVEIS[i];
    const no = this.abrir(resto, pai);
    if (!Primeiro[resto].contem(this.atual().tipo)) { this.vazio(no); return esquerda; }
    const token = this.casar(operador ? this.abrir(operador, no) : no, this.atual().tipo);
    const direita = this.nivel(no, i + 1);
    return this.resto(no, i, { kind: 'Binaria', token, operador: token.tipo, esquerda, direita });
  }

  // <unaria> ::= <op-unario> <unaria> | <primaria>
  unaria(pai) {
    const no = this.abrir('unaria', pai);
    if (!Primeiro['op-unario'].contem(this.atual().tipo)) return this.primaria(no);
    const token = this.casar(this.abrir('op-unario', no), this.atual().tipo);
    return { kind: 'Unaria', token, operador: token.tipo, operando: this.unaria(no) };
  }

  // <primaria> ::= INTEIRO | REAL | TEXTO | <booleano> | IDENTIFICADOR | "(" <expressao> ")"
  primaria(pai) {
    const no = this.abrir('primaria', pai);
    const t = this.atual();
    if (Object.hasOwn(LITERAIS, t.tipo)) {
      this.casar(no, t.tipo);
      return { kind: 'Literal', token: t, tipo: LITERAIS[t.tipo], valor: t.valor };
    }
    if (Primeiro.booleano.contem(t.tipo)) {
      this.casar(this.abrir('booleano', no), t.tipo);
      return { kind: 'Literal', token: t, tipo: 'luz', valor: t.tipo === 'verdadeiro' || t.tipo === 'ativo' };
    }
    if (t.tipo === 'IDENTIFICADOR') {
      this.casar(no, 'IDENTIFICADOR');
      return { kind: 'Variavel', token: t };
    }
    if (t.tipo === '(') {
      this.casar(no, '(');
      const e = this.expressao(no);
      this.casar(no, ')');
      return e;
    }
    return this.falhar('literal, identificador, "(" ou operador unário (!, - ou +)');
  }
}
