/**
 * Ferramentas para gramáticas LL(1): leitura da BNF, conjuntos FIRST e FOLLOW,
 * conjuntos de seleção, tabela preditiva, conflitos e recursão à esquerda.
 * Não depende de Node.js; também é usado pela interface gráfica.
 */
export const EPSILON = 'ε';
export const FIM = 'EOF';

const SIMBOLO = /<[^<>\s]+>|"(?:[^"\\]|\\.)*"|\||[^\s|"]+/g;

/** Lê o formato usado em docs/gramatica.bnf. `<vazio>` e `""` representam ε. */
export function lerGramatica(texto) {
  const producoes = [], ordem = [], descricao = [];
  let atual = null, inicioDescricao = true;
  texto.split(/\r?\n/).forEach((bruta, indice) => {
    const linha = bruta.trim();
    if (linha.startsWith('#')) {
      if (inicioDescricao) descricao.push(linha.replace(/^#\s?/, ''));
      return;
    }
    if (!linha) return;
    inicioDescricao = false;
    let corpo;
    const regra = linha.match(/^(<[^<>\s]+>)\s*::=(.*)$/);
    if (regra) {
      atual = regra[1]; corpo = regra[2];
      if (!ordem.includes(atual)) ordem.push(atual);
    } else if (linha.startsWith('|') && atual) corpo = linha.slice(1);
    else throw new Error(`Linha ${indice + 1} da gramática não reconhecida: ${linha}`);
    let alternativa = [];
    const fechar = () => { producoes.push({ esquerda: atual, direita: alternativa }); alternativa = []; };
    for (const simbolo of corpo.match(SIMBOLO) ?? []) {
      if (simbolo === '|') fechar();
      else if (simbolo === '<vazio>' || simbolo === '""') continue;
      else if (simbolo.startsWith('"')) alternativa.push(simbolo.slice(1, -1));
      else alternativa.push(simbolo);
    }
    fechar();
  });
  const naoTerminais = new Set(ordem.filter(n => n !== '<vazio>'));
  const usadas = producoes.filter(p => p.esquerda !== '<vazio>');
  const terminais = new Set();
  for (const p of usadas) {
    for (const s of p.direita) {
      if (s.startsWith('<') && s.endsWith('>') && s.length > 2) {
        if (!naoTerminais.has(s)) throw new Error(`Não terminal sem regra: ${s}`);
      } else terminais.add(s);
    }
  }
  usadas.forEach((p, i) => { p.indice = i + 1; });
  return { producoes: usadas, naoTerminais, terminais, inicial: [...naoTerminais][0], descricao };
}

export const ehNaoTerminal = (g, simbolo) => g.naoTerminais.has(simbolo);

/** FIRST de uma sequência de símbolos. */
export function primeirosDe(g, primeiros, sequencia) {
  const resultado = new Set();
  for (const simbolo of sequencia) {
    if (!ehNaoTerminal(g, simbolo)) { resultado.add(simbolo); return resultado; }
    const p = primeiros.get(simbolo);
    for (const t of p) if (t !== EPSILON) resultado.add(t);
    if (!p.has(EPSILON)) return resultado;
  }
  resultado.add(EPSILON);
  return resultado;
}

/** Calcula FIRST, FOLLOW, seleção, tabela, conflitos e recursão à esquerda. */
export function analisarLL1(g) {
  const primeiros = new Map([...g.naoTerminais].map(n => [n, new Set()]));
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const p of g.producoes) {
      const alvo = primeiros.get(p.esquerda), antes = alvo.size;
      primeirosDe(g, primeiros, p.direita).forEach(t => alvo.add(t));
      if (alvo.size !== antes) mudou = true;
    }
  }

  const seguintes = new Map([...g.naoTerminais].map(n => [n, new Set()]));
  seguintes.get(g.inicial).add(FIM);
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const p of g.producoes) {
      p.direita.forEach((simbolo, i) => {
        if (!ehNaoTerminal(g, simbolo)) return;
        const alvo = seguintes.get(simbolo), antes = alvo.size;
        const resto = primeirosDe(g, primeiros, p.direita.slice(i + 1));
        resto.forEach(t => { if (t !== EPSILON) alvo.add(t); });
        if (resto.has(EPSILON)) seguintes.get(p.esquerda).forEach(t => alvo.add(t));
        if (alvo.size !== antes) mudou = true;
      });
    }
  }

  const selecao = g.producoes.map(p => {
    const f = primeirosDe(g, primeiros, p.direita), s = new Set([...f].filter(t => t !== EPSILON));
    if (f.has(EPSILON)) seguintes.get(p.esquerda).forEach(t => s.add(t));
    return s;
  });

  const tabela = new Map([...g.naoTerminais].map(n => [n, new Map()]));
  g.producoes.forEach((p, i) => {
    for (const t of selecao[i]) {
      const linha = tabela.get(p.esquerda);
      if (!linha.has(t)) linha.set(t, []);
      linha.get(t).push(p.indice);
    }
  });

  const conflitos = [];
  for (const n of g.naoTerminais) {
    const prods = g.producoes.filter(p => p.esquerda === n);
    for (let a = 0; a < prods.length; a++) {
      for (let b = a + 1; b < prods.length; b++) {
        const sa = selecao[prods[a].indice - 1], sb = selecao[prods[b].indice - 1];
        const comuns = [...sa].filter(t => sb.has(t));
        if (!comuns.length) continue;
        const anulavel = [prods[a], prods[b]].some(p => primeirosDe(g, primeiros, p.direita).has(EPSILON));
        conflitos.push({
          naoTerminal: n, producoes: [prods[a].indice, prods[b].indice], terminais: comuns,
          tipo: anulavel ? 'FIRST/FOLLOW' : 'FIRST/FIRST',
        });
      }
    }
  }

  return {
    primeiros, seguintes, selecao, tabela, conflitos,
    recursaoEsquerda: recursaoEsquerda(g, primeiros),
    ll1: conflitos.length === 0,
  };
}

