# E-Chowk — Master Production Roadmap (Web-First → Mobile-Next)

> **Last Updated:** 2026-12-27  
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

- [ ] **P0.1 — Remaining `DemoNote` / `mock-service` UI Cleanliness:**
  - `web_react/src/components/e-chowk/` में बचे हुए ~32 `DemoNote` और "demo/prototype" टेक्स्ट हटाकर क्लीन प्रोडक्शन कॉपी व Empty States (`अभी कोई काम नहीं है — नया काम पोस्ट करें`) लगाना।
  - `web_react/src/lib/e-chowk/mock-service.ts` केवल यूनिट टेस्ट्स तक सीमित रखना।
- [ ] **P0.2 — Backend से पुराने Azure Fallback URLs और Strings हटाना:**
  - `backend/src/voice/twilio-signature.guard.ts` (L25)
  - `backend/src/voice/voice.controller.ts` (L127, L158, L203, L295, L297)
  - `backend/src/app.module.ts` (L28 comment)
  - सबको `https://api.15-207-205-202.sslip.io` / AWS RDS पर अपडेट करना।
- [ ] **P0.3 — `web-react-ci.yml` Fix:**
  - GitHub Actions में `E-Chowk React Web CI` (Bun) फ़ेल हो रहा है — उसे Node 22 + `npm ci --legacy-peer-deps` + `tsc` + `vitest` + `build` पर सेट करना ताकि हर पुश ग्रीन हो।
- [ ] **P0.4 — AWS SES Production Access Approval Follow-up:**
  - AWS Support ईमेल चेक करना (`ap-south-1` अप्रूव होते ही किसी भी पब्लिक ईमेल पर असली OTP जाएगा)।
- [ ] **P0.5 — Backend Repo Junk Check:**
  - `backend/callTest.js` और `backend/checkDb.js` (पुराने लोकल स्क्रिप्ट्स) को रिव्यू/हटाना और `infra/` में Azure स्क्रिप्ट को AWS नोट से अपडेट करना।

---

## 🚀 Phase 2 — P1: Core Marketplace Experience (Web-First)

> **क्यों?** जब असली यूज़र (Worker/Employer) लॉगिन करे, तो हर बटन और पेज बिना किसी डेमो या खाली स्क्रीन के परफेक्ट काम करे।

- [ ] **P1.1 — Real Empty States & Onboarding Flow (Worker + Employer):**
  - नए यूज़र के लिए साफ़ onboarding: नाम, मोबाइल नंबर (optional contact), मुख्य स्किल, शहर/इलाका, और दिहाड़ी सेव करना।
  - `/worker`, `/employer`, `/find-work`, `/find-workers`, `/history`, `/notifications` पर आकर्षक खाली-डेटा (Empty State) कार्ड्स और CTA।
- [ ] **P1.2 — End-to-End Job Lifecycle Test (Live RDS):**
  - Employer job post → Worker search/filter → Apply → Employer accept → Job start → Job complete → Rating (1–5) → Khata payment entry → Notifications।
- [ ] **P1.3 — Admin Panel Real Protection & Access:**
  - अपना असली अकाउंट (`piyushgarg8764@gmail.com` / `+918764336371`) RDS में `admin` रोल के लिए कॉन्फ़िगर करना (या dedicated admin account)।
  - `/admin/*` पेजों पर सभी रियल मेट्रिक्स, यूज़र मैनेजमेंट, जॉब मॉडरेशन और ऑडिट लॉग्स वेरिफाई करना।
- [ ] **P1.4 — Security Hardening (Backend):**
  - `auth/send-email-otp` और `auth/send-otp` पर Rate Limiting (spam/abuse रोकथाम, e.g., `@nestjs/throttler`)।
  - Input validation, secure HTTP headers (`helmet`), और structured error messages।
- [ ] **P1.5 — Full Hindi + English Language Consistency:**
  - हर स्क्रीन पर यूज़र-फ़्रेंडली हिंदी/English लेबल्स और स्पष्ट error toasts (कोई अंग्रेज़ी तकनीकी एरर यूज़र को न दिखे)।

---

## 🎨 Phase 3 — P2: Growth, Trust & Web Polish

> **क्यों?** मार्केट में भरोसेमंद और प्रोफेशनल दिखने के लिए।

- [ ] **P2.1 — Free Branded Domain (₹0):**
  - `echowk.duckdns.org` (या बाद में कस्टम `echowk.in`) लगाकर Caddy Auto-HTTPS अपडेट करना।
- [ ] **P2.2 — Trust & Legal Pages (Play Store + Users के लिए ज़रूरी):**
  - `/privacy` (Privacy Policy), `/terms` (Terms of Service), `/support` (Contact/Help) पेज जोड़ना — Play Store सबमिशन के लिए अनिवार्य।
- [ ] **P2.3 — Profile Photos / Work Portfolio Upload (AWS S3):**
  - निजी/सीमित S3 बकेट या pre-signed URLs से कारीगर की प्रोफ़ाइल फ़ोटो और काम की फ़ोटो अपलोड।
- [ ] **P2.4 — SEO & Web Performance:**
  - `og:image`, `favicon`, `manifest.json` (PWA install prompt), और बड़े Shiki/Mermaid बंडल्स को lazy-load करना ताकि वेब पेज सुपरफ़ास्ट खुले।
- [ ] **P2.5 — Automated Backups & Monitoring:**
  - CloudWatch alarms (EC2 CPU/disk/health), uptime check, और RDS snapshot retention वेरिफाई करना।

---

## 📱 Phase 4 — P3: Mobile-Oriented Polish (Capacitor Android → Play Store)

> **क्यों?** जब Phase 1–2 वेब पर पूरी तरह पॉलिश हो जाएँ, तब मोबाइल ऐप को नेटिव जैसा फ़ील देना।

- [ ] **P3.1 — Proper App Icon & Splash Screen:**
  - E-Chowk के असली ब्रांड लोगो से `@capacitor/assets` का उपयोग करके Android launcher icons और splash screens बनाना।
- [ ] **P3.2 — Native Android UX:**
  - `@capacitor/app` से Hardware Back Button हैंडलिंग।
  - `@capacitor/status-bar` और Safe Area insets (नॉच/नेविगेशन बार ओवरलैप न हो)।
  - `@capacitor/network` से Offline banner और retry।
- [ ] **P3.3 — In-App Voice AI on Android WebView:**
  - असली Android डिवाइस पर `/voice` माइक परमिशन prompt और Speech Recognition टेस्ट करना (जरूरत हो तो native speech plugin जोड़ना)।
- [ ] **P3.4 — Push Notifications (FCM):**
  - `@capacitor/push-notifications` + Firebase Cloud Messaging जोड़ना (नए काम / आवेदन / पेमेंट के रियल-टाइम अलर्ट)।
- [ ] **P3.5 — Native Sharing & Direct Call/WhatsApp Actions:**
  - जॉब पोस्ट और वर्कर प्रोफ़ाइल शेयर करने के लिए `@capacitor/share`, और `tel:` / `https://wa.me/` डायरेक्ट बटन।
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
