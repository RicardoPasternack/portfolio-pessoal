# Sistema logístico de insumos — decisões do projeto

Registro inicial: 13/11/2026. Fonte: levantamento e confirmações do usuário nesta conversa.

Este documento registra decisões de negócio aprovadas, propostas técnicas e dúvidas pendentes. Nenhum sistema foi implementado ou testado nesta etapa. As fotos e os vídeos foram consultados como referência; não foram copiados cadastros corporativos para este projeto.

## 1. Objetivo e forma de trabalho

Construir um produto simples, profissional, modular e evolutivo para recebimento, conferência, estoque e distribuição de insumos. Uso inicial por aproximadamente quatro pessoas.

- Explicar antes de implementar; trabalhar uma etapa por vez e aguardar confirmação.
- Explicar a finalidade dos arquivos antes de criá-los; ao fornecer código, indicar caminho exato e conteúdo completo.
- Validar cada etapa com verificações adequadas e preservar decisões aprovadas.
- Documentar descobertas sem inventar regras do processo real.
- Usar identidade própria e dados fictícios no protótipo, incluindo pessoas, fornecedores, códigos e documentos.
- Há intenção futura de licenciamento. Titularidade e condições contratuais continuam sujeitas à avaliação específica; anonimizar dados não resolve sozinho essas questões.

## 2. Escopo e ordem aprovados

1. Cadastro de materiais e recebimento, incluindo contagens e divergências.
2. Entrega, inventário por técnico e devolução, conforme regras levantadas abaixo.

Machine learning, sugestões por cargo, integrações diretas e funcionalidades avançadas ficam para evolução futura. Os chamados externos podem inicialmente ser registrados por referência.

## 3. Ambiente e acesso

### Confirmado

- Vários aparelhos compartilham o mesmo estoque pela rede local.
- Aplicativo e dados devem funcionar localmente, sem depender de serviços na internet, inclusive leitura de códigos e extração da foto do romaneio.
- Se o aparelho perder conexão com o servidor, deve preservar a contagem e permitir continuar; os registros serão enviados após reconexão.
- Os colegas só podem visualizar no consolidado os dados já recebidos pelo servidor. Atualização durante o trabalho é desejada; mecanismo e frequência ainda não foram escolhidos.
- Quatro contas individuais, inicialmente com perfil Administrador e acesso completo às funções do aplicativo, inclusive cancelamento com justificativa.
- Ações devem preservar usuário, data e horário. Administração do aplicativo não implica acesso direto ao banco ou servidor.
- Perfis limitados poderão ser definidos posteriormente.

### Propostas técnicas ainda não definitivas

- Monólito modular, proporcional ao projeto, sem microserviços no início.
- C# com ASP.NET Core, SQL Server central e interface responsiva; PWA é possibilidade.
- Armazenamento local para contagens desconectadas será necessário, mas tecnologia, limites e segurança ainda serão avaliados. SQLite não foi escolhido definitivamente.
- Camadas, DTOs, validação, tratamento centralizado de erros, auditoria, migrations e testes serão aplicados quando justificados.
- Infraestrutura, hospedagem, licenciamento, HTTPS/câmera, backup, recuperação e políticas corporativas precisam de validação. A existência de SQL Server na máquina do usuário não confirma um servidor de produção autorizado.

## 4. Cadastro e identificação de materiais

Existe uma relação de código interno e descrição dos materiais. O código SAP aparece em etiquetas e também em tabela de consulta. Códigos devem ser tratados como texto, preservando zeros e separadores.

Campos iniciais propostos: código interno, descrição, categoria, unidade de medida, forma de controle e ativo/inativo. Valor unitário foi observado na base de referência; finalidade, obrigatoriedade e acesso interno ainda precisam ser definidos. O técnico não verá valores unitários nem valores financeiros no comprovante.

| Material | Regra confirmada |
| --- | --- |
| Uniformes | Código interno distinto por modelo/tamanho; controle por quantidade. |
| Demais ferramentas, como martelo e chave de fenda | Código interno e quantidade. |
| Celular | Identificação individual pelo IMEI1; não exigir série nem IMEI2. IMEI1 obrigatório na entrega. |
| Chip | Item próprio, identificado pelo ICCID, sem exigir número da linha. ICCID obrigatório na entrega. |
| Power Meter e clivador | Código interno para o produto e série individual obrigatória na entrega. No recebimento, conferência por código e quantidade, sem exigir série. |

