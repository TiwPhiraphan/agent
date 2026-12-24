# Shipping report

The Home dashboard reads its daily and monthly shipping summaries from the
`get_shipping_report` PostgreSQL function in `sql/schema.postgres.sql`. Apply
the schema to Supabase before using the report.

The Worker connects through the existing Cloudflare Hyperdrive binding. Local
development uses that remote binding and requires `CLOUDFLARE_API_TOKEN` in
the shell running the dev server. `POSTGRES_URL` remains a TLS-protected
fallback for environments without Hyperdrive; configure it as a Worker secret
and in `.dev.vars` when using that fallback. Database credentials must never be
exposed to the browser.