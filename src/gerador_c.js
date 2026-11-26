/**
 * Tradução da AST validada para C (C99), para compilação com gcc.
 * Requer os tipos calculados pela análise semântica (campo `tipo` das expressões).
 * A saída segue o mesmo formato do JavaScript gerado: valores separados por
 * espaço, "true"/"false" para luz e números reais na menor forma exata.
 */
const TIPOS = { terra: 'long long', agua: 'double', eter: 'const char *', luz: 'int' };
const PADROES = { terra: '0', agua: '0.0', eter: '""', luz: '0' };

const AUXILIARES = {
  concatenar: `static const char *alq_concatenar(const char *a, const char *b) {
    size_t na = strlen(a), nb = strlen(b);
    char *r = malloc(na + nb + 1);
    if (r == NULL) { fputs("Erro de execução: memória insuficiente.\\n", stderr); exit(1); }
    memcpy(r, a, na);
    memcpy(r + na, b, nb + 1);
    return r;
}`,
  resto: `static long long alq_resto(long long a, long long b) {
    if (b == 0) { fputs("Erro de execução: resto de divisão por zero.\\n", stderr); exit(1); }
    return a % b;
}`,
  terra: `static void alq_mostrar_terra(long long x) { printf("%lld", x); }`,
  /* Mesmo formato de Number.prototype.toString do JavaScript: menor quantidade
     de dígitos que representa x exatamente, em notação comum ou exponencial. */
  agua: `static void alq_mostrar_agua(double x) {
    if (isnan(x)) { fputs("NaN", stdout); return; }
    if (isinf(x)) { fputs(x > 0 ? "Infinity" : "-Infinity", stdout); return; }
    if (x == 0) { fputs("0", stdout); return; }
    char e[40], digitos[24];
    for (int precisao = 0; precisao <= 16; precisao++) {
        snprintf(e, sizeof e, "%.*e", precisao, x);
        if (strtod(e, NULL) == x) break;
    }
    int i = (e[0] == '-'), k = 0;
    if (i) putchar('-');
    for (; e[i] != 'e'; i++) if (e[i] != '.') digitos[k++] = e[i];
    digitos[k] = '\\0';
    int n = atoi(e + i + 1) + 1; /* posição do ponto decimal */
    if (k <= n && n <= 21) { fputs(digitos, stdout); for (int z = k; z < n; z++) putchar('0'); }
    else if (0 < n && n <= 21) { fwrite(digitos, 1, (size_t)n, stdout); putchar('.'); fputs(digitos + n, stdout); }
    else if (-6 < n && n <= 0) { fputs("0.", stdout); for (int z = 0; z < -n; z++) putchar('0'); fputs(digitos, stdout); }
    else {
        putchar(digitos[0]);
        if (k > 1) { putchar('.'); fputs(digitos + 1, stdout); }
        printf("e%c%d", n - 1 >= 0 ? '+' : '-', abs(n - 1));
    }
}`,
  eter: `static void alq_mostrar_eter(const char *x) { fputs(x, stdout); }`,
  luz: `static void alq_mostrar_luz(int x) { fputs(x ? "true" : "false", stdout); }`,
};

/** Literal de texto em C; bytes fora do ASCII imprimível viram escapes octais. */
function textoC(valor) {
  let r = '"';
  for (const byte of new TextEncoder().encode(valor)) {
    const c = String.fromCharCode(byte);
    if (c === '\\' || c === '"' || c === '?') r += `\\${c}`;
    else if (byte >= 0x20 && byte < 0x7f) r += c;
    else r += `\\${byte.toString(8).padStart(3, '0')}`;
  }
  return `${r}"`;
}

