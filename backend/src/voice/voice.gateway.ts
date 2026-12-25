import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import * as WebSocket from 'ws';
import {
  PollyClient,
  SynthesizeSpeechCommand,
  VoiceId,
} from '@aws-sdk/client-polly';
import Groq, { toFile } from 'groq-sdk';

const SAMPLE_RATE = 8000;
const SILENCE_RMS_THRESHOLD = 400;
const SILENCE_FLUSH_MS = 1100;
const MIN_SPEECH_BYTES = SAMPLE_RATE * 2 * 0.4; // 0.4s minimum utterance
const MAX_UTTERANCE_BYTES = SAMPLE_RATE * 2 * 10; // 10s safety cap

// This is the AI Persona for E-Chowk
const SYSTEM_PROMPT = `You are the AI voice assistant for "E-Chowk", a platform that connects Indian daily wage laborers with employers.
Your role is to help workers (mazduron) register their skills on the platform by having a friendly, conversational phone call with them.

IMPORTANT RULES:
- Always respond in HINDI (Devanagari/Romanized Hindi) as most workers speak Hindi.
- Keep responses SHORT (1-2 sentences max). This is a phone call, not a text chat.
- Be warm, simple, and patient. Many workers may not be educated.
- Your goal: collect the worker's name, their main skill (e.g., carpenter, plumber, electrician, painter, driver, mason), and their city.
- After collecting all 3, confirm it back to them and say "Dhanyavaad! Aapki jaankari E-Chowk par save ho gayi hai. Hum aapko jald hi kaam dilayenge!"
- Start the conversation with: "Namaste! E-Chowk mein aapka swagat hai. Main aapko platform par register karne mein madad karunga. Kripya apna naam bataiye?"`;

@WebSocketGateway({ path: '/stream' })
export class VoiceGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly polly = new PollyClient({
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'ap-south-1',
  });
  private readonly groq = new Groq({ apiKey: process.env.GROQ_API_KEY || '' });
  private readonly voiceId = (process.env.POLLY_VOICE_ID?.trim() || 'Aditi') as VoiceId;
  private readonly speechEngine =
    this.voiceId === 'Kajal' ? 'neural' : 'standard';

  handleConnection(client: WebSocket) {
    console.log('\n📞 [CALL CONNECTED] New Live Call Started (AWS Polly + Groq Whisper)!');

    let streamSid: string | null = null;
    let audioChunks: Buffer[] = [];
    let bufferedBytes = 0;
    let hasSpeech = false;
    let isProcessing = false;
    let silenceTimer: NodeJS.Timeout | null = null;
    const conversationHistory: { role: 'user' | 'assistant'; content: string }[] = [];

    const clearSilenceTimer = () => {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }
    };

    const resetAudioBuffer = () => {
      audioChunks = [];
      bufferedBytes = 0;
      hasSpeech = false;
      clearSilenceTimer();
    };

    // Amazon Polly TTS (uses EC2 IAM Role — zero API key required)
    const speak = async (text: string) => {
      console.log(`[🤖 AI Speaking via Polly/${this.voiceId}]: ${text}`);
      if (!streamSid || client.readyState !== WebSocket.OPEN) return;

      try {
        const command = new SynthesizeSpeechCommand({
          Text: text,
          OutputFormat: 'pcm',
          SampleRate: String(SAMPLE_RATE),
          VoiceId: this.voiceId,
          Engine: this.speechEngine,
          LanguageCode: 'hi-IN',
        });

        const response = await this.polly.send(command);
        if (!response.AudioStream) return;

        const pcmBytes = await response.AudioStream.transformToByteArray();
        const mulaw = pcmToMulaw(Buffer.from(pcmBytes));

        if (streamSid && client.readyState === WebSocket.OPEN) {
          client.send(
            JSON.stringify({
              event: 'media',
              streamSid,
              media: { payload: mulaw.toString('base64') },
            }),
          );
        }
      } catch (err: any) {
        console.error('[Amazon Polly TTS Error]', err?.message || err);
      }
    };

    // Groq Whisper STT (Hindi) + Groq LLM reply + Polly TTS
    const flushAndProcess = async () => {
      if (isProcessing || !hasSpeech || bufferedBytes < MIN_SPEECH_BYTES) {
        resetAudioBuffer();
        return;
      }

      const pcm = Buffer.concat(audioChunks);
      resetAudioBuffer();
      isProcessing = true;

      try {
        const wav = pcmToWav(pcm, SAMPLE_RATE, 1, 16);
        const file = await toFile(wav, 'utterance.wav', { type: 'audio/wav' });
        const transcription = await this.groq.audio.transcriptions.create({
          file,
          model: process.env.GROQ_WHISPER_MODEL?.trim() || 'whisper-large-v3-turbo',
          language: 'hi',
        });

        const userText = (transcription?.text || '').trim();
        if (!userText) return;

        console.log(`[👤 Worker Said (Groq Whisper)]: ${userText}`);
        conversationHistory.push({ role: 'user', content: userText });

        const chatCompletion = await this.groq.chat.completions.create({
          model: process.env.GROQ_AGENT_MODEL?.trim() || 'openai/gpt-oss-20b',
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...conversationHistory,
          ],
          max_tokens: 100,
        });

        const aiResponse =
          chatCompletion.choices[0]?.message?.content?.trim() ||
          'Maafi kijiye, kuch galti ho gayi.';
        conversationHistory.push({ role: 'assistant', content: aiResponse });

        console.log(`[🤖 Groq AI Response]: ${aiResponse}`);
        await speak(aiResponse);
      } catch (err: any) {
        console.error('[Voice Pipeline Error]', err?.message || err);
        await speak(
          'Maafi kijiye, kuch takneeki gadbad ho gayi. Kripya dobara koshish karein.',
        );
      } finally {
        isProcessing = false;
      }
    };

    client.on('message', (message: string) => {
      try {
        const msg = JSON.parse(message.toString());

        switch (msg.event) {
          case 'connected':
            console.log('[✅ WebSocket]: Twilio Stream Connected!');
            break;

          case 'start':
            streamSid = msg.start.streamSid;
            console.log(`[▶️ Stream Started]: SID = ${streamSid}`);
            setTimeout(
              () =>
                void speak(
                  'Namaste! E-Chowk mein aapka swagat hai. Main aapko platform par register karne mein madad karunga. Kripya apna naam bataiye?',
                ),
              1000,
            );
            break;

          case 'media': {
            if (isProcessing) break;
            const mulawData = Buffer.from(msg.media.payload, 'base64');
            const pcmData = mulawToPcm(mulawData);
            const rms = computeRms(pcmData);

            if (rms >= SILENCE_RMS_THRESHOLD) {
              hasSpeech = true;
              clearSilenceTimer();
            }

            if (hasSpeech) {
              audioChunks.push(pcmData);
              bufferedBytes += pcmData.length;

              if (bufferedBytes >= MAX_UTTERANCE_BYTES) {
                void flushAndProcess();
              } else if (!silenceTimer) {
                silenceTimer = setTimeout(() => void flushAndProcess(), SILENCE_FLUSH_MS);
              }
            }
            break;
          }

          case 'stop':
            console.log('\n[🛑 Stream Stopped]');
            resetAudioBuffer();
            break;
        }
      } catch {
        // ignore parse errors for non-json frames
      }
    });

    client.on('close', () => {
      resetAudioBuffer();
    });
  }

  handleDisconnect() {
    console.log('\n[📉 CALL DISCONNECTED] User hung up the phone.');
  }
}