O ICCID pode ter 19 ou 20 dígitos; não exigir exatamente 20. Validações completas dos identificadores serão detalhadas antes da implementação.

Alguns materiais não têm etiqueta utilizável. Deve ser possível localizar por descrição/lista ou código interno e digitar a quantidade. A identificação visual atual foi relatada pelo usuário.

Um cadastro único de materiais será usado pelas categorias. Identificadores individuais terão tipo apropriado (IMEI1, série, ICCID); renomear todos como série não resolve duplicidade. Códigos externos poderão ser associados ao cadastro interno considerando a origem. Formatos e regras de unicidade ainda precisam ser validados com etiquetas reais. QR Code de instrução/serviço não deve ser presumido identificador de estoque.

## 5. Recebimento e conferência

### Processo real relatado

- A equipe compara código do produto, quantidade e correspondência do material físico com a descrição do romaneio.
- A divisão de caixas é verbal, feita entre a equipe; não exigir atribuição formal por caixa.
- Divergências são anotadas e comunicadas à chefe, que consulta a fornecedora.
- Quantidades de um mesmo material podem estar distribuídas entre caixas e entre contagens de pessoas diferentes.
- O número de participantes varia a cada ocasião.

### Fluxo aprovado para o produto

1. Fotografar o romaneio com guia de enquadramento.
2. Extrair os campos para um rascunho e revisar/corrigir antes de confirmar a lista de referência.
3. Cada usuário abre sua contagem vinculada ao recebimento.
4. Identificar material por leitura ou entrada manual e registrar a quantidade.
5. Permitir editar ou cancelar um lançamento antes da confirmação.
6. Cada pessoa finaliza somente sua contribuição, mesmo incompleta. Isso não encerra o recebimento nem o trabalho dos colegas.
7. Reunir as contagens enviadas no servidor e calcular o resultado consolidado.
8. Concluir o recebimento, inclusive com divergências, preservando participantes, datas e horários.
9. Acompanhar as divergências em histórico separado e vinculado aos itens e ao recebimento.

A extração da foto sem internet é requisito, não capacidade já demonstrada. O usuário relata modelo padronizado de romaneio; a precisão e variações exigem prova de viabilidade. Campos cortados ou ilegíveis não serão inferidos.

O total contado pode resultar de bipes por unidade ou identificação do produto seguida de quantidade manual. Não somar as duas formas em duplicidade. A opção manual deve estar disponível sem exigir três tentativas. Falha de leitura é diferente de código lido mas não cadastrado.

### Resultado visual

Manter apresentação enxuta, semelhante ao romaneio: código, descrição, quantidade prevista, quantidade contada e diferença. Diferença = contado − previsto. Mostrar número negativo em vermelho e zero em verde. Não acrescentar frases repetidas de falta em cada linha. A apresentação acessível será detalhada na interface.

Enquanto houver contagens em andamento ou não enviadas, a diferença é provisória. Exemplo: 7 + 80 + 80 = 167 unidades contadas no mesmo recebimento.

### Divergências e chegadas posteriores

- O recebimento pode ser concluído e a divergência continuar aberta.
- Guardar quantidade faltante original, item, referência do recebimento, participantes e datas/horários.
- Chegada posterior com o mesmo GE gera **novo lançamento de recebimento**, vinculado à divergência anterior.
- A regularização reduz o saldo pendente e preserva todas as conferências originais.
- Exemplo aprovado: 167 previstas; 140 conferidas; falta original 27. Novo recebimento de 10 reduz o saldo para 17. Outro de 17 zera o saldo.
- O novo recebimento não deve recriar a falta contra o total original de 167.

O GE é uma referência relatada pelo usuário para relacionar chegadas. Sua unicidade e a identificação completa do romaneio permanecem pendentes; não assumir GE como chave global única.

### Telas aprovadas como base

1. Romaneio: foto, revisão e confirmação dos dados.
2. Minha contagem: leitura/busca, quantidade, edição e finalização individual.
3. Resultado do recebimento: consolidado da equipe, diferença e conclusão.
4. Divergências: histórico, saldo e novos recebimentos vinculados.

