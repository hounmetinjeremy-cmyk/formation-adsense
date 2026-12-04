# Formation AdSense + Parrainage

App mobile-first (blanc + bleu #1D4ED8/#2563EB). Prix 1 000 FCFA, parrainage 50 % (500 FCFA / filleul).

- `index.html` : application (4 onglets, lien ?ref=CODE, simulateur, retrait Mobile Money).
- `supabase/schema.sql` : schéma `formation` (profiles, payments, referrals, withdrawals) + RLS + trigger de validation.

## Points d'intégration (objet `API` dans `index.html`)
- `API.pay()` : créer la transaction FedaPay via une fonction serveur (Cloudflare Worker).
- Webhook FedaPay -> `payments.status='approved'` (clé service) -> le trigger active l'accès et crédite le parrain.
- `API.syncWallet()` / `API.withdraw()` : parrainages et retraits via Supabase (RLS).
- Renseigner `CONFIG.SUPABASE_URL` et `CONFIG.SUPABASE_ANON_KEY`.

Déploiement : Cloudflare Pages (racine, sans build).
