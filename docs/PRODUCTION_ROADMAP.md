# E-Chowk — Master Production Roadmap (Web-First → Mobile-Next)

> **Last Updated:** 2026-12-28  
> **Strategy:** पहले पूरा **Web App (`web_react`) + Backend (`backend`)** मार्केट-रेडी और 100% रियल डेटा/फ़्लो पर परफेक्ट करना (क्योंकि GitHub Actions → AWS डिप्लॉयमेंट सिर्फ़ ~2 मिनट का है), फिर उसी `web_react` कोडबेस को **Capacitor Android APK / Play Store `.aab`** में मोबाइल-ओरिएंटेड पॉलिश के साथ फ़ाइनल करना।

---

## 🌐 Live Infrastructure Snapshot (₹0 Extra Cost)

| Component | Platform | Live Endpoint / ID | Status |
|---|---|---|---|
| **Web Frontend** | AWS EC2 + Caddy (Auto HTTPS) | `https://echowk.15-207-205-202.sslip.io` | 🟢 Live (`HTTP 200`) |
| **Backend API** | AWS EC2 (`t3.micro`, `ap-south-1`) + systemd | `https://api.15-207-205-202.sslip.io` | 🟢 Live (`status: ok`) |
| **Database** | AWS RDS PostgreSQL `16.16` (`db.t4g.micro`) | `echowk-db` (private SG, TLS verified) | 🟢 Live (16 tables, 0 fake rows) |
| **Email OTP** | Amazon SES (`ap-south-1`) | `piyushgarg5931@gmail.com` | 🟡 Verified; Prod Access pending |
| **Google Sign-In** | Firebase Auth (`echowk-app-india`) | Web Popup + Android Native SDK | 🟢 Live |
| **Voice AI** | Amazon Polly (`Aditi`, `hi-IN`) + Groq Whisper | EC2 IAM Role + `GROQ_API_KEY` | 🟢 Live |
| **Android App** | Capacitor 9 (`in.echowk.app`) | Signed APK (`8.9 MB`) & AAB (`9.1 MB`) | 🟢 Live & Connected |
| **CI/CD** | GitHub Actions (`aws-deploy.yml`, `build-mobile-apk.yml`) | Auto-deploy on push to `main` | 🟢 Live |

---

## ✅ Completed Milestones (अब तक क्या-क्या पूरा हो गया)

- [x] **AWS Migration (Azure → AWS `ap-south-1`):** EC2 `t3.micro` + Elastic IP `15.207.205.202` + RDS PostgreSQL `16.16` + Caddy Auto-HTTPS।
- [x] **Voice AI Migration:** `AZURE_SPEECH_KEY` हटाकर **Amazon Polly (`Aditi`, `hi-IN`) + Groq Whisper (`whisper-large-v3-turbo`)** जोड़ा।
- [x] **Real Authentication (No Demo Bypasses):**
  - [x] **Firebase Google Sign-In** (Web + Native Android SDK via `@capacitor-firebase/authentication`)।
  - [x] **Amazon SES Email OTP** (`piyushgarg5931@gmail.com` वेरिफ़ाइड, Production Access Request सबमिटेड)।
  - [x] सभी `123456` / `000000` / `test@echowk.demo` बायपास और `Demo Worker` / `Demo Employer` बटन हटाए।
- [x] **Real Production Database:** सभी फेक/सीडेड यूज़र्स और जॉब्स हटाए (केवल रियल अकाउंट्स रखे)।
- [x] **Live UI Cleanup:** `store.tsx` से `seedUsers`, `seedJobs`, `seedApplications`, `seedNotifications` हटाए।
- [x] **Unified Mobile Stack:** पुराना Flutter (`mobile_app/`, 76 फ़ाइलें, ~7.32 MB) हटाया; `web_react` पर **Capacitor Android (`in.echowk.app`)** + **Signed APK & Play Store `.aab`** बनाया।
- [x] **CORS Fix for Mobile App:** EC2 `CORS_ORIGINS` में `https://localhost`, `capacitor://localhost`, `ionic://localhost` जोड़े।
- [x] **GitHub Actions CI/CD:** `aws-deploy.yml`, `build-mobile-apk.yml`, least-privilege IAM यूज़र (`echowk-github-deploy`), और सभी 12 GitHub Secrets सेट।
- [x] **Repo Clutter Cleanup:** `azure-logs.zip`, `backend/app-deploy.zip`, `backend/app-logs.zip`, `backend/deploy.zip`, `backend/cloudflare*.log`, `backend/log-temp/` हटाए और `web_react/.gitignore` में `.env` जोड़ा।

