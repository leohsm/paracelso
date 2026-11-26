# Roteiro da apresentação — Paracelso (2º bimestre)

Este roteiro cobre os três pontos pedidos para a apresentação: a transformação da
linguagem em LL(1), o código do modo pânico (sincronização) e a interface gráfica.
Cada passo pode ser mostrado ao vivo na interface (`node src/servidor.js`, aba
**Gramática LL(1)**) ou no terminal (`node src/cli.js <arquivo.bnf> --ll1`).

---

## 1. Como a linguagem se tornou LL(1)

Uma gramática é **LL(1)** quando o parser consegue escolher a produção olhando
**um único token** à frente. Formalmente: para cada não terminal A, os conjuntos
de seleção das produções de A precisam ser disjuntos, em que

```
SELEÇÃO(A ::= α) = FIRST(α)                       se α não deriva ε
                 = (FIRST(α) − {ε}) ∪ FOLLOW(A)    se α deriva ε
```

Isso equivale a dizer que a tabela preditiva M[A, a] não tem nenhuma célula com
mais de uma produção. A ferramenta `src/ll1.js` calcula FIRST, FOLLOW, seleção,
tabela, conflitos e recursão à esquerda de qualquer arquivo `.bnf` do projeto.

| Etapa | Arquivo | Transformação | Resultado da verificação |
| --- | --- | --- | --- |
| 1 | `docs/ll1/etapa1_original.bnf` | Gramática "natural" | 14 conflitos; recursão à esquerda em 6 não terminais |
| 2 | `docs/ll1/etapa2_precedencia.bnf` | Eliminação da ambiguidade | 13 conflitos; recursão à esquerda em 11 não terminais |
| 3 | `docs/ll1/etapa3_sem_recursao.bnf` | Eliminação da recursão à esquerda | 2 conflitos FIRST/FIRST |
| 4 | `docs/gramatica.bnf` | Fatoração à esquerda | **LL(1): nenhum conflito** |

### Etapa 1 — gramática original

A primeira versão descreve a linguagem do jeito mais direto possível:

```
<expressao> ::= <expressao> <op-binario> <expressao>
             | <op-unario> <expressao> | "(" <expressao> ")"
             | INTEIRO | REAL | TEXTO | <booleano> | IDENTIFICADOR
<comandos>  ::= <comandos> <comando> | ε
<variaveis> ::= <variavel> | <variaveis> "," <variavel>
<variavel>  ::= IDENTIFICADOR | IDENTIFICADOR "=" <expressao>
<condicional> ::= "oraculo" <expressao> <bloco>
               | "oraculo" <expressao> <bloco> "senao" <bloco>
```

Ela tem três problemas que impedem a análise LL(1):

1. **Ambiguidade:** `1 + 2 * 3` tem duas árvores, porque nada define precedência
   nem associatividade.
2. **Recursão à esquerda:** em `<comandos> ::= <comandos> <comando>`, o método
   `comandos()` chamaria a si mesmo antes de consumir qualquer token, entrando em
   laço infinito.
3. **Prefixos comuns:** as duas produções de `<variavel>` começam com
   `IDENTIFICADOR`, e as de `<condicional>` com `"oraculo"`, então um token não
   basta para escolher entre elas.

Comando para a demonstração: `node src/cli.js docs/ll1/etapa1_original.bnf --ll1`

### Etapa 2 — eliminar a ambiguidade (precedência e associatividade)

Cada nível de precedência vira um não terminal, do menor para o maior:

| Nível | Operadores | Não terminal |
| --- | --- | --- |
| 1 | `\|\|` | `<ou>` |
| 2 | `&&` | `<e>` |
| 3 | `== !=` | `<igualdade>` |
| 4 | `< <= > >=` | `<relacao>` |
| 5 | `+ -` | `<soma>` |
| 6 | `* / %` | `<produto>` |
| 7 | `! - +` (unários) | `<unaria>` |

A associatividade à esquerda aparece na recursão à esquerda:
`<soma> ::= <soma> <op-soma> <produto> | <produto>`. A ambiguidade some (nenhum
conflito em `<expressao>`), mas a recursão à esquerda aumenta.

