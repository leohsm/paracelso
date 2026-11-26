import { compilar } from '../src/compilador.js';
import { categoria } from '../src/diagnostico.js';
import { Editor, escapar } from './editor.js';
import { VisorArvore } from './arvore.js';
import { PainelLL1 } from './painel_ll1.js';

const $ = id => document.getElementById(id);
const RASCUNHO = 'paracelso:rascunho';
const guardar = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch { /* armazenamento indisponível */ } };
const recuperar = chave => { try { return localStorage.getItem(chave); } catch { return null; } };
const NOVO_PROGRAMA = `// Novo programa Alquimia
ritual principal {
    ingrediente terra contador = 0;
    ciclo enquanto contador < 3 {
        transmutar contador = contador + 1;
    }
    mostrar("Contador:", contador);
}
`;

const estado = {
  resultado: null,
  arquivo: { nome: 'sem-titulo.alq', handle: null },
  modificado: false,
  modoArvore: 'derivacao',
  linguagemCodigo: 'c',
  temporizador: null,
};

// ---------- componentes ----------
const editor = new Editor(
  { area: $('fonte'), calha: $('calha'), realce: $('realce') },
  texto => aoEditar(texto),
  (ln, col) => { $('st-ln').textContent = ln; $('st-col').textContent = col; },
);
const arvore = new VisorArvore($('tela-arvore'), token => editor.irPara(token.linha, token.coluna, token.lexema.length));
const painelLL1 = new PainelLL1($('painel-ll1'));

// ---------- compilação ----------
function aoEditar(texto) {
  guardar(RASCUNHO, texto);
  compilarAgora(texto);
}

function compilarAgora(texto = editor.texto) {
  const r = compilar(texto);
  estado.resultado = r;
  editor.marcar(r);
  atualizarFases(r);
  atualizarStatus(texto, r);
  mostrarMensagens(r);
  mostrarRastro(r);
  // Painéis mais pesados são atualizados depois de uma pausa na digitação.
  clearTimeout(estado.temporizador);
  estado.temporizador = setTimeout(() => { mostrarTokens(r); mostrarArvore(); mostrarCodigo(); }, 150);
  return r;
}

const FASES = [
  { id: 'fase-lexico', nome: 'léxica', glifo: 'Sal' },
  { id: 'fase-sintatico', nome: 'sintática', glifo: 'Mercúrio' },
  { id: 'fase-semantico', nome: 'semântica', glifo: 'Enxofre' },
];
const NOME_ETAPA = { 'léxico': 'léxica', 'sintático': 'sintática', 'semântico': 'semântica' };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Barra de fases (tria prima) e frase de estado. */
function atualizarFases(r) {
  const alcancada = ['léxico', 'sintático', 'semântico'].indexOf(r.etapa);
  FASES.forEach((fase, i) => {
    const el = $(fase.id);
    const ok = i < alcancada || (i === alcancada && !r.erros.length);
    // A última fase concluída (semântica) acende em ouro: é a citrinitas da Obra.
    el.className = `fase ${ok ? (i === 2 ? 'obra' : 'ok') : i === alcancada ? 'falhou' : 'pendente'}`;
    const situacao = ok ? 'concluída' : i === alcancada ? 'com erros' : 'não executada';
    el.title = `${fase.glifo} — análise ${fase.nome}: ${situacao}`;
  });

  const estadoEl = $('estado');
  const tokens = r.tokens.filter(t => t.tipo !== 'EOF').length;
  if (!r.erros.length) {
    estadoEl.className = 'estado ok';
    estadoEl.innerHTML = `Programa aceito. Transmutação concluída: ${plural(tokens, 'token', 'tokens')}, nenhuma impureza.`;
    return;
  }
  estadoEl.className = 'estado erro';
  const primeiro = r.erros[0];
  const n = r.erros.length;
  let frase;
  if (r.etapa === 'léxico' && n === 1) {
    frase = `Programa rejeitado. Impureza na linha ${primeiro.token.linha}: “${escapar(primeiro.token.lexema)}” não pertence à Alquimia.`;
  } else if (r.etapa === 'semântico') {
    frase = `Sintaxe aceita, mas o programa foi rejeitado: ${plural(n, 'impureza semântica', 'impurezas semânticas')}, a primeira na linha ${primeiro.token.linha}.`;
  } else {
    frase = `Programa rejeitado: ${plural(n, 'impureza', 'impurezas')} na análise ${NOME_ETAPA[r.etapa]}, a primeira na linha ${primeiro.token.linha}.`;
  }
  if (r.descartados.length) {
    frase += `<span class="detalhe">Modo pânico: ${plural(r.descartados.length, 'token descartado', 'tokens descartados')}.</span>`;
  }
  estadoEl.innerHTML = frase;
}

