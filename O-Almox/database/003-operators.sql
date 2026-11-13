USE [Insumos_Dev];
GO
IF OBJECT_ID(N'app.Operator',N'U') IS NULL
CREATE TABLE app.Operator(
 Id int IDENTITY PRIMARY KEY,
 Username nvarchar(80) COLLATE Latin1_General_100_CI_AS NOT NULL UNIQUE,
 PasswordHash nvarchar(500) NOT NULL,
 Active bit NOT NULL DEFAULT 1,
 FailedAttempts int NOT NULL DEFAULT 0,
 LockedUntil datetime2 NULL
);
GO