### Cuidados propostos para implementação

- Diferenciar salvo no aparelho de confirmado pelo servidor.
- Reenvio não pode duplicar contagens.
- Confirmar que todas as contribuições foram enviadas antes da conclusão; o servidor não conhece sozinho registros em aparelhos desconectados.
- Definir tratamento de envios tardios, contagem do mesmo material físico por engano e concorrência antes de implementar.
- Concluir conferência não significa executar distribuição aos técnicos.

## 6. Modelo conceitual inicial aprovado

Ainda não são tabelas criadas. O desenho é incremental.

| Registro | Responsabilidade |
| --- | --- |
| Usuário | Identificar o operador e a autoria das ações. |
| Produto | Cadastro comum dos materiais. |
| Romaneio e item de romaneio | Documento e quantidades previstas, preservando código/descrição originais. |
| Recebimento | Uma chegada ligada ao romaneio. |
| Contagem individual e lançamento de contagem | Contribuição de um usuário e suas quantidades por item. |
| Divergência | Falta original identificada na conclusão. |
| Regularização | Vínculo de um novo recebimento com a falta anterior e quantidade aplicada. |

Um romaneio pode ter vários recebimentos; um recebimento reúne várias contagens individuais. Saldo da divergência é calculado a partir da falta original e das regularizações válidas. Outros tipos de divergência e seus efeitos ainda serão detalhados.

## 7. Entrega e inventário por técnico — etapa posterior

- Técnicos são identificados por matrícula; a busca preenche o nome para confirmação.
- O inventário por matrícula mostra os materiais sob responsabilidade, quantidades e identificadores aplicáveis, preservando o histórico.
- A planilha enviada pela chefe contém matrícula, materiais e quantidades solicitadas.
- Permitir entrega por solicitação e entrega direta sem solicitação prévia.
- Selecionar categoria, material pela descrição e quantidade. Código interno permanece associado sem precisar ser o destaque da lista.
- Uma entrega pode reunir uniforme, EPI, ferramentas, celular e chip em um comprovante único.
- Entregas podem ser parciais. Guardar solicitado, entregue e pendente por item.
- O técnico confere e assina com o dedo na tela somente os materiais efetivamente entregues naquela ocasião.
- Entregas posteriores geram novos comprovantes e assinaturas.
- Preservar itens, quantidades, identificadores, responsável, data/hora e assinatura. Alterar a lista assinada exige novo registro/confirmação e assinatura, sem apagar a versão anterior.
- Celular exige IMEI1; chip, ICCID; Power Meter e clivador, série na entrega.
- O sistema registra materiais; não determina aptidão do técnico para trabalhar quando algum item estiver faltando.

Separação aprovada:

- Operação: entrega ou devolução.
- Motivos iniciais: entrega inicial, reposição, troca por defeito, outro; desligamento aplica-se à devolução.
- Situação da solicitação: pendente, parcialmente atendida, atendida ou cancelada. Estados adicionais levantados anteriormente continuam sujeitos à validação; não criar aprovação obrigatória por suposição.

Uma troca vincula devolução do equipamento antigo e entrega do substituto, com seus respectivos identificadores.

## 8. Devolução e avaliação — etapa posterior

- Selecionar materiais vinculados à matrícula e registrar o que efetivamente voltou.
- Devolução pode ser parcial e reunir várias categorias no mesmo comprovante.
- Materiais não devolvidos continuam vinculados ao técnico; quando exigidos para devolução, permanecem pendentes.
- Toda devolução fica indisponível até conferência, inclusive em desligamento.
- Quem registra a devolução pode registrar o resultado da avaliação, com usuário, data e horário.
- Resultados propostos e aceitos como base: disponível para reutilização, danificado aguardando decisão, sucata.
- Classificação como sucata não equivale a descarte físico; preservar histórico.
- Técnico assina o comprovante de devolução na tela.
- Exceção aprovada: no desligamento, pode registrar sem assinatura do técnico ausente, exigindo justificativa e identificação do registrador, data e horário. Comprovante indica ausência de assinatura.

Telas aprovadas: consulta do técnico, entrega, revisão/assinatura, devolução e conferência do material devolvido.

## 9. Correções e cancelamentos