function atualizarStatus(texto, r) {
  const linhas = texto.length ? texto.split('\n').length : 0;
  const tokens = r.tokens.filter(t => t.tipo !== 'EOF').length;
  $('st-linhas').textContent = linhas;
  $('st-caracteres').textContent = texto.length;
  $('st-tokens').textContent = tokens;
  $('st-erros').textContent = r.erros.length;
  $('cont-tokens').textContent = tokens;
  const contErros = $('cont-erros');
  contErros.textContent = r.erros.length;
  contErros.classList.toggle('erro', r.erros.length > 0);
  $('cont-sinc').textContent = r.rastro.filter(l => l.startsWith('*** <')).length;
}

const GLIFO_ETAPA = { 'léxico': 'g-sal', 'sintático': 'g-mercurio', 'semântico': 'g-enxofre' };

function mostrarMensagens(r) {
  const lista = $('lista-mensagens');
  const tokens = r.tokens.filter(t => t.tipo !== 'EOF').length;
  if (!r.erros.length) {
    lista.innerHTML = `<div class="resumo ok">Programa aceito: as análises léxica, sintática e semântica terminaram sem erros.</div>
      <p class="nota">${plural(tokens, 'token reconhecido', 'tokens reconhecidos')}. <b>Executar</b> (F6) roda o programa no navegador; <b>Gerar executável</b> (F7) compila o código C com o gcc.</p>`;
    return;
  }
  let html = `<div class="resumo erro">Programa rejeitado na análise ${NOME_ETAPA[r.etapa]}: ${plural(r.erros.length, 'erro', 'erros')}.</div>`;
  if (r.etapa === 'sintático' && r.descartados.length) {
    html += `<p class="nota">O modo pânico descartou ${plural(r.descartados.length, 'token', 'tokens')} (riscados no editor) para continuar a análise. Detalhes na aba <b>Modo pânico</b>.</p>`;
  } else if (r.etapa === 'léxico') {
    html += '<p class="nota">Com erros léxicos, a análise sintática não é executada. Corrija os símbolos destacados no editor.</p>';
  }
  html += r.erros.map((e, i) => `<button class="msg" data-indice="${i}" title="Ir para o erro no código">
      <svg class="glifo" aria-hidden="true"><use href="#${GLIFO_ETAPA[e.etapa]}"/></svg>
      <span class="pos"><small>${escapar(e.etapa)}</small>Ln ${e.token.linha} · Col ${e.token.coluna}</span>
      <span class="texto">${escapar(e.message.replace(/^Erro \S+ na linha \d+, coluna \d+: /, ''))}</span>
    </button>`).join('');
  lista.innerHTML = html;
}
$('lista-mensagens').addEventListener('click', e => {
  const item = e.target.closest('.msg');
  if (!item) return;
  const { token } = estado.resultado.erros[item.dataset.indice];
  editor.irPara(token.linha, token.coluna, token.tipo === 'EOF' ? 0 : token.lexema.length);
});

function mostrarRastro(r) {
  const alvo = $('rastro');
  if (r.etapa === 'léxico') {
    alvo.innerHTML = '<p class="vazio-painel">A análise sintática não foi executada porque há erros léxicos.</p>';
    return;
  }
  if (!r.rastro.length) {
    alvo.innerHTML = '<p class="vazio-painel">Nenhuma sincronização foi necessária: o parser não encontrou erros sintáticos.</p>';
    return;
  }
  alvo.innerHTML = r.rastro.map(linha => {
    const t = linha.trim();
    const classe = t.startsWith('*** Encontrei') ? 'fim' : t.startsWith('***') ? 'metodo'
      : t.startsWith('Conjunto') ? 'conjunto' : t.startsWith('Ignorando') ? 'ignorando'
      : t.startsWith('Encontrado') ? 'encontrado' : t.startsWith('";"') ? 'ponto'
      : t.startsWith('(erro não') ? 'omitido' : 'mensagem';
    return `<div class="${classe}">${escapar(classe === 'mensagem' ? t : linha)}</div>`;
  }).join('');
}

