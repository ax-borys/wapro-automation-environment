-- =====================================================================
-- What WAE's login needs in the WAPRO Mag database.
--
-- WAE creates receipts with WAPRO's own API (Api_InvoiceDocument...), so
-- nothing is installed. These procedures use dynamic SQL, which is why
-- EXECUTE alone isn't enough and the three tables need UPDATE.
--
-- Run it in the WAPRO database as an administrator. Replace [api] with
-- the login's user when it has another name.
-- =====================================================================
GRANT SELECT, EXECUTE TO [api];
GRANT UPDATE ON dbo.DOKUMENT_HANDLOWY TO [api];
GRANT UPDATE ON dbo.DOKUMENT_MAGAZYNOWY TO [api];
GRANT UPDATE ON dbo.POZYCJA_DOKUMENTU_MAGAZYNOWEGO TO [api];

-- Once every WAE that used it is updated, our old procedure can go:
-- DROP PROCEDURE dbo.MAGSRC_DodajParagon;
-- DROP TYPE dbo.TYP_POZYCJE_PARAGONU;
