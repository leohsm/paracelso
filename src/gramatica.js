/** Gramática LL(1) final da Alquimia. Deve ser idêntica a docs/gramatica.bnf (verificado nos testes). */
export const GRAMATICA = `<programa> ::= <globais> "ritual" "principal" <bloco>
<globais> ::= <declaracao> <globais> | <vazio>
<bloco> ::= "{" <comandos> "}"
<comandos> ::= <comando> <comandos> | <vazio>
<comando> ::= <declaracao> | <atribuicao> | <condicional>
            | <enquanto> | <destilar> | <saida> | <bloco>

<declaracao> ::= "ingrediente" <tipo> <variaveis> ";"
              | "essencia" <tipo> <constantes> ";"
<tipo> ::= "terra" | "agua" | "eter" | "luz"
<variaveis> ::= <variavel> <mais-variaveis>
<mais-variaveis> ::= "," <variavel> <mais-variaveis> | <vazio>
<variavel> ::= IDENTIFICADOR <inicializacao>
<inicializacao> ::= "=" <expressao> | <vazio>
<constantes> ::= IDENTIFICADOR "=" <expressao> <mais-constantes>
<mais-constantes> ::= "," IDENTIFICADOR "=" <expressao> <mais-constantes> | <vazio>
<atribuicao> ::= <prefixo-atribuicao> IDENTIFICADOR "=" <expressao> ";"
<prefixo-atribuicao> ::= "transmutar" | <vazio>
<condicional> ::= "oraculo" <expressao> <bloco> <alternativa>
<alternativa> ::= "senao" <bloco> | <vazio>
<enquanto> ::= "ciclo" "enquanto" <expressao> <bloco>
<destilar> ::= "destilar" <expressao> "vezes" <bloco>
<saida> ::= <verbo-saida> "(" <argumentos> ")" ";"
<verbo-saida> ::= "mostrar" | "revelar"
<argumentos> ::= <expressao> <mais-argumentos>
<mais-argumentos> ::= "," <expressao> <mais-argumentos> | <vazio>

<expressao> ::= <ou>
<ou> ::= <e> <resto-ou>
<resto-ou> ::= "||" <e> <resto-ou> | <vazio>
<e> ::= <igualdade> <resto-e>
<resto-e> ::= "&&" <igualdade> <resto-e> | <vazio>
<igualdade> ::= <relacao> <resto-igualdade>
<resto-igualdade> ::= <op-igualdade> <relacao> <resto-igualdade> | <vazio>
<op-igualdade> ::= "==" | "!="
<relacao> ::= <soma> <resto-relacao>
<resto-relacao> ::= <op-relacao> <soma> <resto-relacao> | <vazio>
<op-relacao> ::= "<" | "<=" | ">" | ">="
<soma> ::= <produto> <resto-soma>
<resto-soma> ::= <op-soma> <produto> <resto-soma> | <vazio>
<op-soma> ::= "+" | "-"
<produto> ::= <unaria> <resto-produto>
<resto-produto> ::= <op-produto> <unaria> <resto-produto> | <vazio>
<op-produto> ::= "*" | "/" | "%"
<unaria> ::= <op-unario> <unaria> | <primaria>
<op-unario> ::= "!" | "-" | "+"
<primaria> ::= INTEIRO | REAL | TEXTO | <booleano>
             | IDENTIFICADOR | "(" <expressao> ")"
<booleano> ::= "verdadeiro" | "falso" | "ativo" | "inativo"
<vazio> ::= ""

# Convenções: "" na regra <vazio> é a cadeia vazia, não um token de texto.
# Palavras entre aspas são terminais; <vazio> não consome símbolos da entrada.
# IDENTIFICADOR, INTEIRO, REAL e TEXTO são categorias emitidas pelo lexer.
# EOF é exigido pelo parser após <programa>, mas não integra o texto-fonte.
# As caudas de operadores são consumidas da esquerda para a direita no parser.
# Validade de tipos, declaração de nomes e imutabilidade são regras semânticas.
`;