function mostrarTokens(r) {
  $('corpo-tokens').innerHTML = r.tokens.filter(t => t.tipo !== 'EOF').map((t, i) =>
    `<tr data-indice="${i}"><td>${i + 1}</td><td>${escapar(t.lexema)}</td><td>${escapar(categoria(t.tipo))}</td>` +
    `<td>${escapar(t.tipo)}</td><td>${t.linha}</td><td>${t.coluna}</td></tr>`).join('') ||
    '<tr><td colspan="6" class="vazio-painel">Nenhum token reconhecido.</td></tr>';
}
$('corpo-tokens').addEventListener('click', e => {
  const linha = e.target.closest('tr[data-indice]');
  if (!linha) return;
  const t = estado.resultado.tokens[linha.dataset.indice];
  editor.irPara(t.linha, t.coluna, t.lexema.length);
});

function mostrarArvore() {
  const r = estado.resultado;
  if (estado.modoArvore === 'ast') {
    if (r.erros.length) {
      $('tela-arvore').innerHTML = '<p class="vazio-painel">A AST é exibida quando o programa é aceito. Com erros, use a árvore de <b>Derivação</b>, que mostra os nós de erro do modo pânico.</p>';
      return;
    }
    arvore.mostrarAst(r.ast);
  } else {
    arvore.mostrarDerivacao(r.arvore, { ocultarVazio: $('op-vazio').checked, compactar: $('op-compactar').checked });
  }
  if (estado.centralizarArvore) {
    estado.centralizarArvore = false;
    arvore.centralizarRaiz();
  }
}

function mostrarCodigo() {
  const r = estado.resultado;
  const codigo = estado.linguagemCodigo === 'c' ? r.codigoC : r.codigo;
  $('codigo-gerado').textContent = codigo ?? 'O código é gerado quando o programa é aceito por todas as análises.';
}

// ---------- execução ----------
function abrirAba(painel, aba) {
  const p = $(painel);
  p.querySelectorAll(':scope > .abas [data-aba]').forEach(b => {
    b.classList.toggle('ativa', b.dataset.aba === aba);
    b.setAttribute('aria-selected', String(b.dataset.aba === aba));
  });
  p.querySelectorAll(':scope > .conteudo').forEach(c => c.classList.toggle('ativo', c.dataset.conteudo === aba));
}
document.querySelectorAll('.abas [data-aba]').forEach(b => b.setAttribute('aria-selected', String(b.classList.contains('ativa'))));
document.querySelectorAll('.painel:has(> .abas)').forEach(painel => {
  painel.querySelector(':scope > .abas').addEventListener('click', e => {
    const b = e.target.closest('[data-aba]');
    if (b) abrirAba(painel.id, b.dataset.aba);
  });
});

function exigirAceito() {
  const r = compilarAgora();
  if (r.erros.length) {
    abrirAba('painel-inferior', 'mensagens');
    piscarFaixa();
    return null;
  }
  return r;
}

function executarJs() {
  const r = exigirAceito();
  if (!r) return;
  abrirAba('painel-inferior', 'saida');
  const saida = $('saida');
  saida.innerHTML = '<div class="saida-titulo">Executando o JavaScript gerado…</div>';
  const fonte = `const linhas = [];
const meuConsole = { log: (...a) => { if (linhas.length < 5000) linhas.push(a.map(String).join(' ')); } };
try { (function (console) { ${r.codigo} })(meuConsole); postMessage({ linhas }); }
catch (e) { postMessage({ linhas, erro: String(e) }); }`;
  const url = URL.createObjectURL(new Blob([fonte], { type: 'text/javascript' }));
  const worker = new Worker(url);
  const inicio = performance.now();
  const limite = setTimeout(() => {
    worker.terminate();
    URL.revokeObjectURL(url);
    saida.innerHTML = '<div class="saida-titulo erro-texto">Tempo esgotado (3 s): a execução foi interrompida. Verifique se há um laço infinito.</div>';
  }, 3000);
  worker.onmessage = ({ data }) => {
    clearTimeout(limite);
    worker.terminate();
    URL.revokeObjectURL(url);
    const ms = (performance.now() - inicio).toFixed(0);
    saida.innerHTML = `<div class="saida-titulo">Saída do programa (JavaScript no navegador, ${ms} ms):</div>` +
      `<pre class="saida-programa">${escapar(data.linhas.join('\n')) || '(sem saída)'}</pre>` +
      (data.erro ? `<p class="erro-texto">Erro de execução: ${escapar(data.erro)}</p>` : '');
  };
}