- Lançamento confirmado é corrigido mediante cancelamento justificado e novo lançamento correto.
- Preservar original, histórico e comprovantes; não apagar registros confirmados.
- Cancelamento deve reverter efeitos correspondentes no estoque e no inventário do técnico.
- Inicialmente, qualquer um dos quatro administradores pode cancelar.
- Tratamento de dependências posteriores, saldo insuficiente e regularizações vinculadas precisa ser definido; a regra não autoriza reversão cega que torne o histórico inconsistente.

## 10. Referências fornecidas e carga inicial

As fotos recentes mostraram:

- Base de técnicos: matrícula e nome.
- Base de itens: código, descrição, valor unitário e categoria.
- Formulários separados para celular, instrumental, EPI e ferramental: matrícula, código, quantidade (campo chamado TOTAL), identificadores quando aplicáveis.

TOTAL significa quantidade entregue, não valor financeiro. No aplicativo, a proposta é usar o rótulo Quantidade.

O Excel dos vídeos/fotos já é uma proposta de melhoria do usuário, não uma reprodução integral do processo atual. A intenção relatada é aproveitar a lista e preparar arquivo de carga para o banco; não pressupor integração permanente com Excel. Formato de carga, limpeza, mapeamento e validação ainda não foram escolhidos. No protótipo, usar dados fictícios.

## 11. Pendências para as próximas etapas

- Confirmar identificação única do romaneio e relação entre GE, pedido e demais referências.
- Verificar identificação dos volumes/caixas e vínculo com o romaneio; não tornar obrigatório sem evidência.
- Detalhar sobras, produto diferente, avarias e cancelamento/encerramento de pendências sem entrega posterior.
- Definir entrada de saldo no estoque após conclusão, preservando separação entre recebimento e distribuição.
- Definir momento de captura de IMEI1/ICCID no recebimento: obrigatório na entrega está confirmado, mas não se concluiu se há captura anterior.
- Detalhar rastreabilidade de unidades cuja série só é informada na entrega e prevenção de duplicidade.
- Validar limitações de leitor, etiquetas e extração de romaneio com amostras fictícias representativas.
- Definir armazenamento local, sincronização, recuperação, expiração de acesso e segurança no aparelho.
- Definir cancelamentos com operações posteriores e tratamento de envios tardios após conclusão.
- Definir formato dos comprovantes e proteção das assinaturas, retenção, acesso e backup.
- Validar regras específicas por material para devolução, reutilização e descarte.
- Avaliar infraestrutura de desenvolvimento e produção, suporte e condições de uso corporativo antes da implantação.

## 12. Próxima etapa

Revisar este documento com o usuário. Após sua confirmação, avaliar o ambiente técnico e propor a primeira implementação pequena e verificável do cadastro de materiais. Não iniciar toda a aplicação de uma vez.

## 13. Segurança desde o protótipo — atualização solicitada

O usuário solicitou segurança desde o início e possibilidade de expansão futura. Foi realizada revisão conceitual por agente especializado em segurança; nenhuma equipe corporativa foi contatada e nenhuma configuração ou implementação foi auditada. Os controles abaixo são requisitos e recomendações para implementação e testes, não proteções já instaladas.

- Restringir a aplicação à rede local de testes; sem publicação na internet, túneis ou encaminhamento público de portas nesta etapa.
- Expor somente os serviços necessários. Banco acessível pelo backend, sem conexão direta dos celulares e com conta de privilégio mínimo. Ocultar nomes de rotas ou trocar portas não substitui controle de acesso.
- HTTPS com certificado confiável nos aparelhos, inclusive na rede interna. Tráfego cifrado entre aparelho e servidor não é criptografia ponta a ponta na qual o servidor não consegue ler os dados: o backend precisa processar contagens e documentos.
- Login individual, senhas armazenadas com hash apropriado, limitação de tentativas, expiração de sessão e autorização no servidor para cada operação e documento. Avaliar segundo fator para administração e eventual exposição futura conforme o risco e a operação local.
- Proteger dados armazenados e backups com mecanismos de criptografia suportados pelo ambiente, gerenciando chaves separadamente. Definir proteção e retenção dos dados temporários nos aparelhos; não prometer proteção de um aparelho desbloqueado ou comprometido.
- Segredos fora do código/repositório. Não registrar senhas, tokens ou assinaturas em logs; reduzir identificadores pessoais nos logs.
- Validar dados, quantidades, arquivos e limites de upload no servidor; limitar tamanho/tipo de imagens e importações. OCR e bibliotecas necessárias devem operar localmente em execução.
- Sincronização autenticada e transacional, evitando que repetição de envio duplique saldo. O servidor determina autoria e permissões pela sessão autenticada.
- Auditoria protegida de alterações, cancelamentos e acessos relevantes. Backups protegidos com teste de restauração e atualização das dependências.
- Testar bloqueio sem autenticação, permissões, reenvio sem duplicidade, perda/reconexão, isolamento do banco e restauração. Não garantir ausência de invasões ou risco zero.