---

## 🎯 Phase 1 — P0: Critical Production Fixes (Web + Backend) — *अभी सबसे पहले*

> **क्यों पहले?** ये काम सीधे यूज़र ट्रस्ट, CI हेल्थ और असली वेब फ़्लो से जुड़े हैं। सब एक साथ (bulk में) 1–2 घंटे में हो सकते हैं।

- [x] **P0.1 — Remaining `DemoNote` / `mock-service` UI Cleanliness:**
  - `shared.tsx`, `account.tsx`, `assistant.tsx`, `create-job.tsx`, `marketplace.tsx`, `system.tsx` से सभी `sample`/`simulated`/`prototype` टेक्स्ट हटाकर क्लीन प्रोडक्शन कॉपी लगाई।
- [x] **P0.2 — Backend से पुराने Azure Fallback URLs और Strings हटाना:**
  - `backend/src/voice/twilio-signature.guard.ts`, `voice.controller.ts`, `app.module.ts` को `https://api.15-207-205-202.sslip.io` / AWS RDS PostgreSQL पर अपडेट किया।
- [x] **P0.3 — `web-react-ci.yml` Fix:**
  - `E-Chowk React Web CI` को Node 22 + `npm ci --legacy-peer-deps` + `tsc` + `vitest` + `build` पर स्विच किया।
- [ ] **P0.4 — AWS SES Production Access Approval Follow-up:**
  - AWS Support ईमेल चेक करना (`ap-south-1` अप्रूव होते ही किसी भी पब्लिक ईमेल पर असली OTP जाएगा)।
- [x] **P0.5 — Backend Repo Junk Check:**
  - पुराने लोकल स्क्रिप्ट्स `backend/callTest.js` और `backend/checkDb.js` हटाए।

---

## 🚀 Phase 2 — P1: Core Marketplace Experience (Web-First)

> **क्यों?** जब असली यूज़र (Worker/Employer) लॉगिन करे, तो हर बटन और पेज बिना किसी डेमो या खाली स्क्रीन के परफेक्ट काम करे।

- [x] **P1.1 — Real Empty States & Onboarding Flow (Worker + Employer):**
  - नया `/onboarding` 3-step प्रवाह जोड़ा: Role चयन → **AI बोलकर/लिखकर ऑटो-फ़िल या मैन्युअल फ़ॉर्म** → नाम, स्किल, शहर, दिहाड़ी, उपलब्धता सेव करना।
  - अधूरी प्रोफाइल वाले नए यूज़र्स को लॉगिन के बाद अपने आप `/onboarding` पर भेजा जाता है।
- [x] **P1.2 — End-to-End Job Lifecycle Test (Live RDS):**
  - Live AWS API पर smoke test पास: `health 200`, `POST /jobs 201`, `GET /jobs 200`, `apply 201`, `accept 200`, `payment guard 400 (before completion)`, `admin overview: 200 (admin) / 403 (worker)`। (टेस्ट डेटा ऑटो-क्लीन किया गया।)
- [x] **P1.3 — Admin Panel Real Protection & Access:**
  - `piyushgarg8764@gmail.com` (`रौनक`) को AWS RDS में `admin` रोल दिया गया।
