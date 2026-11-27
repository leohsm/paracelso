/**
 * Desenho da árvore sintática em SVG: árvore de derivação (gerada pelo parser,
 * um nó por não terminal da gramática LL(1)) ou AST (estrutura usada pela
 * análise semântica). Nós internos podem ser recolhidos com um clique.
 */
import { categoria } from '../src/diagnostico.js';
import { escapar } from './editor.js';

const ALTURA = 40, DISTANCIA_Y = 72, ESPACO_X = 16, FONTE = '500 12px "IBM Plex Mono", Consolas, monospace';
const ZOOM_MIN = 0.15, ZOOM_MAX = 3;
const LIMIAR_ARRASTE = 4;   // px de movimento até um clique virar arraste
const LITERAIS = new Set(['INTEIRO', 'REAL', 'TEXTO', 'verdadeiro', 'falso', 'ativo', 'inativo']);
let contexto;
const largura = texto => {
  contexto ??= document.createElement('canvas').getContext('2d');
  contexto.font = FONTE;
  return contexto.measureText(texto).width;
};

/** Converte a árvore de derivação do parser no formato de exibição. */
function daDerivacao(no, opcoes, caminho = '0') {
  if (no.vazio) return opcoes.ocultarVazio ? null : { rotulo: 'ε', classe: 'vazio', caminho };
  if (no.terminal) {
    const lexema = no.rotulo === 'EOF' ? 'EOF' : no.lexema;
    return {
      rotulo: lexema, sub: no.rotulo === no.lexema || no.rotulo === 'EOF' ? '' : categoria(no.rotulo),
      classe: LITERAIS.has(no.rotulo) ? 'literal' : 'terminal', token: no, caminho, dica: `${categoria(no.rotulo)} — linha ${no.linha}, coluna ${no.coluna}`,
    };
  }
  if (no.erro) {
    return {
      rotulo: 'ERRO', sub: no.filhos.length ? `${no.filhos.length} token(s) descartado(s)` : 'nenhum token descartado',
      classe: 'erro', caminho, dica: no.mensagem,
      filhos: no.filhos.map((f, i) => ({
        rotulo: f.lexema, sub: 'descartado', classe: 'descartado', token: f, caminho: `${caminho}.${i}`,
        dica: `Token ignorado pelo modo pânico — linha ${f.linha}, coluna ${f.coluna}`,
      })),
    };
  }
  let filhos = no.filhos.map((f, i) => daDerivacao(f, opcoes, `${caminho}.${i}`)).filter(Boolean);
  if (opcoes.compactar) {
    // Listas recursivas (<comandos> ::= <comando> <comandos>, <resto-soma> ::= ... <resto-soma>)
    // são achatadas: os itens viram filhos de um único nó, como (comando())* no JJTree.
    filhos = filhos.flatMap(f => (f.classe === 'nt' && f.rotulo === no.rotulo && !f.cadeia.length ? f.filhos : [f]));
  }
  if (!filhos.length && opcoes.ocultarVazio) return null;
  const visivel = { rotulo: no.rotulo, classe: 'nt', filhos, cadeia: [], caminho };
  if (opcoes.compactar) {
    while (visivel.filhos.length === 1 && visivel.filhos[0].classe === 'nt') {
      const unico = visivel.filhos[0];
      visivel.cadeia.push(unico.rotulo, ...unico.cadeia);
      visivel.filhos = unico.filhos;
    }
  }
  if (visivel.cadeia.length) {
    visivel.sub = `⋯ ${visivel.cadeia.at(-1)}`;
    visivel.dica = `Cadeia de derivações: ${[visivel.rotulo, ...visivel.cadeia].join(' → ')}`;
  }
  return visivel;
}