### Etapa 3 — eliminar a recursão à esquerda

Regra aplicada:

```
A ::= A α | β      ⇒      A  ::= β A'
                          A' ::= α A' | ε
```

Exemplos:

```
<soma> ::= <soma> <op-soma> <produto> | <produto>
⇒ <soma>       ::= <produto> <resto-soma>
  <resto-soma> ::= <op-soma> <produto> <resto-soma> | ε

<variaveis> ::= <variavel> | <variaveis> "," <variavel>
⇒ <variaveis>      ::= <variavel> <mais-variaveis>
  <mais-variaveis> ::= "," <variavel> <mais-variaveis> | ε

<comandos> ::= <comandos> <comando> | ε
⇒ <comandos> ::= <comando> <comandos> | ε
```

A mesma regra foi aplicada a `<globais>`, `<constantes>`, `<argumentos>` e a
todos os níveis de expressão. A recursão passa a ser à direita, mas o parser
reconstrói a **associatividade à esquerda** na AST: `10 - 3 - 2` vale 5.
Restam dois conflitos FIRST/FIRST, causados pelos prefixos comuns.

### Etapa 4 — fatoração à esquerda

Regra aplicada:

```
A ::= α β1 | α β2      ⇒      A  ::= α A'
                              A' ::= β1 | β2
```

```
<variavel> ::= IDENTIFICADOR | IDENTIFICADOR "=" <expressao>
⇒ <variavel>      ::= IDENTIFICADOR <inicializacao>
  <inicializacao> ::= "=" <expressao> | ε

<condicional> ::= "oraculo" <expressao> <bloco>
               | "oraculo" <expressao> <bloco> "senao" <bloco>
⇒ <condicional> ::= "oraculo" <expressao> <bloco> <alternativa>
  <alternativa> ::= "senao" <bloco> | ε
```

Também foram feitas duas simplificações que não eram necessárias para o LL(1):
`<saida>` e `<atribuicao>` ganharam `<verbo-saida>` e `<prefixo-atribuicao>`
para não repetir a regra, e `<constante>` foi incorporada a `<constantes>`.

O resultado, `docs/gramatica.bnf`, é LL(1) (`node src/cli.js --ll1`):
87 produções, 44 não terminais, nenhum conflito e nenhuma recursão à esquerda.
Exemplos de conjuntos de seleção:

| Produção | Seleção |
| --- | --- |
| `<comandos> ::= <comando> <comandos>` | `{ ingrediente essencia transmutar IDENTIFICADOR oraculo ciclo destilar mostrar revelar }` |
| `<comandos> ::= ε` | `FOLLOW(<comandos>) = { } }` |
| `<inicializacao> ::= "=" <expressao>` | `{ = }` |
| `<inicializacao> ::= ε` | `FOLLOW(<inicializacao>) = { , ; }` |
| `<alternativa> ::= ε` | `FOLLOW(<alternativa>)` não contém `senao` |

### Da gramática ao código

O parser (`src/parser.js`) é descendente recursivo e tem **um método por não
terminal**. A escolha da produção usa os conjuntos FIRST calculados a partir da
própria gramática (`Primeiro.comando`, `Primeiro.tipo`, ...):

```js
// <comando> ::= <declaracao> | <atribuicao> | <condicional> | <enquanto> | <destilar> | <saida> | <bloco>
comando(pai) {
  const no = this.abrir('comando', pai);           // nó da árvore de derivação
  try {
    const t = this.atual().tipo;
    if (Primeiro.declaracao.contem(t)) return this.declaracao(no);
    if (Primeiro.atribuicao.contem(t)) return this.atribuicao(no);
    if (Primeiro.condicional.contem(t)) return this.condicional(no);
    ...
  } catch (e) {
    this.consumirAte(Sincronizacao.comando, e, '<comando>', no);
  }
}

// <inicializacao> ::= "=" <expressao> | ε
inicializacao(pai) {
  const no = this.abrir('inicializacao', pai);
  if (!this.esta('=')) { this.vazio(no); return null; }   // produção ε
  this.casar(no, '=');
  return this.expressao(no);
}
```