- [x] **P1.4 — Security Hardening (Backend & Android):**
  - `backend/src/main.ts` में OTP endpoints पर Rate Limiting (5 send/min, 10 verify/min per IP → `HTTP 429`) और Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `HSTS`) जोड़े।
  - `backend/src/auth/auth.service.ts` में Email OTPs को in-memory `Map` से PostgreSQL `email_otps` टेबल में शिफ्ट किया, `verifyFirebaseLogin` में Firebase ID token वेरिफ़िकेशन जोड़ा, और `PATCH /auth/role` पर `admin` सुरक्षा लगाई।
  - `AndroidManifest.xml` में `android:allowBackup="false"` किया।
- [x] **P1.6 — Live Admin Panel CRUD & Full Job Lifecycle:**
  - `/admin` को लाइव AWS RDS `/admin/*` APIs से जोड़ा (Users/Jobs ग्राफ़िकल Edit/Delete + Audit Trail)।
  - Worker Apply → Employer Accept/Assign → Worker Start → Worker Complete → Employer Cancel का पूरा transaction-safe फ़्लो ठीक किया।
  - Completed Job पर लाइव **Record/Confirm Payment** और **1–5 Star Rating** (auto-updating `users.rating`) UI जोड़ा।
- [x] **P1.7 — Live Digital Khata & Full Editable Profile:**
  - `HistoryPage` (Digital Khata) से सारा डेमो डेटा हटाकर लाइव `/payments` व `/trust/users/:userId` से जोड़ा + सभी empty states पूरे किए।
  - Worker व Employer प्रोफ़ाइल में **Mobile / Contact Number**, **Bio**, **Experience**, और **Profile Photo Upload** (`256×256` compressed) जोड़ा।
  - Worker/Employer वर्कस्पेस रोल isolation और मोबाइल-फ़्रेंडली हीरो auto-redirect ठीक किया।
- [x] **P1.5 — Full Hindi + English Language Consistency:**
  - `store.tsx`, `account.tsx`, `assistant.tsx`, `create-job.tsx`, और `marketplace.tsx` के सभी toast व error messages bilingual (Hindi + English) किए और बचे हुए `"demo"` संदेश हटाए।

---

## 🎨 Phase 3 — P2: Growth, Trust & Web Polish

> **क्यों?** मार्केट में भरोसेमंद और प्रोफेशनल दिखने के लिए।

- [ ] **P2.1 — Free Branded Domain (₹0):**
  - `echowk.duckdns.org` (या बाद में कस्टम `echowk.in`) लगाकर Caddy Auto-HTTPS अपडेट करना।
- [x] **P2.2 — Trust & Legal Pages (Play Store + Users के लिए ज़रूरी):**
  - `/privacy`, `/terms`, और `/support` पेज बनाकर `SiteFooter` में लिंक किए (पुराने `"Flutter"` / `"UI prototype"` लेबल्स भी हटाए)।
- [ ] **P2.3 — Profile Photos / Work Portfolio Upload (AWS S3):**
  - निजी/सीमित S3 बकेट या pre-signed URLs से कारीगर की प्रोफ़ाइल फ़ोटो और काम की फ़ोटो अपलोड।
- [x] **P2.4 — SEO & Web Performance:**
  - `favicon.png`, `manifest.json`, `theme-color`, `apple-touch-icon` (PWA installable) जोड़े।
  - `ai-elements/message.tsx` से unused Shiki/Mermaid/Cytoscape/Math/CJK plugins हटाकर ~16+ MB बंडल ब्लोट हटाया (5,292 → 2,908 modules, build 4× तेज़)।
- [ ] **P2.5 — Automated Backups & Monitoring:**
  - CloudWatch alarms (EC2 CPU/disk/health), uptime check, और RDS snapshot retention वेरिफाई करना।

---

## 📱 Phase 4 — P3: Mobile-Oriented Polish (Capacitor Android → Play Store)

> **क्यों?** जब Phase 1–2 वेब पर पूरी तरह पॉलिश हो जाएँ, तब मोबाइल ऐप को नेटिव जैसा फ़ील देना।

