# AGENTS

- Executive reconciliation reads imported bank lines in the selected date/account-unit scope with paginated queries; closing requires an exact end-date bank snapshot and configured opening balance, independently of DRE regime, to avoid false closure claims.

- Managed Cloud migrations use `drizzle/migrations`; the original history is retained unchanged in `drizzle/legacy-migrations` because replaying already-applied financial schema blocks additive migrations.
- CRM screens reuse `useSupabaseCrud` and existing CRUD controls; records are archived rather than deleted to preserve commercial history and remain isolated from financial postings.
- CRM events belong to a company portfolio; opportunity links validate the same company server-side, and proposals read linked event details live to avoid stale dates and locations. The opportunity editor allows archived events only when preserving its persisted event link, so archival keeps history editable without enabling new archived links.
- CRM discovery runs in authenticated Cloud functions, with bounded Google Places requests and single CNPJ lookups; imports use company CRUD and portfolio-scoped external identifiers to prevent duplicates without financial postings.

- CRM commercial domain rules live in `src/lib/crmRules.ts` independently of financial calculations — estimates must never post revenue or alter DRE totals.

- DRE totals (DreReport, DreGerencial, DreComparativo) must go through `src/lib/dreTotals.ts` (formula > children > legacy > value×sign) — one engine keeps all reports consistent and configurable via dre_lines.formula.
- DRE balance checks use bank-reported snapshots on exact period boundaries and opening balance plus the existing retained-cash line; missing balances stay unknown and scope/regime mismatches are informational to avoid false reconciliation claims.
- Accounting category views reuse the existing Transactions list and form with a fixed category scope resolved from live categories — this preserves allocation, authorization, and save behavior without duplicate financial workflows.
- iFood data is read-only except an explicit per-store weekly payout posting (gross revenue + iFood fee expenses, all pending) recorded in ifood_payout_postings; bank reconciliation settles the receivable and its linked expenses together via src/lib/ofxSettle.ts (statement import auto-links only unique iFood credit = posting net matches via src/lib/ifoodAutoMatch.ts), and reopens only what it settled — prevents double-counting revenue already arriving via statements.
- Helpdesk tickets go through the authenticated `helpdesk-ticket` Cloud function (token stays server-side); automatic failure tickets use `reportFailureTicket` in src/lib/helpdesk.ts, deduplicated to one per error per day and never interrupting the flow.
- Helpdesk image attachments for tickets and replies reuse the private attachments bucket with expiring signed links in the message — support can view images without making financial attachments public.
- Single-entry OFX creation uses OfxAllocationEditor for explicit manual splits and preserves rule allocations when disabled — allocation options must not depend on selecting multiple entries.
- Own-account OFX transfers use invoker RPCs to commit/cancel both cash legs atomically, exclude DRE, and derive each unit from its account; only unambiguous mirror entries are suggested and confirmation never rewrites historical transactions.
- Validate public connection values for local/CI Vite configurations without hardcoded fallbacks; delegate the generated .lovable/preview-supabase.config.ts build to Cloud — its connection configuration is not exposed in configResolved env/define.
- Keep the Cloud-generated `.env` (public connection values only) tracked in git — production publish builds from the repository and fails the connection check without it; put secrets only in Cloud secrets.
- Courier costs (delivery_couriers/delivery_runs) are operational only: fixed + per-delivery settlements never post payables or affect DRE/Dashboard; order links are free-text refs until iFood/Saipos IDs are unified.
- Factory stock is a movement ledger (factory_stock_movements: entrada/saida/ajuste, no deletes); balances are derived in src/lib/stockRules.ts and completed batches post recipe-based saídas — keeps an auditable kardex and never touches financial postings.
- Recipe costing separates expected-good-unit pricing from gross-produced-unit costing; completed batches apply actual losses only to the gross cost, while production plans use expected good yield for both costs and ingredients — avoids charging losses twice or understating planned consumption.
- Store channel sales (store_sales: Saipos sheet imports, deduped by channel+unit+external_id) and the distribution funnel are informational only — never post transactions or affect DRE/Dashboard.
