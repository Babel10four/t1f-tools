# Months-of-supply snapshot updates

The signed-in Loan Calculator reads its versioned city snapshot from
`t1f_internal.loan_calculator_market_snapshots` through the server's existing
PostgreSQL connection. This schema is not exposed to the Data API; the table
has RLS and no public, anonymous, authenticated Data API, or service-role
table grants. Never store a company-workbook export, derived private rows,
connection strings, or other private source identifiers in Git.

For the next company release:

1. Verify the authorized workbook release, approved market-data columns,
   supported states, exact window end, and source data update date.
2. Prepare per-state JSON payloads privately, retaining the region ID, city
   label, actual period ending date, and numeric supply at original precision.
   Leave missing data null. Do not merge different regions with the same name
   or count missing as zero.
3. Through the authorized database connection, insert a complete new
   `source_version` in one transaction. Verify all per-state counts, distinct
   IDs, representative values, unknown counts and API privileges, without
   logging row-level exports.
4. Change the code's `MARKET_SOURCE_VERSION` to that verified version and
   deploy only after checks pass. Verify authentication and compare representative
   market/eligibility results in the live calculator. Roll back the deployment
   if the snapshot is unavailable or inconsistent; do not silently substitute
   old market values.