Um teste automatizado percorre a árvore de derivação de `exemplos/valido.alq` e
confere se **cada nó interno corresponde exatamente a uma produção** de
`docs/gramatica.bnf`.

---

## 2. Modo pânico (sincronização)

### Analogia com o código de referência da disciplina

| Código de referência (JavaCC) | Paracelso (`src/recuperacao.js`, `src/parser.js`) |
| --- | --- |
| `RecoverySet extends HashSet` | `ConjuntoRecuperacao extends Set` (`contem`, `uniao`, `remover`, `toString`) |
| `First.comando`, `First.tipoID`, ... escritos à mão | `Primeiro.comando`, `Seguinte.comando`, ... **calculados da gramática** |
| `consumeUntil(RecoverySet g, ParseException e, String met)` | `consumirAte(g, erro, metodo, no)` |
| `ParseEOFException` | `ErroFimDeArquivo` |
| `lastError` (não repetir erro no mesmo token) | `ultimoErro` |
| Console: `*** met ***`, `Conjunto de sincronização`, `Ignorando o token`, `Encontrado token de sincronização` | Mesmas mensagens na aba **Modo pânico** e em `node src/cli.js --panico` |

### O algoritmo (`consumirAte`)

```js
consumirAte(g, erro, metodo, no) {
  this.rastro.push(`*** ${metodo} ***`, `     Conjunto de sincronização: ${g}`);
  for (;;) {
    const t = this.atual();
    if (g.contem(t.tipo) && this.podeSincronizar(t)) { /* Encontrado token de sincronização */ break; }
    if (t.tipo === 'EOF') { eof = true; break; }
    /* Ignorando o token */ this.descartados.push(t); this.pos++;
    if (t.tipo === ';') break;              // ";" fecha o comando com erro
  }
  if (this.atual() !== this.ultimoErro) { this.erros.push(erro); this.ultimoErro = this.atual(); }
  if (eof) throw new ErroFimDeArquivo();    // análogo a ParseEOFException
}
```

### Onde os erros são capturados e com quais conjuntos

Regra geral: **sincronizar em FIRST(A) ∪ FOLLOW(A)**, ou seja, recomeçar numa nova
ocorrência de A ou no que pode vir depois dela.

| Ponto de captura | Conjunto de sincronização |
| --- | --- |
| `<globais>` | FIRST(`<declaracao>`) ∪ FOLLOW(`<globais>`) = `ingrediente essencia ritual` |
| cabeçalho `ritual principal` | FIRST(`<bloco>`) = `{` |
| fim do `<programa>` | FOLLOW(`<programa>`) = fim do arquivo |
| `<declaracao>` | FIRST ∪ FOLLOW de `<declaracao>` |
| `<comandos>` | FIRST(`<comando>`) ∪ FOLLOW(`<comandos>`) |
| `<comando>` | FIRST ∪ FOLLOW de `<comando>` (inclui `}`) |

Erros dentro de expressões não são capturados no nível da expressão: eles sobem
até o comando que a contém, que então sincroniza. Isso evita uma cascata de
mensagens para um único erro.

### Ajustes relativos à linguagem Alquimia

1. **O `;` encerra o comando com erro:** ele é consumido e a análise recomeça no
   comando seguinte. Sem isso, o `;` sobraria e causaria um segundo erro.
2. **Um identificador só sincroniza se for seguido de `=`.** Ele pertence a
   FIRST(`<comando>`) por causa das atribuições, mas no ponto de um erro
   costuma ser um nome de variável ou um tipo escrito errado. Exemplo:
   `ingrediente texto a;` produz apenas um erro, e não três.
3. **Mesmo ponto, um só erro:** como o `lastError` do código de referência, um
   erro não é relatado se a sincronização parar no mesmo token do erro anterior.

### Demonstração

Abrir `exemplos/invalido_panico.alq` (menu **Exemplos**), que contém quatro erros:

