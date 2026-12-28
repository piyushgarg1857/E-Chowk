# E-Chowk — Google Play Store Release Guide (P3.6)

> **Package ID:** `in.echowk.app`  
> **App Name:** E-Chowk — Kaam & Kaamgar  
> **Signed AAB Source:** GitHub Actions → `Build E-Chowk Android APK & AAB` → Artifact `echowk-react-signed-aab`

---

## 1. Ready URLs

- **Privacy Policy URL:** `https://echowk.15-207-205-202.sslip.io/privacy`
- **Terms of Service URL:** `https://echowk.15-207-205-202.sslip.io/terms`
- **Support / Contact URL:** `https://echowk.15-207-205-202.sslip.io/support`
- **Website:** `https://echowk.15-207-205-202.sslip.io`

---

## 2. Store Listing Copy

- **Short Description (≤80 chars):**  
  `Find local skilled work or hire verified workers with Hindi-first Voice AI.`
- **Full Description:**  
  `E-Chowk (ई-चौक) connects skilled workers (electricians, plumbers, carpenters, painters, masons, drivers, helpers) directly with employers across India. Create your profile in seconds using Hindi or English voice AI, apply for nearby work, track jobs from assignment to completion, and maintain a transparent Digital Khata with ratings and payment records.`
- **Category:** Business (or Productivity)
- **Content Rating:** Everyone

---

## 3. Data Safety Answers (Google Play Console)

- **Data collected:**
  - *Personal info:* Name, email address, phone number (optional if using email/Google, prompted in profile/onboarding), user ID.
  - *Photos and videos:* Optional profile photo uploaded by the user.
  - *Audio:* Voice input processed temporarily for Voice AI commands (not sold or shared for ads).
  - *App activity:* Job posts, applications, ratings, payment ledger records.
- **Data encrypted in transit:** Yes (HTTPS / TLS).
- **Data shared with third parties:** No (used only to operate E-Chowk marketplace & authentication via AWS & Firebase).
- **Data deletion request:** Users can email support via `/support` page to request account/data deletion.

---

## 4. Upload Keystore Backup Reminder

- **File:** `echowk-upload-key.jks` (keep a safe offline/Google Drive backup outside git!)
- **SHA-1:** `EB:1B:F1:13:16:39:4C:07:99:C0:FD:E4:6A:2F:02:30:77:AB:90:13`
- **SHA-256:** `52:32:E5:4C:F1:EE:2E:AA:29:B8:E1:19:39:5E:BE:39:2F:FA:7D:91:CF:93:A2:12:2F:94:53:1E:DC:CD:EA:01`
- **Never commit** `.jks` files or passwords to GitHub.

---

## 5. Pre-Submission Checklist

- [ ] Download latest signed `.aab` from GitHub Actions (`Build E-Chowk Android APK & AAB`).
- [ ] Prepare 512×512 PNG app icon & 1024×500 feature graphic.
- [ ] Capture 4–6 phone screenshots (Login, Onboarding, Worker Dashboard, Job Details, Digital Khata, Profile).
- [ ] Complete Play Console Data Safety, Privacy Policy URL, Content Rating, and Target Audience.
- [ ] Upload `.aab` to Internal Testing track first and verify Google Sign-In, Voice AI mic, and job lifecycle on a real Android phone.
- [ ] Promote to Production once AWS SES Production Access is approved.
