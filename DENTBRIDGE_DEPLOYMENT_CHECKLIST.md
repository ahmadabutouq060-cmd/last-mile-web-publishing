# DENTBRIDGE deployment checklist

Do not publish or change production routing until the owner verifies the canonical Lovable project and backend.

- [ ] Confirm private GitHub repository `last-mile-web-publishing` is the source to publish; it is the strongest match to the open Lovable project title and its `AGENTS.md` connection note.
- [ ] Reconcile the project ID in the private repository’s public configuration with the different Supabase project open in the browser. Confirm the intended backend in Lovable before changing any setting.
- [ ] Review the tracked `.env` file. Its checked variable names did not include a service-role, AI, or SMTP credential; never add such values to Git. Keep the safe ZIP free of `.env`.
- [ ] Confirm required server secrets by name in Lovable Secrets, without sharing values. Hosted status was not verified.
- [ ] In staging, test doctor/student/admin sign-in, invitations, role checks, cross-university RLS, and Storage paths with isolated accounts.
- [ ] Run the full lint cleanup as a separate reviewed formatting change; current canonical baseline has pre-existing formatting failures.
- [ ] Obtain faculty review for each clinical case and image before publication.
- [ ] Publish only after verification and explicit owner authorization.

