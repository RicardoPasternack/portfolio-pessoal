-- Executar com identidade administrativa somente durante o provisionamento.
-- Nao configura rede, credenciais ou identidade do futuro servico da aplicacao.
USE [master];
GO
IF DB_ID(N'Insumos_Dev') IS NULL
    EXEC(N'CREATE DATABASE [Insumos_Dev]');
GO
USE [Insumos_Dev];
GO
IF SCHEMA_ID(N'app') IS NULL
    EXEC(N'CREATE SCHEMA [app] AUTHORIZATION [dbo]');
IF DATABASE_PRINCIPAL_ID(N'insumos_runtime') IS NULL
    CREATE ROLE [insumos_runtime] AUTHORIZATION [dbo];
IF DATABASE_PRINCIPAL_ID(N'insumos_migrator') IS NULL
    CREATE ROLE [insumos_migrator] AUTHORIZATION [dbo];
GO
-- Operacao normal nao exige DDL, DELETE ou administracao do banco.
GRANT SELECT, INSERT, UPDATE ON SCHEMA::[app] TO [insumos_runtime];
-- Identidade de implantacao separada da identidade de execucao.
GRANT CREATE TABLE, CREATE VIEW, CREATE PROCEDURE, CREATE FUNCTION,
      CREATE TYPE TO [insumos_migrator];
GRANT CONTROL ON SCHEMA::[app] TO [insumos_migrator];
GO
