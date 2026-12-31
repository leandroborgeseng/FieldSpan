# Visual catalogue coverage — release 0.1.0

Mapping for all 87 proposed screen concepts. **Implemented** means a usable equivalent in the first-release UI/API; **Simplified** means a partial or consolidated workflow; **Deferred** means the proposal remains in the backlog. All screens are original Fieldspan designs.

| # | Proposed screen | Status | Implementation / follow-up |
|---:|---|---|---|
| 1 | Sign in | Implemented | Functional screen or equivalent resource workflow |
| 2 | Reset password | Deferred | Email reset flow |
| 3 | Set new password | Deferred | Reset token/password workflow |
| 4 | Set up your workspace | Simplified | CLI provisioned tenant; not self-service |
| 5 | Executive overview | Implemented | Functional screen or equivalent resource workflow |
| 6 | Site operations today | Implemented | Functional screen or equivalent resource workflow |
| 7 | Organisation directory | Deferred | Platform tenant directory |
| 8 | Organisation profile | Implemented | Functional screen or equivalent resource workflow |
| 9 | Builders & clients | Implemented | Functional screen or equivalent resource workflow |
| 10 | Client record | Implemented | Functional screen or equivalent resource workflow |
| 11 | Project portfolio | Implemented | Functional screen or equivalent resource workflow |
| 12 | Create project | Implemented | Functional screen or equivalent resource workflow |
| 13 | Project overview | Simplified | Project record editor and dashboard; no dedicated tabs |
| 14 | Project schedule | Simplified | Portfolio start/target timeline; baseline tracking deferred |
| 15 | Project assignments | Implemented | Functional screen or equivalent resource workflow |
| 16 | Project settings | Deferred | Project-specific policy management |
| 17 | Building structure | Simplified | Register with parent relationships; not a tree UI |
| 18 | Floor register | Implemented | Functional screen or equivalent resource workflow |
| 19 | Units & work areas | Implemented | Functional screen or equivalent resource workflow |
| 20 | Unit details & quantities | Simplified | Single base area and trade progress records; no per-trade target wizard |
| 21 | Worker directory | Implemented | Functional screen or equivalent resource workflow |
| 22 | Worker profile | Simplified | Worker editor; no profile tabs |
| 23 | Add worker | Simplified | Create a profile then provision account; no email invitation |
| 24 | Crew management | Implemented | Functional screen or equivalent resource workflow |
| 25 | Qualifications & training | Simplified | Register and expiry date; no automatic reminders |
| 26 | Timesheet register | Implemented | Functional screen or equivalent resource workflow |
| 27 | New hourly timesheet | Simplified | Record hours, not start/end or break calculation |
| 28 | New piecework timesheet | Simplified | Single measured quantity and active rate |
| 29 | Weekly timesheet summary | Implemented | Weekly grouped hours, piecework entries and approved/pending CAD |
| 30 | Approval queue | Implemented | Functional screen or equivalent resource workflow |
| 31 | Timesheet review & decision | Implemented | Functional screen or equivalent resource workflow |
| 32 | Task register | Implemented | Functional screen or equivalent resource workflow |
| 33 | Kanban board | Implemented | Functional screen or equivalent resource workflow |
| 34 | Work calendar | Implemented | Weekly assigned task deadlines |
| 35 | Create task | Implemented | Functional screen or equivalent resource workflow |
| 36 | Task execution | Simplified | Task progress and notes; linked evidence in documents |
| 37 | Work order register | Implemented | Functional screen or equivalent resource workflow |
| 38 | New work order | Implemented | Functional screen or equivalent resource workflow |
| 39 | Work order detail | Implemented | Functional screen or equivalent resource workflow |
| 40 | Material catalogue | Implemented | Functional screen or equivalent resource workflow |
| 41 | Material record | Implemented | Functional screen or equivalent resource workflow |
| 42 | Material usage by floor | Implemented | Functional screen or equivalent resource workflow |
| 43 | Trade codes & rates | Implemented | Functional screen or equivalent resource workflow |
| 44 | Purchase orders | Implemented | Functional screen or equivalent resource workflow |
| 45 | Create purchase order | Simplified | Single material line |
| 46 | Purchase order detail | Simplified | Order detail workflow; single line |
| 47 | Supplier directory | Implemented | Functional screen or equivalent resource workflow |
| 48 | Receive delivery | Simplified | Cumulative received quantity, no receipt ledger |
| 49 | Safety overview | Implemented | Functional screen or equivalent resource workflow |
| 50 | Daily JHA register | Implemented | Functional screen or equivalent resource workflow |
| 51 | JHA · Requirements and hazards | Simplified | Combined JHA form |
| 52 | JHA · Risk assessment | Simplified | Combined JHA form; residual risk selection |
| 53 | JHA · Inspections and sign-off | Simplified | Combined JHA form; timestamped acknowledgement |
| 54 | Incidents & corrective actions | Implemented | Functional screen or equivalent resource workflow |
| 55 | Progress by floor & trade | Simplified | Progress register and overview; no matrix-specific visual |
| 56 | Unit progress & evidence | Deferred | Visual unit map |
| 57 | Planned vs actual progress | Simplified | Overview displays latest progress ratios; no time-series baseline |
| 58 | Cost overview | Implemented | Functional screen or equivalent resource workflow |
| 59 | Labour cost & remuneration | Simplified | Approved gross labour, no deductions or statutory overtime |
| 60 | Project cost breakdown | Implemented | Period group by project, approved labour, materials, commitments |
| 61 | Reports & payroll export | Simplified | CSV approved labour; no third-party payroll integration |
| 62 | Document library | Implemented | Functional screen or equivalent resource workflow |
| 63 | Photo evidence gallery | Simplified | Document list and authenticated image download; no thumbnail gallery |
| 64 | Document viewer & revision history | Simplified | Attachment metadata and download, no formal revision history |
| 65 | Project assistant | Deferred | Generative AI assistant |
| 66 | Productivity & anomaly insights | Simplified | Deterministic rule-based insights; no AI inference |
| 67 | AI report builder | Deferred | Generative AI report builder |
| 68 | Workspace settings | Simplified | Organisation name/province/timezone settings |
| 69 | User accounts | Simplified | Account create/activate/deactivate, fixed roles |
| 70 | Roles & permissions | Simplified | Built-in ADMIN/MANAGER/WORKER permission rules, no role editor |
| 71 | Audit & access history | Simplified | Most recent 200 audit records |
| 72 | Account & security | Simplified | Change password and revoke sessions; no MFA |
| 73 | Platform overview | Deferred | Platform admin dashboard |
| 74 | Tenant management | Deferred | Tenant management console |
| 75 | Plans & feature entitlements | Deferred | Entitlements and commercial plans |
| 76 | Subscriptions & invoicing | Deferred | Subscription/billing integration |
| 77 | Service health & usage | Deferred | Platform service health view; backend health endpoint exists |
| 78 | Mobile sign-in | Implemented | Responsive sign-in |
| 79 | Today on site | Implemented | Worker dashboard |
| 80 | Daily safety sign-in | Simplified | Combined online JHA form |
| 81 | Hourly entry | Simplified | Hours entry; start/end/breaks deferred |
| 82 | Piecework entry | Implemented | Quantity and active rate |
| 83 | My tasks | Implemented | Assigned work register |
| 84 | Execute task | Simplified | Task details, updated quantity and notes |
| 85 | Field photo capture | Simplified | Upload a photo file; no direct camera/PWA integration |
| 86 | My week & approvals | Simplified | Worker own records and current-week dashboard |
| 87 | Offline queue & sync | Implemented | IndexedDB outbox for timesheets, JHA and daily logs with photo sync |
| 88 | Daily log register | Implemented | Project/day uniqueness, labour from timesheets, weather, photos, workflow, PDF, offline |
