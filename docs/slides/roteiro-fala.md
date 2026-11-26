# Roteiro de fala — slides do 2º trabalho

Guia para apresentar `slides.pdf` em cerca de 10 minutos. Cada slide tem o que dizer em poucas frases. Não é preciso decorar: basta explicar a ideia com suas palavras. No fim há respostas curtas para perguntas prováveis.

---

## 1. Capa (15 s)

> "Este é o Paracelso, o compilador da linguagem Alquimia que fizemos no primeiro bimestre. Neste trabalho mostro três coisas: como a gramática foi transformada em LL(1), como funciona a recuperação de erros em modo pânico e a interface gráfica."

## 2. O que foi feito (30 s)

Leia os três cartões:

> "Primeiro, ajustei as regras da linguagem para o compilador decidir o que fazer olhando só um token. Segundo, o compilador não para no primeiro erro: ele se recupera e encontra os outros. Terceiro, existe uma tela para abrir o código e ver tudo. Também fiz os dois extras: as linhas com erro ficam destacadas, e o programa pode virar um executável."

## 3. Como o compilador lê um programa (45 s)

Siga as caixas da esquerda para a direita:

> "O compilador trabalha em etapas. O **léxico** quebra o texto em pedaços chamados tokens, como as palavras de uma frase. O **sintático** confere se esses tokens estão na ordem certa, de acordo com a gramática. O **semântico** confere se faz sentido, por exemplo se a variável foi declarada e se os tipos combinam. Por fim, a **geração** traduz o programa para JavaScript ou C."

> "É como corrigir uma redação: palavras, depois gramática, depois sentido. Este trabalho é sobre a etapa 2, a sintática."

## 4. LL(1) (1 min)

Aponte para as setas:

> "O analisador sintático lê o programa e precisa escolher qual regra usar. Na Alquimia, se o comando começa com `ciclo`, é um laço; se começa com `oraculo`, é um condicional. Ele decide **olhando só o primeiro token**. Uma gramática que permite isso se chama **LL(1)**."

> "Se duas regras puderem começar com o mesmo token, o compilador fica em dúvida. Isso se chama **conflito**, e uma gramática LL(1) não pode ter nenhum."

## 5. Os 3 problemas (1 min)

> "A primeira versão da gramática era a mais natural de escrever, mas tinha três problemas:"

1. **Ambiguidade:** "`1 + 2 * 3` podia ser lido de dois jeitos, porque a regra não dizia que a multiplicação vem antes."
2. **Recursão à esquerda:** "Uma regra dizia que, para ler comandos, primeiro se lê comandos. No código, a função chamaria a si mesma para sempre."
3. **Início igual:** "Uma variável com valor (`ouro = 5`) e sem valor (`ouro`) começam com o mesmo token. Olhando só o nome, não dá para saber qual regra usar."

## 6. As 3 correções (1 min)

Uma correção para cada problema, na mesma ordem:

1. **Precedência:** "Criei uma regra para cada nível de operador. A multiplicação fica num nível mais baixo, então é feita antes, como na matemática."
2. **Recursão à direita:** "A regra passou a dizer 'lê um comando e depois o resto'. Como cada passo consome um token, o laço infinito acaba."
3. **Fatoração:** "Juntei a parte igual: primeiro lê o nome e só depois verifica se vem um `=`. Assim, a decisão passa para o token seguinte."

## 7. Resultado (30 s)

> "A gramática original tinha 14 conflitos. Depois das três correções, ficou com zero, ou seja, é LL(1). Esses números não foram contados à mão: o próprio compilador analisa a gramática, e isso aparece na interface."

## 8. Modo pânico (1 min)

Explique o exemplo da direita:

> "Quando o compilador encontra um erro, ele não desiste. Primeiro anota o erro; depois pula tokens até um ponto seguro; dali, continua a análise."

> "No exemplo faltou a palavra `enquanto`. O compilador esperava `enquanto`, mas achou `ouro`. Então anota o erro, pula `ouro`, `<` e `10` e, ao chegar na chave `{`, que é um ponto seguro, continua normalmente."

## 9. Ponto seguro (45 s)

> "Um ponto seguro é um token a partir do qual dá para recomeçar: o início de um novo comando, como `ciclo` ou `ingrediente`, ou o fim de um bloco, a chave `}`. Na teoria, isso é a união dos conjuntos FIRST e FOLLOW da regra."

Aponte para a tabela:

> "Fiz de forma análoga ao código visto em aula: o `consumeUntil` virou `consumirAte`, o `RecoverySet` virou `ConjuntoRecuperacao`, e assim por diante."

## 10. Exemplo com 4 erros (45 s)

