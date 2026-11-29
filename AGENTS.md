<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Owner = `super_admin` in `user_roles` (granted by `handle_new_user` trigger by email); every other staff role lives in `staff` (erp_role + branch_id), assigned only by the owner — keeps privilege data out of user-editable tables.
- RLS uses helper fns `is_owner()`, `is_mgr()` (owner or SEO), `my_role()`, `my_branch()`, `can_branch()`; UPDATE/DELETE policies are owner-only on all ERP tables — matches "only owner edits/deletes".
- Cost prices live in `product_costs`/`sale_costs` and suppliers in `suppliers`, readable only by owner (SEO gets names via `supplier_names()`) — so other roles cannot read cost or suppliers even via the API.
- All stock movement goes through SECURITY DEFINER fns (`post_purchase`, `make_transfer`, `create_sale`, `post_inventory`, `open_shift`/`close_shift`); `stock` has no client insert policy — keeps quantities atomic and non-negative.
- Profit math lives in `src/lib/erp.ts` (tested in src/test/erp.test.ts); costs are stored in USD (weighted average), sales in UZS, converted with the latest `exchange_rates` row.
- Legacy targetolog/CRM/Meta tables are DEPRECATED and unused.
- Public sign-up is disabled; only the owner creates staff accounts via `createStaff` (src/lib/staff.functions.ts, admin API). Staff set their own password once via `activateAccount` (email + phone must match, `profiles.activated=false`); phone login resolves email server-side in `signInWithPhone` so emails never reach anonymous clients.
- Owner is a locked row in `employees` (`is_owner`, delete blocked by trigger) and in the staff list (server fns reject edits); salary payouts are `cash_docs` with category "ish haqi" + `employee_id`, and the payroll sheet shows accrued − paid as the balance.
- Telegram bot token: owner-saved `telegram_settings.bot_token` overrides the TELEGRAM_BOT_TOKEN secret (never returned to clients); per-section and per-branch channel IDs (several per key) live in service-only `telegram_targets`; section names and report type are owner-editable rows in `telegram_sections`, edited only via owner-checked server fns.
- Telegram bot (@mtgoffesbot): webhook `/api/public/telegram/webhook` verifies a secret derived from the token; staff link by sharing their contact (matches `profiles.phone`), stored in service-only `telegram_links`; menus and data per role live in `src/lib/telegram.server.ts` — so bot access mirrors app roles.
- Sale prices are derived, not typed: `product_costs.markup_type/markup_value` + trigger `apply_markup` rewrite `products.sale_price_uzs` whenever cost changes (formula mirrored in `salePrice()` in src/lib/erp.ts); barcodes auto-generate as unique EAN-13 via `product_barcode` trigger — keeps price and code consistent with purchases.
- Product photos: private bucket `product-images` (public buckets are blocked by workspace), paths in `products.images` (max 5), shown via signed URLs; client crops/resizes to 3:4 1080x1440 JPEG before upload so every photo is uniform.
- Shift close goes only to sections with report kun_yakuni (never branch channels — those get only the showcase) and includes shift profit; profit is shown in DMs only to owner/SEO.
- Telegram PDFs: actions (sale, purchase, cash doc, transfer, inventory, shift close) call `notifyEvent` after success; `telegram-events.server.ts` builds a pdf-lib PDF (Latin-1 fonts, text cleaned) and sends it to sections whose report type matches — author-only and within 15 min to block replay. Cron `/api/public/telegram/cron`: daily PDF for yesterday at 03:30 UTC (8:30 Tashkent) to today/daily_pdf sections + owner/SEO chats; branch showcase at 05:00 UTC picks a different in-stock product per day per branch channel.
- Supplier debt: `purchases.paid` (null = fully paid) — `post_purchase` books only the paid part to cash; later payments/refunds are `cash_docs` (category xarid) with `supplier_id`. Balance = purchased − paid − linked payments, per currency, via `supplier_balances()` (mgr only); >0 we owe, <0 supplier owes us.
- Document PDFs: `getDocPdf` reuses `buildEvent`+`buildPdf` so printed/downloaded PDFs match the Telegram ones; purchases mgr-only, others creator or mgr.
- POS returns are negative `sales` rows (`return_of` = original sale, negative price_uzs/cogs) via `return_sale()` in the current open shift — so revenue, cash and profit reports net out returns automatically.
- New staff (createStaff) automatically get an `employees` row (user_id link) so payroll needs no manual add.
- Auth invalidation uses `subscribeAuthChanges`: defer work outside auth callbacks and ignore same-user SIGNED_IN events to prevent lock contention/refetch storms; `useMe` uses the protected route's user and identity-scoped cache, while RLS/server auth remain authoritative.
- Manager day close uses atomic `settle_branch_shifts` with unique shift receipts; receipt-linked cash docs credit central `deposit_balance` but are excluded from sales-plus-doc company flows, preventing double revenue. Invested capital and profit formulas stay separate.
- Monthly report Depozit tab: worth = stock at USD cost (central + branches) + deposit + unsettled branch tills − supplier balance; net = worth − invested (`depositWorth`, ABC via `abcClasses` in src/lib/erp.ts, tested in src/test/report.test.ts) — keeps the $ result rule in one tested place.
