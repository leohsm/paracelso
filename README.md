# Paracelso — compilador da linguagem Alquimia

Projeto didático baseado em um glossário de temática alquímica fornecido como referência. Implementa análise léxica, análise sintática LL(1) com recuperação de erros em modo pânico, análise semântica, tradução para JavaScript e para C, além de uma interface gráfica. O compilador é escrito em JavaScript e requer **Node.js 20 ou superior**, sem pacotes externos.

## Entrega

| Arquivo | Conteúdo |
| --- | --- |
| [`apresentacao.pdf`](apresentacao.pdf) | Slides do 2º trabalho: transformação em LL(1), modo pânico e interface |
| [`artigo.pdf`](artigo.pdf) | Artigo no formato SBC do 1º trabalho (definição, análises, BNF e exemplos) |
| [`iniciar-interface.cmd`](iniciar-interface.cmd) | Abre a interface gráfica no Windows (dois cliques); exige Node.js 20+ |
| [`exemplos/`](exemplos) | Programas válido e inválidos; `invalido_panico.alq` demonstra o modo pânico |
| [`src/`](src), [`gui/`](gui), [`tests/`](tests) | Código do compilador, da interface e testes (`node --test`) |
| [`docs/`](docs) | Gramática, etapas LL(1), fontes LaTeX do artigo e dos slides |

## Interface gráfica (2º trabalho)

```sh
node src/servidor.js
```

No Windows, também é possível dar dois cliques em `iniciar-interface.cmd`. O navegador abre em `http://127.0.0.1:5173/`; para encerrar, use Ctrl+C no terminal.

![Interface com o exemplo de modo pânico](docs/interface.png)

A interface segue a identidade visual do Paracelso ("compilar é transmutar"):
- **Cores:** fundo nigredo e os pigmentos ouro, verdete, cinábrio e prata.
- **Fontes:** EB Garamond na marca e na frase de estado; IBM Plex Mono no restante. As fontes estão em `gui/fontes/` (licença OFL), então a interface funciona sem internet.
- **Fases:** cada análise tem um glifo da *tria prima* (Sal, Mercúrio e Enxofre).
- **Árvore:** nós com contorno colorido sobre um fundo pautado.

O rodapé alterna entre o tema escuro (nigredo) e o claro (pergaminho), que projeta melhor em sala. O botão **?** mostra um guia rápido e os atalhos. Para a demonstração, a URL aceita os parâmetros `?arquivo=exemplos/valido.alq`, `&aba=panico`, `&tema=pergaminho` e `&ajuda`.

| Requisito do enunciado | Implementação |
| --- | --- |
| Análise léxica e sintática do 1º bimestre | `src/lexer.js` e `src/parser.js` |
| Leitura de arquivos | Abrir, Salvar e Salvar como (grava o próprio arquivo no Edge e no Chrome), arrastar e soltar, menu Exemplos; na linha de comando, o arquivo é informado como argumento |
| Interface de interação | `gui/` servida por `src/servidor.js` |
| Código sendo elaborado | Editor com numeração de linhas, realce de sintaxe e recuo automático; a compilação roda a cada tecla |
| Contagem de linhas | Rodapé: linhas, caracteres, tokens, erros e posição do cursor |
| Tokens reconhecidos | Aba Tokens (lexema, categoria, tipo, linha, coluna) |
| Texto de aceitação ou não | Barra de fases com os glifos da tria prima (Sal = léxico, Mercúrio = sintático, Enxofre = semântico) e a frase "Programa aceito. Transmutação concluída…" ou "Programa rejeitado…" |
| Mensagens de erro | Aba Mensagens (clique para localizar) |
| Sincronização do modo pânico | `consumirAte` em `src/parser.js` e conjuntos em `src/recuperacao.js`, análogos a `consumeUntil`, `RecoverySet`, `First` e `ParseEOFException` do código de referência; rastro na aba Modo pânico |
| Árvore sintática | Aba Árvore sintática: árvore de derivação LL(1) (com nós de erro) ou AST; zoom pela roda do mouse ou pelos botões, arraste para mover e nós recolhíveis |
| Transformação em LL(1), para a apresentação | `docs/ll1/etapa*.bnf`, aba Gramática LL(1) e `node src/cli.js --ll1` |
| Extra: realce das linhas com erro | Fundo e número da linha destacados, sublinhado no token, tokens descartados riscados e marcador no ponto em que falta um símbolo |
| Extra: código executável | Botão Gerar executável e opção `--executavel`: tradução para C (`src/gerador_c.js`) compilada com o gcc |

