## Summary
<!-- What changed and why? -->

## Change type
- [ ] Feature or maintenance
- [ ] Security-sensitive change
- [ ] Database migration or RLS/policy change
- [ ] Authentication, authorization, or tenant-isolation change
- [ ] Production configuration or deployment change

## Validation
- [ ] Relevant automated tests pass
- [ ] Build and lint pass
- [ ] Database migrations replay successfully (if applicable)
- [ ] RLS and cross-tenant authorization tests pass (if applicable)
- [ ] No production secrets or personal data are included

## Security review (complete for security-sensitive changes)
- [ ] Authorization is enforced server-side; UI checks are not the security boundary
- [ ] Tenant, school, and role scope are validated for every affected read/write
- [ ] SECURITY DEFINER functions pin a safe search_path and have least-privilege EXECUTE grants
- [ ] New tables/views/functions have appropriate RLS, grants, and API exposure
- [ ] Logs and error messages do not expose credentials, tokens, or student data
- [ ] No live production database, secrets, or deployment settings were changed without explicit approval

## Deployment
- [ ] No production deployment is required
- [ ] Production deployment is documented and separately approved

## Notes / risks
<!-- Include migration order, rollback considerations, and remaining risks. -->
