import { char, decimal, int, mssqlTable, text } from 'drizzle-orm/mssql-core';

export const productsTable = mssqlTable('ARTYKUL', {
   id: int('ID_ARTYKULU').primaryKey(),
   name: text('NAZWA').notNull(),
   tax: char('VAT_SPRZEDAZY').notNull(),
   stock: int('STAN').notNull(),
   unitId: int('ID_JEDNOSTKI').notNull(),
});

export const unitsTable = mssqlTable('JEDNOSTKA', {
   id: int('ID_JEDNOSTKI').primaryKey(),
   name: text('SKROT').notNull(),
});

export const tradeDocumentTypesTable = mssqlTable('TYP_DOKUMENTU_HANDLOWEGO', {
   id: int('ID_TYPU').primaryKey(),
   /** E.g. PR for receipts. */
   signature: text('SYGNATURA').notNull(),
});

export const tradeDocumentsTable = mssqlTable('DOKUMENT_HANDLOWY', {
   id: int('ID_DOKUMENTU_HANDLOWEGO').primaryKey(),
   companyId: int('ID_FIRMY').notNull(),
   typeId: int('ID_TYPU').notNull(),
   /** Null until the document is approved. WAPRO doesn't keep it unique. */
   number: text('NUMER'),
   /** In PLN. */
   total: decimal('WARTOSC_BRUTTO', { mode: 'number' }).notNull(),
   notes: text('UWAGI'),
});
