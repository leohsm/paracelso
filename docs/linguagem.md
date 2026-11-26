# Especificação da linguagem Alquimia — versão 1

## Identidade e organização

A linguagem usa a temática do glossário fornecido: variáveis são ingredientes, constantes são essências, blocos são rituais e atribuições são transmutações. O compilador se chama **Paracelso**.

Um programa contém zero ou mais declarações globais seguidas de **um** bloco `ritual principal { ... }`. Comandos executáveis ficam dentro desse bloco ou de blocos aninhados. Não há comandos depois do fechamento do ritual principal. Arquivos usam a extensão sugerida `.alq` e codificação UTF-8.

O glossário oferece alternativas e exemplos conceituais; esta especificação fixa um subconjunto coerente. As declarações exigem tipo explícito, e não há funções, parâmetros, chamadas de funções definidas pelo usuário, retorno, arrays ou `consultar()` nesta versão. `mostrar` e `revelar` são comandos de saída nativos.

## Regras léxicas

| Categoria | Regra / exemplos |
| --- | --- |
| Identificador | `[A-Za-z_][A-Za-z0-9_]*`: `ouro`, `_frasco`, `pedraFilosofal` |
| Inteiro | `[0-9]+`: `0`, `10`, `007` |
| Real | `[0-9]+\.[0-9]+`: `0.95`, `3.1415` |
| Texto | Entre aspas duplas: `"Olá, alquimista!"` |
| Booleano | `verdadeiro` / `ativo`, `falso` / `inativo` |
| Delimitadores | `(`, `)`, `{`, `}`, `;`, `,` |
| Operadores | `+ - * / % = == != < <= > >= ! && ||` |
| Comentários | `//` até o fim da linha; `#` até o fim da linha; `/* ... */` sem aninhamento |

Palavras reservadas: `ingrediente`, `essencia`, `terra`, `agua`, `eter`, `luz`, `transmutar`, `ritual`, `principal`, `oraculo`, `senao`, `ciclo`, `enquanto`, `destilar`, `vezes`, `mostrar`, `revelar`, `verdadeiro`, `falso`, `ativo`, `inativo`.

A linguagem diferencia maiúsculas de minúsculas. Identificadores e palavras reservadas usam caracteres ASCII; textos e comentários podem conter acentos. Uma palavra com acento ou `ç` fora de texto, como `ação`, gera um único erro léxico. Espaços, tabulações e quebras de linha são ignorados, mantendo a contagem de linha e coluna a partir de 1. CRLF e CR são normalizados para LF, e um BOM inicial é aceito.

Textos aceitam os escapes `\n`, `\r`, `\t`, `\"` e `\\`. Uma quebra de linha literal dentro de um texto é inválida: use `\n`. Reais exigem algarismos antes e depois do ponto, não usam vírgula decimal ou notação exponencial. Sinais são operadores unários: `-10` contém o token `-` seguido de `INTEIRO`.

## Tipos e declarações

| Tipo | Significado | Inicialização padrão |
| --- | --- | --- |
| `terra` | Inteiro | `0` |
| `agua` | Real | `0.0` (representado como `0` no JavaScript) |
| `eter` | Texto | `""` |
| `luz` | Booleano | `falso` |

```text
ingrediente terra ouro;
ingrediente terra prata = 5;
ingrediente terra cobre, ferro;
ingrediente terra mercurio = 2, enxofre = 3;
ingrediente terra a, b = 1, c;
essencia agua PI = 3.1415;
essencia terra MIN = 0, MAX = 10;
```

Todos os itens de uma lista têm o tipo indicado no início da declaração. Ingredientes podem ser declarados com ou sem valor. Essências exigem um inicializador por item e não podem ser alteradas. A inicialização de uma essência pode usar expressões e nomes já declarados, sem exigir expressão constante em tempo de compilação.

O inicializador é analisado antes de registrar o nome novo. Itens anteriores da mesma lista já estão disponíveis. `ingrediente terra a = a;` é inválido quando não existe um `a` no escopo externo. Se existir, o inicializador usa o nome externo e a nova declaração o sombreia a partir do próximo item/comando.

## Atribuição e expressões

```text
transmutar ouro = ouro + 1;
ouro = ouro + 1;
```

As duas formas são equivalentes. Atribuição é um comando, não uma expressão; não há atribuição encadeada ou operadores como `++` e `+=`.

Precedência, da maior para a menor:

