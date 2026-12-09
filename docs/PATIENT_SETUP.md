# Patient logbook (Sugar & BP Logbook): one-time setup by the provider

Patient app: `<NEWCLINIC site>/patient/` (e.g. https://osmosis0415-a11y.github.io/NEWCLINIC-/patient/).
Without this setup it already works **on the phone only** (no Google sign-in, no share link; the patient can show/print the summary).

## 1. Create the patient cloud (your own Firebase project, free Spark plan)
1. console.firebase.google.com → Create project (e.g. `patient-logbook`), Analytics off, stay on **Spark (free)**.
2. Build → **Authentication** → Get started → **Google** → Enable → choose a support email → Save.
3. Authentication → Settings → **Authorized domains** → Add `osmosis0415-a11y.github.io`.
4. Build → **Realtime Database** → Create (region: Singapore asia-southeast1; there is no India region) → locked mode.
5. Rules tab → paste `docs/patient-database-rules.json` → Publish.
   - `u/<uid>`: each patient reads/writes only their own logbook.
   - `share/<id>`: readable by anyone who has the unguessable id, only until it expires (max 8 days); only the owner can create or delete it. The content is encrypted; the key is only in the patient's link.
6. Project settings → Your apps → Web (</>) → register → copy the `firebaseConfig` object.
7. Put it in `patient/config.js`: `window.PL_FIREBASE = { apiKey: "...", authDomain: "...", databaseURL: "...", projectId: "...", appId: "..." };` and push.
8. Google Cloud console → APIs & Services → Credentials → Browser key → Website restrictions → `https://osmosis0415-a11y.github.io/*`.

## 2. Legal
- You (the provider) are the **Data Fiduciary** for patients who use the logbook app. Fill your company name and grievance contact in `patient/privacy.html`.
- The app asks for consent on first use, offers download (CSV) and delete-everything, and shares only when the patient makes a QR/link.
- It records readings and doses; it never calculates or suggests doses (keep it that way: dose advice would be medical-device software).

## 3. At the clinic
Doctor's Rx pad → 🩺 Vitals card → **📲 Patient's home logbook (scan QR)** → graphs + 14-day diary → **Attach summary to this prescription** (prints on the Rx vitals line).

## Known limits
- Google sign-in uses a popup; on some phones the popup is blocked: allow pop-ups for the site, or open in Chrome (not an in-app browser).
- No push reminders yet (web apps need a push service for that).
