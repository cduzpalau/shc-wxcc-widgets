# shc-burgerbeeld

Webex Contact Center Agent Desktop widget for a **demo** (synthetic data only). It shows a single citizen view for the selected contact. Citizen details appear only after the flow has verified the caller. The view shows the contact details, the AI hand-off summary and the citizen's cases, and has one-click actions to create or update a case.

The interface is in Dutch by default, with an NL/EN toggle at the top right. The version is shown in the footer.

## Layout attributes

| Attribute | Value |
|---|---|
| `supabase-url` | Supabase project URL |
| `supabase-key` | Supabase **publishable** key (never the service key) |
| `darkmode` | `$STORE.app.darkMode` |
| `selected-interaction` | `$STORE.agentContact.taskSelected.interactionId` |

## Develop

```bash
npm install
npm test          # unit tests and DOM smoke tests (needs a build first)
npm run build     # dist/shc-burgerbeeld.js
npm run bump      # bump the patch version on every revision
```

To preview locally, serve the folder and open `demo/index.html`. It uses mock contacts and data and doesn't load the SDK.
