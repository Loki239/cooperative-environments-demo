# Public distribution

This public package includes all six complete authored reports, the legal-text databases, the reference dossier, and five saved judgment PDFs. The two raw legislation XML files are omitted. Their official download URLs and SHA-256 values remain in `sources/download_manifest.json`; the selected legal text and official provision links remain in `law_database.en.json`.

The original legislation XML contains generated `key-…` amendment identifiers. GitHub push protection classified these identifiers as API-key patterns. The raw XML files were removed from both this folder and the downloadable public archive; no protection exception was requested. The original local source package was preserved unchanged.

`verification.json` is the audit record for that original source package, including its XML files. It is not a file-presence manifest for this public distribution. `../provenance.json` lists the actual published files and hashes. The player and renderer use the included JSON snapshot and do not require the raw XML.
