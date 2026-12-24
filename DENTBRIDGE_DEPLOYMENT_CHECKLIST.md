# DENTBRIDGE deployment checklist

Do not publish or change production routing until the owner verifies the canonical Lovable project and backend.

- [ ] Confirm the private source repository `ahmadabutouq060-cmd/last-mile-web-publishing` and the Lovable project `a1476705-7bf8-4dc6-9921-8408fece312c` are the intended production pair.
- [ ] Confirm which Supabase project the Lovable app uses. The inspected dashboard project reference did not match the repository's configured project identity; do not repoint either side until the owner resolves this.
- [ ] Confirm `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the corresponding `VITE_*` settings refer to the same intended project.
- [ ] Configure `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret. Never expose it to the browser or Git.
- [ ] Set `APP_URL` to the canonical HTTPS site origin. Invitation redirects now reject hosted request-host fallbacks.
- [ ] Configure Lovable AI Gateway access through the approved server secret manager. No live provider call was made during this verification.
- [ ] Configure Supabase Auth email delivery, sender, limits, and allowed `/auth/callback` and `/reset-password` redirects. The app does not consume SMTP variables directly.
- [ ] Apply only owner-approved additive schema and Storage changes through Lovable, first in staging. `LOVABLE-FOLLOW-UP.md` is not an applied migration.
- [ ] Use separate authorized test accounts in two universities to verify login, invitations, roles, Storage access, published/draft visibility, and cross-university denial.
- [ ] Obtain qualified faculty review of every case and clinical image before publication.
- [ ] Review repository-wide lint/format failures separately from targeted checks; do not mass-format generated files.
- [ ] Publish only after the owner reviews the exact branch, hosted settings, and staging evidence.
