# E-Chowk — Dual-Track AI Voice Calling Plan

> **Goal:** E-Chowk par dono tarah se real Hindi AI Voice Registration & Calling chalana — bina kisi extra hardware ke:
> 1. **Track A (In-App Live AI Call — ₹0, Unlimited, Pitch-Ready Today):** App/Web `/voice` screen par bilkul asli phone call jaisa UI (ringtone, live timer, hands-free Hindi AI voice loop, live transcript, auto Worker/Employer registration in AWS RDS).
> 2. **Track B (Exotel Indian Virtual Number + Call Forwarding `*21*...#`):** User ka Udyam registration complete hote hi Exotel KYC verify karke Indian virtual number (`080-...` / `022-...`) ko E-Chowk backend webhooks se plug-and-play connect karna.

---

## Architecture

```text
Track A (In-App Call — ₹0):
  User taps "Call E-Chowk AI" on /voice
     → Ringtone (Web Audio API) → Auto-connect
     → Continuous Voice Loop (SpeechRecognition hi-IN → NestJS /agent/message → TTS)
     → Live AWS RDS registration & profile update

Track B (Exotel SIM Call Forwarding):
  Caller dials User's personal SIM number
     → SIM Call Forwarding (*21*<Exotel-Number>#)
     → Exotel Indian Virtual Number
     → GET/POST https://api.15-207-205-202.sslip.io/voice/exotel/incoming
     → GET/POST https://api.15-207-205-202.sslip.io/voice/exotel/respond
     → NestJS AgentService (chatForPhone) + VoiceSession (provider: 'exotel')
     → AWS RDS PostgreSQL
```

---

## Checklist

### Track A — In-App Phone-Call Style AI UI (`/voice`)
- [x] **A1.** Idle Call Card with **"Call E-Chowk AI · अभी कॉल करें"** button & Role hint.
- [x] **A2.** Ringing state with subtle Web Audio API ringtone & pulsing avatar.
- [x] **A3.** Connected state: Live call duration timer (`MM:SS`), **Listening / Thinking / Speaking** live status indicators.
- [x] **A4.** Phone controls: **Mic / Mute**, **Speaker**, **Type/Text fallback**, **End Call** (red button).
- [x] **A5.** Continuous hands-free conversation loop (AI bolne ke baad mic automatically dobara sunna shuru kare).
- [x] **A6.** Live transcript panel + clean Call Summary after hanging up.

### Track B — Exotel Backend Readiness (`backend/src/voice/voice.controller.ts`)
- [x] **B1.** `GET /voice/exotel/status` — Returns configuration status & ready webhook URLs.
- [x] **B2.** `GET/POST /voice/exotel/incoming` — Creates `VoiceSession` (`provider: 'exotel'`), handles optional DTMF `digits` (`1` = Worker, `2` = Employer), returns Hindi greeting JSON.
- [x] **B3.** `GET/POST /voice/exotel/respond` — Accepts caller `digits` or `SpeechResult`/`RecordingText`, runs `agent.chatForPhone(phone, text)`, saves transcript to `voice_sessions`, returns Hindi AI reply.
- [x] **B4.** Unit tests & live AWS deploy verification.

### User Action Items (Exotel Setup — after Udyam certificate arrives)
- [ ] **U1.** Complete Udyam registration & download certificate.
- [ ] **U2.** Sign up on Exotel (`https://exotel.com`), complete free KYC with Aadhaar + PAN + Udyam certificate (1–3 days).
- [ ] **U3.** Claim an Indian Virtual Number (`080-...` / `022-...`).
- [ ] **U4.** In Exotel App Bazaar → Passthru / Greeting Applet, paste:
  - Incoming URL: `https://api.15-207-205-202.sslip.io/voice/exotel/incoming`
  - Respond URL: `https://api.15-207-205-202.sslip.io/voice/exotel/respond`
- [ ] **U5.** On personal mobile, enable Call Forwarding for pitch/demo:
  - ON: `*21*<Exotel-Number>#`
  - OFF: `#21#`