Rede local e ausência de internet não eliminam ameaças internas ou perda de aparelhos e não dispensam automaticamente a LGPD. Nome e matrícula identificável são dados pessoais; uso real exige finalidade, base legal aplicável e proteção. O protótipo continua com dados fictícios conforme escopo aprovado; qualquer adoção operacional será avaliada no contexto real.

Para crescimento, manter monólito modular e implantação configurável, com índices e migrations e sem acesso direto do frontend ao banco. Capacidade para grandes volumes será verificada por metas e testes de carga; não há garantia antecipada de escala. Migrar para internet exigirá nova revisão de implantação e riscos.

## 14. Atualização sobre os dados dos cadastros

O usuário autorizou utilizar os dados reais já fornecidos nas fotos como fonte dos cadastros e poderá fornecer a relação completa de materiais por fotos. Essa instrução atualiza a preferência anterior de usar somente dados fictícios nos cadastros; as movimentações poderão ser simuladas. Isso não equivale a aprovação corporativa ou avaliação de base legal.

O cadastro de técnico deverá permitir inclusão manual por matrícula e nome completo. O cadastro de materiais utilizará código interno e descrição, com os demais campos já levantados. A definição de quais técnicos reais serão efetivamente carregados ainda pode ser refinada pelo usuário.

Não houve importação neste momento. Dados transcritos de fotos devem passar por revisão de legibilidade e duplicidades antes da carga; não adivinhar códigos ou nomes. Evitar dados pessoais reais em arquivos versionados, exemplos, logs e testes automatizados. Confirmar a lista de origem antes de importar.

### Escolha confirmada para a primeira carga

Após a atualização acima, o usuário confirmou: **técnicos fictícios, lista real de materiais e movimentações simuladas**. Essa escolha substitui a pendência sobre carregar técnicos reais. A relação completa de materiais ainda será fornecida e revisada antes da importação.

### Lista provisória autorizada

Como a relação completa ficou temporariamente indisponível, o usuário autorizou preparar exemplos com base nos materiais citados/observados e em materiais plausíveis de telecomunicações. Foi criado `MATERIAIS_PROTOTIPO.csv`, com 32 produtos de demonstração e cabeçalho código interno, descrição, valor unitário e categoria. Todos os códigos são fictícios (prefixo DEMO); valores unitários ficam em branco, não zero. Itens, tamanhos, modelos e categorias adicionais são exemplos propostos, não evidência do catálogo real, especificação de compra ou adequação de EPI a uma atividade. A lista não foi importada no banco. Não contém séries, IMEIs ou ICCIDs reais. A categoria CONECTIVIDADE para chip e demais categorias adicionais dependem de revisão.

### Aprovação da lista provisória

O usuário aprovou a lista de 32 materiais como base para os testes e autorizou seguir para a avaliação do ambiente técnico. Nenhuma importação foi realizada.

### Provisionamento inicial do banco de desenvolvimento

SQL Server Express instalado e conexao local por autenticacao Windows verificada. Criado banco `Insumos_Dev`, schema `app` e papeis separados `insumos_runtime` (SELECT, INSERT, UPDATE no schema) e `insumos_migrator` (alteracoes estruturais no schema). Script reproduzivel: `database/001-bootstrap.sql`, executado novamente para verificar repetibilidade. Nenhuma tabela de negocio ou dado foi criado/importado. Identidade real do servico e sua vinculacao ao papel runtime continuam pendentes da definicao de hospedagem; a aplicacao nao deve executar com a conta administrativa do desenvolvedor. Nenhuma configuracao de rede alterada. O provisionamento nao constitui implementacao completa dos requisitos de seguranca.