async function executarGcc() {
  const r = exigirAceito();
  if (!r) return;
  abrirAba('painel-inferior', 'saida');
  const saida = $('saida');
  saida.innerHTML = '<div class="saida-titulo">Traduzindo para C e compilando com gcc…</div>';
  try {
    const resposta = await fetch('/api/executar-c', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: r.codigoC }),
    });
    const { compilacao, execucao, erro } = await resposta.json();
    if (erro) throw new Error(erro);
    if (!compilacao.ok && /gcc não encontrado/.test(compilacao.mensagens)) {
      saida.innerHTML = `<p class="erro-texto">O gcc não está instalado neste computador, então não é possível gerar o executável.</p>
        <p class="vazio-painel">${escapar(compilacao.mensagens)}</p>
        <p class="vazio-painel">O código C já foi gerado: veja a aba <b>Código gerado</b>.</p>`;
      return;
    }
    let html = `<div class="saida-titulo">gcc -std=c99 -O2 programa.c — ${compilacao.ok ? '<span class="ok-texto">executável gerado</span>' : '<span class="erro-texto">a compilação falhou</span>'}</div>`;
    if (compilacao.mensagens) html += `<pre class="saida-programa">${escapar(compilacao.mensagens)}</pre>`;
    if (execucao) {
      html += `<div class="saida-titulo">Saída do executável (código de saída ${execucao.codigo ?? '—'}):</div>` +
        `<pre class="saida-programa">${escapar(execucao.saida) || '(sem saída)'}</pre>`;
      if (execucao.erros) html += `<pre class="saida-programa erro-texto">${escapar(execucao.erros)}</pre>`;
      if (execucao.tempoEsgotado) html += '<p class="erro-texto">Tempo esgotado (5 s): a execução foi interrompida.</p>';
    }
    saida.innerHTML = html;
  } catch (e) {
    saida.innerHTML = `<p class="erro-texto">Não foi possível usar o gcc: ${escapar(e.message)}. A interface precisa ser aberta por <code>node src/servidor.js</code>.</p>`;
  }
}

async function verificarGcc() {
  const el = $('st-gcc');
  try {
    const info = await (await fetch('/api/gcc')).json();
    el.textContent = info.disponivel ? `gcc: ${info.versao.replace(/^gcc(\.exe)?\s*/i, '')}` : 'gcc: não encontrado';
    el.className = info.disponivel ? 'ok' : 'ausente';
    el.title = info.disponivel ? '"Gerar executável" traduz para C e compila com este gcc.' : info.ajuda;
    if (!info.disponivel) $('btn-gcc').title = `Indisponível: ${info.ajuda}`;
  } catch {
    el.textContent = 'gcc: indisponível sem o servidor';
    el.className = 'ausente';
  }
}

/** Reforço visual ao compilar manualmente (F5). */
function piscarFaixa() {
  const f = document.querySelector('.fases-barra');
  f.classList.remove('pulso');
  void f.offsetWidth;
  f.classList.add('pulso');
}

// ---------- tema (nigredo / pergaminho) ----------
const TEMA = 'paracelso:tema';
function aplicarTema(tema) {
  if (tema === 'pergaminho') document.documentElement.dataset.tema = 'pergaminho';
  else delete document.documentElement.dataset.tema;
  $('btn-tema').textContent = `Tema: ${tema === 'pergaminho' ? 'pergaminho' : 'nigredo'}`;
  guardar(TEMA, tema);
}
aplicarTema(recuperar(TEMA) === 'pergaminho' ? 'pergaminho' : 'nigredo');
$('btn-tema').addEventListener('click', () => {
  aplicarTema(document.documentElement.dataset.tema === 'pergaminho' ? 'nigredo' : 'pergaminho');
});

// ---------- ajuda ----------
$('btn-ajuda').addEventListener('click', () => $('ajuda').showModal());

// ---------- arquivos ----------
const TIPOS_ARQUIVO = [{ description: 'Programa Alquimia', accept: { 'text/plain': ['.alq', '.txt'] } }];

function definirArquivo(nome, handle = null) {
  estado.arquivo = { nome, handle };
  $('nome-arquivo').textContent = nome;
  document.title = `${nome} — Paracelso`;
}
function marcarModificado(sim) {
  estado.modificado = sim;
  $('modificado').hidden = !sim;
}
function podeDescartar() {
  return !estado.modificado || confirm('Há alterações não salvas. Deseja descartá-las?');
}
function carregarTexto(texto, nome, handle = null) {
  editor.texto = texto.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  arvore.limparRecolhidos();
  estado.centralizarArvore = true;
  definirArquivo(nome, handle);
  marcarModificado(false);
  editor.irPara(1, 1, 0);
}

