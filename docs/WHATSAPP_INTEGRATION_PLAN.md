# E-Chowk — Official Meta WhatsApp Cloud API Plan

> **Status:** Implementation in progress  
> **Graph API:** `v25.0`  
> **Phone Number ID:** `1563291453533079`  
> **Messaging Account ID (WABA):** `1484879110425563`  
> **Webhook URL:** `https://api.15-207-205-202.sslip.io/whatsapp/webhook`  
> **Verify Token:** stored securely in GitHub Secret `WHATSAPP_VERIFY_TOKEN`

---

## Checklist

- [x] Store Meta WhatsApp Cloud API secrets safely in GitHub Actions (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_GRAPH_VERSION`).
- [x] Export `PaymentsService` and `TrustService` for reuse in WhatsApp module.
- [x] Build `WhatsappService` (`sendText`, `sendButtons`, `sendList`, Voice Note download + **Groq Whisper** STT, deduplication, full Worker & Employer interactive flows + Digital Khata).
- [x] Upgrade `WhatsappController` (`GET /whatsapp/webhook` verification, `POST /whatsapp/webhook` async processing, `GET /whatsapp/status`, keep `POST /whatsapp/incoming` Twilio compatibility).
- [x] Inject `WHATSAPP_*` secrets into AWS EC2 `.env` inside `.github/workflows/aws-deploy.yml`.
- [x] Backend `typecheck`, `jest`, `nest build` passed.
- [x] Verify live `GET /whatsapp/status` & `GET /whatsapp/webhook` challenge response.
- [x] **Meta Webhook Connected (`active: true`):** Callback URL set to `https://api.15-207-205-202.sslip.io/whatsapp/webhook`, WABA `1484879110425563` subscribed to `e-chowk` app `1565147578776925`, and `messages` field active.
