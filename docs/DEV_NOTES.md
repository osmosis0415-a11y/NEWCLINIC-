# DEV_NOTES: NEWCLINIC (sellable multi-clinic app)

Read this first in every coding session instead of the whole 200 KB `index.html`.

Repo `osmosis0415-a11y/NEWCLINIC-` (branch `main`, currently public). Hosting: GitHub Pages (free while public) or Firebase Hosting.
Forked from SKINCARECLINIC clinic-v75 on 10 Dec 2026. The live Skin Care Clinic site is separate and never changed from here.
Rule: one feature per session; every release bumps the cache name in `sw.js` and adds a line to the changelog below.

## File map
| File | What it does |
|---|---|
| `index.html` | The whole staff app: PIN lock, reception queue, walk-in/QR tokens, doctor cabin, finance, settings, backup/restore, records. Global objects: `S` (state), `A` (actions), `CR` (encryption), `G` (PIN lockout), `DISK` (hard-disk folder backup), `L()` (audit log). |
| `cloudsync.js` | Firebase Realtime Database sync between clinic phones (Firebase JS SDK 8.10.1 loaded from gstatic). No default project: each clinic must connect its own Firebase project (Admin → ☁ Clinic cloud); until then cloud sync stays off. |
| `rxpad.js` | Prescription pad, Rx templates, Rx print/PDF. |
| `printview.js` | Print preview window used by tokens, Rx and reports. |
| `mailbackup.js` | One-tap email backup + Apps Script automatic daily email (`docs/apps-script/Code.gs`). |
| `status.html` | Public patient token-status page. Shows token numbers only, never names. Reads `pub/<clinic>`. |
| `privacy.html` | Bilingual privacy notice (DPDP Act 2023), printable for the reception wall. |
| `404.html` | Page-not-found for GitHub Pages. |
| `rxdock.js` | Docked Rx pad (laptop/tablet ≥1000 px, Doctor/Admin, Reception screen): pad pinned on the right, always shows the patient in the cabin (`S.act`); Call Next loads the next patient; typed-but-unsaved Rx kept as in-memory drafts (chips); Full screen / Hide pad (localStorage `scc_rxdock`). Wraps `render()` and `A.rx()`. Uses `RxPad.open(p,seed,existing,{dock:el})`. API `RxDock.sync/dirty/hide/show/reopen`. |
| `peddose.js` | Child dose helper for the Rx pad (hooks `RxPad.onDraw`). Shows when age < 18 y or weight < 40 kg: pick a derm drug → dose by mg/kg, weight band or age → mL / tablets in Indian strengths (plus matching items from the clinic medicine list) → ＋ Add to Rx (note carries mL + Telugu). Adds a 👶 dose line / ⚠ age warning under every matching medicine row, topical age limits, fingertip-unit table. Data table `DB`, `TOP`, `FTU` at the top of the file; API `PedDose.calc/find/ageMonths`. |
| `saferefresh.js` | Safe refresh: ⟳ header button, F5/Ctrl+R/Cmd+R intercepted → saves, re-renders, reconnects Firebase, checks for an app update. Updates install only when no Rx pad/dialog is open, then reopen the same screen (sessionStorage `scc_restore`). Warns before closing the tab with an unsaved Rx. Ctrl+Shift+R = full reload. API `SafeRefresh.soft()`, `.applyUpdate()`. |
| `kioskmode.js` | Kiosk lock per device (Admin portal → 🔒 Kiosk lock, localStorage `scc_kiosk`). For Doctor/Reception logins (Admin never restricted): full screen + "Tap to continue" cover, Keyboard Lock API on laptops (Esc/Alt+Tab/Win key), Back trapped (closes dialogs instead), external links / window.open / navigator.share blocked, browser shortcuts and long-press menu blocked, wake lock (`scc_kiosk_wake`), leaving the app logged to the clinic log. Exit: Admin portal or 5 quick taps on the clinic logo / PIN title → Admin PIN (`chk('pin')`, counts toward lockout). Setup dialog explains Android App pinning, iOS Guided Access, Windows kiosk account. API `Kiosk.on/setup/enable/exit/full`. |
| `ns.js` | Loaded first on every page. Prefixes every localStorage/sessionStorage key with `NC1.` (other apps on the same github.io origin, e.g. SKINCARECLINIC, can't see or erase this app's data and vice versa). IndexedDB is `NewClinicDB`; backup files `NewClinic_*.json`; the service worker only deletes its own `newclinic-*` caches. **Never remove.** |
| `compliance.js` | DPDP tools: consent tick in registration dialogs (wraps `Swal.fire` for dialogs containing `#sn1`; stores `p.cons`), Admin portal → 🔏 Privacy & patient rights (data request: export/correct/erase identity; consent & retention settings; breach register; record of processing; Terms & DPA acceptance `S.legal`). Daily retention job anonymises records older than `S.cpl.years` (min 3). Settings/legal/breaches sync through `metaPut`. API `Compliance.*`. |
| `rxalerts.js` | Rx reference checks (R1–R8): fixed rules for topical steroid potency/site/combination, WHO AWaRe class of systemic antibiotics, long steroid courses, multiple antibiotics. Never blocks or changes the Rx. Doctor taps Noted / Not useful (`rx.chk`). Admin portal button → review screen: feedback per rule and medicines not yet known → Admin classifies them (`S.rxCls`, synced). API `RxAlerts.evaluate/stats/review`. |
| `learn.js` | Learning from the clinic's own daily use (on-device, no research): usual Rx for a diagnosis (meds in ≥40% of past Rx with that dx, ≥3 Rx), usual strength/dose/duration per medicine (≥2 uses), learned minutes per patient (median call→complete, 14 days, ≥20 visits) shown on Reception. Admin portal → 🧠 Learning toggles (localStorage `scc_learn`). Chains `RxPad.onDraw` (flags `_lrn`, keeps `_rxal`). API `Learn.*`. |
| `followup.js` | Free follow-up reminders. Due dates from Rx "Review after" or a follow-up plan picked on the Rx pad (`rx.fu={e:days,n:times}`; newest Rx per patient wins). Reception bar → panel: due today/tomorrow, missed (30 d), next 7 d; 📞 tel: and 💬 sms: links (clinic phone's own plan), Reached / No answer / New date / Stop (`S.fu`, keyed rxId|date, no names; synced via metaPut, kept 120 d). "Came" = visit with same mobile (or name) from 3 days before due. Messages never include diagnosis/medicines. API `FollowUp.*`. |
| `specialty.js` | Signed activation code (ECDSA P-256; public keys in `PUBS` — key 2 from Dec 2026 is current, key 1 kept so older codes still verify; private key ONLY in the provider's offline LICENCE-GENERATOR-PRIVATE.html, never in this repo). Also accepts simple department codes DEPT-XXXX-XXXX (no expiry; only SHA-256 hashes in `SIMPLE`, plain codes kept by the provider; clinic name taken from S.cfg.name). Payload {c clinic, s specialty, t plan, e expiry, i id, d issued}. Locks the specialty: follow-up plans + fixed schedules (IAP vaccination, WHO ANC, postnatal, post-op, cataract), diagnosis quick-picks (datalist `spDx`), built-in derm Rx templates only for derm. Activation screen until a valid code; licence syncs to other devices via metaPut and is re-verified. After expiry + 15 days, only new registrations stop. Client-side lock: a programmer editing the code can remove it. 18 specialties in `SPEC`. API `Licence.*`. |
| `vitals.js` | 🩺 Vitals & labs card on the Rx pad; fields by specialty (`BY`), saved as `rx.vit`, printed via `rx.vitTxt` (rxpad.js prints it under C/O); trend sparklines from the patient's earlier Rx. Numbers only. |
| `growth.js` | Paediatrics only: DOB (`rx.dob`), growth chart from `rx.vit.wt/ht/hc` (WHO −2/0/+2 SD curves only if `who-growth.json` is present: `{wfa|lhfa|hcfa:{boys|girls:[[month,-3,-2,0,+2,+3],...]}}` from the official WHO tables), printable IAP vaccination card (`rx.vax`, merged across visits). Verify the schedule against current IAP ACVIP. |
| `anc.js` | OBG only: LMP / dating-scan EDD, GA, per-visit fundal height/FHR/oedema/urine (`rx.anc`), labs & scans carried across visits, printable antenatal card (all visits of this pregnancy). |
| `smsauto.js` | Automatic follow-up SMS through the clinic's own Android phone/SIM with the open-source SMS Gateway for Android app (sms-gate.app). Cloud mode `https://api.sms-gate.app/3rdparty/v1/messages` or this-phone mode `http://127.0.0.1:8080/message` (both in the CSP). ONE sender device (Admin → 📲), once a day after the set time: day-before (or same-day) reminders + optional one missed reminder (due+2 d); marks `S.fu[key].auto/autoMiss`; daily cap + pause between SMS; credentials only in that device's localStorage. Listed as a sub-processor in dpa.html. |
| `patient/` | Separate patient app "Sugar & BP Logbook" (index.html, app.js, config.js, sw.js, privacy.html). Local-first (localStorage `PL1.db.<uid|local>`), optional Google sign-in + cloud backup in the PROVIDER's own Firebase project (`patient/config.js`, rules `docs/patient-database-rules.json`, guide `docs/PATIENT_SETUP.md`). Logs sugar (9 timing slots), medicines taken (no dose suggestions), BP, weight, steps; diary, charts, CSV export, delete-all, Telugu. Share: AES-GCM snapshot at `share/<id>` (expiry ≤ 8 d), key only in the link `#plog=<id>.<key>.<db host>`. |
| `logbook.js` | Clinic side: Rx pad → 📲 scan/paste the patient's logbook QR/link → decrypt → charts + 14-day diary → attach summary (`rx.logbook`, added to `rx.vitTxt`). Also opens a `#plog` link after unlock. |
| `rxsets.js` | 📋 Prescription sets: Google-Forms-style page (Admin portal, and 📋 Sets form on the Rx pad) with 51 common derm diagnoses (other specialties: their quick-pick list). Doctor fills medicines/advice/investigations/review once per diagnosis → saved in `S.rxSets` (Rx pad ★ chips, synced). Can copy the Rx pad's built-in starting template (`RxPad.builtIn()`); the app pre-fills no medicines itself. |
| `terms.html`, `dpa.html` | Draft Terms of Service and Data Processing Agreement (placeholders in yellow; lawyer review before use). Versions in `compliance.js` (`TERMS_VER`, `DPA_VER`). |
| `sw.js` | Offline cache. **Bump `C` on every release.** Add any new file to `FILES`. Accepts the message `'skip'` (skipWaiting). |
| `vendor/` | Local copies of html5-qrcode, jsPDF, qrcodejs, icons, dialogs (Swal-like, classes `sw-pop`, `sw-ok`, `sw-no`), font. |
| `docs/firebase-database-rules.json` | Database security rules. Paste into Firebase → Realtime Database → Rules. |
| `docs/NEW_CLINIC_SETUP.md`, `docs/EMAIL_BACKUP_SETUP.md` | Setup guides. |
| `.github/workflows/uptime.yml` | Free downtime alert every 30 min; opens a `downtime` issue (GitHub emails the owner). |

## Security model
- Patient data on each phone is encrypted (AES-GCM; key wrapped with PBKDF2 250k from PIN / finance password / recovery code).
- 5 wrong PINs → timed lockout that grows.
- Backups are encrypted; they open with the finance password or recovery code.
- Firebase rules: only approved UIDs under `allowed` can read/write their clinic; `pub` is public read (token numbers only).
- `index.html` has a Content-Security-Policy meta tag. If you add a new outside service, add its domain there, or it will be blocked.
- All pages are `noindex` (kept out of Google).

## Test before every push
Headless Chrome at 360 px: first-time setup → walk-in → token slip → backup → restore on a fresh profile. No console errors, no CSP violations.

## Rx pad hooks
Modules add cards via `RxPad.onDraw`. Each wraps the current hook, sets its own `_flag` and copies all existing `_flags`, and re-hooks every 3 s if its flag is missing (peddose.js replaces the hook on load). Always copy flags in new modules.

## Clinical checks and medical-device rules (read before changing rxalerts.js)
CDSCO's Guidance on Medical Device Software (July 2026) can treat software that supports or drives clinical decisions as a medical device. To stay administrative/informational:
- Rules are fixed and versioned (`VER`). No AI or self-changing thresholds. "Learning" = the clinic's own Admin classifying unknown medicines and the provider reviewing feedback, then shipping a new tested rules version.
- Checks only show reference information about what the doctor already typed, with the source. They never add, remove or change a medicine, never block printing, never suggest a diagnosis.
- Any change beyond this (automatic suggestions, AI, patient-specific risk scores) needs a regulatory assessment first.

## Changelog
- **newclinic-v12 (10 Dec 2026):** prescription sets can be filled outside the app in a spreadsheet and imported (paste cells or upload CSV; one row per medicine; blank Diagnosis continues the set above); export current sets as CSV.
- **newclinic-v11 (10 Dec 2026):** rxsets.js prescription-sets form; rxpad.js exposes `RxPad.builtIn()` and `RxPad.lists()`.
- **newclinic-v10 (10 Dec 2026):** patient Sugar & BP Logbook app (/patient/) with Google sign-in and encrypted sharing; logbook.js viewer in the clinic app.
- **newclinic-v9 (10 Dec 2026):** smsauto.js: free automatic follow-up SMS via SMS Gateway for Android; privacy notice and DPA updated.
- **newclinic-v8 (10 Dec 2026):** fixes from a 17-specialty × 15-patient simulation: eye/ear DROPS no longer counted as systemic antibiotics in Eye/ENT clinics; follow-up rate counts every prescription's due dates (`items(true)`), not only each patient's latest plan.
- **newclinic-v7 (10 Dec 2026):** vitals & lab trends (vitals.js), paediatric growth chart + vaccination card (growth.js), antenatal card (anc.js); all Rx-pad hooks copy every `_flag` from the previous hook so none is wrapped twice.
- **newclinic-v6 (10 Dec 2026):** Print goes straight to the browser's print preview (same fix as SKINCARECLINIC clinic-v77).
- **newclinic-v5 (10 Dec 2026):** specialty.js: activation code locks the specialty (18 specialties); followup.js gains specialty plan lists and fixed-date schedules (IAP vaccination, WHO ANC with EDD, postnatal, post-op, post-cataract).
- **newclinic-v4 (10 Dec 2026):** followup.js (free follow-up reminders: due/missed lists, call and SMS links, follow-up plans on the Rx pad, follow-up rate); privacy notice mentions reminders; onDraw hooks keep each other's flags.
- **newclinic-v3 (10 Dec 2026):** separate storage from SKINCARECLINIC on the same origin (ns.js, NewClinicDB, NewClinic_ backups, SW cache clean-up limited to newclinic-*). Before this, v1–v2 opened the live clinic's saved data in the same browser.
- **newclinic-v2 (10 Dec 2026):** learn.js (usual Rx per diagnosis, usual doses, learned waiting time); research-consent option removed (daily clinical use only).
- **newclinic-v1 (10 Dec 2026):** forked from SKINCARECLINIC clinic-v75. Removed all Skin Care Clinic details and the default cloud; removed face recognition (biometric data); added compliance.js, rxalerts.js, terms.html, dpa.html, new privacy.html (reads clinic details from the app); uptime workflow now uses repo variables SITE_URL / DB_URL.
- **clinic-v56 (26 Nov 2026):** kiosk lock (kioskmode.js): keeps staff inside the app on a device; Admin portal button; device pinning guide.
- **clinic-v55 (19 Nov 2026):** child dose helper (peddose.js): 40 oral derm drugs (antihistamines, antibiotics, antifungals, antivirals, ivermectin, steroids/immune drugs, propranolol, zinc, analgesics) with weight-based doses and Indian strengths; topical age limits; rxpad.js gained the `RxPad.onDraw` hook.
- **clinic-v51 (19 Nov 2026):** docked Rx pad for the doctor's laptop (rxdock.js); rxpad.js gained a dock mode; auto-lock and safe refresh wait while a prescription is unsaved.
- **clinic-v50 (19 Nov 2026):** safe refresh (saferefresh.js): refresh on the laptop without losing an open prescription, search or screen; app updates wait until the Rx is finished; update banner uses it too.
- **clinic-v49 (19 Nov 2026):** referrer policy no-referrer → strict-origin, so the Firebase key website lock keeps working (sends only the site name, never the full link).
- **clinic-v48 (19 Nov 2026):** launch hardening: noindex, CSP, no-referrer, privacy notice, 404, a11y labels, global error log (`scc_errlog` + audit log), removed fake default phone; uptime workflow; this file. Backup → restore tested end to end.
- **clinic-v47 (19 Nov 2026):** UX pass 1: contrast, tap sizes, compact phone header, cancel-token confirm, hide backup banner for the day.
- **clinic-v46 (18 Nov 2026):** daily email backup (one-tap share + Apps Script).

## Adding a device by QR (Nov 2026)
New devices join only by scanning the one-time QR from Admin → 📲 Add a new device (QR).
- The Admin phone (cloud sync on) checks the cloud password, then writes `pair/<random id>` = {c, i, exp}:
  the cloud email + password, AES-GCM encrypted with a random 256-bit key. Valid 5 minutes.
- The key is only in the QR, after `#` (never sent to a server). Without the QR the database entry is unreadable.
- The new device reads `pair/<id>` (public read of that one id only; the list is not readable), decrypts,
  signs in, fetches the clinic logins, and deletes the entry, so a QR works once. The Admin phone shows "✅ Device joined".
- The cloud password is kept on the Admin phone encrypted with the clinic data key (`S.cpw`) so the QR appears at once next time.
- Needs the `pair` rule in docs/firebase-database-rules.json published in Firebase → Realtime Database → Rules.

## Start fresh and prescriptions (Nov 2026)
- Bug: after 🧹 Start fresh, today's prescriptions came back because the cloud copies (rxs/<clinic>/r) were downloaded again.
- Now: prescriptions with ts <= S.wipeAt are ignored everywhere (local load, cloud download, live updates) via rxLive()
  and the rxIn/rxStart filters. Records restored from a backup on purpose are marked rs:1 and kept.
- Start fresh overwrites each cloud copy up to the wipe with {ts, del:true} (the rules refuse deleting records newer than
  45 days). The Admin phone also does this on connect for any earlier wipe.
- The Start fresh dialog now counts prescriptions correctly and says the cloud security log is kept.
