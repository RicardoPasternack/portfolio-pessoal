# O Almox — Logística de Campo

Protótipo de gestão logística de insumos em ASP.NET Core Razor Pages (.NET 10) e SQL Server Express. Inclui cadastro de materiais, recebimento manual por romaneio, contagens individuais, conferência de divergências e chegadas vinculadas para regularizar faltas. A interface oferece modo escuro e claro.

Distribuição, devoluções, leitura de etiquetas e sincronização offline estão no planejamento.

## Arquivos e responsabilidades

- `src/Insumos.Web/Materials/Material.cs`: campos e validações do cadastro.
- `src/Insumos.Web/Materials/MaterialRepository.cs`: consultas parametrizadas, transações, auditoria e controle de edição concorrente.
- `src/Insumos.Web/Pages/Index.cshtml` e `.cshtml.cs`: tela responsiva e operações de cadastro.
- `src/Insumos.Web/Security/OperatorAuthentication.cs` e `Pages/Entrar*`: login individual, hash de senha e bloqueio de tentativas.
- `database/`: scripts de provisionamento incremental para materiais, operadores e recebimentos.
- `scripts/Initialize-Database.ps1`: aplica os scripts; `-SeedDemo` carrega os 32 materiais fictícios sem repetir códigos nem sobrescrever edições.
- `tools/Insumos.Setup`: prepara quatro operadores com senhas aleatórias protegidas pelo Windows, fora do repositório.
- `tests/Insumos.Tests`: testes com banco temporário separado, identidade limitada simulada no SQL e testes HTTP. A autenticação simulada existe exclusivamente no projeto de testes.

Um projeto web, organizado por responsabilidade, é suficiente nesta etapa. Razor Pages atende o formulário sem introduzir um frontend separado; o acesso ao banco permanece exclusivamente no servidor. APIs para câmera/sincronização serão definidas na etapa correspondente.

## Preparar e verificar

SDK instalado nesta máquina: `$env:LOCALAPPDATA/Insumos/dotnet/dotnet.exe`. Em outra máquina, instalar o SDK .NET 10 e SQL Server compatível. Usar o SDK definido em `global.json`.

```powershell
./scripts/Initialize-Database.ps1 -SeedDemo
& "$env:LOCALAPPDATA/Insumos/dotnet/dotnet.exe" test Insumos.slnx
& "$env:LOCALAPPDATA/Insumos/dotnet/dotnet.exe" run --project tools/Insumos.Setup -- seed
& "$env:LOCALAPPDATA/Insumos/dotnet/dotnet.exe" publish src/Insumos.Web -c Release -r win-x64 --self-contained true -o artifacts/publish
```

Os testes criam e removem apenas um banco `Insumos_Test_<identificador aleatório>`; exigem conta de desenvolvimento autorizada a criar bancos. Não alteram os materiais em `Insumos_Dev`. SQL de teste usa Shared Memory (`lpc`), sem transmissão de rede.

## Execução restrita e HTTPS

A aplicação recusa contas SQL com sysadmin, db_owner ou permissão para criar tabelas. Não executar normalmente com a identidade administrativa usada no provisionamento.

`scripts/Install-LocalService.ps1` provisiona o serviço Windows `InsumosWeb` e sua identidade restrita, copia o pacote para `C:/ProgramData/Insumos` e configura o certificado de desenvolvimento. Exige elevação administrativa. Nesta máquina o serviço foi instalado e responde em [https://localhost:7443](https://localhost:7443), com acesso limitado ao próprio computador.

O script não substitui um serviço existente. Se houver falha parcial, inspecionar serviço, certificado e permissões antes de repetir. Não tratar o script como instalador de produção. Para execução em outro computador será necessário provisionar novamente identidade e certificado; não copiar chaves privadas.

O SQL usa Shared Memory local; `Encrypt=False` nessa conexão não autoriza uma conexão TCP sem TLS. A comunicação do navegador usa HTTPS. Para celulares, será necessário configurar endereço local, certificado confiável nos aparelhos e regras de rede específicas numa etapa posterior. Não ignorar avisos de certificado.

## Limites atuais

- Login dos quatro operadores com perfil Administrador. Administração de usuários e troca de senha ainda serão detalhadas antes de uso operacional; senhas de desenvolvimento não devem ser reutilizadas em produção.
- Consulta mostra até 200 itens e solicita refinar a busca acima desse limite.
- Código é texto e único sem diferenciar maiúsculas/minúsculas. Unidade e controle dos exemplos foram derivados das descrições e podem ser editados.
- Preço é opcional. Não é zero quando está em branco. Esta tela é administrativa; comprovantes dos técnicos não existem nesta etapa.
- Auditoria é transacional, somente acréscimo para o perfil runtime. Administradores do banco ainda podem alterá-la; não é um log imutável externo.
- Backups, recuperação, gestão de chaves, teste visual em celular e revisão de produção não estão concluídos. Não há promessa de risco zero ou de escala sem testes.
- Dependências são baixadas no preparo/build. A execução planejada usa recursos locais.

Leia `DECISOES_DO_PROJETO.md` para regras aprovadas e pendências.
