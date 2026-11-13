USE [Insumos_Dev];
GO
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF OBJECT_ID(N'app.Receipt', N'U') IS NULL
BEGIN
 CREATE TABLE app.Receipt (
  Id int IDENTITY PRIMARY KEY,
  Reference nvarchar(80) NOT NULL,
  CreatedBy int NOT NULL REFERENCES app.Operator(Id),
  CreatedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  ClosedBy int NULL REFERENCES app.Operator(Id),
  ClosedAt datetime2 NULL,
  OriginalLineId int NULL
 );
 CREATE TABLE app.ReceiptLine (
  Id int IDENTITY PRIMARY KEY,
  ReceiptId int NOT NULL REFERENCES app.Receipt(Id),
  MaterialId int NOT NULL REFERENCES app.Material(Id),
  Code nvarchar(50) NOT NULL,
  Description nvarchar(200) NOT NULL,
  Unit nvarchar(10) NOT NULL,
  Expected int NOT NULL CHECK (Expected > 0),
  UNIQUE (ReceiptId, MaterialId)
 );
 ALTER TABLE app.Receipt ADD FOREIGN KEY (OriginalLineId) REFERENCES app.ReceiptLine(Id);
 CREATE INDEX IX_Receipt_OriginalLineId ON app.Receipt(OriginalLineId);
 CREATE TABLE app.ReceiptCount (
  LineId int NOT NULL REFERENCES app.ReceiptLine(Id),
  OperatorId int NOT NULL REFERENCES app.Operator(Id),
  Quantity int NOT NULL CHECK (Quantity >= 0),
  RecordedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
  PRIMARY KEY (LineId, OperatorId)
 );
 CREATE TABLE app.ReceiptSubmission (
  ReceiptId int NOT NULL REFERENCES app.Receipt(Id),
  OperatorId int NOT NULL REFERENCES app.Operator(Id),
  FinalizedAt datetime2 NULL,
  PRIMARY KEY (ReceiptId, OperatorId)
 );
END;
COMMIT;
GO