- [x] **P3.1 — Proper App Icon & Splash Screen:**
  - असली 5-layer E-Chowk लोगो से सभी Android launcher icons (`mdpi`–`xxxhdpi`, round + adaptive foreground), `splash.png` (portrait + landscape), और web `favicon.png` जनरेट किए।
- [x] **P3.2 — Native Android UX:**
  - `@capacitor/app` से Hardware Back Button हैंडलिंग जोड़ी (sub-pages से back, `/` पर exit)।
  - `@capacitor/status-bar` + `viewport-fit=cover` (clean light status bar, no notch overlap)।
  - `@capacitor/network` + browser `online`/`offline` से लाइव Offline Banner जोड़ा।
- [ ] **P3.3 — In-App Voice AI on Android WebView:**
  - असली Android डिवाइस पर `/voice` माइक परमिशन prompt और Speech Recognition टेस्ट करना (जरूरत हो तो native speech plugin जोड़ना)।
- [ ] **P3.4 — Push Notifications (FCM):**
  - `@capacitor/push-notifications` + Firebase Cloud Messaging जोड़ना (नए काम / आवेदन / पेमेंट के रियल-टाइम अलर्ट)।
- [x] **P3.5 — Native Sharing & Direct Call/WhatsApp Actions:**
  - जॉब पोस्ट शेयर करने के लिए `@capacitor/share` (with Web Share / clipboard fallback) और वर्कर कार्ड्स पर डायरेक्ट `tel:` / `https://wa.me/` बटन जोड़े।
- [ ] **P3.6 — Google Play Store Release:**
  - Keystore (`echowk-upload-key.jks`) का सुरक्षित ऑफलाइन/ड्राइव बैकअप वेरिफाई करना।
  - Data Safety form, screenshots, privacy policy URL और signed `.aab` (`echowk-react-signed-aab`) अपलोड करना।

---

## 💰 Phase 5 — P4: Monetization & Scale (जब बजट / रेवेन्यू आए)

- [ ] **P4.1 — Real SMS OTP (TRAI DLT + Firebase Blaze या MSG91 Startup Credits):**
  - ~25k फ्री/माह startup credits (MSG91) या Firebase Blaze (10 SMS/दिन फ्री) जोड़ना।
- [ ] **P4.2 — Official Meta WhatsApp Cloud API:**
  - `WHATSAPP_PHONE_NUMBER_ID` + Permanent Token + Approved OTP template जोड़कर WhatsApp लॉगिन और जॉब अलर्ट्स चालू करना।
- [ ] **P4.3 — Online Payments (UPI / Razorpay / Cashfree):**
  - अभी `/payments` लेजर है; असली escrow/UPI पेआउट जोड़ना।
- [ ] **P4.4 — Custom Domain (`echowk.in`) + CloudFront Verification:**
  - AWS Support से CloudFront verify कराकर ग्लोबल CDN + WAF जोड़ना।

---

## 🧹 Clean Repository Structure

```text
E-Chowk/
├── .github/workflows/
│   ├── aws-deploy.yml          # Auto-deploy Backend + Web to AWS EC2
│   ├── build-mobile-apk.yml    # Build signed Capacitor APK & Play Store AAB
│   ├── development-ci.yml      # Backend CI (typecheck, jest, build)
│   └── web-react-ci.yml        # React Web CI (needs Bun -> Node fix in P0.3)
├── backend/                    # NestJS API + TypeORM + AWS Polly/SES + Groq
├── docs/                       # Documentation & PRODUCTION_ROADMAP.md
├── infra/                      # Infrastructure templates & scripts
├── web_react/                  # Single Unified Frontend (Web + Capacitor Android)
│   ├── android/                # Native Android wrapper (in.echowk.app)
│   ├── capacitor.config.ts     # Capacitor config
│   ├── scripts/build-azure.js  # Static SPA pre-render build script
│   └── src/                    # React routes, components, API client, Firebase
├── schema.sql                  # Canonical PostgreSQL schema
└── README.md
```
