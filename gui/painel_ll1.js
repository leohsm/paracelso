/**
 * Painel "Gramática LL(1)": mostra cada etapa da transformação da gramática,
 * com FIRST, FOLLOW, conjuntos de seleção, tabela preditiva, conflitos e os
 * conjuntos de sincronização usados pelo modo pânico.
 */
import { lerGramatica, analisarLL1, formatarProducao, formatarSimbolo, EPSILON } from '../src/ll1.js';
import { Sincronizacao } from '../src/recuperacao.js';
import { escapar } from './editor.js';

const NOMES = {
  'docs/ll1/etapa1_original.bnf': 'Etapa 1 — gramática original',
  'docs/ll1/etapa2_precedencia.bnf': 'Etapa 2 — precedência de operadores',
  'docs/ll1/etapa3_sem_recursao.bnf': 'Etapa 3 — sem recursão à esquerda',
  'docs/gramatica.bnf': 'Etapa 4 — fatorada (final, LL(1))',
};
const DESCRICAO_FINAL = [
  'Etapa 4 — Fatoração à esquerda.',
  'Regra aplicada: A ::= α β1 | α β2  passa a ser  A ::= α A\'  e  A\' ::= β1 | β2.',
  'Ex.: <variavel> ::= IDENTIFICADOR | IDENTIFICADOR "=" <expressao>  vira',
  '     <variavel> ::= IDENTIFICADOR <inicializacao>  e  <inicializacao> ::= "=" <expressao> | ε.',
  'O mesmo foi feito em <condicional> (<alternativa>). <saida> e <atribuicao> foram agrupadas',
  'com <verbo-saida> e <prefixo-atribuicao>, e <constante> foi incorporada em <constantes>.',
  'Esta é a gramática usada pelo parser: um método por não terminal.',
];
const conjunto = (g, c) => [...c].map(t => (t === EPSILON ? 'ε' : escapar(formatarSimbolo(g, t)))).join('  ');

export class PainelLL1 {
  constructor(elemento) {
    this.elemento = elemento;
    this.seletor = elemento.querySelector('select');
    this.saida = elemento.querySelector('.ll1-conteudo');
    this.seletor.addEventListener('change', () => this.carregar(this.seletor.value));
  }

  async iniciar() {
    let arquivos;
    try { arquivos = await (await fetch('/api/gramaticas')).json(); }
    catch { arquivos = Object.keys(NOMES); }
    this.seletor.innerHTML = arquivos.map(a => `<option value="${escapar(a)}">${escapar(NOMES[a] ?? a)}</option>`).join('');
    this.seletor.value = 'docs/gramatica.bnf';
    await this.carregar(this.seletor.value);
  }

  async carregar(arquivo) {
    try {
      const texto = await (await fetch(`/${arquivo}`)).text();
      this.mostrar(arquivo, texto);
    } catch (e) {
      this.saida.innerHTML = `<p class="erro-texto">Não foi possível carregar ${escapar(arquivo)}: ${escapar(e.message)}</p>`;
    }
  }