export function gerarCodigoC(ast) {
  const usados = new Set();
  let laco = 0;
  const nome = simbolo => `alq_${simbolo.id}_${simbolo.nome}`;

  const expressao = e => {
    switch (e.kind) {
      case 'Literal':
        if (e.tipo === 'terra') return `${e.token.lexema}LL`;
        if (e.tipo === 'agua') return e.token.lexema;
        if (e.tipo === 'eter') return textoC(e.valor);
        return e.valor ? '1' : '0';
      case 'Variavel': return nome(e.simbolo);
      case 'Unaria': return `(${e.operador}${expressao(e.operando)})`;
      default: {
        const a = expressao(e.esquerda), b = expressao(e.direita);
        const texto = e.esquerda.tipo === 'eter';
        if (e.operador === '+' && texto) { usados.add('concatenar'); return `alq_concatenar(${a}, ${b})`; }
        if ((e.operador === '==' || e.operador === '!=') && texto) return `(strcmp(${a}, ${b}) ${e.operador} 0)`;
        if (e.operador === '/') return `((double)${a} / (double)${b})`;
        if (e.operador === '%') { usados.add('resto'); return `alq_resto(${a}, ${b})`; }
        return `(${a} ${e.operador} ${b})`;
      }
    }
  };

  const bloco = (b, nivel) => `{\n${b.comandos.map(c => comando(c, nivel + 1)).join('\n')}\n${'    '.repeat(nivel)}}`;

  const comando = (c, nivel) => {
    const recuo = '    '.repeat(nivel);
    switch (c.kind) {
      case 'Declaracao': return c.itens.map(item => {
        const valor = item.valor ? expressao(item.valor) : PADROES[c.tipo];
        return `${recuo}${TIPOS[c.tipo]}${c.constante ? ' const' : ''} ${nome(item.simbolo)} = ${valor};`;
      }).join('\n');
      case 'Atribuicao': return `${recuo}${nome(c.simbolo)} = ${expressao(c.valor)};`;
      case 'Saida': {
        const partes = c.argumentos.map(a => {
          usados.add(a.tipo);
          return `alq_mostrar_${a.tipo}(${expressao(a)});`;
        });
        return `${recuo}${partes.join(' putchar(\' \'); ')} putchar('\\n');`;
      }
      case 'Condicional': return `${recuo}if (${expressao(c.condicao)}) ${bloco(c.entao, nivel)}` +
        (c.senao ? ` else ${bloco(c.senao, nivel)}` : '');
      case 'Enquanto': return `${recuo}while (${expressao(c.condicao)}) ${bloco(c.corpo, nivel)}`;
      case 'Destilar': {
        const id = laco++;
        return `${recuo}{\n${recuo}    long long alq_n${id} = ${expressao(c.quantidade)};\n` +
          `${recuo}    for (long long alq_i${id} = 0; alq_i${id} < alq_n${id}; alq_i${id}++) ${bloco(c.corpo, nivel + 1)}\n${recuo}}`;
      }
      case 'Bloco': return recuo + bloco(c, nivel);
      default: throw new Error(`Nó desconhecido: ${c.kind}`);
    }
  };

  const globais = ast.globais.map(c => comando(c, 1)).join('\n');
  const principal = bloco(ast.principal, 1);
  const auxiliares = Object.keys(AUXILIARES).filter(k => usados.has(k)).map(k => AUXILIARES[k]);
  return [
    '/* Gerado pelo compilador Paracelso para a linguagem Alquimia. */',
    '#define __USE_MINGW_ANSI_STDIO 1 /* printf com %lld no MinGW (Windows) */',
    '#include <math.h>',
    '#include <stdio.h>',
    '#include <stdlib.h>',
    '#include <string.h>',
    '#ifdef _WIN32',
    '#include <windows.h>',
    '#endif',
    '',
    ...auxiliares.flatMap(a => [a, '']),
    'int main(void) {',
    '#ifdef _WIN32',
    '    SetConsoleOutputCP(CP_UTF8);',
    '#endif',
    ...(globais ? ['    /* ingredientes e essências globais */', globais] : []),
    `    ${principal}`,
    '    return 0;',
    '}',
    '',
  ].join('\n');
}