### Primeira implementação — cadastro de materiais

Criado módulo de cadastro, busca por código/descrição, filtro de categoria, edição e ativação/inativação. Os 32 materiais de demonstração foram carregados no SQL Server. Scripts incrementais e carga podem ser executados novamente sem duplicar códigos nem substituir alterações existentes.

Decisão de apresentação: ASP.NET Core Razor Pages no mesmo monólito, sem frontend separado nesta etapa. Isso atende formulários responsivos com menos componentes; futuras APIs permanecem possíveis. Código, descrição, categoria, unidade, forma de controle, ativo e preço opcional implementados. Código único sem distinguir maiúsculas/minúsculas; conflito de edição detectado por rowversion. Gravação e auditoria ocorrem na mesma transação. Perfil runtime não pode alterar a auditoria ou executar exclusões.

Login usa contas do aplicativo, cookie HTTPS/HttpOnly/SameSite, hash de senha pelo PasswordHasher do ASP.NET Core, bloqueio de tentativas e limite de requisições. Quatro operadores de desenvolvimento foram preparados; senhas aleatórias ficam protegidas por DPAPI do usuário Windows, fora do repositório, e hashes no banco. Não foram utilizadas matrículas ou nomes reais. A autenticação Windows foi explorada durante o desenvolvimento e substituída por contas do aplicativo para atender os celulares; não foi publicada.

Oito testes passaram: persistência/busca e duplicidade; concorrência e auditoria; recusa de conexão administrativa; validação de campos; formulário com proteção antifalsificação e codificação HTML; bloqueio de acesso anônimo; bloqueio de login após falhas; cookie real e encerramento de sessão. Testes usam banco temporário separado. Isso não equivale a teste visual em celular nem teste de serviço instalado.

Pacote e script de instalação local foram preparados. O script cria serviço Windows com identidade virtual restrita, vincula o acesso ao banco, configura chaves e certificado HTTPS local confiável. Sua execução requer confirmação explícita por conceder acesso ao serviço e adicionar confiança de certificado. Ainda não foi executado. Não houve abertura de firewall ou publicação na rede. A conta administrativa não será usada para a execução normal; a aplicação rejeita essa configuração.

Recebimento, sincronização desconectada, entrega/devolução, backups e revisão de produção continuam para etapas posteriores. A documentação inicial descreve o momento do levantamento; este registro atualiza o estado de implementação. Instruções e conteúdo dos arquivos estão disponíveis no repositório, com índice no README.

### Instalação local

Com autorização do usuário, o serviço Windows foi instalado e iniciado com a identidade virtual restrita e o certificado local. A primeira inicialização falhou devido ao formato do nome do certificado. A referência foi corrigida no script e na configuração instalada. O HTTPS retornou a tela de login e a rota inicial redirecionou para autenticação. A conferência do cadastro após login no navegador ficou pendente.

## Fontes técnicas consultadas no levantamento

- ERPNext: https://docs.frappe.io/erpnext/purchase-receipt
- Código de recebimento ERPNext: https://github.com/frappe/erpnext/blob/develop/erpnext/stock/doctype/purchase_receipt/purchase_receipt.py
- Odoo: https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/management/shipments_deliveries/receipts_three_steps.html
- OpenBoxes: https://help.openboxes.com/article/300-partial-receiving e https://github.com/openboxes/openboxes
- Microsoft Dynamics: https://learn.microsoft.com/en-us/dynamics365/supply-chain/landed-cost/over-under-transactions
- Tryton: https://docs.tryton.org/7.0/modules-stock/design/shipment.html
- ICCID, ETSI TS 103 280: https://www.etsi.org/deliver/etsi_ts/103200_103299/103280/02.16.01_60/ts_103280v021601p.pdf
- Lei do Software, artigo 4º: https://www2.camara.leg.br/legin/fed/lei/1998/lei-9609-19-fevereiro-1998-364738-normaatualizada-pl.html

- Segurança de APIs: https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
- LGPD: https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html

As referências fundamentam propostas; não substituem a confirmação das regras reais ou decisões técnicas ainda pendentes.
