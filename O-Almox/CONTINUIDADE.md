# Continuidade do projeto

## Estado atual

- Aplicação ASP.NET Core em serviço Windows local, com HTTPS em `https://localhost:7443`.
- Cadastro de materiais disponível com 32 exemplos. A última verificação confirmou que a tela de login responde por HTTPS e que a página inicial exige autenticação.
- A conta `operador1` é a única ativa, conforme verificação no banco. A gestão de usuários, matrícula, e-mail e troca de senha provisória ficam para depois das telas operacionais.
- Recebimento manual está publicado. O modo escuro preto e grafite é padrão, com modo claro púrpura persistido no navegador.
- Entregas e devoluções têm regras documentadas e aguardam implementação.

## Trabalho em andamento

O fluxo manual permite criar romaneio, registrar contribuições individuais, consolidar a conferência, concluir com divergências e vincular novas chegadas para reduzir faltas. Arquivos principais em `Pages/Recebimentos.cshtml`, `Receiving/ReceivingRepository.cs` e `database/004-receiving.sql`. A seleção do tema usa `Pages/Tema.cshtml.cs`, o layout compartilhado e `wwwroot/css/site.css`.

Arquivos de referência: `DECISOES_DO_PROJETO.md`, `src/Insumos.Web/Pages`, `src/Insumos.Web/Materials/MaterialRepository.cs`, `database` e `scripts/Initialize-Database.ps1`.

## Próxima verificação

Nove testes passaram. O cenário de 167 unidades com 140 conferidas confirmou o saldo de 27, abatido por chegadas de 10 e 17, com a contagem original preservada. O serviço foi atualizado e respondeu por HTTPS. Foi verificado o tema escuro inicial, a persistência do modo claro e a exigência de autenticação na rota de recebimento. A revisão visual autenticada fica para a sessão do usuário.

OCR de foto, leitura de etiquetas e contagem sem conexão exigem validação própria com amostras representativas.

## Teste provisório na aplicação

A lista de Recebimentos passou a mostrar somente romaneios originais. Vermelho abre romaneios que precisam de revisão ou estão em andamento. Verde indica concluído e sem diferença por material. No detalhe, amarelo indica sobra, e chegadas vinculadas ficam acessíveis abaixo da conferência. O total exibido no original consolida as chegadas concluídas. A contagem original segue preservada. Reabertura justificada, edição das previsões durante a contagem e chegada com vários itens aguardam desenho e implementação.

Foi criado o recebimento local 1, com referência `TESTE PROVISÓRIO - Conferência de 167 unidades`, para o material de demonstração `DEMO-001`. A validação do usuário deve registrar 140, concluir a conferência e lançar chegadas de 10 e 17. Após a validação, remover esse recebimento e suas chegadas vinculadas em uma transação, preservando o cadastro de materiais e os demais recebimentos.

O usuário confirmou que os registros gerados durante os testes são descartáveis e devem sair do histórico operacional. Identificar cada cenário de teste e suas chegadas vinculadas para excluir somente esses registros quando a validação correspondente terminar.