async function abrir() {
  if (!podeDescartar()) return;
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({ types: TIPOS_ARQUIVO });
      const arquivo = await handle.getFile();
      carregarTexto(await arquivo.text(), arquivo.name, handle);
    } catch (e) { if (e.name !== 'AbortError') alert(`Não foi possível abrir o arquivo: ${e.message}`); }
  } else $('entrada-arquivo').click();
}
$('entrada-arquivo').addEventListener('change', async e => {
  const arquivo = e.target.files[0];
  if (arquivo) carregarTexto(await arquivo.text(), arquivo.name);
  e.target.value = '';
});

async function salvar(comoNovo = false) {
  let { handle, nome } = estado.arquivo;
  try {
    if (!handle || comoNovo) {
      if (!window.showSaveFilePicker) {
        const link = Object.assign(document.createElement('a'), {
          href: URL.createObjectURL(new Blob([editor.texto], { type: 'text/plain' })), download: nome,
        });
        link.click();
        URL.revokeObjectURL(link.href);
        marcarModificado(false);
        return;
      }
      handle = await window.showSaveFilePicker({ suggestedName: nome, types: TIPOS_ARQUIVO });
    }
    const escrita = await handle.createWritable();
    await escrita.write(editor.texto);
    await escrita.close();
    definirArquivo(handle.name, handle);
    marcarModificado(false);
  } catch (e) {
    if (e.name !== 'AbortError') alert(`Não foi possível salvar: ${e.message}`);
  }
}

async function carregarExemplos() {
  try {
    const lista = await (await fetch('/api/exemplos')).json();
    $('sel-exemplos').innerHTML = '<option value="">Exemplos…</option>' +
      lista.map(c => `<option value="${escapar(c)}">${escapar(c.split('/').pop())}</option>`).join('');
  } catch { /* sem servidor: lista vazia */ }
}
$('sel-exemplos').addEventListener('change', async e => {
  const caminho = e.target.value;
  e.target.value = '';
  if (!caminho || !podeDescartar()) return;
  carregarTexto(await (await fetch(`/${caminho}`)).text(), caminho.split('/').pop());
});

// ---------- botões e atalhos ----------
$('btn-novo').addEventListener('click', () => { if (podeDescartar()) carregarTexto(NOVO_PROGRAMA, 'sem-titulo.alq'); });
$('btn-abrir').addEventListener('click', abrir);
$('btn-salvar').addEventListener('click', () => salvar());
$('btn-salvar-como').addEventListener('click', () => salvar(true));
$('btn-compilar').addEventListener('click', () => { compilarAgora(); abrirAba('painel-inferior', 'mensagens'); piscarFaixa(); });
$('btn-executar').addEventListener('click', executarJs);
$('btn-gcc').addEventListener('click', executarGcc);
$('fonte').addEventListener('input', () => marcarModificado(true));

$('alt-arvore').addEventListener('click', e => {
  const b = e.target.closest('[data-modo]');
  if (!b) return;
  estado.modoArvore = b.dataset.modo;
  $('alt-arvore').querySelectorAll('button').forEach(x => x.classList.toggle('ativa', x === b));
  arvore.limparRecolhidos();
  estado.centralizarArvore = true;
  mostrarArvore();
});
for (const id of ['op-vazio', 'op-compactar']) {
  $(id).addEventListener('change', () => { arvore.limparRecolhidos(); estado.centralizarArvore = true; mostrarArvore(); });
}
$('btn-zoom-mais').addEventListener('click', () => arvore.ampliar(1.2));
$('btn-zoom-menos').addEventListener('click', () => arvore.ampliar(1 / 1.2));
$('btn-zoom-ajustar').addEventListener('click', () => arvore.ajustar());
$('btn-maximizar').addEventListener('click', () => document.body.classList.toggle('expandido'));

$('alt-codigo').addEventListener('click', e => {
  const b = e.target.closest('[data-ling]');
  if (!b) return;
  estado.linguagemCodigo = b.dataset.ling;
  $('alt-codigo').querySelectorAll('button').forEach(x => x.classList.toggle('ativa', x === b));
  mostrarCodigo();
});
$('btn-copiar').addEventListener('click', () => navigator.clipboard?.writeText($('codigo-gerado').textContent));
$('btn-baixar').addEventListener('click', () => {
  const r = estado.resultado, c = estado.linguagemCodigo === 'c';
  const codigo = c ? r.codigoC : r.codigo;
  if (!codigo) return;
  const base = estado.arquivo.nome.replace(/\.[^.]+$/, '');
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([codigo], { type: 'text/plain' })), download: `${base}.${c ? 'c' : 'js'}`,
  });
  link.click();
  URL.revokeObjectURL(link.href);
});