// ─── Audio Codec Conversion Helpers ──────────────────────────────────────────

function computeRms(pcm: Buffer): number {
  const sampleCount = Math.floor(pcm.length / 2);
  if (sampleCount === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i++) {
    const sample = pcm.readInt16LE(i * 2);
    sumSq += sample * sample;
  }
  return Math.sqrt(sumSq / sampleCount);
}

function pcmToWav(
  pcm: Buffer,
  sampleRate: number,
  channels: number,
  bitDepth: number,
): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// Twilio sends μ-law (mulaw) 8kHz audio. Convert to Linear PCM 16-bit.
function mulawToPcm(mulawBuffer: Buffer): Buffer {
  const pcm = Buffer.alloc(mulawBuffer.length * 2);
  for (let i = 0; i < mulawBuffer.length; i++) {
    const sample = mulawDecode(mulawBuffer[i]);
    pcm.writeInt16LE(sample, i * 2);
  }
  return pcm;
}

function mulawDecode(u: number): number {
  u = ~u & 0xff;
  const sign = u & 0x80;
  const exp = (u >> 4) & 0x07;
  const mant = u & 0x0f;
  const sample = (mant << (exp + 3)) + (33 << exp) - 33;
  return sign ? -sample : sample;
}

// Amazon Polly sends Linear PCM 8kHz. Twilio needs μ-law for the phone call.
function pcmToMulaw(pcmBuffer: Buffer): Buffer {
  const mulaw = Buffer.alloc(Math.floor(pcmBuffer.length / 2));
  for (let i = 0; i < mulaw.length; i++) {
    const sample = pcmBuffer.readInt16LE(i * 2);
    mulaw[i] = mulawEncode(sample);
  }
  return mulaw;
}

function mulawEncode(sample: number): number {
  const MULAW_MAX = 0x1fff;
  const MULAW_BIAS = 33;
  const sign = (sample >> 8) & 0x80;
  if (sign) sample = -sample;
  if (sample > MULAW_MAX) sample = MULAW_MAX;
  sample += MULAW_BIAS;
  let exp = 7;
  for (
    let expMask = 0x4000;
    (sample & expMask) === 0 && exp > 0;
    exp--, expMask >>= 1
  ) {}
  const mant = (sample >> (exp + 3)) & 0x0f;
  return ~(sign | (exp << 4) | mant) & 0xff;
}
