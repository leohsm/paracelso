/**
 * Editor de código com realce de sintaxe e marcação de erros.
 * Um <textarea> transparente fica sobre um <pre> que mostra o texto colorido;
 * os dois usam a mesma fonte e a rolagem é sincronizada.
 */
const TIPOS_DADO = new Set(['terra', 'agua', 'eter', 'luz']);
const BOOLEANOS = new Set(['verdadeiro', 'falso', 'ativo', 'inativo']);
const DELIMITADORES = new Set(['(', ')', '{', '}', ';', ',']);
const RECUO = '    ';

export const escapar = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function classeDoToken(tipo) {
  if (tipo === 'IDENTIFICADOR') return 'tk-id';
  if (tipo === 'INTEIRO' || tipo === 'REAL') return 'tk-num';
  if (tipo === 'TEXTO') return 'tk-str';
  if (tipo === 'INVALIDO') return 'tk-inv';
  if (TIPOS_DADO.has(tipo)) return 'tk-tipo';
  if (BOOLEANOS.has(tipo)) return 'tk-bool';
  if (/^[a-z]+$/.test(tipo)) return 'tk-kw';
  return DELIMITADORES.has(tipo) ? 'tk-del' : 'tk-op';
}

export class Editor {
  constructor({ area, calha, realce }, aoMudar, aoMoverCursor) {
    this.area = area; this.calha = calha; this.realce = realce;
    this.aoMudar = aoMudar; this.aoMoverCursor = aoMoverCursor;
    this.analise = null;
    area.addEventListener('input', () => this.aoMudar(this.texto));
    area.addEventListener('scroll', () => this.sincronizarRolagem());
    area.addEventListener('keydown', e => this.teclas(e));
    for (const evento of ['keyup', 'click', 'select', 'focus']) area.addEventListener(evento, () => this.informarCursor());
    calha.addEventListener('click', e => {
      const linha = e.target.closest('[data-linha]');
      if (linha) this.irPara(Number(linha.dataset.linha), 1, 0);
    });
  }

  get texto() { return this.area.value; }
  set texto(valor) {
    this.area.value = valor;
    this.area.scrollTop = 0; this.area.scrollLeft = 0;
    this.aoMudar(valor);
  }

  alturaLinha() { return parseFloat(getComputedStyle(this.area).lineHeight) || 20; }

  sincronizarRolagem() {
    const { scrollTop, scrollLeft } = this.area;
    this.realce.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    this.calha.firstElementChild?.style.setProperty('transform', `translateY(${-scrollTop}px)`);
  }

  /** Converte posição (linha, coluna) do lexer em índice do texto. */
  indice(linha, coluna) {
    const linhas = this.texto.split('\n');
    let i = 0;
    for (let l = 1; l < Math.min(linha, linhas.length + 1); l++) i += linhas[l - 1].length + 1;
    return Math.min(i + coluna - 1, this.texto.length);
  }

  irPara(linha, coluna, comprimento = 0) {
    const inicio = this.indice(linha, coluna);
    this.area.focus();
    this.area.setSelectionRange(inicio, inicio + comprimento);
    const lh = this.alturaLinha();
    const alvo = (linha - 1) * lh;
    if (alvo < this.area.scrollTop || alvo > this.area.scrollTop + this.area.clientHeight - 2 * lh) {
      this.area.scrollTop = Math.max(0, alvo - this.area.clientHeight / 3);
    }
    this.informarCursor();
  }

  informarCursor() {
    const antes = this.texto.slice(0, this.area.selectionStart).split('\n');
    this.destacarLinhaAtual(antes.length);
    this.aoMoverCursor?.(antes.length, antes.at(-1).length + 1);
  }

  /** Fundo ouro-fundo na linha do cursor (e no seu número), sem redesenhar o realce. */
  destacarLinhaAtual(linha = this.linhaAtual) {
    this.linhaAtual = linha;
    this.realce.querySelector('.linha.atual')?.classList.remove('atual');
    this.calha.querySelector('.num.atual')?.classList.remove('atual');
    this.realce.children[linha - 1]?.classList.add('atual');
    this.calha.firstElementChild?.children[linha - 1]?.classList.add('atual');
  }

  inserir(texto) {
    // execCommand preserva o desfazer (Ctrl+Z) do navegador; setRangeText é a alternativa.
    if (!document.execCommand('insertText', false, texto)) {
      this.area.setRangeText(texto, this.area.selectionStart, this.area.selectionEnd, 'end');
      this.aoMudar(this.texto);
    }
  }

