USE [Insumos_Dev];
GO
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF OBJECT_ID(N'app.Material',N'U') IS NULL
CREATE TABLE app.Material (
 Id int IDENTITY PRIMARY KEY,
 Code nvarchar(50) COLLATE Latin1_General_100_CI_AS NOT NULL UNIQUE,
 Description nvarchar(200) NOT NULL,
 Category nvarchar(40) NOT NULL CHECK(Category IN ('UNIFORME','EPI','FERRAMENTAL','INSTRUMENTAL','CELULAR','CONECTIVIDADE','INSUMOS')),
 Unit nvarchar(10) NOT NULL CHECK(Unit IN ('UN','PAR','M','ROLO')),
 Tracking nvarchar(10) NOT NULL CHECK(Tracking IN ('QUANTIDADE','IMEI1','ICCID','SERIE')),
 UnitPrice decimal(18,2) NULL CHECK(UnitPrice IS NULL OR UnitPrice>=0),
 Active bit NOT NULL DEFAULT 1,
 Version rowversion NOT NULL
);
IF OBJECT_ID(N'app.MaterialAudit',N'U') IS NULL
CREATE TABLE app.MaterialAudit (
 Id bigint IDENTITY PRIMARY KEY,
 MaterialId int NOT NULL REFERENCES app.Material(Id),
 Actor nvarchar(256) NOT NULL,
 Operation nvarchar(10) NOT NULL CHECK(Operation IN ('CRIACAO','EDICAO')),
 RecordedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
 BeforeJson nvarchar(max) NULL,
 AfterJson nvarchar(max) NOT NULL
);
DENY UPDATE,DELETE ON OBJECT::app.MaterialAudit TO insumos_runtime;
COMMIT;
GO