1. Parênteses e valores primários.
2. Unários `!`, `-`, `+`.
3. `*`, `/`, `%`.
4. `+`, `-`.
5. `<`, `<=`, `>`, `>=`.
6. `==`, `!=`.
7. `&&`.
8. `||`.

Operadores binários associam à esquerda. `10 - 3 - 2` significa `(10 - 3) - 2`. Os unários são recursivos. Comparações encadeadas seguem essa mesma regra: `1 < 2 < 3` é rejeitada semanticamente porque o primeiro resultado é `luz` e o segundo `<` exige números. Use `1 < 2 && 2 < 3`.

`+`, `-` e `*` aceitam números; o resultado é `agua` quando qualquer operando é `agua`, caso contrário `terra`. `/` aceita números e sempre produz `agua`. `%` exige dois valores `terra`. `+` também concatena dois textos `eter`, sem converter automaticamente números em texto.

Comparações de ordem exigem operandos numéricos e produzem `luz`. Igualdade e diferença aceitam valores do mesmo tipo ou um par de números. `!`, `&&` e `||` exigem `luz`, sem conversão por valor de verdade. Na execução, `&&` e `||` usam curto-circuito; a análise semântica verifica ambos os operandos.

A conversão implícita de `terra` para `agua` é permitida em declarações e atribuições. A conversão inversa é rejeitada mesmo quando um real como `2.0` representa um valor inteiro.

## Estruturas de controle

```text
oraculo ouro > 10 {
    mostrar("Muito ouro");
} senao {
    mostrar("Pouco ouro");
}

ciclo enquanto ouro < 100 {
    ouro = ouro + 1;
}

destilar 10 vezes {
    mostrar("Destilando...");
}
```

`oraculo` exige condição `luz`; `senao` é opcional. `ciclo enquanto` testa uma condição `luz` antes de cada repetição. `destilar` exige quantidade `terra`, avalia essa expressão uma única vez ao entrar no laço e executa o bloco essa quantidade de vezes. Quantidades negativas ou zero executam zero repetições. Não há índice de iteração exposto, `break` ou `continue`. Os três comandos exigem blocos com chaves; parênteses nas condições são opcionais pela regra de expressões.

## Escopos e saída

Cada bloco cria um escopo léxico. Um nome é visível depois de sua declaração, no próprio bloco e nos blocos internos. Nomes globais são visíveis no ritual principal. Não é permitido declarar o mesmo nome duas vezes no mesmo escopo. Um bloco interno pode sombrear um nome externo. Ambos os ramos de uma condicional e todos os corpos de laços são verificados estaticamente, mesmo que não executem.

`mostrar(expressao, ...)` e `revelar(expressao, ...)` aceitam uma ou mais expressões, exibem seus valores separados por espaços e encerram a linha. A saída utiliza `console.log` do Node.js: booleanos aparecem como `true` e `false`.

## Compilação, erros e limites

O fluxo é: fonte → tokens → AST → verificação semântica → JavaScript. Cada token registra categoria, lexema, linha, coluna e, quando aplicável, valor do literal. O gerador usa nomes internos diferentes para cada símbolo, preservando escopos e evitando colisões com nomes do JavaScript ou contadores de laço.

Os diagnósticos em português incluem etapa, posição, token encontrado e categoria/token esperado. Em erro léxico, quando ainda não há um token válido, é mostrado o lexema problemático com a categoria `lexema inválido`. As demais categorias exibidas são palavra reservada, identificador, número inteiro, número real, literal de texto, operador e delimitador; o fim da entrada aparece como `fim do arquivo`. Em erro semântico, o esperado é uma categoria ou tipo admissível. A recuperação sintática (modo pânico) descarta tokens até `;`, uma palavra que inicia comando, um identificador seguido de `=` ou o fechamento de bloco; identificadores isolados não reiniciam a análise, evitando erros em cascata. Os conjuntos de sincronização são FIRST ∪ FOLLOW, calculados a partir da gramática LL(1); veja `docs/apresentacao.md`. Nenhum código é gerado quando há erros. Uma etapa seguinte só é executada se a anterior terminar sem erros.

Os números gerados usam `Number` do JavaScript (ponto flutuante de 64 bits). Inteiros grandes podem perder precisão; não há aritmética de precisão arbitrária. Literais não finitos são rejeitados, mas não há detecção estática de divisão por zero, estouro em operações ou não terminação de laços. A execução do JavaScript fica separada da compilação.

A gramática completa em Backus–Naur está em [gramatica.bnf](gramatica.bnf). As restrições de tipos, escopos e constantes são semânticas e não estão codificadas nas produções BNF.