  teclas(e) {
    const { selectionStart: ini, selectionEnd: fim, value } = this.area;
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (e.shiftKey) {
        const inicioLinha = value.lastIndexOf('\n', ini - 1) + 1;
        const espacos = value.slice(inicioLinha, inicioLinha + RECUO.length).match(/^ */)[0].length;
        if (espacos) {
          this.area.setSelectionRange(inicioLinha, inicioLinha + espacos);
          this.inserir('');
          this.area.setSelectionRange(Math.max(inicioLinha, ini - espacos), Math.max(inicioLinha, fim - espacos));
        }
      } else this.inserir(RECUO);
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      const inicioLinha = value.lastIndexOf('\n', ini - 1) + 1;
      const atual = value.slice(inicioLinha, ini);
      let recuo = atual.match(/^[ \t]*/)[0];
      if (/\{\s*$/.test(atual)) recuo += RECUO;
      this.inserir('\n' + recuo);
    } else if (e.key === '}' && ini === fim) {
      const inicioLinha = value.lastIndexOf('\n', ini - 1) + 1;
      const atual = value.slice(inicioLinha, ini);
      if (/^ {4,}$/.test(atual)) {
        e.preventDefault();
        this.area.setSelectionRange(ini - RECUO.length, ini);
        this.inserir('}');
      }
    }
  }

  /** Redesenha o realce a partir do resultado da compilação. */
  marcar(resultado) {
    this.analise = resultado;
    const texto = this.texto;
    const n = texto.length;
    const base = new Array(n).fill('');
    const extra = new Array(n).fill('');
    const inicioLinha = [0];
    for (let i = 0; i < n; i++) if (texto[i] === '\n') inicioLinha.push(i + 1);
    const posicao = t => (inicioLinha[t.linha - 1] ?? n) + t.coluna - 1;
    const pintar = (vetor, ini, fim, classe, somar = false) => {
      for (let i = Math.max(0, ini); i < Math.min(n, fim); i++) vetor[i] = somar && vetor[i] ? `${vetor[i]} ${classe}` : classe;
    };

    // Comentários: tudo que não é espaço e não pertence a um token.
    for (let i = 0; i < n; i++) if (!/\s/.test(texto[i])) base[i] = 'tk-com';
    for (const t of resultado.tokens) {
      if (t.tipo !== 'EOF') pintar(base, posicao(t), posicao(t) + t.lexema.length, classeDoToken(t.tipo));
    }
    for (const t of resultado.descartados) pintar(extra, posicao(t), posicao(t) + t.lexema.length, 'tk-desc', true);

    const linhasErro = new Map();     // linha -> { classe, mensagens }
    const marcadores = new Map();     // índice do texto -> dica (símbolo provavelmente ausente)
    const registrarLinha = (linha, classe, mensagem) => {
      const l = Math.min(linha, inicioLinha.length);
      const atual = linhasErro.get(l) ?? { classe: 'aviso', mensagens: [] };
      if (classe === 'erro') atual.classe = 'erro';
      atual.mensagens.push(mensagem);
      linhasErro.set(l, atual);
    };
    for (const erro of resultado.erros) {
      const t = erro.token;
      const classe = erro.etapa === 'semântico' ? 'sub-sem' : 'sub-erro';
      if (erro.etapa === 'léxico') pintar(base, posicao(t), posicao(t) + t.lexema.length, 'tk-inv');
      if (t.tipo === 'EOF' || !t.lexema) marcadores.set(n, 'Erro no fim do arquivo');
      else pintar(extra, posicao(t), posicao(t) + t.lexema.length, classe, true);
      registrarLinha(t.linha, erro.etapa === 'semântico' ? 'aviso' : 'erro', erro.message);
      const a = erro.anterior;
      if (a && a.tipo !== 'EOF' && a.linha < t.linha) {
        const dica = `Esperado ${erro.esperado} após "${a.lexema}"?`;
        marcadores.set(posicao(a) + a.lexema.length, dica);
        registrarLinha(a.linha, 'erro', dica);
      }
    }

    let html = '', linha = 1, i = 0;
    const abrirLinha = l => `<div class="linha ${linhasErro.get(l)?.classe ?? ''}">`;
    const marcador = k => (marcadores.has(k) ? `<span class="marca-fim" title="${escapar(marcadores.get(k))}"> </span>` : '');
    html += abrirLinha(1);
    while (i <= n) {
      if (i === n || texto[i] === '\n') {
        html += marcador(i) + '</div>';
        if (i === n) break;
        linha++; i++;
        html += abrirLinha(linha);
        continue;
      }
      html += marcador(i);
      let j = i + 1;
      const classe = `${base[i]} ${extra[i]}`.trim();
      while (j < n && texto[j] !== '\n' && !marcadores.has(j) && `${base[j]} ${extra[j]}`.trim() === classe) j++;
      const trecho = escapar(texto.slice(i, j));
      html += classe ? `<span class="${classe}">${trecho}</span>` : trecho;
      i = j;
    }
    this.realce.innerHTML = html;

    let numeros = '';
    for (let l = 1; l <= inicioLinha.length; l++) {
      const info = linhasErro.get(l);
      numeros += info
        ? `<div class="num ${info.classe}" data-linha="${l}" title="${escapar(info.mensagens.join('\n'))}">${l}</div>`
        : `<div class="num" data-linha="${l}">${l}</div>`;
    }
    this.calha.innerHTML = `<div>${numeros}</div>`;
    this.destacarLinhaAtual();
    this.sincronizarRolagem();
  }
}
