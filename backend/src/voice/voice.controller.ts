import { Controller, Post, Get, All, Body, Req, Res, HttpCode, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../auth/user.entity';
import * as TwilioSDK from 'twilio';
const twilio = (TwilioSDK as any).default || TwilioSDK;
import { AgentService } from '../agent/agent.service';
import { VoiceSession } from './voice-session.entity';
import { AuthGuard } from '../auth/auth.guard';
import { Roles, CurrentUser } from '../auth/auth.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TwilioSignatureGuard } from './twilio-signature.guard';
require('dotenv').config();

const SYSTEM_PROMPT = `You are the AI voice assistant for "E-Chowk", a platform connecting Indian daily wage laborers with employers.

RULES:
- Always respond in HINDI (simple, conversational Hindi).
- Keep responses very SHORT (1-2 sentences max). This is a phone call.
- Be warm and patient. Many workers are not educated.
- Your goal: collect the worker's name, main skill (carpenter, plumber, electrician, painter, driver, mason, etc.), and their city.
- Once you have all 3 pieces of information, you MUST prefix your final closing response with a JSON block. Format it EXACTLY like this:
[JSON_DATA: {"name": "extracted name", "skill": "extracted skill", "city": "extracted city"}] Bahut achha! Aapka naam... Aapki jaankari E-Chowk par save ho gayi hai. Dhanyavaad!
- Start by asking: "Namaste! Aapka naam kya hai?"`;

@Controller('voice')
export class VoiceController {
  
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(VoiceSession)
    private readonly voiceSessions: Repository<VoiceSession>,
    private readonly agent: AgentService,
  ) {}

  @Post('transcribe')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  async transcribeAudio(
    @Body() body: { audio_base64?: string; mime_type?: string },
    @Res() res: any,
  ) {
    const raw = String(body?.audio_base64 || '').trim();
    if (!raw) {
      return res.status(400).json({ success: false, message: 'Audio data is required' });
    }
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey) {
      return res.status(503).json({ success: false, message: 'Speech transcription service not configured' });
    }
    try {
      const cleanB64 = raw.includes(',') ? raw.split(',')[1] : raw;
      const buffer = Buffer.from(cleanB64, 'base64');
      if (!buffer.length) {
        return res.status(400).json({ success: false, message: 'Empty audio recording' });
      }
      const mime = String(body?.mime_type || 'audio/webm').split(';')[0];
      const ext = mime.includes('mp4') || mime.includes('m4a')
        ? 'm4a'
        : mime.includes('ogg')
          ? 'ogg'
          : mime.includes('wav')
            ? 'wav'
            : 'webm';
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(buffer)], { type: mime }), `voice.${ext}`);
      form.append('model', 'whisper-large-v3-turbo');
      form.append('language', 'hi');

      const sttRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: form,
      });
      if (!sttRes.ok) {
        const errText = await sttRes.text().catch(() => '');
        return res.status(502).json({ success: false, message: `STT failed (${sttRes.status}): ${errText.slice(0, 140)}` });
      }
      const stt: any = await sttRes.json();
      return res.json({ success: true, text: String(stt?.text || '').trim() });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Transcription failed' });
    }
  }

  // ─── GET: Fetch all registered workers (for Employer Screen) ──────────
  @Get('workers')
  @UseGuards(AuthGuard)
  async getWorkers(@Res() res: any) {
    try {
      const workers = await this.userRepository.find({
        where: { role: 'worker' },
        select: ['id', 'full_name', 'skill_category', 'current_location', 'phone_number', 'is_available', 'rating', 'registration_source'],
        order: { created_at: 'DESC' },
      });
      return res.json({ success: true, workers });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  @Post('register-call')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('worker')
  async registerCall(@CurrentUser() user: { sub: string }, @Res() res: any) {
    const worker = await this.userRepository.findOne({ where: { id: user.sub } });
    if (!worker) return res.status(404).json({ success: false, message: 'Worker not found' });
    try {
      const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      let fromNumber = process.env.TWILIO_PHONE_NUMBER;
      if (!fromNumber) {
        const numbers = await twilioClient.incomingPhoneNumbers.list({ limit: 1 });
        fromNumber = numbers[0]?.phoneNumber;
      }
      const webhookUrl = process.env.PUBLIC_BASE_URL?.replace(/\/$/, '');
      if (!fromNumber || !webhookUrl) throw new Error(`Voice service configured improperly (From: ${fromNumber || 'missing'}, Webhook: ${webhookUrl || 'missing'})`);
      const call = await twilioClient.calls.create({
        to: worker.phone_number,
        from: fromNumber,
        url: `${webhookUrl}/voice/agent-incoming`,
      });
      return res.json({ success: true, callSid: call.sid, message: 'AI registration call started' });
    } catch (error: any) {
      console.error('[Register Call Error]', error);
      return res.status(500).json({ success: false, message: error.message || 'Unable to start AI registration call' });
    }
  }

  // ─── NEW: Flutter App triggers this to call a worker ──────────────────
  @Post('call-worker')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('employer', 'admin')
  @HttpCode(200)
  async callWorker(@Body() body: { phone: string }, @Res() res: any) {
    const targetPhone = body.phone;
    if (!targetPhone) {
      return res.status(400).json({ success: false, message: 'Phone number is required' });
    }

    try {
      const twilioClient = twilio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN,
      );

      let fromNumber = process.env.TWILIO_PHONE_NUMBER;
      if (!fromNumber) {
        const numbers = await twilioClient.incomingPhoneNumbers.list({ limit: 1 });
        fromNumber = numbers[0]?.phoneNumber;
      }
      if (!fromNumber) throw new Error('No Twilio number available');

      const webhookUrl = process.env.PUBLIC_BASE_URL?.replace(/\/$/, '');
      if (!webhookUrl) {
        throw new Error('PUBLIC_BASE_URL is not configured for Twilio webhooks');
      }

      const call = await twilioClient.calls.create({
        to: targetPhone,
        from: fromNumber,
        url: `${webhookUrl}/voice/incoming`,
      });

      console.log(`\n📞 [OUTBOUND CALL] Calling ${targetPhone}... SID: ${call.sid}`);
      return res.json({ success: true, callSid: call.sid, message: `Calling ${targetPhone}` });
    } catch (err: any) {
      console.error('[Call Error]', err.message);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  // Webhook endpoint (supports both GET for testing and POST for Twilio webhooks)
  @All('webhook')
  handleWebhook(@Req() req: any, @Res() res: any) {
    const callSid = req.body?.CallSid || req.query?.CallSid || '';
    const baseUrl = (process.env.PUBLIC_BASE_URL || 'https://api.15-207-205-202.sslip.io').replace(/\/$/, '');
    const VoiceResponse = twilio.twiml.VoiceResponse;
    const response = new VoiceResponse();
    response.say({ voice: 'Polly.Aditi', language: 'hi-IN' }, 'Namaste! E-Chowk mein aapka swagat hai. Main aapki madad karunga.');
    response.gather({ input: ['speech'], action: `${baseUrl}/voice/agent-respond?callSid=${encodeURIComponent(callSid)}`, method: 'POST', language: 'hi-IN', speechTimeout: 'auto', timeout: 10 });
    return res.type('text/xml').send(response.toString());
  }

  private normalizePhone(phone: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10) return '+91' + digits;
    if (digits.startsWith('91') && digits.length >= 12) {
      return '+91' + digits.slice(-10);
    }
    if (digits.length === 11 && digits.startsWith('1')) {
      return '+' + digits;
    }
    if (digits.length >= 10) {
      return '+91' + digits.slice(-10);
    }
    return '+' + digits;
  }

  // Unified handler for incoming voice calls
  private async handleVoiceIncoming(req: any, res: any) {
    const callSid = req.body?.CallSid || req.query?.CallSid || '';
    const isOutbound = req.body?.Direction === 'outbound-api';
    const rawCaller = isOutbound
      ? (req.body?.To || req.query?.To || req.body?.From)
      : (req.body?.From || req.query?.From || req.body?.To);
    const baseUrl = (process.env.PUBLIC_BASE_URL || 'https://api.15-207-205-202.sslip.io').replace(/\/$/, '');
    
    let normalizedPhone = '';
    if (rawCaller) {
      normalizedPhone = this.normalizePhone(String(rawCaller));
      const user = await this.userRepository.findOne({ where: { phone_number: normalizedPhone } });
      try {
        await this.voiceSessions.save(this.voiceSessions.create({
          user_id: user?.id ?? null,
          provider: 'twilio',
          provider_call_id: callSid || null,
          direction: req.body?.Direction || 'inbound',
          status: 'active',
          language: 'hi-IN',
          started_at: new Date(),
        }));
      } catch (e: any) {
        console.error('[VoiceSession Create Error]', e.message);
      }
    }

    const VoiceResponse = twilio.twiml.VoiceResponse;
    const response = new VoiceResponse();
    response.say({ voice: 'Polly.Aditi', language: 'hi-IN' }, 'Namaste! E-Chowk mein aapka swagat hai. Main aapki madad karunga. Aap apna naam, kaam aur shahar batayein.');
    response.gather({
      input: ['speech'],
      action: `${baseUrl}/voice/agent-respond?callSid=${encodeURIComponent(callSid)}&phone=${encodeURIComponent(normalizedPhone)}`,
      method: 'POST',
      language: 'hi-IN',
      speechTimeout: 'auto',
      timeout: 10
    });
    response.say({ voice: 'Polly.Aditi', language: 'hi-IN' }, 'Kripya apna jawaab batayein.');
    return res.type('text/xml').send(response.toString());
  }

  // Unified handler for voice responses
  private async handleVoiceRespond(req: any, res: any) {
    const callSid = req.query?.callSid || req.body?.CallSid || '';
    const queryPhone = req.query?.phone;
    const isOutbound = req.body?.Direction === 'outbound-api';
    const rawPhone = queryPhone || (isOutbound 
      ? (req.body?.To || req.body?.From) 
      : (req.body?.From || req.body?.To || req.query?.From || req.query?.To));
    const speech = (req.body?.SpeechResult || req.query?.SpeechResult || '').trim();
    const baseUrl = (process.env.PUBLIC_BASE_URL || 'https://api.15-207-205-202.sslip.io').replace(/\/$/, '');
    const VoiceResponse = twilio.twiml.VoiceResponse;
    const response = new VoiceResponse();

    const phone = this.normalizePhone(String(rawPhone || ''));

    if (!phone || !speech) {
      response.say({ voice: 'Polly.Aditi', language: 'hi-IN' }, 'Maaf kijiye, mujhe sunai nahi diya. Kripya dobara batayein.');
      response.gather({
        input: ['speech'],
        action: `${baseUrl}/voice/agent-respond?callSid=${encodeURIComponent(callSid)}&phone=${encodeURIComponent(phone)}`,
        method: 'POST',
        language: 'hi-IN',
        speechTimeout: 'auto',
        timeout: 10
      });
      return res.type('text/xml').send(response.toString());
    }
    try {
      const result = await this.agent.chatForPhone(phone, speech);
      try {
        const session = await this.voiceSessions.findOne({ where: { provider: 'twilio', provider_call_id: callSid } });
        if (session) {
          const transcript = Array.isArray(session.transcript) ? session.transcript : [];
          transcript.push({ role: 'user', content: speech, at: new Date().toISOString() });
          transcript.push({ role: 'assistant', content: result.reply || '', at: new Date().toISOString() });
          session.transcript = transcript.slice(-40);
          await this.voiceSessions.save(session);
        }
      } catch (e: any) {
        console.error('[VoiceSession Transcript Error]', e.message);
      }
      response.say({ voice: 'Polly.Aditi', language: 'hi-IN' }, result.reply || 'Ji, batayein.');
      response.gather({
        input: ['speech'],
        action: `${baseUrl}/voice/agent-respond?callSid=${encodeURIComponent(callSid)}&phone=${encodeURIComponent(phone)}`,
        method: 'POST',
        language: 'hi-IN',
        speechTimeout: 'auto',
        timeout: 10
      });
    } catch (error: any) {
      console.error('[Agent Voice Error]', error);
      response.say({ voice: 'Polly.Aditi', language: 'hi-IN' }, 'Maaf kijiye, technical dikkat aa gayi hai. Kripya thodi der baad dobara call karein.');
    }
    return res.type('text/xml').send(response.toString());
  }

  // Endpoints
  @All('agent-incoming')
  @UseGuards(TwilioSignatureGuard)
  agentIncoming(@Req() req: any, @Res() res: any) {
    return this.handleVoiceIncoming(req, res);
  }

  @All('incoming')
  @UseGuards(TwilioSignatureGuard)
  agentAliasIncoming(@Req() req: any, @Res() res: any) {
    return this.handleVoiceIncoming(req, res);
  }

  @All('agent-respond')
  @UseGuards(TwilioSignatureGuard)
  agentRespond(@Req() req: any, @Res() res: any) {
    return this.handleVoiceRespond(req, res);
  }

  @All('respond')
  @UseGuards(TwilioSignatureGuard)
  agentAliasRespond(@Req() req: any, @Res() res: any) {
    return this.handleVoiceRespond(req, res);
  }

  // ─── EXOTEL INDIAN VIRTUAL NUMBER WEBHOOKS (Ready for Udyam + KYC) ───
  @Get('exotel/status')
  exotelStatus() {
    const baseUrl = (process.env.PUBLIC_BASE_URL || 'https://api.15-207-205-202.sslip.io').replace(/\/$/, '');
    const configured = Boolean(process.env.EXOTEL_SID && process.env.EXOTEL_API_KEY);
    return {
      success: true,
      provider: 'exotel',
      configured,
      webhooks: {
        incoming: `${baseUrl}/voice/exotel/incoming`,
        respond: `${baseUrl}/voice/exotel/respond`,
      },
      forwarding: {
        enable: '*21*<exotel-number>#',
        disable: '#21#',
      },
    };
  }

  @All('exotel/incoming')
  async exotelIncoming(@Req() req: any, @Res() res: any) {
    const callSid = String(req.body?.CallSid || req.query?.CallSid || '');
    const rawFrom = String(req.body?.CallFrom || req.body?.From || req.query?.CallFrom || req.query?.From || '');
    const rawDigits = String(req.body?.digits || req.query?.digits || '').replace(/"/g, '').trim();
    const phone = this.normalizePhone(rawFrom);

    if (phone) {
      let user = await this.userRepository.findOne({ where: { phone_number: phone } });
      if (!user) {
        const initialRole = rawDigits === '2' ? 'employer' : 'worker';
        user = await this.userRepository.save(
          this.userRepository.create({
            phone_number: phone,
            role: initialRole,
            registration_source: 'voice',
            is_available: true,
          }),
        );
      } else if (rawDigits === '1' || rawDigits === '2') {
        if (user.role !== 'admin') {
          user.role = rawDigits === '2' ? 'employer' : 'worker';
          await this.userRepository.save(user);
        }
      }

      try {
        await this.voiceSessions.save(
          this.voiceSessions.create({
            user_id: user.id,
            provider: 'exotel',
            provider_call_id: callSid || null,
            direction: String(req.body?.Direction || req.query?.Direction || 'inbound'),
            status: 'active',
            language: 'hi-IN',
            started_at: new Date(),
          }),
        );
      } catch (e: any) {
        console.error('[Exotel VoiceSession Create Error]', e?.message || e);
      }
    }

    const greeting =
      rawDigits === '2'
        ? 'Namaste! E-Chowk Employer helpline mein aapka swagat hai. Aapko kaunsa kaamgar aur kis shahar mein chahiye?'
        : rawDigits === '1'
          ? 'Namaste! E-Chowk Worker helpline mein aapka swagat hai. Kripya apna naam, kaam aur shahar batayein.'
          : 'Namaste! E-Chowk mein aapka swagat hai. Kaam dhoondhne ke liye 1 dabayein, kaamgar rakhne ke liye 2 dabayein.';

    return res.status(200).json({
      success: true,
      provider: 'exotel',
      callSid,
      phone,
      reply: greeting,
    });
  }

  @All('exotel/respond')
  async exotelRespond(@Req() req: any, @Res() res: any) {
    const callSid = String(req.body?.CallSid || req.query?.CallSid || '');
    const rawFrom = String(req.body?.CallFrom || req.body?.From || req.query?.CallFrom || req.query?.From || '');
    const digits = String(req.body?.digits || req.query?.digits || '').replace(/"/g, '').trim();
    const speech = String(
      req.body?.SpeechResult ||
        req.query?.SpeechResult ||
        req.body?.RecordingText ||
        req.query?.RecordingText ||
        '',
    ).trim();
    const phone = this.normalizePhone(rawFrom);

    if (!phone) {
      return res.status(400).json({ success: false, reply: 'Caller number missing.' });
    }

    const inputText =
      speech ||
      (digits === '1'
        ? 'Mujhe kaam chahiye, main worker hoon.'
        : digits === '2'
          ? 'Mujhe kaamgar chahiye, main employer hoon.'
          : '');

    if (!inputText) {
      return res.status(200).json({
        success: true,
        provider: 'exotel',
        callSid,
        phone,
        reply: 'Maaf kijiye, mujhe sunai nahi diya. Kripya dobara batayein.',
      });
    }

    try {
      const result = await this.agent.chatForPhone(phone, inputText);
      if (callSid) {
        try {
          const session = await this.voiceSessions.findOne({
            where: { provider: 'exotel', provider_call_id: callSid },
          });
          if (session) {
            const transcript = Array.isArray(session.transcript) ? session.transcript : [];
            transcript.push({ role: 'user', content: inputText, at: new Date().toISOString() });
            transcript.push({ role: 'assistant', content: result.reply || '', at: new Date().toISOString() });
            session.transcript = transcript.slice(-40);
            await this.voiceSessions.save(session);
          }
        } catch (e: any) {
          console.error('[Exotel Transcript Error]', e?.message || e);
        }
      }
      return res.status(200).json({
        success: true,
        provider: 'exotel',
        callSid,
        phone,
        reply: result.reply || 'Ji, batayein.',
      });
    } catch (error: any) {
      console.error('[Exotel Agent Error]', error?.message || error);
      return res.status(200).json({
        success: false,
        provider: 'exotel',
        reply: 'Maaf kijiye, technical dikkat aa gayi hai. Kripya thodi der baad dobara call karein.',
      });
    }
  }

  // Database Save Logic
  async saveWorkerToDatabase(phone: string, data: { name: string, skill: string, city: string }) {
    try {
      // Find if user already exists
      let user = await this.userRepository.findOne({ where: { phone_number: phone } });
      
      if (!user) {
        user = this.userRepository.create({
          phone_number: phone,
          role: 'worker',
          registration_source: 'voice'
        });
      }

      user.full_name = data.name;
      user.skill_category = data.skill;
      user.current_location = data.city;
      
      await this.userRepository.save(user);
      console.log(`\n💾 [DATABASE SUCCESS] Worker ${data.name} saved to AWS RDS PostgreSQL successfully! ✅\n`);
    } catch (error: any) {
      console.error(`\n❌ [DATABASE ERROR] Could not save to AWS RDS PostgreSQL.`, error.message);
    }
  }
}
