const CATEGORIAS = {
  IDENTIFICADOR: 'identificador',
  INTEIRO: 'número inteiro',
  REAL: 'número real',
  TEXTO: 'literal de texto',
  INVALIDO: 'lexema inválido',
};

/** Descreve a categoria do token em português para as mensagens de erro. */
export function categoria(tipo) {
  if (Object.hasOwn(CATEGORIAS, tipo)) return CATEGORIAS[tipo];
  // Palavras reservadas usam o próprio lexema (minúsculo) como categoria.
  if (/^[a-z]+$/.test(tipo)) return 'palavra reservada';
  return '(){};,'.includes(tipo) ? 'delimitador' : 'operador';
}

export class ErroCompilacao extends Error {
  constructor(etapa, token, esperado, detalhe = '') {
    // Literais de texto já trazem as próprias aspas no lexema.
    const lexema = token.tipo === 'TEXTO' ? token.lexema : JSON.stringify(token.lexema);
    const encontrado = token.tipo === 'EOF'
      ? 'fim do arquivo'
      : `${lexema} (${categoria(token.tipo)})`;
    super(`Erro ${etapa} na linha ${token.linha}, coluna ${token.coluna}: ` +
      `encontrado ${encontrado}; esperado ${esperado}.` +
      (detalhe ? ` ${detalhe}` : ''));
    this.name = 'ErroCompilacao';
    this.etapa = etapa;
    this.token = token;
    this.esperado = esperado;
  }
}
