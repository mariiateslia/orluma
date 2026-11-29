# Expense import from CSV

## Current scope

Orluma imports completed expenses from bank-exported CSV files. The user selects a file, maps its columns in the browser, reviews eligible rows, assigns every row to a project and category, then confirms a batch import. The file itself is not sent to the server or retained. Only normalized expense fields and one-way duplicate fingerprints are stored.

There is no bank connection, automatic sync, Plaid integration, payment rail, payout, card, or money transfer. Payments are recorded after they happen outside Orluma. A future bank integration would require a separate provider, cost, privacy and security decision.

## Supported data

- Transaction date, description/merchant, signed amount and optional currency, status, transaction ID, account label and bank category.
- Common ISO dates and US month/day/year dates; integer and two-decimal amounts, commas, currency symbols and parentheses for negative amounts.
- Negative amounts are treated as expenses by default; positive amounts are treated as income and skipped. An explicit import option supports CSVs whose positive amounts represent withdrawals.
- Only rows marked posted, complete, completed, settled, cleared or processed are eligible when a status column is mapped. Without a status column, the importer requires the user to confirm that all file rows are completed.
- Rows with invalid dates, malformed or zero amounts, unsupported currency, pending status, positive income, missing descriptions or mismatched project currency are not importable.
- Each eligible row needs a project. The project currency must equal the row currency. Users can change the row’s category before import.

## Privacy and duplicate handling

CSV parsing and preview take place in the browser. The batch request contains only the fields needed to record expenses plus a source account label, optional external transaction ID and duplicate occurrence number. The API hashes those values into a workspace-scoped fingerprint; source labels and transaction IDs are not stored separately. The original CSV and bank credentials are never stored by this feature.

Fingerprints are unique within a workspace. Re-importing the same transaction skips it and does not increase the budget total. Rows in a file with an identical normalized identity use a stable occurrence number so distinct repeated purchases are preserved. If a bank changes its export format or transaction identity, duplicate recognition may require manual review.

## Permissions and API

The authenticated `POST /api/expenses/import` endpoint accepts up to 500 completed outflow rows. Owner and Admin are required. Every project must be active and accessible to the caller; all rows must belong to one workspace; currency is checked again on the server. Writes, duplicate records and the audit event are handled in one database transaction. A malformed row or currency mismatch rejects the batch without partially importing it. Existing fingerprints are skipped idempotently.

Members cannot call the import endpoint. Existing expense reads continue to follow workspace finance permissions.

## Release checks

- Parse common and unusual column names and quoted CSV data.
- Preserve cents exactly; test commas, negative values, parentheses, decimal values and malformed amounts/dates.
- Skip income and pending transactions; require explicit confirmation when no status column exists.
- Reject unsupported/mismatched currencies and cross-workspace projects atomically.
- Verify Member denial and Owner/Admin import behavior.
- Verify duplicate re-imports do not create a second expense and persisted expenses remain after restart.
