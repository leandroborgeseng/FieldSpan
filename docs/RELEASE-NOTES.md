# Fieldspan v0.1.0 — release boundaries and launch criteria

## Core design decisions

* PostgreSQL tables have a required organisation foreign key. Cross-resource references use composite (id, orgId) restrictions; API queries use the authenticated user's organisation, not an organisation selected by the client.
* Administrators can create and deactivate accounts; managers handle company operations; workers only see their assigned projects, own records and assigned tasks. Workers cannot approve timesheets or JHAs. Role changes and advanced policy configuration are not included in this release.
* JWT access tokens expire after 15 minutes. Opaque refresh credentials are stored as hashes, rotate on refresh, and are revoked on logout/password change. HttpOnly SameSite cookies and exact origin checks protect browser mutations. Rate limiting is local to the process in this release.
* Workflow state and record revision checks are enforced on the server; transitions and audit records are written together. Approved timesheets and JHAs are locked. A separate correction/reversal workflow is required before go-live.
* A worker's hourly rate comes from the linked worker profile, piecework rates from the active rate register. The amount is rounded to gross CAD cents. A manager can enter a manual hourly rate; this is not jurisdiction-specific payroll automation.
* Attachment bytes are stored in PostgreSQL for MVP convenience, validated by size and file signature, and served as authenticated downloads. Add malware scanning, private object storage, versioning and retention before production.
* Project progress in the overview is an **unweighted average** of the latest recorded completion ratio for each location/trade/unit; not an earned-value calculation. Labour reporting uses a UTC Monday-based week; organisation-local business dates and configurable week endings are release requirements. Purchase commitments and material usage are separate to avoid double-counting.
* The dashboard uses actual records. The analytics page uses transparent, deterministic attention rules; it does not call an AI model. Data seeded for testing is fictional.

## Initial release MVP versus commercial launch

The 87-screen design catalogue is the baseline. Multiple related screens are consolidated into functional register/detail editors for this first release. See SCREEN-COVERAGE.md for every screen. The proposed advanced modules were intentionally not simulated with inert controls.

Commercial launch gates:
1. Confirm province-specific compensation, overtime, breaks, holiday/vacation rules, classification, JHA and incident privacy requirements with qualified Canadian stakeholders.
2. Add true multi-line PO and receiving ledger, approval segregation, compensating entries and locking by payroll periods, accurate unit conversions and configurable rounding.
3. Add email verification, invites/password resets, MFA, seat management, plan enforcement, billing, tenant administration and lifecycle procedures.
4. Add offline-first sync with encryption, conflict resolution, device protection and opt-in camera/files. Current mobile UI is responsive online only.
5. Add scheduling and assignment calendars, resource planning, formal reporting and evidence document versions; validate data accessibility and usability with field teams.
6. Add production monitoring, automated backup and restore validation, tenancy and penetration testing, dependency maintenance, secret rotation and disaster recovery. Use HTTPS exclusively in production.
7. Decide product licensing, Canadian English/French localisation scope and approved brand. Do not use this release to calculate statutory payroll or to certify jobsite safety.

## Support and security

Do not disclose credentials, customer records or vulnerability exploits in public GitHub issues. For a suspected vulnerability, contact the repository owner through a private channel. Maintain an environment-specific security and data-residency plan before accepting actual client data.
