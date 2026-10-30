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
- Meta Graph API is called only from server functions in src/lib/meta.functions.ts; per-user long-lived tokens live in `meta_connections` (service-role only, no client RLS policies) — tokens must never reach the browser.
- Meta OAuth callback is the public route /api/public/meta/callback, validated via one-time rows in `meta_oauth_states`.
- Roles live in `user_roles` with `has_role()`; super admin is granted by the `handle_new_user` trigger by email.
- CRM tables `deals` and `tasks` follow per-user ownership (`user_id = auth.uid()` RLS); trigger `crm_validate_relations` rejects links to other users' leads/clients/deals; `team_members` is a per-owner name list feeding the "Mas'ul" picker (no shared multi-account access yet).
