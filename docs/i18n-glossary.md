# FieldSpan i18n glossary

Stable construction terminology used across `en`, `pt-BR` and `es` catalogs.
`fr-CA` remains a **partial** migration of the previous in-file French dictionary
and falls back to English for missing keys.

## Product / domain terms

| Concept | en | pt-BR | es | Notes |
|---|---|---|---|---|
| Daily site report | Daily log | Diário de obra | Bitácora / parte diario de obra | UI key `nav.dailyLogs` |
| Contract change | Change order | Ordem de alteração / aditivo | Orden de cambio | Prefer “ordem de alteração” in pt-BR |
| Labour time entry | Timesheet | Apontamento de horas | Hoja de horas / parte de horas | |
| Purchase document | Purchase order | Ordem de compra | Orden de compra | |
| Cost centre | Cost code | Centro de custo | Código de costo | |
| Job hazard analysis | JHA | APR | ATS / AST | Acronyms stay short in UI |
| Piece-rate work | Piecework | Empreitada | A destajo | |
| Job cost panel | Job costing | Custeio de obra | Costeo de obra | |

## Canadian statutory terms (kept in original English)

These remain **Holdback**, **GST/HST** and **WSIB** in every language, with a short
help/tooltip explaining them:

| Term | Meaning (help text intent) |
|---|---|
| Holdback | Canadian construction retainage held until substantial performance; FieldSpan does not calculate it. |
| GST/HST | Canadian sales tax; amounts in FieldSpan are shown before tax. |
| WSIB | Ontario workplace insurance premiums; outside FieldSpan scope. |

## Architecture notes

- Message catalogs live in `@fieldspan/i18n` (`packages/i18n/src/messages/*.json`).
- `en.json` is the source of truth; `pnpm test` runs a key-parity check for `pt-BR` and `es`.
- Adding a locale (e.g. full `fr-CA`) requires a new JSON file and one line in `LOCALES` (`packages/i18n/src/locales.ts`).
- The existing React `I18nProvider` was kept (not `next-intl`) because the app is a client SPA under `[[...slug]]` with offline/PWA locale via `localStorage` + `User.locale`, without URL locale segments.
- Email templates: none configured (`Email delivery is not configured` on user invite). When templates are added, use the recipient’s `User.locale`.