```
Erro sintático na linha 3, coluna 13: encontrado "texto" (identificador); esperado tipo "terra", "agua", "eter" ou "luz".
Erro sintático na linha 7, coluna 5: encontrado "ciclo" (palavra reservada); esperado ";".
Erro sintático na linha 7, coluna 11: encontrado "ouro" (identificador); esperado "enquanto".
Erro sintático na linha 11, coluna 31: encontrado ";" (delimitador); esperado ")".
```

Rastro do primeiro erro (aba **Modo pânico**):

```
*** <declaracao> ***
     Conjunto de sincronização: "ingrediente" "essencia" "ritual" "{" "oraculo" ... "}"
     Ignorando o token: "texto" (identificador)
     Ignorando o token: "nome" (identificador)
     Ignorando o token: ";" (delimitador)
     ";" encerra o comando com erro; a análise recomeça no comando seguinte.
     Erro sintático na linha 3, coluna 13: ...
```

Na interface, os tokens descartados aparecem **riscados** no editor e como nós
tracejados sob um nó **ERRO** na árvore de derivação. Para um `;` esquecido, um
marcador em cinábrio aparece no fim da linha em que ele faltou.

---

## 3. Interface gráfica

Iniciar com `node src/servidor.js` (ou dois cliques em `iniciar-interface.cmd`).
O navegador abre em `http://127.0.0.1:5173/`.

| Requisito do enunciado | Onde aparece na interface |
| --- | --- |
| Leitura de arquivos | Botões **Abrir**, **Salvar** e **Salvar como** (o arquivo real é gravado no Edge e no Chrome), arrastar e soltar um arquivo no editor, menu **Exemplos** |
| Exibir o código sendo elaborado | Editor com numeração de linhas, realce de sintaxe e recuo automático |
| Contagem de linhas | Rodapé: linhas, caracteres, tokens, erros e posição do cursor |
| Tokens reconhecidos | Aba **Tokens**: lexema, categoria, tipo, linha e coluna (clique para localizar no código) |
| Texto de aceitação ou não | Barra de fases com os glifos Sal (léxico), Mercúrio (sintático) e Enxofre (semântico), e a frase "Programa aceito. Transmutação concluída…" ou "Programa rejeitado…" |
| Mensagens de erro | Aba **Mensagens** (clique para ir ao erro) e aba **Modo pânico** (rastro da sincronização) |
| Árvore sintática | Aba **Árvore sintática**: árvore de derivação LL(1) ou AST, com zoom e nós recolhíveis |

A compilação roda a cada tecla digitada, com os mesmos módulos de `src/` usados
pela linha de comando.

### Pontos extras

- **Realce visual das linhas com erro:** fundo em cinábrio e número da linha
  destacado, sublinhado ondulado no token do erro sintático (pontilhado no
  semântico), tokens descartados riscados e marcador no ponto em que falta um
  símbolo.
  Passar o mouse sobre o número da linha mostra a mensagem.
- **Geração de código executável:** o botão **Gerar executável** traduz o programa para C
  (`src/gerador_c.js`), chama o `gcc -std=c99 -O2` e mostra a saída do
  executável. Pela linha de comando:
  `node src/cli.js exemplos/valido.alq --executavel valido`.
  A saída do executável é idêntica à do JavaScript gerado (botão **Executar**).
  Isso foi verificado em 13 programas de teste, inclusive na formatação de
  números reais.

### Sugestão de ordem para a demonstração

1. Abrir `valido.alq`: mostrar a barra de fases acesa, os tokens, a árvore de derivação
   (desmarcar "compactar cadeias" para ver todos os não terminais) e a AST.
2. Clicar em **Executar** e em **Gerar executável**; abrir **Código gerado** › C.
3. Abrir `invalido_panico.alq`: mostrar as linhas destacadas, as mensagens, o
   rastro do modo pânico e os nós ERRO na árvore.
4. Digitar um erro ao vivo (apagar um `;`) e mostrar a atualização imediata.
5. Aba **Gramática LL(1)**: percorrer as etapas 1 → 4 no seletor, mostrando os
   conflitos desaparecendo, a tabela preditiva e os conjuntos de sincronização.