/** Converte a AST no formato de exibição. */
export function daAst(ast) {
  let contador = 0;
  const no = (rotulo, sub, filhos = [], classe = 'nt', token = null) =>
    ({ rotulo, sub, filhos: filhos.filter(Boolean), classe, token, caminho: `a${contador++}` });
  const tipo = e => (e.tipo ? `: ${e.tipo}` : '');
  const expr = e => {
    switch (e.kind) {
      case 'Literal': return no(e.token.lexema, `literal${tipo(e)}`, [], 'literal', e.token);
      case 'Variavel': return no(e.token.lexema, `variável${tipo(e)}`, [], 'terminal', e.token);
      case 'Unaria': return no(e.operador, `unária${tipo(e)}`, [expr(e.operando)], 'nt', e.token);
      default: return no(e.operador, `binária${tipo(e)}`, [expr(e.esquerda), expr(e.direita)], 'nt', e.token);
    }
  };
  const bloco = (b, rotulo = 'Bloco') => no(rotulo, `${b.comandos.length} comando(s)`, b.comandos.map(cmd));
  const cmd = c => {
    switch (c.kind) {
      case 'Declaracao': return no(`${c.constante ? 'essencia' : 'ingrediente'} ${c.tipo}`, 'declaração',
        c.itens.map(i => no(i.nome.lexema, i.valor ? 'com valor inicial' : 'valor padrão', i.valor ? [expr(i.valor)] : [], i.valor ? 'nt' : 'terminal', i.nome)));
      case 'Atribuicao': return no(`${c.nome.lexema} =`, 'atribuição', [expr(c.valor)], 'nt', c.nome);
      case 'Saida': return no(c.token.lexema, 'saída', c.argumentos.map(expr));
      case 'Condicional': return no('oraculo', 'condicional', [no('condição', '', [expr(c.condicao)]), bloco(c.entao, 'então'), c.senao && bloco(c.senao, 'senao')]);
      case 'Enquanto': return no('ciclo enquanto', 'repetição', [no('condição', '', [expr(c.condicao)]), bloco(c.corpo, 'corpo')]);
      case 'Destilar': return no('destilar', 'repetição', [no('vezes', '', [expr(c.quantidade)]), bloco(c.corpo, 'corpo')]);
      case 'Bloco': return bloco(c);
      default: return no(c.kind, '');
    }
  };
  return no('Programa', 'AST', [
    ast.globais.length && no('Globais', `${ast.globais.length} declaração(ões)`, ast.globais.map(cmd)),
    ast.principal && bloco(ast.principal, 'ritual principal'),
  ]);
}

export class VisorArvore {
  constructor(tela, aoClicarToken) {
    this.tela = tela;
    this.aoClicarToken = aoClicarToken;
    this.zoom = 1;
    this.recolhidos = new Set();
    this.selecionado = null;
    this.raiz = null;
    this.arrastou = false;
    tela.addEventListener('wheel', e => this.rodarMouse(e), { passive: false });
    tela.addEventListener('pointerdown', e => this.iniciarArraste(e));
    tela.addEventListener('click', e => {
      if (this.arrastou) { this.arrastou = false; return; }   // fim de um arraste, não um clique
      const g = e.target.closest('[data-caminho]');
      if (!g) return;
      const no = this.indice.get(g.dataset.caminho);
      if (!no) return;
      if (no.filhos?.length) {   // nó interno: recolhe ou expande
        if (this.recolhidos.has(no.caminho)) this.recolhidos.delete(no.caminho);
        else this.recolhidos.add(no.caminho);
        this.desenhar();
      } else if (no.token) {   // folha: seleciona e mostra o token no editor
        this.selecionado = no.caminho;
        this.desenhar();
        this.aoClicarToken(no.token);
      }
    });
  }

  mostrarDerivacao(arvore, opcoes) {
    this.raiz = arvore ? daDerivacao(arvore, opcoes) : null;
    this.desenhar();
  }
  mostrarAst(ast) {
    this.raiz = ast ? daAst(ast) : null;
    this.desenhar();
  }
  limparRecolhidos() { this.recolhidos.clear(); }

  /** Rola a tela para mostrar a raiz da árvore (topo, centralizada). */
  centralizarRaiz() {
    if (!this.raiz) return;
    // Zoom inicial: cabe na largura quando possível, sem ficar ilegível.
    this.zoom = Math.max(0.75, Math.min(1, (this.tela.clientWidth - 20) / this.dimensoes.largura));
    this.aplicarZoom();
    this.tela.scrollTop = 0;
    this.tela.scrollLeft = Math.max(0, this.raiz.x * this.zoom - this.tela.clientWidth / 2);
  }