  mostrar(arquivo, texto) {
    const g = lerGramatica(texto), r = analisarLL1(g);
    const final = arquivo === 'docs/gramatica.bnf';
    const descricao = final ? DESCRICAO_FINAL : g.descricao;
    const emConflito = new Set(r.conflitos.flatMap(c => c.producoes));
    const celulaConflito = new Set(r.conflitos.flatMap(c => c.terminais.map(t => `${c.naoTerminal}|${t}`)));
    const terminais = [...g.terminais, 'EOF'];

    let html = `<pre class="descricao">${escapar(descricao.join('\n'))}</pre>`;
    html += r.ll1
      ? '<div class="veredito ok">A gramática é LL(1): nenhuma célula da tabela preditiva tem mais de uma produção.</div>'
      : `<div class="veredito erro">A gramática não é LL(1): ${r.conflitos.length} conflito(s)` +
        `${r.recursaoEsquerda.length ? ` e recursão à esquerda em ${r.recursaoEsquerda.length} não terminal(is)` : ''}.</div>`;

    if (r.recursaoEsquerda.length) {
      html += `<h3>Recursão à esquerda</h3><ul class="lista">${r.recursaoEsquerda
        .map(x => `<li><code>${escapar(x.naoTerminal)}</code> (${x.direta ? 'direta' : 'indireta'})</li>`).join('')}</ul>`;
    }
    if (r.conflitos.length) {
      html += `<h3>Conflitos</h3><table class="tabela"><thead><tr><th>Tipo</th><th>Não terminal</th><th>Produções</th><th>Tokens em comum</th></tr></thead><tbody>${
        r.conflitos.map(c => `<tr class="conflito"><td>${c.tipo}</td><td><code>${escapar(c.naoTerminal)}</code></td><td>${c.producoes.join(' e ')}</td><td><code>${conjunto(g, c.terminais)}</code></td></tr>`).join('')
      }</tbody></table>`;
    }

    html += `<details open><summary>Produções e conjuntos de seleção (${g.producoes.length})</summary><table class="tabela"><thead><tr><th>#</th><th>Produção</th><th>Seleção = FIRST(α), ou FIRST(α) − ε ∪ FOLLOW(A)</th></tr></thead><tbody>${
      g.producoes.map((p, i) => `<tr${emConflito.has(p.indice) ? ' class="conflito"' : ''}><td>${p.indice}</td><td><code>${escapar(formatarProducao(g, p))}</code></td><td><code>${conjunto(g, r.selecao[i])}</code></td></tr>`).join('')
    }</tbody></table></details>`;

    html += `<details><summary>FIRST e FOLLOW (${g.naoTerminais.size} não terminais)</summary><table class="tabela"><thead><tr><th>Não terminal</th><th>FIRST</th><th>FOLLOW</th></tr></thead><tbody>${
      [...g.naoTerminais].map(n => `<tr><td><code>${escapar(n)}</code></td><td><code>${conjunto(g, r.primeiros.get(n))}</code></td><td><code>${conjunto(g, r.seguintes.get(n))}</code></td></tr>`).join('')
    }</tbody></table></details>`;

    html += `<details><summary>Tabela preditiva M[A, a]</summary><p class="nota">Cada célula indica o número da produção usada quando o não terminal A está no topo e o token a é o próximo da entrada. Células com mais de um número são conflitos.</p><div class="rolagem"><table class="tabela matriz"><thead><tr><th></th>${
      terminais.map(t => `<th>${escapar(t === 'EOF' ? '$' : t)}</th>`).join('')
    }</tr></thead><tbody>${
      [...g.naoTerminais].map(n => `<tr><th><code>${escapar(n)}</code></th>${terminais.map(t => {
        const prods = r.tabela.get(n).get(t);
        return prods ? `<td${celulaConflito.has(`${n}|${t}`) ? ' class="conflito"' : ''}>${prods.join(',')}</td>` : '<td></td>';
      }).join('')}</tr>`).join('')
    }</tbody></table></div></details>`;

    if (final) {
      html += `<details><summary>Conjuntos de sincronização do modo pânico</summary><p class="nota">Usados em <code>consumirAte</code> (análogo a <code>consumeUntil</code> do código de referência). Regra geral: FIRST(A) ∪ FOLLOW(A). Ajustes da linguagem: <code>;</code> encerra o comando com erro e é consumido; um identificador só sincroniza se for seguido de <code>=</code>.</p><table class="tabela"><thead><tr><th>Ponto de captura</th><th>Conjunto</th></tr></thead><tbody>${
        Object.entries(Sincronizacao).map(([nome, c]) => `<tr><td><code>${nome}</code></td><td><code>${escapar(String(c))}</code></td></tr>`).join('')
      }</tbody></table></details>`;
    }
    this.saida.innerHTML = html;
  }
}