> "Este programa tem quatro erros: um tipo que não existe, um ponto e vírgula esquecido, a falta do `enquanto` e um parêntese que não foi fechado. O compilador mostra os quatro de uma vez. Sem o modo pânico, só o primeiro apareceria."

Se perguntarem por que o erro do `;` aparece na linha 7: "O `;` faltou no fim da linha 6, mas o compilador só percebe quando lê o próximo token, `ciclo`, que está na linha 7. A interface marca também o fim da linha 6."

## 11. A interface (45 s)

Percorra os números:

> "Aqui está a interface com o programa de erros aberto. Em 1, abrimos e salvamos arquivos. Em 2, aparece se o programa foi aceito ou rejeitado. Em 3 está o código, com as linhas de erro destacadas. Em 4, as mensagens de erro. Em 5, a árvore sintática, os tokens e a análise da gramática. Em 6, a contagem de linhas, tokens e erros. Em 7, os botões para executar."

## 12. Pontos extras (30 s)

> "Os dois extras: as linhas com erro ficam coloridas, e os tokens que o modo pânico pulou aparecem riscados. E o programa pode ser traduzido para C e compilado com o gcc, gerando um executável de verdade."

## 13. Demonstração (2 a 3 min)

Antes da apresentação, rode `node src/servidor.js` (ou dê dois cliques em `iniciar-interface.cmd`) e deixe o navegador aberto.

1. No menu **Exemplos**, abra `valido.alq`. Mostre "Programa aceito", a aba **Tokens** e a aba **Árvore sintática**.
2. Clique em **Executar** e mostre a saída na aba **Saída**.
3. Abra `invalido_panico.alq`. Mostre as linhas destacadas e as 4 mensagens. Clique em uma mensagem para ir até o erro.
4. Volte a `valido.alq`, apague um `;` e mostre o erro aparecendo na hora.

Se sobrar tempo, abra a aba **Gramática LL(1)** e troque a etapa no seletor para mostrar os conflitos diminuindo.

> Atenção: o botão **Gerar executável** só funciona com o gcc instalado. Se não estiver, mostre a aba **Código gerado › C** e diga que o código C é gerado e que o gcc o transforma em executável.

## 14. Conclusão (20 s)

> "Resumindo: a gramática virou LL(1), passando de 14 conflitos para nenhum; o modo pânico encontra todos os erros de uma vez; e a interface mostra tudo o que foi pedido, incluindo os extras. Obrigado!"

---

## Perguntas prováveis

**O que é um token?**
A menor unidade com significado no programa, como uma palavra numa frase: `ciclo`, `ouro`, `<`, `10`.

**O que significa LL(1)?**
Lê o programa da esquerda para a direita (L), constrói a derivação mais à esquerda (L) e olha 1 token à frente para decidir.

**O que é FIRST e FOLLOW?**
FIRST de uma regra são os tokens que podem aparecer no começo dela. FOLLOW são os tokens que podem aparecer logo depois dela. O compilador calcula esses conjuntos sozinho a partir da gramática (`src/ll1.js`).

**O que é um conflito?**
Quando, para a mesma regra, duas alternativas podem começar com o mesmo token. Com um token só, o compilador não saberia qual escolher.

**Por que a recursão à esquerda é um problema?**
O analisador tem uma função para cada regra. Se a regra começa chamando a si mesma, a função chama a si mesma antes de ler qualquer token e entra em laço infinito.

**Trocar para recursão à direita não muda a ordem das contas?**
Não. A árvore final é montada de forma que `10 - 3 - 2` continua valendo 5, isto é, a conta continua sendo feita da esquerda para a direita.

**Por que o modo pânico se chama assim?**
Porque, diante de um erro, o compilador descarta tokens sem tentar entendê-los ("em pânico") até achar um ponto seguro.

**Por que o `;` encerra o comando com erro?**
Se o `;` não fosse consumido junto com o comando errado, ele sobraria e geraria um segundo erro falso.

**Qual a diferença entre a árvore de derivação e a AST?**
A árvore de derivação mostra cada regra da gramática usada. A AST (árvore sintática abstrata) é uma versão resumida, só com o que importa para executar o programa. A interface mostra as duas.

**A interface usa algum framework?**
Não. É HTML, CSS e JavaScript puros, servidos por um pequeno servidor em Node.js, sem bibliotecas externas.

**Como o programa vira executável?**
O compilador traduz o programa Alquimia para a linguagem C (`src/gerador_c.js`). Depois, o gcc compila esse C e gera um `.exe`.

**Como você sabe que funciona?**
Há 84 testes automatizados (`node --test`), que conferem aceitação, erros, o modo pânico, a gramática LL(1) e a geração de código.
