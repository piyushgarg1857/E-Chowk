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
    bridge_connected: null as boolean | null,
    bridge_last_seen_at: null as string | null,
    bridge_last_jid_type: null as string | null,
    bridge_last_send_ok_at: null as string | null,
    bridge_last_error: null as string | null,
    bridge_me_id: null as string | null,
  };

  recordBridgeStatus(input: {
    connected?: boolean;
    me_id?: string | null;
    last_jid_type?: string | null;
    send_ok?: boolean;
    error?: string | null;
  }) {
    this.stats.bridge_last_seen_at = new Date().toISOString();
    if (typeof input.connected === 'boolean') this.stats.bridge_connected = input.connected;
    if (input.me_id !== undefined) this.stats.bridge_me_id = input.me_id ? String(input.me_id).slice(-8) : null;
    if (input.last_jid_type) this.stats.bridge_last_jid_type = input.last_jid_type;
    if (input.send_ok === true) {
      this.stats.sent_count += 1;
      this.stats.last_sent_at = new Date().toISOString();
      this.stats.bridge_last_send_ok_at = this.stats.last_sent_at;
      this.stats.bridge_last_error = null;
    } else if (input.send_ok === false || input.error) {
      this.stats.bridge_last_error = String(input.error || 'Send failed').slice(0, 260);
    }
    return { ok: true };
  }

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

  get bridgeSecret() {
    return process.env.WHATSAPP_BRIDGE_SECRET?.trim() || '';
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

  private async transcribeAudioBuffer(buffer: Buffer, mimeType = 'audio/ogg'): Promise<string> {
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey || !buffer.length) return '';
    try {
      const mime = String(mimeType || 'audio/ogg').split(';')[0];
      const ext = mime.includes('mp4') ? 'm4a' : mime.includes('mpeg') ? 'mp3' : 'ogg';
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(buffer)], { type: mime }), `voice.${ext}`);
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
      this.logger.warn(`Audio buffer STT failed: ${err?.message || err}`);
      return '';
    }
  }

  private extractIndianPhoneFromText(text: string): string {
    if (!text) return '';
    const match = text.match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/);
    return match ? `91${match[1]}` : '';
  }

  async handleBridgeMessage(input: {
    from?: string;
    wa_lid?: string;
    push_name?: string;
    text?: string;
    audio_base64?: string;
    mime_type?: string;
  }): Promise<{ reply: string; transcript?: string }> {
    let text = String(input.text || '').trim();
    let transcript: string | undefined;

    if (!text && input.audio_base64) {
      const buf = Buffer.from(input.audio_base64, 'base64');
      transcript = await this.transcribeAudioBuffer(buf, input.mime_type || 'audio/ogg');
      if (!transcript) {
        return {
          reply: 'माफ़ कीजिए, आपकी आवाज़ साफ़ समझ नहीं आई। कृपया दोबारा बोलकर या लिखकर भेजें।',
        };
      }
      text = transcript;
    }

    const normalizedFrom = input.from ? this.users.normalizePhone(input.from) : '';
    const fromDigits = String(input.from || '').replace(/\D/g, '');
    // Backward-compatible: if an older bridge client sends a 14-15 digit @lid in `from` without `wa_lid`,
    // treat it as `wa_lid` instead of rejecting with "Valid phone number required."
    const rawLid =
      String(input.wa_lid || '').replace(/@lid$/i, '').replace(/\D/g, '') ||
      (!normalizedFrom && fromDigits.length >= 14 ? fromDigits : '');

    let user: any = null;
    if (normalizedFrom) {
      user = await this.users.findOrCreateByPhone(normalizedFrom, 'whatsapp');
      if (rawLid && user.wa_lid !== rawLid) {
        await this.users.linkWaLid(user.id, rawLid);
        user.wa_lid = rawLid;
      }
    } else if (rawLid) {
      user = await this.users.findByWaLid(rawLid);
      if (!user) {
        const extracted = this.extractIndianPhoneFromText(text);
        if (extracted) {
          user = await this.users.findOrCreateByPhone(extracted, 'whatsapp');
          await this.users.linkWaLid(user.id, rawLid);
          user.wa_lid = rawLid;
          if (!user.full_name && input.push_name?.trim()) {
            try {
              user = await this.users.update(user.id, { full_name: input.push_name.trim() });
            } catch {
              // Keep existing user record even if name update fails
            }
          }
          return {
            reply:
              `✅ *आपका मोबाइल नंबर (${user.phone_number}) सफलतापूर्वक जुड़ गया!*\n\n` +
              this.formatBridgeMenu(user),
            transcript,
          };
        }
        return {
          reply:
            '🙏 *नमस्ते! E-Chowk में आपका स्वागत है।*\n\n' +
            'WhatsApp प्राइवेसी के कारण आपका असली मोबाइल नंबर हमें दिख नहीं रहा है।\n' +
            'अपना अकाउंट और पुराना डेटा जोड़ने के लिए कृपया सिर्फ़ अपना *10-अंकों का मोबाइल नंबर* लिखकर भेजें (जैसे: `9876543210`)।',
          transcript,
        };
      }
    } else {
      return { reply: 'Valid phone number required.' };
    }

    if (!user.full_name && input.push_name?.trim()) {
      try {
        user = await this.users.update(user.id, { full_name: input.push_name.trim() });
      } catch {
        // Non-fatal
      }
    }

    if (!text) {
      return { reply: this.formatBridgeMenu(user) };
    }

    this.stats.received_count += 1;
    this.stats.last_received_at = new Date().toISOString();
    this.stats.last_from = (user.phone_number || rawLid).slice(-4);
    this.stats.last_type = transcript ? 'bridge_voice' : 'bridge_text';

    // Friendly menu on greeting
    if (/^(hi|hello|hey|namaste|menu|start|help|0|नमस्ते|मेनू|शुरू)$/i.test(text)) {
      return { reply: this.formatBridgeMenu(user), transcript };
    }

    // Quick numbered shortcuts for ultra-fast WhatsApp usability
    if (/^(1|jobs|kaam khoje|काम खोजें)$/i.test(text)) {
      const openJobs: any[] = await this.jobs.search({ limit: 5 });
      if (!openJobs.length) {
        return { reply: 'अभी कोई खुला काम उपलब्ध नहीं है। थोड़ी देर बाद "1" लिखकर जांचें।', transcript };
      }
      const lines = openJobs.map(
        (j, idx) =>
          `${idx + 1}. *${j.required_skill}* — ${j.location} (₹${j.offered_wage || 0}/दिन, ${j.duration_days || 1} दिन)`,
      );
      return {
        reply:
          `📋 *खुले काम (E-Chowk):*\n${lines.join('\n')}\n\n` +
          `Apply करने के लिए लिखें: *apply 1* (या 2, 3...)`,
        transcript,
      };
    }

    const applyMatch = text.match(/^apply\s+(\d+)$/i);
    if (applyMatch) {
      const idx = Number(applyMatch[1]) - 1;
      const openJobs: any[] = await this.jobs.search({ limit: 5 });
      const target = openJobs[idx];
      if (!target) {
        return { reply: 'यह जॉब नंबर सही नहीं है। कृपया पहले *1* लिखकर लिस्ट देखें।', transcript };
      }
      if (user.role !== 'worker') {
        return { reply: 'सिर्फ़ कारीगर (Worker) अकाउंट से ही Apply किया जा सकता है। रोल बदलने के लिए *switch* लिखें।', transcript };
      }
      await this.jobs.apply(user.id, target.id);
      return {
        reply: `✅ *आवेदन भेज दिया गया!*\nकाम: *${target.required_skill}* (${target.location}) — ₹${target.offered_wage || 0}/दिन`,
        transcript,
      };
    }

    if (/^(2|my work|mera kaam|मेरा काम)$/i.test(text)) {
      if (user.role === 'employer') {
        const myJobs: any[] = await this.jobs.mine(user.id);
        if (!myJobs.length) {
          return {
            reply: 'आपने अभी कोई काम पोस्ट नहीं किया है। सीधे लिखें: *"कल जयपुर में 1 इलेक्ट्रीशियन चाहिए 800 रुपये"*',
            transcript,
          };
        }
        const lines = myJobs
          .slice(0, 5)
          .map((j, i) => `${i + 1}. *${j.required_skill}* (${j.location}) — ₹${j.offered_wage || 0} [${j.status}]`);
        return { reply: `📋 *आपकी पोस्ट की गई जॉब्स:*\n${lines.join('\n')}`, transcript };
      }
      const assigned: any[] = await this.jobs.myWork(user.id);
      if (!assigned.length) {
        return { reply: 'अभी आपके पास कोई असाइन किया हुआ काम नहीं है। नया काम देखने के लिए *1* लिखें।', transcript };
      }
      const active = assigned[0];
      const actionHint =
        active.status === 'assigned'
          ? '\n\nकाम शुरू करने के लिए लिखें: *start*'
          : active.status === 'in_progress'
            ? '\n\nकाम पूरा होने पर लिखें: *complete*'
            : '';
      return {
        reply:
          `📌 *${active.required_skill}* (${active.location})\n` +
          `💰 ₹${active.offered_wage || 0}/दिन · स्थिति: *${active.status}*${actionHint}`,
        transcript,
      };
    }

    if (/^(start|शुरू)$/i.test(text)) {
      const assigned: any[] = await this.jobs.myWork(user.id);
      const target = assigned.find((j) => j.status === 'assigned');
      if (!target) return { reply: 'कोई assigned काम नहीं मिला जिसे शुरू किया जा सके।', transcript };
      await this.jobs.start(user.id, target.id);
      return { reply: `🚀 *${target.required_skill}* का काम शुरू हो गया! पूरा होने पर *complete* लिखें।`, transcript };
    }

    if (/^(complete|done|पूरा)$/i.test(text)) {
      const assigned: any[] = await this.jobs.myWork(user.id);
      const target = assigned.find((j) => j.status === 'in_progress');
      if (!target) return { reply: 'कोई in-progress काम नहीं मिला जिसे पूरा मार्क किया जा सके।', transcript };
      await this.jobs.complete(user.id, target.id);
      return { reply: `🎉 शाबाश! *${target.required_skill}* का काम पूरा (Completed) मार्क हो गया।`, transcript };
    }

    if (/^(3|khata|digital khata|खाता)$/i.test(text)) {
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
      return {
        reply:
          `📒 *E-Chowk Digital Khata*\n` +
          `💰 कुल भुगतान (Paid): ₹${paidTotal}\n` +
          `⏳ लंबित (Pending): ${pendingCount}\n` +
          `⭐ रेटिंग: ${ratingText}\n\n` +
          `https://echowk.15-207-205-202.sslip.io/history`,
        transcript,
      };
    }

    if (/^(4|switch|role)$/i.test(text)) {
      if (user.role === 'admin') {
        return { reply: 'Admin रोल WhatsApp से नहीं बदला जा सकता।', transcript };
      }
      const nextRole = user.role === 'employer' ? 'worker' : 'employer';
      const updated = await this.users.setRole(user.id, nextRole);
      return { reply: this.formatBridgeMenu(updated), transcript };
    }

    // Natural Hindi/Hinglish AI conversation using the exact DB user.id (continuous memory)
    const aiRes = await this.agent.chat(user.id, text, 'whatsapp');
    const prefix = transcript ? `🎙️ _"${transcript}"_\n\n` : '';
    return { reply: `${prefix}${aiRes.reply || 'जी, बताइए कैसे मदद करूँ?'}`, transcript };
  }

  private formatBridgeMenu(user: any): string {
    const name = user?.full_name ? ` ${user.full_name.split(' ')[0]}` : '';
    const isEmployer = user?.role === 'employer';
    const profileParts: string[] = [];
    if (user?.phone_number) profileParts.push(`📱 ${user.phone_number}`);
    if (user?.skill_category) profileParts.push(`🛠️ ${user.skill_category}`);
    if (user?.current_location) profileParts.push(`📍 ${user.current_location}`);
    if (user?.daily_wage) profileParts.push(`💰 ₹${user.daily_wage}/दिन`);
    const profileLine = profileParts.length
      ? `\n_प्रोफ़ाइल: ${profileParts.join(' · ')}_\n`
      : '';

    if (isEmployer) {
      return (
        `🙏 *नमस्ते${name}! E-Chowk (नियोक्ता)* में आपका स्वागत है।${profileLine}\n` +
        `*1* — खुले काम देखें\n` +
        `*2* — मेरी पोस्ट की गई जॉब्स\n` +
        `*3* — Digital Khata\n` +
        `*4* — Worker मोड में बदलें\n\n` +
        `या सीधे बोलकर/लिखकर कहें: _"कल जयपुर में 1 इलेक्ट्रीशियन चाहिए 800 रुपये"_`
      );
    }
    return (
      `🙏 *नमस्ते${name}! E-Chowk (कारीगर)* में आपका स्वागत है।${profileLine}\n` +
      `*1* — काम खोजें (Open Jobs)\n` +
      `*2* — मेरा काम (Assigned / Active)\n` +
      `*3* — Digital Khata & Rating\n` +
      `*4* — Employer मोड में बदलें\n\n` +
      `या सीधे बोलकर/लिखकर अपनी प्रोफाइल अपडेट करें या काम खोजें!`
    );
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