O roteiro da apresentação, com os passos da transformação em LL(1), o código do modo pânico e a ordem sugerida da demonstração, está em [docs/apresentacao.md](docs/apresentacao.md). Os slides estão em [apresentacao.pdf](apresentacao.pdf). Uma versão mais técnica, com FIRST/FOLLOW, código e tabelas, está em [docs/slides/slides-detalhados.pdf](docs/slides/slides-detalhados.pdf). As fontes Beamer ficam em `docs/slides/` e seguem o visual do modelo de apresentação da UTFPR.

### gcc

O botão **Gerar executável** e a opção `--executavel` precisam do gcc no `PATH`. No Windows, instale o MinGW-w64, por exemplo com `winget install BrechtSanders.WinLibs.POSIX.UCRT`, e abra um novo terminal. Também é possível informar o caminho na variável `PARACELSO_GCC`. Sem o gcc, o restante da interface funciona normalmente, e o rodapé mostra "gcc: não encontrado".

## Linha de comando

```sh
node src/cli.js exemplos/valido.alq                     # compila e informa aceitação
node src/cli.js exemplos/valido.alq --gerar saida.js     # gera JavaScript
node saida.js
node src/cli.js exemplos/valido.alq --executavel valido  # gera valido.c e o executável (gcc)
```

Saída do programa:

```text
Transmutação realizada!
10 3 0.95
```

Também aceita o código-fonte pela entrada padrão até EOF. No PowerShell:

```powershell
Get-Content -Raw -Encoding UTF8 exemplos/valido.alq | node src/cli.js
```

No CMD, Linux ou macOS:

```sh
node src/cli.js < exemplos/valido.alq
```

Outras opções:

```sh
node src/cli.js exemplos/valido.alq --tokens              # somente análise léxica
node src/cli.js exemplos/valido.alq --arvore              # árvore de derivação em texto
node src/cli.js exemplos/valido.alq --ast                 # AST em JSON
node src/cli.js exemplos/invalido_panico.alq --panico     # rastro do modo pânico
node src/cli.js exemplos/valido.alq --gerar-c valido.c    # somente o código C
node src/cli.js --ll1                                     # FIRST, FOLLOW e conflitos da gramática final
node src/cli.js docs/ll1/etapa1_original.bnf --ll1        # mesma análise para uma etapa da transformação
node src/cli.js --ajuda
```

As opções de saída são mutuamente exclusivas. `--gerar -` e `--gerar-c -` escrevem na saída padrão. O programa retorna `0` em sucesso, `1` em erro no código-fonte (ou gramática que não é LL(1)) e `2` em erro de uso ou de leitura/gravação. Diagnósticos são escritos na saída de erros.

## Requisitos do 1º trabalho

| Requisito do enunciado | Implementação |
| --- | --- |
| Análise léxica | `src/lexer.js`, com tokens, lexemas, linha e coluna |
| Análise sintática | `src/parser.js`, descendente recursivo LL(1), com árvore de derivação e AST |
| Token originário e esperado, em português | `src/diagnostico.js`; recuperação em modo pânico e múltiplos diagnósticos |
| Dois laços | `ciclo enquanto condição { ... }` e `destilar quantidade vezes { ... }` |
| Condicional | `oraculo condição { ... } senao { ... }` |
| Declaração única sem/com atribuição | `ingrediente terra a;` e `ingrediente terra a = 1;` |
| Lista sem/com atribuição | `ingrediente terra a, b;` e `ingrediente terra a = 1, b = 2;` |
| Ao menos três tipos | `terra` (inteiro), `agua` (real), `eter` (texto), `luz` (booleano) |
| Entrada padrão | Sem argumento de arquivo, lê stdin até EOF |
| Parte escrita no formato SBC | `artigo.pdf`, com a fonte em `docs/artigo.tex` e o estilo SBC incluído |
| Gramática em BNF e exemplos | `docs/gramatica.bnf` e `exemplos/*.alq`, também incluídos no artigo |

A análise semântica acrescenta verificação de tipos, resolução de nomes, escopos e constantes. Funções, parâmetros, retorno, arrays e entrada de dados durante a execução ficam fora desta versão; o glossário contém propostas para extensões futuras.

## Organização

