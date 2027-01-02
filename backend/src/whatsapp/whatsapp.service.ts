import { Injectable, Logger } from '@nestjs/common';
import { AgentService } from '../agent/agent.service';
import { UsersService } from '../users/users.service';
import { JobsService } from '../jobs/jobs.service';
import { PaymentsService } from '../payments/payments.service';
import { TrustService } from '../trust/trust.service';

interface ReplyButton {
  id: string;
  title: string;
}

interface ListRow {
  id: string;
  title: string;
  description?: string;
}

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);
  private readonly seenMessageIds = new Set<string>();
  public stats = {
    received_count: 0,
    sent_count: 0,
    last_received_at: null as string | null,
    last_sent_at: null as string | null,
    last_from: null as string | null,
    last_type: null as string | null,
    last_error: null as string | null,
  };

  constructor(
    private readonly agent: AgentService,
    private readonly users: UsersService,
    private readonly jobs: JobsService,
    private readonly payments: PaymentsService,
    private readonly trust: TrustService,
  ) {}

  private get accessToken() {
    return process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  }

  private get phoneNumberId() {
    return process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  }

  private get graphVersion() {
    return process.env.WHATSAPP_GRAPH_VERSION?.trim() || 'v25.0';
  }

  get verifyToken() {
    return process.env.WHATSAPP_VERIFY_TOKEN?.trim() || '';
  }

  get isConfigured() {
    return Boolean(this.accessToken && this.phoneNumberId);
  }

  private get messagesUrl() {
    return `https://graph.facebook.com/${this.graphVersion}/${this.phoneNumberId}/messages`;
  }

  private normalizeRecipient(phone: string): string {
    return (phone || '').replace(/\D/g, '');
  }

  private rememberMessage(id: string): boolean {
    if (!id) return true;
    if (this.seenMessageIds.has(id)) return false;
    this.seenMessageIds.add(id);
    if (this.seenMessageIds.size > 500) {
      const first = this.seenMessageIds.values().next().value;
      if (first) this.seenMessageIds.delete(first);
    }
    return true;
  }

  private async postGraph(payload: Record<string, any>) {
    if (!this.isConfigured) {
      this.logger.warn('Meta WhatsApp Cloud API not configured — skipping send');
      return null;
    }
    const res = await fetch(this.messagesUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const msg = `HTTP ${res.status}: ${text.slice(0, 260)}`;
      this.stats.last_error = msg;
      this.logger.warn(`WhatsApp send failed ${msg}`);
      return null;
    }
    this.stats.sent_count += 1;
    this.stats.last_sent_at = new Date().toISOString();
    return res.json().catch(() => ({ ok: true }));
  }

  async sendText(to: string, body: string) {
    const clean = (body || '').trim().slice(0, 4000);
    if (!clean) return null;
    return this.postGraph({
      to: this.normalizeRecipient(to),
      type: 'text',
      text: { body: clean },
    });
  }

  async sendButtons(to: string, bodyText: string, buttons: ReplyButton[]) {
    const safeButtons = buttons.slice(0, 3).map((b) => ({
      type: 'reply',
      reply: { id: b.id, title: b.title.slice(0, 20) },
    }));
    return this.postGraph({
      to: this.normalizeRecipient(to),
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: bodyText.slice(0, 1024) },
        action: { buttons: safeButtons },
      },
    });
  }

  async sendList(to: string, bodyText: string, buttonLabel: string, sectionTitle: string, rows: ListRow[]) {
    const safeRows = rows.slice(0, 10).map((r) => ({
      id: r.id,
      title: r.title.slice(0, 24),
      ...(r.description ? { description: r.description.slice(0, 72) } : {}),
    }));
    return this.postGraph({
      to: this.normalizeRecipient(to),
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: bodyText.slice(0, 1024) },
        action: {
          button: buttonLabel.slice(0, 20),
          sections: [{ title: sectionTitle.slice(0, 24), rows: safeRows }],
        },
      },
    });
  }

  private async transcribeAudioMedia(mediaId: string): Promise<string> {
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey || !this.accessToken) return '';
    try {
      const metaRes = await fetch(`https://graph.facebook.com/${this.graphVersion}/${mediaId}`, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      if (!metaRes.ok) return '';
      const meta: any = await metaRes.json();
      const mediaUrl = meta?.url;
      if (!mediaUrl) return '';

      const audioRes = await fetch(mediaUrl, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      if (!audioRes.ok) return '';
      const arrayBuf = await audioRes.arrayBuffer();
      const mime = String(meta?.mime_type || 'audio/ogg').split(';')[0];
      const ext = mime.includes('mp4') ? 'm4a' : mime.includes('mpeg') ? 'mp3' : 'ogg';

      const form = new FormData();
      form.append('file', new Blob([arrayBuf], { type: mime }), `voice.${ext}`);
      form.append('model', 'whisper-large-v3-turbo');
      form.append('language', 'hi');

      const sttRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: form,
      });
      if (!sttRes.ok) return '';
      const stt: any = await sttRes.json();
      return String(stt?.text || '').trim();
    } catch (err: any) {
      this.logger.warn(`Voice note transcription failed: ${err?.message || err}`);
      return '';
    }
  }

  async handleWebhookPayload(body: any) {
    const entries = Array.isArray(body?.entry) ? body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
        for (const msg of messages) {
          const msgId = String(msg?.id || '');
          if (!this.rememberMessage(msgId)) continue;
          const from = String(msg?.from || '');
          if (!from) continue;

          this.stats.received_count += 1;
          this.stats.last_received_at = new Date().toISOString();
          this.stats.last_from = from.slice(-4);
          this.stats.last_type = String(msg?.type || 'unknown');

          try {
            await this.processSingleMessage(from, msg);
          } catch (err: any) {
            this.stats.last_error = String(err?.message || err).slice(0, 260);
            this.logger.error(`Error handling WA message ${msgId}: ${err?.message || err}`);
            await this.sendText(
              from,
              'माफ़ कीजिए, अभी थोड़ी तकनीकी दिक्कत आ गई। कृपया कुछ देर बाद दोबारा कोशिश करें या "Menu" लिखें।',
            );
          }
        }
      }
    }
  }

  private async processSingleMessage(from: string, msg: any) {
    const phone = `+${this.normalizeRecipient(from)}`;
    const user = await this.users.findOrCreateByPhone(phone);
    const type = String(msg?.type || '');

    // 1. Interactive Button or List Reply
    if (type === 'interactive') {
      const actionId = String(
        msg?.interactive?.button_reply?.id || msg?.interactive?.list_reply?.id || '',
      );
      if (actionId) {
        await this.handleAction(from, user, actionId);
        return;
      }
    }

    // 2. Voice Note (Hindi STT via Groq Whisper -> AI Agent)
    if (type === 'audio' || type === 'voice') {
      const mediaId = String(msg?.audio?.id || msg?.voice?.id || '');
      const transcript = mediaId ? await this.transcribeAudioMedia(mediaId) : '';
      if (!transcript) {
        await this.sendText(
          from,
          'माफ़ कीजिए, आपकी आवाज़ साफ़ समझ नहीं आई। कृपया दोबारा बोलकर या लिखकर भेजें।',
        );
        return;
      }
      const aiRes = await this.agent.chatForPhone(phone, transcript, 'whatsapp');
      await this.sendText(from, `🎙️ "${transcript}"\n\n${aiRes.reply}`);
      return;
    }

    // 3. Text Message
    if (type === 'text') {
      const text = String(msg?.text?.body || '').trim();
      if (!text) return;
      if (/^(hi|hello|hey|namaste|menu|start|help|नमस्ते|मेनू|शुरू)$/i.test(text)) {
        await this.sendMainMenu(from, user);
        return;
      }
      const aiRes = await this.agent.chatForPhone(phone, text, 'whatsapp');
      await this.sendText(from, aiRes.reply || 'जी, बताइए कैसे मदद करूँ?');
      return;
    }

    await this.sendMainMenu(from, user);
  }

  private async sendMainMenu(to: string, user: any) {
    const name = user?.full_name ? ` ${user.full_name.split(' ')[0]}` : '';
    if (user?.role === 'employer') {
      await this.sendButtons(
        to,
        `नमस्ते${name}! E-Chowk (नियोक्ता) में आपका स्वागत है।\n\nसीधे लिखकर या बोलकर नया काम पोस्ट कर सकते हैं (जैसे: "कल जयपुर में 1 इलेक्ट्रीशियन चाहिए 800 रुपये")।\nया नीचे से चुनें:`,
        [
          { id: 'emp:jobs', title: 'मेरी पोस्ट की जॉब्स' },
          { id: 'khata:view', title: 'Digital Khata' },
          { id: 'role:worker', title: 'Worker मोड' },
        ],
      );
      return;
    }

    await this.sendButtons(
      to,
      `नमस्ते${name}! E-Chowk (कारीगर) में आपका स्वागत है।\n\nआप सीधे हिंदी/Hinglish में बोलकर या लिखकर प्रोफाइल अपडेट कर सकते हैं या काम खोज सकते हैं।\nनीचे से चुनें:`,
      [
        { id: 'jobs:search', title: 'काम खोजें' },
        { id: 'work:mine', title: 'मेरा काम' },
        { id: 'khata:view', title: 'Digital Khata' },
      ],
    );
  }

  private async handleAction(to: string, user: any, actionId: string) {
    if (actionId === 'role:worker' || actionId === 'role:employer') {
      const targetRole = actionId === 'role:employer' ? 'employer' : 'worker';
      if (user.role === 'admin') {
        await this.sendText(to, 'Admin अकाउंट का रोल WhatsApp से नहीं बदला जा सकता।');
        return;
      }
      const updated = await this.users.setRole(user.id, targetRole);
      await this.sendMainMenu(to, updated);
      return;
    }

    if (actionId === 'avail:on' || actionId === 'avail:off') {
      const isAvail = actionId === 'avail:on';
      await this.users.update(user.id, { is_available: isAvail });
      await this.sendText(
        to,
        isAvail ? '✅ अब आप काम के लिए उपलब्ध (Available) हैं।' : '⏸️ आपकी उपलब्धता अभी बंद (Busy) कर दी गई है।',
      );
      return;
    }

    if (actionId === 'jobs:search') {
      const openJobs = await this.jobs.search({
        location: user.current_location && user.current_location !== '—' ? undefined : undefined,
        limit: 8,
      });
      if (!openJobs.length) {
        await this.sendText(to, 'अभी कोई खुला काम उपलब्ध नहीं है। थोड़ी देर बाद "Menu" लिखकर दोबारा जांचें।');
        return;
      }
      await this.sendList(
        to,
        'आपके लिए उपलब्ध काम (लिस्ट से कोई भी चुनकर Apply करें):',
        'काम देखें',
        'Open Jobs',
        openJobs.map((j: any) => ({
          id: `job:view:${j.id}`,
          title: `${j.required_skill} · ₹${j.offered_wage || 0}`,
          description: `${j.location || 'Location'} · ${j.duration_days || 1} दिन`,
        })),
      );
      return;
    }

    if (actionId.startsWith('job:view:')) {
      const jobId = actionId.slice('job:view:'.length);
      const job: any = await this.jobs.get(jobId);
      const details =
        `🛠️ *${job.required_skill}*\n` +
        `📍 जगह: ${job.location}\n` +
        `💰 दिहाड़ी: ₹${job.offered_wage || 0}/दिन (${job.duration_days || 1} दिन)\n` +
        `📝 जानकारी: ${job.description || '—'}\n` +
        `📊 स्थिति: ${job.status}`;
      if (user.role === 'worker' && job.status === 'open') {
        await this.sendButtons(to, details, [
          { id: `job:apply:${job.id}`, title: 'Apply करें' },
          { id: 'jobs:search', title: 'और काम देखें' },
        ]);
      } else {
        await this.sendText(to, details);
      }
      return;
    }

    if (actionId.startsWith('job:apply:')) {
      const jobId = actionId.slice('job:apply:'.length);
      await this.jobs.apply(user.id, jobId);
      await this.sendButtons(to, '✅ आपका आवेदन (Application) भेज दिया गया है! नियोक्ता द्वारा स्वीकार करते ही आपको सूचना मिलेगी।', [
        { id: 'work:mine', title: 'मेरा काम' },
        { id: 'jobs:search', title: 'और काम देखें' },
      ]);
      return;
    }

    if (actionId === 'work:mine') {
      const assigned: any[] = await this.jobs.myWork(user.id);
      if (!assigned.length) {
        await this.sendButtons(to, 'अभी आपके पास कोई असाइन किया हुआ काम नहीं है।', [
          { id: 'jobs:search', title: 'काम खोजें' },
          { id: 'avail:on', title: 'Available ON' },
        ]);
        return;
      }
      const active = assigned[0];
      const text =
        `📌 *${active.required_skill}* (${active.location})\n` +
        `💰 ₹${active.offered_wage || 0}/दिन · ${active.duration_days || 1} दिन\n` +
        `📊 स्थिति: *${active.status}*`;
      if (active.status === 'assigned') {
        await this.sendButtons(to, text, [
          { id: `job:start:${active.id}`, title: 'काम शुरू करें' },
          { id: 'khata:view', title: 'Digital Khata' },
        ]);
      } else if (active.status === 'in_progress') {
        await this.sendButtons(to, text, [
          { id: `job:complete:${active.id}`, title: 'काम पूरा हुआ' },
          { id: 'khata:view', title: 'Digital Khata' },
        ]);
      } else {
        await this.sendText(to, text);
      }
      return;
    }

    if (actionId.startsWith('job:start:')) {
      const jobId = actionId.slice('job:start:'.length);
      await this.jobs.start(user.id, jobId);
      await this.sendButtons(to, '🚀 काम शुरू (In Progress) मार्क कर दिया गया है! पूरा होने पर नीचे दबाएं।', [
        { id: `job:complete:${jobId}`, title: 'काम पूरा हुआ' },
      ]);
      return;
    }

    if (actionId.startsWith('job:complete:')) {
      const jobId = actionId.slice('job:complete:'.length);
      await this.jobs.complete(user.id, jobId);
      await this.sendButtons(to, '🎉 शाबाश! आपका काम पूरा (Completed) मार्क हो गया है। Digital Khata में देखें।', [
        { id: 'khata:view', title: 'Digital Khata' },
        { id: 'jobs:search', title: 'नया काम खोजें' },
      ]);
      return;
    }

    if (actionId === 'emp:jobs') {
      const myJobs: any[] = await this.jobs.mine(user.id);
      if (!myJobs.length) {
        await this.sendText(
          to,
          'आपने अभी कोई काम पोस्ट नहीं किया है। सीधे लिखें या बोलें: "कल मानसरोवर में 1 प्लंबर चाहिए 700 रुपये"',
        );
        return;
      }
      const lines = myJobs
        .slice(0, 6)
        .map((j) => `• *${j.required_skill}* (${j.location}) — ₹${j.offered_wage || 0} [${j.status}]`)
        .join('\n');
      await this.sendText(to, `📋 *आपकी पोस्ट की गई जॉब्स:*\n${lines}`);
      return;
    }

    if (actionId === 'khata:view') {
      const [payRows, ratingSummary] = await Promise.all([
        this.payments.listForUser(user.id).catch(() => []),
        this.trust.summary(user.id).catch(() => ({ rating_count: 0, average_rating: 0 })),
      ]);
      const paidTotal = payRows
        .filter((p: any) => ['paid', 'confirmed'].includes(String(p.status).toLowerCase()))
        .reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);
      const pendingCount = payRows.filter((p: any) => String(p.status).toLowerCase() === 'pending').length;
      const ratingText =
        ratingSummary.rating_count > 0
          ? `${Number(ratingSummary.average_rating).toFixed(1)}/5 (${ratingSummary.rating_count})`
          : 'अभी कोई रेटिंग नहीं';
      await this.sendText(
        to,
        `📒 *E-Chowk Digital Khata*\n` +
          `💰 कुल भुगतान (Paid): ₹${paidTotal}\n` +
          `⏳ लंबित (Pending): ${pendingCount}\n` +
          `⭐ रेटिंग: ${ratingText}\n\n` +
          `पूरा विवरण देखने के लिए ऐप/वेब खोलें: https://echowk.15-207-205-202.sslip.io/history`,
      );
      return;
    }

    await this.sendMainMenu(to, user);
  }
}
