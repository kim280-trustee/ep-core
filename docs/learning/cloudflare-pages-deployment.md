# E&P Learning Cloudflare Pages deployment

This repository deploys the reconciled E&P Learning application from
`integration/paul-edna-reconciled-20261221`. It does not deploy from the repository's
legacy `develop` branch.

## Deployment flow

- Every push to `integration/paul-edna-reconciled-20261221` builds and validates the
  application, then publishes a Cloudflare Pages preview deployment on the
  `teacher-ai-formatting-preview` branch.
- A production deployment is triggered only by pushing a tag named
  `learning-production-*`.
- The production tag must point to the exact current HEAD of the integration branch.
  This prevents deploying an old or unrelated commit.
- The workflow runs the Teacher AI provider/privacy/quota validator, production build,
  ESLint and a check that `dist/index.html` exists before deploying.
- No Supabase migration or Edge Function deployment is performed by this workflow.

The Cloudflare Pages project is configured in the workflow as `ep-core`, matching
`https://ep-core.pages.dev`.

## Required GitHub configuration

In the repository's **Settings → Secrets and variables → Actions**, configure:

| Name | Type | Value |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Secret | Cloudflare API token with permission to deploy to Cloudflare Pages for this account |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Cloudflare account ID |
| `CLOUDFLARE_PAGES_PRODUCTION_BRANCH` | Variable | Exact production branch configured in the Cloudflare Pages project |

Do not put token values in repository files, workflow inputs, commit messages or logs.
The workflow fails closed if the production branch variable is missing.

## Production release procedure

After the preview deployment has been checked and the Cloudflare settings above are
confirmed, create a release tag on the current validated integration HEAD:

```bash
git fetch origin
git checkout integration/paul-edna-reconciled-20261221
git pull --ff-only origin integration/paul-edna-reconciled-20261221
git tag learning-production-YYYYMMDD
git push origin learning-production-YYYYMMDD
```

Replace `YYYYMMDD` with the release date. The tag must be created from the exact
integration HEAD; otherwise the production job stops before deployment.

## Safety boundaries

- The workflow never merges the integration branch into `develop`.
- Preview deployments cannot use the configured production branch.
- Production deploys use only the configured Cloudflare Pages production branch.
- Deployments are serialized to prevent overlapping publishes.
- The workflow does not alter Cloudflare project settings, GitHub secrets, Supabase
  secrets, database schema, or Edge Functions.
