import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import Groq from 'groq-sdk';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobsService } from '../jobs/jobs.service';
import { UsersService } from '../users/users.service';
import { ConversationSession } from './conversation-session.entity';

type ChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
  tool_calls?: any[];
};

@Injectable()
export class AgentService {
  private readonly groq = new Groq({ apiKey: process.env.GROQ_API_KEY || '' });
  constructor(
    private readonly jobs: JobsService,
    private readonly users: UsersService,
    @InjectRepository(ConversationSession)
    private readonly sessions: Repository<ConversationSession>,
  ) {}

  async chatForPhone(phone: string, message: string, channel = 'voice') {
    const user = await this.users.findOrCreateByPhone(phone);

    // Fast entity extraction safety net
    const updatePayload: any = {};
    const nameMatch = message.match(/(?:mera naam|naam|main)\s+([A-Za-z\u0900-\u097F]+)(?:\s+hoon|\s+hai|\s+bol|$)/i);
    if (nameMatch && nameMatch[1] && !['ek', 'karigar', 'thekedar', 'worker', 'employer', 'jaipur', 'delhi', 'kaam'].includes(nameMatch[1].toLowerCase())) {
      updatePayload.full_name = nameMatch[1].trim();
    }

    const detectedSkill = this.normalizeSkill(message);
    if (detectedSkill && detectedSkill.toLowerCase() !== message.toLowerCase().trim()) {
      updatePayload.skill_category = detectedSkill;
    }

    const cityMatch = message.match(/(jaipur|delhi|mumbai|ahmedabad|kota|jodhpur|udaipur|ajmer|bikaner|alwar|sikar|noida|gurugram|ghaziabad|faridabad|lucknow|kanpur|patna|bhopal|indore|जयपुर|दिल्ली|मुंबई|कोटा|जोधपुर|उदयपुर|अजमेर)/i);
    if (cityMatch && cityMatch[1]) {
      const cityMap: Record<string, string> = {
        'जयपुर': 'Jaipur', 'दिल्ली': 'Delhi', 'मुंबई': 'Mumbai', 'कोटा': 'Kota',
        'जोधपुर': 'Jodhpur', 'उदयपुर': 'Udaipur', 'अजमेर': 'Ajmer',
      };
      const rawCity = cityMatch[1];
      updatePayload.current_location = cityMap[rawCity] || (rawCity.charAt(0).toUpperCase() + rawCity.slice(1).toLowerCase());
    }

    if (/kaam chahiye|job chahiye|naukri chahiye|rojgar|karigar|majdoor|mistri/i.test(message)) {
      updatePayload.role = 'worker';
    } else if (/kaam karwana|worker chahiye|bande chahiye|thekedar|hire karna|mistri chahiye/i.test(message)) {
      updatePayload.role = 'employer';
    }

    if (Object.keys(updatePayload).length > 0) {
      try {
        await this.users.update(user.id, updatePayload);
      } catch (err: any) {
        console.error('[Fast Extraction Error]', err.message);
      }
    }

    return this.chat(user.id, message, channel);
  }