/** Não terminais A tais que A ⇒+ A α (direta ou indireta, inclusive após prefixos anuláveis). */
function recursaoEsquerda(g, primeiros) {
  const arestas = new Map([...g.naoTerminais].map(n => [n, new Set()]));
  for (const p of g.producoes) {
    for (const s of p.direita) {
      if (!ehNaoTerminal(g, s)) break;
      arestas.get(p.esquerda).add(s);
      if (!primeiros.get(s).has(EPSILON)) break;
    }
  }
  const resultado = [];
  for (const n of g.naoTerminais) {
    const direta = g.producoes.some(p => p.esquerda === n && p.direita[0] === n);
    const visitados = new Set(), pilha = [...arestas.get(n)];
    let ciclo = false;
    while (pilha.length && !ciclo) {
      const atual = pilha.pop();
      if (atual === n) ciclo = true;
      else if (!visitados.has(atual)) { visitados.add(atual); pilha.push(...arestas.get(atual)); }
    }
    if (ciclo) resultado.push({ naoTerminal: n, direta });
  }
  return resultado;
}

export const formatarSimbolo = (g, s) =>
  ehNaoTerminal(g, s) || /^[A-Z]+$/.test(s) ? s : `"${s}"`;
export const formatarProducao = (g, p) =>
  `${p.esquerda} ::= ${p.direita.length ? p.direita.map(s => formatarSimbolo(g, s)).join(' ') : EPSILON}`;
export const formatarConjunto = conjunto => `{ ${[...conjunto].join(', ')} }`;

/** Relatório textual usado pela linha de comando (opção --ll1). */
export function relatorioLL1(texto) {
  const g = lerGramatica(texto), r = analisarLL1(g), linhas = [];
  if (g.descricao.length) linhas.push(...g.descricao, '');
  linhas.push(`Produções: ${g.producoes.length}; não terminais: ${g.naoTerminais.size}; terminais: ${g.terminais.size}.`, '');
  linhas.push('FIRST e FOLLOW:');
  for (const n of g.naoTerminais) {
    linhas.push(`  ${n}`, `    FIRST  = ${formatarConjunto(r.primeiros.get(n))}`, `    FOLLOW = ${formatarConjunto(r.seguintes.get(n))}`);
  }
  linhas.push('', 'Conjuntos de seleção:');
  g.producoes.forEach((p, i) => linhas.push(`  ${String(p.indice).padStart(3)}. ${formatarProducao(g, p)}   ${formatarConjunto(r.selecao[i])}`));
  linhas.push('');
  if (r.recursaoEsquerda.length) {
    linhas.push('Recursão à esquerda:');
    r.recursaoEsquerda.forEach(x => linhas.push(`  ${x.naoTerminal} (${x.direta ? 'direta' : 'indireta'})`));
    linhas.push('');
  }
  if (r.ll1) linhas.push('Resultado: a gramática é LL(1); a tabela preditiva não tem conflitos.');
  else {
    linhas.push(`Resultado: a gramática NÃO é LL(1); ${r.conflitos.length} conflito(s):`);
    for (const c of r.conflitos) {
      linhas.push(`  ${c.tipo} em ${c.naoTerminal}, produções ${c.producoes.join(' e ')}, com ${formatarConjunto(c.terminais)}`);
    }
  }
  return { texto: linhas.join('\n') + '\n', ll1: r.ll1 };
}
