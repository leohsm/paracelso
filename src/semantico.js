import { ErroCompilacao } from './diagnostico.js';

const numerico = tipo => tipo === 'terra' || tipo === 'agua';
const compativel = (destino, origem) => destino === origem || (destino === 'agua' && origem === 'terra');

/** Validação estática de declarações, escopos, tipos e constantes. */
export class AnalisadorSemantico {
  constructor() { this.escopos = [new Map()]; this.erros = []; this.proximoId = 0; }
  erro(token, esperado, detalhe) {
    this.erros.push(new ErroCompilacao('semântico', token, esperado, detalhe));
  }
  buscar(token) {
    for (let i = this.escopos.length - 1; i >= 0; i--) {
      const simbolo = this.escopos[i].get(token.lexema);
      if (simbolo) return simbolo;
    }
    this.erro(token, 'identificador declarado em escopo acessível', 'Ingrediente não declarado.');
    return null;
  }
  verificarTipo(expr, esperado, detalhe) {
    const tipo = this.expressao(expr);
    if (tipo && !compativel(esperado, tipo)) this.erro(expr.token, `expressão do tipo ${esperado}`, `${detalhe} Tipo recebido: ${tipo}.`);
  }
  analisar(ast) {
    ast.globais.forEach(d => this.comando(d));
    this.bloco(ast.principal);
    return this.erros;
  }
  bloco(bloco) {
    this.escopos.push(new Map());
    bloco.comandos.forEach(c => this.comando(c));
    this.escopos.pop();
  }
  comando(c) {
    switch (c.kind) {
      case 'Declaracao': {
        const escopo = this.escopos.at(-1);
        for (const item of c.itens) {
          // Inicializador enxerga os itens anteriores e o escopo externo.
          if (item.valor) this.verificarTipo(item.valor, c.tipo, 'Inicialização incompatível.');
          if (escopo.has(item.nome.lexema)) {
            this.erro(item.nome, 'identificador ainda não declarado neste escopo', 'Declaração duplicada.');
            continue;
          }
          item.simbolo = { id: this.proximoId++, nome: item.nome.lexema, tipo: c.tipo, constante: c.constante };
          escopo.set(item.nome.lexema, item.simbolo);
        }
        break;
      }
      case 'Atribuicao': {
        c.simbolo = this.buscar(c.nome);
        if (c.simbolo) {
          if (c.simbolo.constante) this.erro(c.nome, 'ingrediente modificável', 'Essências não podem receber nova atribuição.');
          this.verificarTipo(c.valor, c.simbolo.tipo, 'Atribuição incompatível.');
        } else this.expressao(c.valor);
        break;
      }
      case 'Saida': c.argumentos.forEach(a => this.expressao(a)); break;
      case 'Condicional':
        this.verificarTipo(c.condicao, 'luz', 'A condição do oráculo deve ser booleana.');
        this.bloco(c.entao); if (c.senao) this.bloco(c.senao); break;
      case 'Enquanto':
        this.verificarTipo(c.condicao, 'luz', 'A condição do ciclo deve ser booleana.');
        this.bloco(c.corpo); break;
      case 'Destilar':
        this.verificarTipo(c.quantidade, 'terra', 'A quantidade de destilações deve ser inteira.');
        this.bloco(c.corpo); break;
      case 'Bloco': this.bloco(c); break;
      default: throw new Error(`Nó desconhecido: ${c.kind}`);
    }
  }
  /** Calcula o tipo da expressão e o registra no nó (e.tipo), usado pelo gerador de C. */
  expressao(e) {
    const tipo = this.tipoExpressao(e);
    e.tipo = tipo;
    return tipo;
  }
  tipoExpressao(e) {
    if (e.kind === 'Literal') return e.tipo;
    if (e.kind === 'Variavel') {
      e.simbolo = this.buscar(e.token);
      return e.simbolo?.tipo ?? null;
    }
    if (e.kind === 'Unaria') {
      const tipo = this.expressao(e.operando);
      if (!tipo) return null;
      if (e.operador === '!' && tipo === 'luz') return 'luz';
      if (e.operador !== '!' && numerico(tipo)) return tipo;
      this.erro(e.token, e.operador === '!' ? 'operando do tipo luz' : 'operando numérico (terra ou agua)', `Operador ${e.operador} incompatível com ${tipo}.`);
      return null;
    }
    const a = this.expressao(e.esquerda), b = this.expressao(e.direita);
    if (!a || !b) return null;
    const op = e.operador;
    if (['&&', '||'].includes(op)) {
      if (a === 'luz' && b === 'luz') return 'luz';
      this.erro(e.token, 'dois operandos do tipo luz', 'Operação lógica incompatível.');
    } else if (['==', '!='].includes(op)) {
      if (a === b || (numerico(a) && numerico(b))) return 'luz';
      this.erro(e.token, 'operandos do mesmo tipo ou dois números', 'Comparação de igualdade incompatível.');
    } else if (['<', '<=', '>', '>='].includes(op)) {
      if (numerico(a) && numerico(b)) return 'luz';
      this.erro(e.token, 'dois operandos numéricos (terra ou agua)', 'Comparação de ordem incompatível.');
    } else if (op === '+' && a === 'eter' && b === 'eter') return 'eter';
    else if (op === '%') {
      if (a === 'terra' && b === 'terra') return 'terra';
      this.erro(e.token, 'dois operandos do tipo terra', 'Resto de divisão exige números inteiros.');
    } else {
      if (numerico(a) && numerico(b)) return op === '/' || a === 'agua' || b === 'agua' ? 'agua' : 'terra';
      this.erro(e.token, 'dois operandos numéricos (ou dois textos para +)', `Operação ${op} incompatível com ${a} e ${b}.`);
    }
    return null;
  }
}