| Arquivo | Função |
| --- | --- |
| `src/lexer.js` | Análise léxica |
| `src/gramatica.js` | Gramática LL(1) usada pelo parser (idêntica a `docs/gramatica.bnf`) |
| `src/ll1.js` | Leitura de BNF, FIRST, FOLLOW, seleção, tabela preditiva, conflitos e recursão à esquerda |
| `src/recuperacao.js` | `ConjuntoRecuperacao`, `Primeiro`, `Seguinte`, `Sincronizacao` e `ErroFimDeArquivo` |
| `src/parser.js` | Parser descendente recursivo (um método por não terminal) e modo pânico (`consumirAte`) |
| `src/semantico.js` | Escopos, tipos e constantes |
| `src/gerador.js`, `src/gerador_c.js` | Tradução para JavaScript e para C |
| `src/gcc.js` | Localização e chamada do gcc |
| `src/compilador.js` | Encadeia as etapas |
| `src/cli.js` | Linha de comando |
| `src/servidor.js`, `gui/` | Interface gráfica |
| `docs/ll1/` | Etapas da transformação da gramática em LL(1) |

## Linguagem

```text
ingrediente terra ouro = 5, prata;
essencia agua PI = 3.1415;

ritual principal {
    ingrediente eter anotacao = "Experimento concluído";
    ingrediente luz pronto = ativo;
    ciclo enquanto ouro < 10 {
        transmutar ouro = ouro + 1;
    }
    destilar 3 vezes {
        prata = prata + 1;
    }
    oraculo pronto {
        mostrar(anotacao, ouro, prata);
    } senao {
        revelar("Experimento interrompido");
    }
}
```

Os tipos são obrigatórios nas declarações. Ingredientes sem inicialização recebem `0`, `0.0`, `""` ou `falso`, conforme o tipo. A divisão produz `agua`; a promoção de `terra` para `agua` é permitida, mas a conversão inversa é rejeitada. Consulte a [especificação completa](docs/linguagem.md).

## Erros e testes

```sh
node src/cli.js exemplos/invalido_lexico.alq
node src/cli.js exemplos/invalido_sintatico.alq
node src/cli.js exemplos/invalido_semantico.alq
node src/cli.js exemplos/invalido_panico.alq --panico
node --test
```

O exemplo sintático omite `;` depois de `10` e produz:

```text
Erro sintático na linha 3, coluna 5: encontrado "mostrar" (palavra reservada); esperado ";".
```

O token encontrado é `mostrar`, pois é nessa posição que o parser percebe a ausência do delimitador; a interface marca também o fim da linha 2, onde o `;` faltou. O exemplo léxico contém `@`; o semântico apresenta inicialização incompatível, nome não declarado, tentativa de alterar uma essência e condição não booleana; o de pânico tem quatro erros sintáticos, relatados sem erros em cascata.

A suíte contém **84 testes**. Eles cobrem aceitação, rejeição, recuperação sintática, a gramática LL(1) e suas etapas, a correspondência entre a árvore de derivação e as produções, o rastro do modo pânico, a geração de JavaScript e de C, a linha de comando e o servidor da interface. O teste que compila com o gcc é pulado quando o gcc não está instalado.

## Artigo SBC (1º trabalho)

O [artigo](artigo.pdf) ([fonte LaTeX](docs/artigo.tex)) contém definição de compiladores, descrições das três análises, documentação da implementação, BNF completa, programa válido, programas inválidos com explicação dos erros e resultados dos testes. A autoria está preenchida com Leonardo Herrero S. Martins, Ciência da Computação, Universidade Tecnológica Federal do Paraná (UTFPR), Medianeira -- Paraná -- Brasil, sem e-mail.

O arquivo `docs/sbc-template.sty` foi obtido do [modelo disponibilizado pelo SBGames](https://www.sbgames.org/arquivos/Template_SBC/template-latex/), evento da SBC. A fonte de formatação está preservada no projeto.

Para recompilar em uma instalação LaTeX com os pacotes utilizados:

```sh
cd docs
pdflatex -interaction=nonstopmode -halt-on-error artigo.tex
pdflatex -interaction=nonstopmode -halt-on-error artigo.tex
```

O PDF é gerado em `docs/`; copie-o para a raiz como `artigo.pdf`. O mesmo vale para os slides: `docs/slides/slides.tex` gera `slides.pdf`, que corresponde a `apresentacao.pdf` na raiz.

Alternativamente, use `tectonic artigo.tex` na pasta `docs`. No Overleaf, envie os arquivos de `docs` e `exemplos`, preservando essa estrutura de pastas, e selecione `docs/artigo.tex` como documento principal. Não é necessário BibTeX: as referências estão no próprio artigo.
