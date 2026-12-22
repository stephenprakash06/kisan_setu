# Access rules (Phase 6)

What each kind of user can do with each table. "Own" means rows that belong to the logged-in user.
"Function" means the change is made only by a validated database function (built in later phases).
All of this is enforced in the database and proven by `supabase/tests/database/003_access_rules.test.sql`.

| Table | Visitor | Farmer | Buyer | Company | Admin |
|---|---|---|---|---|---|
| profiles | Read active farmers (no village) | Read active users; edit own name, picture, location | same | same | Read all; changes by function |
| profile_contacts (phone) | none | Own only | Own only | Own only | none directly (logged function later) |
| farmer_profiles | Read active farmers | Read; edit own | Read | Read | Read all |
| buyer_profiles | none | Only buyers they negotiate with | Own: read, edit | none | Read all |
| companies | none | Read active companies | Read active companies | Read active; edit own | Read all |
| verification_requests | none | Own (created by function) | Own | Own | Read all; decide by function |
| products | Read active | Own: read, add (verified), edit, archive; never delete or mark removed | Read active | Read active | Read all; remove by function |
| product_images | Images of visible products | Own products | Read | Read | Read |
| offers, offer_history (read only; written by `submit_offer` and `respond_to_offer`) | none | Read on own products | Read own | none | Read all; no writes |
| orders | none | Read own | Read own | none | Read all; no writes |
| jobs | none | Read open jobs | none | Own: read, add (verified to publish), edit, close | Read all; remove by function |
| applications | none | Read own; apply by function | none | Read for own jobs; status by function | Read all |
| invitations | none | Read own; respond by function | none | Read own; send by function | Read all |
| conversations, messages | none | Participants only; send as self; no edit or delete | same | same | none directly (logged function later) |
| notifications | none | Own: read, mark read, delete | same | same | Own |
| reports | none | File; read own | same | same | Read all; resolve by function |
| audit_logs | none | none | none | none | Read only; written by functions; nobody can change |

Suspended accounts lose every write and cannot browse other accounts. Their products and farmer card disappear from public pages.

## Storage

| Bucket | Read | Write |
|---|---|---|
| product-images (2 MB, jpeg/png/webp) | Public | Owning farmer, in folder `<farmer id>/` |
| avatars (1 MB, jpeg/png/webp) | Public | The user, only the file `<user id>/avatar.webp` |
| verification-docs (5 MB, pdf/jpeg/png) | Owner and admins | Farmer or company, in folder `<user id>/`; only admins delete |

Supabase itself blocks plain SQL `DELETE` on stored files for everyone. Files are removed through the Storage API, which still applies the delete rules above.

## Settings outside the database

- Browser API row limit is set to 100 in `supabase/config.jsonc`. On the cloud project set the same value (Settings, API, Max rows).
- The browser can call only these functions (plus the hiring functions of Phase 9: `apply_to_job`, `set_application_status`, `respond_to_application`, `send_invitation`, `respond_to_invitation`, `withdraw_invitation`, the four `list_..._applications/invitations` functions and `search_farmers`, the only new one visitors may call; and `submit_offer`, `respond_to_offer`, `update_order_status`, `list_my_offers` and `list_my_orders` since Phase 8): `health`, `get_my_profile`, the five small helpers used by the rules, `request_verification` and the admin verification functions (each checks the caller is an administrator). The test `005_function_privileges` enforces the exact list.