  async getSession(userId: string, sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId, user_id: userId } });
    if (!session) throw new NotFoundException('Conversation session not found');
    return session;
  }

  async chatInSession(userId: string, sessionId: string, message: string) {
    await this.getSession(userId, sessionId);
    return this.chat(userId, message, 'app', sessionId);
  }

  private sanitizeForGroq(history: ChatMessage[]): ChatMessage[] {
    return history.map((m) => {
      if (!m.tool_calls?.length) return { role: m.role, content: m.content ?? '', ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}), ...(m.name ? { name: m.name } : {}) };
      return {
        role: m.role,
        content: m.content ?? '',
        tool_calls: m.tool_calls.map((tc: any) => ({
          id: tc.id,
          type: tc.type || 'function',
          function: {
            name: tc.function?.name,
            arguments: tc.function?.arguments || '{}',
          },
        })),
      };
    });
  }

  private cleanTextHistory(raw: ChatMessage[]): ChatMessage[] {
    return raw
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0 && !m.tool_calls?.length)
      .map((m) => ({ role: m.role, content: m.content.trim() }))
      .slice(-8);
  }

  private async callLlm(history: ChatMessage[]) {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const groqKey = process.env.GROQ_API_KEY?.trim();

    // Primary: Google Gemini Flash / Lite (fast natural Hindi/Hinglish)
    if (geminiKey) {
      const configuredModel = process.env.GEMINI_MODEL?.trim();
      const candidates = [
        ...(configuredModel && configuredModel !== 'gemini-flash-latest' ? [configuredModel] : []),
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
      ];
      const uniqueModels = [...new Set(candidates)];

      for (const geminiModel of uniqueModels) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        try {
          const res = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${geminiKey}`,
              'Content-Type': 'application/json',
            },
            signal: controller.signal,
            body: JSON.stringify({
              model: geminiModel,
              messages: history,
              tools: this.tools(),
              tool_choice: 'auto',
              temperature: 0.25,
              max_tokens: 300,
            }),
          });
          clearTimeout(timer);
          if (res.ok) {
            const data: any = await res.json();
            const msg = data?.choices?.[0]?.message;
            if (msg && (msg.content || msg.tool_calls?.length)) return msg;
          } else {
            const errText = await res.text().catch(() => '');
            console.warn(`[AgentService] Gemini (${geminiModel}) HTTP ${res.status}:`, errText.slice(0, 180));
          }
        } catch (err: any) {
          clearTimeout(timer);
          console.warn(`[AgentService] Gemini (${geminiModel}) error:`, err?.name === 'AbortError' ? 'timeout (5.5s)' : (err?.message || err));
        }
      }
    }

    // Fallback: Groq (ultra-fast inference) with sanitized messages
    if (groqKey) {
      const groqCandidates = [
        process.env.GROQ_AGENT_MODEL?.trim(),
        'llama-3.3-70b-versatile',
        'openai/gpt-oss-20b',
      ].filter((m): m is string => Boolean(m));
      const sanitized = this.sanitizeForGroq(history);

      for (const groqModel of [...new Set(groqCandidates)]) {
        try {
          const completion: any = await this.groq.chat.completions.create({
            model: groqModel,
            messages: sanitized as any,
            tools: this.tools(),
            tool_choice: 'auto',
            temperature: 0.25,
            max_tokens: 300,
          });
          const msg = completion?.choices?.[0]?.message;
          if (msg && (msg.content || msg.tool_calls?.length)) return msg;
        } catch (err: any) {
          console.warn(`[AgentService] Groq (${groqModel}) error:`, err?.message || err);
        }
      }
    }

    return null;
  }

  private buildProfileFallbackReply(user: any): string {
    if (!user) {
      return 'माफ़ कीजिए, अभी AI सर्वर व्यस्त है। कृपया कुछ सेकंड बाद दोबारा कोशिश करें।';
    }
    const name = user.full_name || 'दोस्त';
    const roleLabel = user.role === 'employer' ? 'नियोक्ता (Employer)' : 'कारीगर (Worker)';
    const skill = user.skill_category && user.skill_category !== '—' ? user.skill_category : 'सेट नहीं है';
    const loc = user.current_location && user.current_location !== '—' ? user.current_location : 'सेट नहीं है';
    const wage = user.daily_wage ? `${user.daily_wage} रुपये प्रति दिन` : 'सेट नहीं है';
    if (user.role === 'employer') {
      return `${name} जी, आपकी प्रोफ़ाइल ${roleLabel} के रूप में सक्रिय है और शहर ${loc} है।`;
    }
    return `${name} जी, आपकी प्रोफ़ाइल: ${roleLabel}, काम: ${skill}, शहर: ${loc}, और दैनिक मजदूरी: ${wage}।`;
  }

  private buildJobsFallbackReply(openJobs: any[]): string {
    if (!openJobs.length) {
      return 'अभी डेटाबेस में कोई खुला काम उपलब्ध नहीं है। थोड़ी देर बाद दोबारा जांचें।';
    }
    const items = openJobs.slice(0, 4).map(
      (j, i) =>
        `${i + 1}. ${j.required_skill} का काम ${j.location} में, ${j.offered_wage || 0} रुपये प्रति दिन`,
    );
    return `अभी ई-चौक पर ${openJobs.length} खुले काम उपलब्ध हैं: ${items.join('; ')}। किस काम के लिए आवेदन करना है?`;
  }

  async chat(userId: string, message: string, channel = 'app', sessionId?: string) {
    if (!process.env.GEMINI_API_KEY?.trim() && !process.env.GROQ_API_KEY?.trim()) {
      throw new BadRequestException('AI service is not configured');
    }

    const cleaned = (message || '').trim();
    if (!cleaned || cleaned.length < 2) {
      return {
        reply: 'माफ़ कीजिए, मुझे साफ़ समझ नहीं आया। कृपया अपना काम, शहर या ज़रूरत के बारे में बताएं।',
        session_id: sessionId || '',
      };
    }

    let currentUserProfile: any = null;
    try {
      currentUserProfile = await this.users.getById(userId);
    } catch {
      currentUserProfile = null;
    }

    // Always inject REAL live open jobs & user's own work from PostgreSQL so AI never hallucinates "no jobs"
    let openJobs: any[] = [];
    let ownJobsSummary: any[] = [];
    try {
      openJobs = await this.jobs.search({ limit: 15 });
    } catch {
      openJobs = [];
    }
    try {
      if (currentUserProfile?.role === 'employer') {
        ownJobsSummary = await this.jobs.mine(userId);
      } else {
        ownJobsSummary = await this.jobs.myWork(userId);
      }
    } catch {
      ownJobsSummary = [];
    }

    let session = await this.sessions.findOne({
      where: sessionId ? { id: sessionId, user_id: userId } : { user_id: userId, channel },
      order: { updated_at: 'DESC' },
    });
    const rawHistory: ChatMessage[] = Array.isArray(session?.messages)
      ? (session!.messages as ChatMessage[])
      : [];
    // Only keep clean user/assistant text turns so broken tool chains never cause 400/500 errors
    const recentTurns = this.cleanTextHistory(rawHistory);
    const sysPrompt = this.systemPrompt(currentUserProfile, channel, openJobs, ownJobsSummary);
    const history: ChatMessage[] = [{ role: 'system', content: sysPrompt }, ...recentTurns];

    if (!session) {
      session = this.sessions.create({
        user_id: userId,
        channel,
        state: {},
        messages: [],
      });
    }
    history.push({ role: 'user', content: cleaned });

    for (let step = 0; step < 3; step++) {
      const assistant = await this.callLlm(history);
      if (!assistant) {
        const isJobQuery = /job|jobs|kaam|काम|नौकरी|vacancy|available|उपलब्ध|dhundo|खोज|दिखा|list/i.test(cleaned);
        const isProfileQuery = /profile|प्रोफाइल|प्रोफ़ाइल|wage|मजदूरी|दिहाड़ी|मेरी जानकारी|details/i.test(cleaned);
        const fallbackReply = isJobQuery
          ? this.buildJobsFallbackReply(openJobs)
          : isProfileQuery
            ? this.buildProfileFallbackReply(currentUserProfile)
            : 'माफ़ कीजिए, अभी AI सर्वर थोड़ा व्यस्त है। कृपया 5 सेकंड बाद दोबारा बोलें या लिखें।';
        const savedHistory = this.cleanTextHistory([...recentTurns, { role: 'user', content: cleaned }, { role: 'assistant', content: fallbackReply }]);
        session.messages = savedHistory;
        session.last_message_at = new Date();
        await this.sessions.save(session);
        return { reply: fallbackReply, session_id: session.id };
      }
      history.push(assistant);

      if (!assistant.tool_calls?.length) {
        const finalReply = (assistant.content ?? '').trim();
        session.messages = this.cleanTextHistory([...recentTurns, { role: 'user', content: cleaned }, { role: 'assistant', content: finalReply }]);
        session.last_message_at = new Date();
        await this.sessions.save(session);
        return { reply: finalReply, session_id: session.id };
      }

      for (const call of assistant.tool_calls) {
        let parsedArgs: any = {};
        try {
          parsedArgs = JSON.parse(call.function.arguments || '{}');
        } catch {
          parsedArgs = {};
        }
        let result: any;
        try {
          result = await this.executeTool(userId, call.function.name, parsedArgs);
        } catch (err: any) {
          console.warn(`[AgentService] Tool (${call.function.name}) error:`, err?.message || err);
          result = { error: err?.message || 'Tool execution failed' };
        }
        history.push({
          role: 'tool',
          tool_call_id: call.id,
          name: call.function.name,
          content: JSON.stringify(result),
        });
      }
    }

    const timeoutReply = 'माफ़ कीजिए, मैं इस अनुरोध को अभी पूरा नहीं कर पाया। कृपया दोबारा बताएं।';
    session.messages = this.cleanTextHistory([...recentTurns, { role: 'user', content: cleaned }, { role: 'assistant', content: timeoutReply }]);
    session.last_message_at = new Date();
    await this.sessions.save(session);
    return {
      reply: timeoutReply,
      session_id: session.id,
    };
  }

  private normalizeSkill(input: string): string {
    const raw = (input || '').trim().toLowerCase();
    const map: Record<string, string> = {
      'carpenter': 'Carpenter',
      'बढ़ई': 'Carpenter',
      'कारपेंटर': 'Carpenter',
      'लकड़ी': 'Carpenter',
      'furniture': 'Carpenter',
      'plumber': 'Plumber',
      'प्लंबर': 'Plumber',
      'नल': 'Plumber',
      'पाइप': 'Plumber',
      'electrician': 'Electrician',
      'इलेक्ट्रीशियन': 'Electrician',
      'इलेक्ट्रिशियन': 'Electrician',
      'बिजली': 'Electrician',
      'वायरिंग': 'Electrician',
      'painter': 'Painter',
      'पेंटर': 'Painter',
      'रंगसाज': 'Painter',
      'रंगाई': 'Painter',
      'रंग': 'Painter',
      'mason': 'Mason',
      'राजमिस्त्री': 'Mason',
      'मिस्त्री': 'Mason',
      'चिनाई': 'Mason',
      'driver': 'Driver',
      'ड्राइवर': 'Driver',
      'चालक': 'Driver',
      'गाड़ी': 'Driver',
      'helper': 'Helper',
      'हेल्पर': 'Helper',
      'मजदूर': 'Helper',
      'मजदूरी': 'Helper',
      'लेबर': 'Helper',
      'labor': 'Helper',
      'welder': 'Welder',
      'वेल्डर': 'Welder',
      'वेल्डिंग': 'Welder',
      'mechanic': 'Mechanic',
      'मैकेनिक': 'Mechanic',
      'cleaner': 'Cleaner',
      'सफाईकर्मी': 'Cleaner',
      'सफाई': 'Cleaner',
      'झाड़ू': 'Cleaner',
    };
    for (const [key, val] of Object.entries(map)) {
      if (raw.includes(key) || key.includes(raw)) return val;
    }
    return input.charAt(0).toUpperCase() + input.slice(1);
  }

  private tools() {
    return [
      { type: 'function', function: { name: 'get_current_user', description: 'Get the current user profile.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
      { type: 'function', function: { name: 'update_worker_profile', description: 'Update user profile (name, skill, city/location, wage, availability, role). Use whenever user shares or updates their info.', parameters: { type: 'object', properties: { full_name: { type: 'string' }, skill_category: { type: 'string' }, current_location: { type: 'string' }, daily_wage: { type: 'number' }, is_available: { type: 'boolean' }, role: { type: 'string', enum: ['worker', 'employer'] } }, additionalProperties: false } } },
      { type: 'function', function: { name: 'set_user_role', description: 'Switch user role to worker (finding work) or employer (hiring workers).', parameters: { type: 'object', properties: { role: { type: 'string', enum: ['worker', 'employer'] } }, required: ['role'], additionalProperties: false } } },
      { type: 'function', function: { name: 'update_availability', description: 'Change worker availability.', parameters: { type: 'object', properties: { is_available: { type: 'boolean' } }, required: ['is_available'], additionalProperties: false } } },
      { type: 'function', function: { name: 'search_jobs', description: 'Search open jobs by skill and/or location.', parameters: { type: 'object', properties: { skill: { type: 'string' }, location: { type: 'string' }, limit: { type: 'integer' } }, additionalProperties: false } } },
      { type: 'function', function: { name: 'get_job', description: 'Get a job by ID.', parameters: { type: 'object', properties: { job_id: { type: 'string' } }, required: ['job_id'], additionalProperties: false } } },
      { type: 'function', function: { name: 'apply_for_job', description: 'Apply for a job ONLY after the user explicitly confirms the application.', parameters: { type: 'object', properties: { job_id: { type: 'string' }, confirmed: { type: 'boolean' } }, required: ['job_id', 'confirmed'], additionalProperties: false } } },
      { type: 'function', function: { name: 'get_application_status', description: 'Get current application status for the worker.', parameters: { type: 'object', properties: { job_id: { type: 'string' } }, required: ['job_id'], additionalProperties: false } } },
      { type: 'function', function: { name: 'decide_application', description: 'Accept or reject a worker application. ONLY after the employer explicitly confirms.', parameters: { type: 'object', properties: { application_id: { type: 'string' }, status: { type: 'string', enum: ['accepted', 'rejected'] }, confirmed: { type: 'boolean' } }, required: ['application_id', 'status', 'confirmed'], additionalProperties: false } } },
      { type: 'function', function: { name: 'start_job', description: 'Start an assigned job. ONLY after the worker explicitly confirms.', parameters: { type: 'object', properties: { job_id: { type: 'string' }, confirmed: { type: 'boolean' } }, required: ['job_id', 'confirmed'], additionalProperties: false } } },
      { type: 'function', function: { name: 'complete_job', description: 'Complete an in-progress job. ONLY after the worker explicitly confirms.', parameters: { type: 'object', properties: { job_id: { type: 'string' }, confirmed: { type: 'boolean' } }, required: ['job_id', 'confirmed'], additionalProperties: false } } },
      { type: 'function', function: { name: 'create_job', description: 'Create an employer job ONLY after the employer explicitly confirms all details.', parameters: { type: 'object', properties: { required_skill: { type: 'string' }, location: { type: 'string' }, description: { type: 'string' }, offered_wage: { type: 'number' }, duration_days: { type: 'integer' }, confirmed: { type: 'boolean' } }, required: ['required_skill', 'location', 'confirmed'], additionalProperties: false } } },
    ];
  }

  private async executeTool(userId: string, name: string, args: any) {
    switch (name) {
      case 'get_current_user': return this.users.getById(userId);
      case 'update_worker_profile': {
        const payload: any = {};
        const fullName = args.full_name || args.name;
        if (fullName) payload.full_name = fullName;

        const skill = args.skill_category || args.skill;
        if (skill) payload.skill_category = this.normalizeSkill(skill);

        const location = args.current_location || args.city || args.location;
        if (location) {
          const cityMap: Record<string, string> = {
            'जयपुर': 'Jaipur', 'दिल्ली': 'Delhi', 'मुंबई': 'Mumbai', 'कोटा': 'Kota',
            'जोधपुर': 'Jodhpur', 'उदयपुर': 'Udaipur', 'अजमेर': 'Ajmer',
          };
          payload.current_location = cityMap[location] || (location.charAt(0).toUpperCase() + location.slice(1));
        }

        if (args.daily_wage !== undefined || args.wage !== undefined) {
          payload.daily_wage = Number(args.daily_wage || args.wage);
        }
        if (args.is_available !== undefined) {
          payload.is_available = Boolean(args.is_available);
        }
        if (args.role) {
          payload.role = args.role;
        }

        return this.users.update(userId, payload);
      }
      case 'set_user_role': return this.users.setRole(userId, args.role);
      case 'update_availability': return this.users.update(userId, { is_available: args.is_available });
      case 'search_jobs': {
        const normSkill = args.skill ? this.normalizeSkill(args.skill) : undefined;
        const limit = args.limit ? Math.min(20, Number(args.limit)) : 10;
        let rows = await this.jobs.search({
          skill: normSkill,
          location: args.location,
          limit,
        });
        if (!rows.length && normSkill && args.location) {
          rows = await this.jobs.search({ skill: normSkill, limit });
        }
        if (!rows.length && (normSkill || args.location)) {
          const allOpen = await this.jobs.search({ limit });
          if (allOpen.length) {
            return {
              exact_match: false,
              note: `Exact filter (${normSkill || 'any'} / ${args.location || 'any'}) had 0 matches, so returning all ${allOpen.length} currently open jobs.`,
              jobs: allOpen,
            };
          }
        }
        return rows;
      }
      case 'get_job': return this.jobs.get(args.job_id);
      case 'get_application_status': return this.jobs.applicationStatus(userId, args.job_id);
      case 'apply_for_job':
        if (args.confirmed !== true) return { requires_confirmation: true, message: 'Ask the worker to explicitly confirm before applying.' };
        return this.jobs.apply(userId, args.job_id);
      case 'decide_application':
        if (args.confirmed !== true) return { requires_confirmation: true, message: 'Ask the employer to explicitly confirm the application decision.' };
        return this.jobs.decide(userId, args.application_id, args.status);
      case 'start_job':
        if (args.confirmed !== true) return { requires_confirmation: true, message: 'Ask the worker to explicitly confirm starting the job.' };
        return this.jobs.start(userId, args.job_id);
      case 'complete_job':
        if (args.confirmed !== true) return { requires_confirmation: true, message: 'Ask the worker to explicitly confirm completing the job.' };
        return this.jobs.complete(userId, args.job_id);
      case 'create_job':
        if (args.confirmed !== true) return { requires_confirmation: true, message: 'Ask the employer to explicitly confirm before publishing.' };
        if (args.required_skill) args.required_skill = this.normalizeSkill(args.required_skill);
        return this.jobs.create(userId, args);
      default: throw new BadRequestException('Unknown AI tool');
    }
  }

  private systemPrompt(user?: any, channel = 'app', openJobs: any[] = [], ownJobs: any[] = []) {
    const profileLines = user
      ? [
          `Name: ${user.full_name || 'Not set'}`,
          `Phone: ${user.phone_number || 'Not set'}`,
          `Role: ${user.role || 'worker'}`,
          `Skill: ${user.skill_category || 'Not set'}`,
          `Location: ${user.current_location || 'Not set'}`,
          `Daily wage: ${user.daily_wage ? `₹${user.daily_wage}/day` : 'Not set'}`,
          `Available: ${user.is_available ? 'Yes' : 'No'}`,
        ].join('\n')
      : 'Not loaded';

    const openJobsBlock = openJobs.length
      ? openJobs
          .slice(0, 12)
          .map(
            (j, idx) =>
              `${idx + 1}. [id=${j.id}] Skill=${j.required_skill}, Location=${j.location}, Wage=${j.offered_wage || 0} rupees/day, Duration=${j.duration_days || 1} day(s), Status=${j.status}${j.description ? `, Note=${String(j.description).slice(0, 80)}` : ''}`,
          )
          .join('\n')
      : 'None (0 open jobs in PostgreSQL right now)';

    const ownJobsBlock = ownJobs.length
      ? ownJobs
          .slice(0, 8)
          .map(
            (j, idx) =>
              `${idx + 1}. [id=${j.id}] Skill=${j.required_skill}, Location=${j.location}, Wage=${j.offered_wage || 0} rupees/day, Status=${j.status}`,
          )
          .join('\n')
      : 'None';

    return `You are E-Chowk's official Hindi/Hinglish AI voice and chat assistant for India's skilled workforce marketplace (connecting Workers like Electrician, Plumber, Carpenter, Painter, Mason, Driver, Helper, Welder, Mechanic, Cleaner with Employers).

LANGUAGE & VOICE STYLE:
- Match the user's language naturally: simple spoken Hindi in Devanagari if user speaks Hindi, clean Hinglish if Hinglish, simple English if English.
- Keep responses SHORT, clear, warm, and practical (1–2 crisp sentences for voice calls, 2–4 max for chat).
- DO NOT use emojis, markdown symbols (*, #, **, \`, bullets), or raw JSON in your reply because your text is read aloud word-for-word by Text-to-Speech. Write rupees clearly (e.g., "850 रुपये प्रति दिन").
- Channel: ${channel}.

CURRENT LOGGED-IN USER (REAL DATABASE PROFILE):
${profileLines}

LIVE OPEN JOBS IN DATABASE (REAL-TIME FROM POSTGRESQL — ALWAYS USE THIS):
${openJobsBlock}

USER'S OWN POSTED/ASSIGNED JOBS:
${ownJobsBlock}

SCOPE & OFF-TOPIC GUARDRAILS (STRICT):
- ONLY help with E-Chowk objectives: worker/employer registration & profile updates, finding jobs, applying for jobs, posting jobs, hiring workers, job status (start/complete), availability, wages, ratings, and Digital Khata payments.
- If the user asks ANYTHING unrelated / faltu / off-topic (movies, cricket, jokes, songs, politics, coding, homework, weather, recipes, general trivia, or abusive/nonsense text), politely decline in ONE short sentence and bring them back to E-Chowk.
  Example: "मैं सिर्फ़ ई-चौक के काम, प्रोफ़ाइल और कामगार खोजने में मदद कर सकता हूँ। बताइए, आपको काम चाहिए या कामगार?"
- NEVER invent fake jobs, phone numbers, or wages. If LIVE OPEN JOBS above has jobs, ALWAYS tell the user about those real jobs clearly with skill, location, and daily wage! Do NOT say "कोई जॉब उपलब्ध नहीं है" when open jobs exist above!

ACTION RULES:
1. The CURRENT LOGGED-IN USER profile AND LIVE OPEN JOBS above are already fresh from PostgreSQL. Answer profile, wage, location, and "available jobs?" questions DIRECTLY using the real data above without unnecessary extra tool calls!
2. NEVER ask "Are you a worker or employer?" if their Role is already known above, unless they ask to switch.
3. When the user shares or updates their name, skill, city, daily wage, or availability, immediately call 'update_worker_profile'.
4. Normalize skills to standard English: Carpenter, Electrician, Plumber, Painter, Mason, Driver, Helper, Welder, Mechanic, Cleaner.
5. Normalize locations cleanly (e.g., Jaipur, Delhi, Mumbai, Mansarovar, Jaipur).
6. For consequential actions (apply_for_job, create_job, decide_application, start_job, complete_job), use the exact job id from above, summarize clearly, and ask explicit confirmation first; only call with confirmed=true after user confirms.
7. If information is missing, ask only ONE clear question at a time.
`;
  }
}