  ajustar() {
    if (!this.dimensoes) return;
    this.zoom = Math.max(ZOOM_MIN, Math.min(1.25, (this.tela.clientWidth - 20) / this.dimensoes.largura));
    this.aplicarZoom();
  }

  /**
   * Multiplica o zoom por `fator`, mantendo parado o ponto da tela (mx, my),
   * em pixels relativos ao painel. Sem ponto, usa o centro do painel (botões − e +).
   */
  ampliar(fator, mx = this.tela.clientWidth / 2, my = this.tela.clientHeight / 2) {
    if (!this.dimensoes) return;
    const antes = this.zoom, depois = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, antes * fator));
    if (depois === antes) return;
    const cx = (this.tela.scrollLeft + mx) / antes, cy = (this.tela.scrollTop + my) / antes;
    this.zoom = depois;
    this.aplicarZoom();
    this.tela.scrollLeft = cx * depois - mx;
    this.tela.scrollTop = cy * depois - my;
  }

  /** Roda do mouse ou pinça do touchpad: zoom em torno do cursor. */
  rodarMouse(e) {
    if (!this.dimensoes) return;
    e.preventDefault();
    const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * this.tela.clientHeight : e.deltaY;
    const r = this.tela.getBoundingClientRect();
    this.ampliar(Math.exp(-pixels * 0.002), e.clientX - r.left, e.clientY - r.top);
  }

  /** Arrastar com o botão esquerdo move a árvore; um clique sem movimento continua valendo. */
  iniciarArraste(e) {
    this.arrastou = false;
    if (e.button !== 0 || !this.dimensoes) return;
    const r = this.tela.getBoundingClientRect();
    // Clique nas barras de rolagem: deixa o navegador tratar.
    if (e.clientX - r.left >= this.tela.clientWidth || e.clientY - r.top >= this.tela.clientHeight) return;
    const inicio = { x: e.clientX, y: e.clientY, esquerda: this.tela.scrollLeft, topo: this.tela.scrollTop };
    const mover = ev => {
      const dx = ev.clientX - inicio.x, dy = ev.clientY - inicio.y;
      if (!this.arrastou) {
        if (Math.hypot(dx, dy) < LIMIAR_ARRASTE) return;
        this.arrastou = true;
        this.tela.setPointerCapture(e.pointerId);
        this.tela.classList.add('arrastando');
      }
      this.tela.scrollLeft = inicio.esquerda - dx;
      this.tela.scrollTop = inicio.topo - dy;
    };
    const soltar = () => {
      this.tela.removeEventListener('pointermove', mover);
      this.tela.removeEventListener('pointerup', soltar);
      this.tela.removeEventListener('pointercancel', soltar);
      this.tela.classList.remove('arrastando');
    };
    this.tela.addEventListener('pointermove', mover);
    this.tela.addEventListener('pointerup', soltar);
    this.tela.addEventListener('pointercancel', soltar);
  }

  /** Aplica o zoom só redimensionando o SVG (sem redesenhar os nós). */
  aplicarZoom() {
    const svg = this.tela.querySelector('svg');
    if (!svg || !this.dimensoes) return;
    const z = this.zoom;
    // O SVG ocupa pelo menos o painel inteiro, para a pauta cobrir todo o fundo.
    const w = Math.max(this.dimensoes.largura, this.tela.clientWidth / z);
    const h = Math.max(this.dimensoes.altura, this.tela.clientHeight / z);
    svg.setAttribute('width', w * z);
    svg.setAttribute('height', h * z);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const fundo = svg.querySelector('.fundo');
    fundo.setAttribute('width', w);
    fundo.setAttribute('height', h);
  }

  desenhar() {
    this.indice = new Map();
    if (!this.raiz) {
      this.tela.innerHTML = '<p class="vazio-painel">Há erros léxicos, então a análise sintática não foi executada e não há árvore. Corrija os símbolos destacados no editor.</p>';
      this.dimensoes = null;
      return;
    }
    const medir = no => {
      no.largura = Math.max(largura(no.rotulo), no.sub ? largura(no.sub) * 0.84 : 0) + 20;
      const filhos = this.recolhidos.has(no.caminho) ? [] : (no.filhos ?? []);
      filhos.forEach(medir);
      no.visiveis = filhos;
      const soma = filhos.reduce((s, f) => s + f.larguraSubarvore, 0) + ESPACO_X * Math.max(0, filhos.length - 1);
      no.larguraSubarvore = Math.max(no.largura, soma);
    };
    let profundidade = 0;
    const posicionar = (no, x0, nivel) => {
      this.indice.set(no.caminho, no);
      profundidade = Math.max(profundidade, nivel);
      // Topo em 28 + 72n: o trecho horizontal das arestas (y = 84 + 72n) fica no meio
      // de duas linhas da pauta de 24 px, sem se confundir com elas.
      no.y = 28 + nivel * DISTANCIA_Y;
      if (!no.visiveis.length) { no.x = x0 + no.larguraSubarvore / 2; return; }
      const soma = no.visiveis.reduce((s, f) => s + f.larguraSubarvore, 0) + ESPACO_X * (no.visiveis.length - 1);
      let x = x0 + (no.larguraSubarvore - soma) / 2;
      for (const f of no.visiveis) { posicionar(f, x, nivel + 1); x += f.larguraSubarvore + ESPACO_X; }
      no.x = (no.visiveis[0].x + no.visiveis.at(-1).x) / 2;
    };
    medir(this.raiz);
    posicionar(this.raiz, 10, 0);
    const larguraTotal = this.raiz.larguraSubarvore + 20, alturaTotal = 28 + profundidade * DISTANCIA_Y + ALTURA + 24;
    this.dimensoes = { largura: larguraTotal, altura: alturaTotal };

    let arestas = '', nos = '';
    const visitar = no => {
      for (const f of no.visiveis) {
        const y1 = no.y + ALTURA, y2 = f.y, meio = (y1 + y2) / 2;
        arestas += `<path d="M${no.x},${y1} V${meio} H${f.x} V${y2}"/>`;   // aresta ortogonal
        visitar(f);
      }
      const recolhido = this.recolhidos.has(no.caminho) && no.filhos?.length;
      const x = no.x - no.largura / 2;
      const dica = [no.dica, recolhido ? 'Recolhido — clique para expandir.' : no.filhos?.length ? 'Clique para recolher.' : '']
        .filter(Boolean).join('\n');
      nos += `<g class="no ${no.classe}${recolhido ? ' recolhido' : ''}${this.selecionado === no.caminho ? ' selecionado' : ''}" data-caminho="${no.caminho}" transform="translate(${x},${no.y})">` +
        `<rect width="${no.largura}" height="${ALTURA}" rx="2"/>` +
        `<text x="${no.largura / 2}" y="${no.sub ? 17 : 25}" class="rotulo">${escapar(no.rotulo)}</text>` +
        (no.sub ? `<text x="${no.largura / 2}" y="32" class="sub">${escapar(no.sub)}</text>` : '') +
        (recolhido ? `<text x="${no.largura - 4}" y="-4" class="mais">+${no.filhos.length}</text>` : '') +
        (dica ? `<title>${escapar(dica)}</title>` : '') + '</g>';
    };
    visitar(this.raiz);
    // Redesenhar (por exemplo, ao recolher um nó) preserva a posição de rolagem.
    const { scrollLeft, scrollTop } = this.tela;
    this.tela.innerHTML = '<svg role="img" aria-label="Árvore sintática">' +
      '<defs><pattern id="pauta" width="24" height="24" patternUnits="userSpaceOnUse"><path class="pauta" d="M0 23.5H24"/></pattern></defs>' +
      '<rect class="fundo" fill="url(#pauta)"/>' +
      `<g class="arestas">${arestas}</g><g>${nos}</g></svg>`;
    this.aplicarZoom();
    this.tela.scrollLeft = scrollLeft;
    this.tela.scrollTop = scrollTop;
  }
}