document.addEventListener('keydown', e => {
  const tecla = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && tecla === 's') { e.preventDefault(); salvar(e.shiftKey); }
  else if ((e.ctrlKey || e.metaKey) && tecla === 'o') { e.preventDefault(); abrir(); }
  else if (e.key === 'F5') { e.preventDefault(); $('btn-compilar').click(); }
  else if (e.key === 'F6') { e.preventDefault(); executarJs(); }
  else if (e.key === 'F7') { e.preventDefault(); executarGcc(); }
  else if (e.key === 'Escape') document.body.classList.remove('expandido');
});
window.addEventListener('beforeunload', e => { if (estado.modificado) e.preventDefault(); });

// Arrastar e soltar arquivo no editor.
$('editor').addEventListener('dragover', e => e.preventDefault());
$('editor').addEventListener('drop', async e => {
  e.preventDefault();
  const arquivo = e.dataTransfer.files[0];
  if (arquivo && podeDescartar()) carregarTexto(await arquivo.text(), arquivo.name);
});

// ---------- divisores redimensionáveis ----------
function divisor(elemento, aoMover) {
  elemento.addEventListener('pointerdown', e => {
    elemento.setPointerCapture(e.pointerId);
    elemento.classList.add('arrastando');
    const mover = ev => aoMover(ev);
    const soltar = () => {
      elemento.classList.remove('arrastando');
      elemento.removeEventListener('pointermove', mover);
      elemento.removeEventListener('pointerup', soltar);
    };
    elemento.addEventListener('pointermove', mover);
    elemento.addEventListener('pointerup', soltar);
  });
}
divisor($('divisor-v'), e => {
  const area = $('area').getBoundingClientRect();
  const pct = Math.min(80, Math.max(25, ((e.clientX - area.left) / area.width) * 100));
  document.documentElement.style.setProperty('--largura-esq', `${pct}%`);
});
divisor($('divisor-h'), e => {
  const coluna = document.querySelector('.col-esq').getBoundingClientRect();
  const altura = Math.min(coluna.height - 120, Math.max(90, coluna.bottom - e.clientY));
  document.documentElement.style.setProperty('--altura-inf', `${altura}px`);
});

// ---------- início ----------
(async function iniciar() {
  await carregarExemplos();
  // Parâmetros opcionais: ?arquivo=exemplos/x.alq abre um exemplo; ?aba=panico seleciona uma aba.
  const parametros = new URLSearchParams(location.search);
  const pedido = parametros.get('arquivo');
  const resposta = pedido && /^exemplos\/[\w.-]+\.alq$/.test(pedido) ? await fetch(`/${pedido}`).catch(() => null) : null;
  const rascunho = recuperar(RASCUNHO);
  if (resposta?.ok) {
    carregarTexto(await resposta.text(), pedido.split('/').pop());
  } else if (rascunho !== null && rascunho.trim()) {
    carregarTexto(rascunho, 'rascunho.alq');
  } else {
    let texto = NOVO_PROGRAMA, nome = 'sem-titulo.alq';
    try {
      const resposta = await fetch('/exemplos/valido.alq');
      if (resposta.ok) { texto = await resposta.text(); nome = 'valido.alq'; }
    } catch { /* usa o programa padrão */ }
    carregarTexto(texto, nome);
  }
  // Outros parâmetros para demonstração: ?aba=panico, ?tema=pergaminho, ?ajuda
  const aba = parametros.get('aba');
  for (const painel of ['painel-inferior', 'painel-lateral']) {
    if (aba && $(painel).querySelector(`[data-aba="${aba}"]`)) abrirAba(painel, aba);
  }
  if (parametros.get('tema') === 'pergaminho') aplicarTema('pergaminho');
  if (parametros.has('ajuda')) $('ajuda').showModal();
  verificarGcc();
  painelLL1.iniciar();
  // A árvore mede o texto dos nós; redesenha quando as fontes da identidade terminarem de carregar.
  document.fonts?.ready.then(() => { estado.centralizarArvore = true; mostrarArvore(); });
})();
