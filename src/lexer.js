import { ErroCompilacao } from './diagnostico.js';

const PALAVRAS = new Set([
  'ingrediente', 'essencia', 'terra', 'agua', 'eter', 'luz',
  'transmutar', 'ritual', 'principal', 'oraculo', 'senao',
  'ciclo', 'enquanto', 'destilar', 'vezes', 'mostrar', 'revelar',
  'verdadeiro', 'falso', 'ativo', 'inativo',
]);
const LETRA = c => c !== undefined && /[A-Za-z_]/.test(c);
const DIGITO = c => c !== undefined && /[0-9]/.test(c);
const ALFANUM = c => LETRA(c) || DIGITO(c);
const LETRA_UNICODE = c => c !== undefined && /\p{L}/u.test(c);

/** Converte caracteres em tokens, preservando a posição de cada lexema. */
export function analisarLexico(fonte) {
  fonte = fonte.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const tokens = [], erros = [];
  let pos = 0, linha = 1, coluna = 1;
  const avancar = () => {
    const c = fonte[pos++];
    if (c === '\n') { linha++; coluna = 1; } else coluna++;
    return c;
  };
  while (pos < fonte.length) {
    const c = fonte[pos];
    if (/\s/.test(c)) { avancar(); continue; }
    const inicio = pos, l = linha, col = coluna;
    const token = (tipo, valor) => ({ tipo, lexema: fonte.slice(inicio, pos), linha: l, coluna: col, valor });
    const erro = (esperado, detalhe) => erros.push(new ErroCompilacao('léxico', token('INVALIDO'), esperado, detalhe));
    if (c === '#' || (c === '/' && fonte[pos + 1] === '/')) {
      while (pos < fonte.length && fonte[pos] !== '\n') avancar();
      continue;
    }
    if (c === '/' && fonte[pos + 1] === '*') {
      avancar(); avancar();
      while (pos < fonte.length && !(fonte[pos] === '*' && fonte[pos + 1] === '/')) avancar();
      if (pos === fonte.length) erro('"*/"', 'Comentário de bloco não terminado.');
      else { avancar(); avancar(); }
      continue;
    }
    if (LETRA(c) || LETRA_UNICODE(c)) {
      // Lê a palavra inteira, inclusive letras acentuadas, para relatar um único erro.
      while (ALFANUM(fonte[pos]) || LETRA_UNICODE(fonte[pos])) avancar();
      const palavra = fonte.slice(inicio, pos);
      if (/[^A-Za-z0-9_]/.test(palavra)) {
        erro('identificador formado por letras sem acento, dígitos ou _',
          'Acentos e "ç" são permitidos apenas dentro de textos entre aspas.');
      } else tokens.push(token(PALAVRAS.has(palavra) ? palavra : 'IDENTIFICADOR'));
      continue;
    }
    if (DIGITO(c)) {
      while (DIGITO(fonte[pos])) avancar();
      let tipo = 'INTEIRO';
      if (fonte[pos] === '.' && DIGITO(fonte[pos + 1])) {
        tipo = 'REAL'; avancar();
        while (DIGITO(fonte[pos])) avancar();
      }
      const valor = Number(fonte.slice(inicio, pos));
      if (!Number.isFinite(valor)) erro('número finito', 'Literal numérico fora do intervalo suportado.');
      else tokens.push(token(tipo, valor));
      continue;
    }
    if (c === '"') {
      avancar();
      let valor = '', valido = true;
      const escapes = { n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\' };
      while (pos < fonte.length && fonte[pos] !== '"' && fonte[pos] !== '\n') {
        if (fonte[pos] !== '\\') { valor += avancar(); continue; }
        const el = linha, ec = coluna;
        avancar();
        if (pos >= fonte.length || fonte[pos] === '\n') break;
        const e = avancar();
        if (Object.hasOwn(escapes, e)) valor += escapes[e];
        else {
          valido = false;
          erros.push(new ErroCompilacao('léxico', {
            tipo: 'INVALIDO', lexema: `\\${e}`, linha: el, coluna: ec,
          }, 'escape válido (\\n, \\r, \\t, \\" ou \\\\)', 'Sequência de escape desconhecida.'));
        }
      }
      if (fonte[pos] !== '"') erro('aspas duplas de fechamento', 'Texto não terminado antes da quebra de linha ou do fim do arquivo.');
      else {
        avancar();
        if (valido) tokens.push(token('TEXTO', valor));
      }
      continue;
    }
    const par = fonte.slice(pos, pos + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(par)) {
      avancar(); avancar(); tokens.push(token(par)); continue;
    }
    avancar();
    if ('+-*/%<>=!(){};,'.includes(c)) tokens.push(token(c));
    else erro('identificador, literal, operador ou delimitador válido', 'Símbolo não pertence à linguagem.');
  }
  tokens.push({ tipo: 'EOF', lexema: '', linha, coluna });
  return { tokens, erros };
}
