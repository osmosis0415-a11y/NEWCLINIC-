# NEWCLINIC

Offline-first clinic app for small and high-volume Indian clinics: token queue, QR token cards, prescription pad, pharmacy list, records, encrypted backups and optional Firebase sync. Each clinic runs on its **own** free Firebase project.

**Compliance features (DPDP Act 2023 / DPDP Rules 2025):** consent at registration, patient data requests (export, correct, erase identity), automatic retention clean-up, breach register, record of processing, Terms & Data Processing Agreement acceptance. See `docs/DEV_NOTES.md`.

**Clinical reference checks:** fixed, versioned rules for topical steroids and antibiotics (WHO AWaRe). Information only; the doctor decides. See "Clinical checks and medical-device rules" in `docs/DEV_NOTES.md`.

Setup for a new clinic: `docs/NEW_CLINIC_SETUP.md`.

Draft legal texts (`terms.html`, `dpa.html`) must be reviewed by a lawyer before use with a paying clinic.

© Provider. All rights reserved. The code is visible in this repository but is not licensed for reuse.
