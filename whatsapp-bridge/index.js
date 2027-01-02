import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';

// Load local .env without extra dependencies
function loadEnv() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key && !process.env[key]) process.env[key] = val;
  }
}

loadEnv();

const API_URL = (process.env.BRIDGE_API_URL || 'https://api.15-207-205-202.sslip.io').replace(/\/+$/, '');
const BRIDGE_SECRET = process.env.WHATSAPP_BRIDGE_SECRET || '';

if (!BRIDGE_SECRET) {
  console.error('❌ WHATSAPP_BRIDGE_SECRET missing in whatsapp-bridge/.env');
  process.exit(1);
}

const logger = pino({ level: 'silent' });
const seenIds = new Set();

function remember(id) {
  if (!id) return true;
  if (seenIds.has(id)) return false;
  seenIds.add(id);
  if (seenIds.size > 300) {
    const first = seenIds.values().next().value;
    if (first) seenIds.delete(first);
  }
  return true;
}

async function callBackend(payload) {
  const res = await fetch(`${API_URL}/whatsapp/bridge/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-bridge-secret': BRIDGE_SECRET,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Backend HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }
  return res.json();
}

async function startBridge() {
  const { state, saveCreds } = await useMultiFileAuthState(path.join(process.cwd(), 'auth_info'));
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger,
    auth: state,
    printQRInTerminal: false,
    browser: ['E-Chowk AI', 'Chrome', '1.0.0'],
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n📱 Scan this QR code in your extra WhatsApp Business app:');
      console.log('   WhatsApp Business → Settings → Linked Devices → Link a Device\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('\n✅ E-Chowk WhatsApp Bridge CONNECTED & LIVE!');
      console.log(`   Connected backend: ${API_URL}`);
      console.log('   Send "Hi" or a Hindi voice note from any phone to test!\n');
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(`⚠️ Connection closed (code=${statusCode}). Reconnecting: ${shouldReconnect}`);
      if (shouldReconnect) {
        setTimeout(() => void startBridge(), 3000);
      } else {
        console.log('🛑 Logged out. Delete auth_info/ and restart to scan a new QR.');
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!msg?.message || msg.key.fromMe) continue;
      const remoteJid = msg.key.remoteJid || '';
      if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') continue;
      if (!remember(msg.key.id)) continue;

      const phoneDigits = remoteJid.split('@')[0].replace(/\D/g, '');
      if (!phoneDigits) continue;

      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        '';
      const audioMsg = msg.message.audioMessage;

      if (!text && !audioMsg) continue;

      try {
        await sock.sendPresenceUpdate('composing', remoteJid);
        let payload = { from: phoneDigits, text };

        if (audioMsg) {
          console.log(`🎙️ Voice note from +${phoneDigits}`);
          const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger });
          payload = {
            from: phoneDigits,
            audio_base64: buffer.toString('base64'),
            mime_type: audioMsg.mimetype || 'audio/ogg',
          };
        } else {
          console.log(`💬 Message from +${phoneDigits}: "${text.slice(0, 80)}"`);
        }

        const result = await callBackend(payload);
        if (result?.reply) {
          await sock.sendMessage(remoteJid, { text: result.reply }, { quoted: msg });
        }
      } catch (err) {
        console.error(`❌ Error handling message from +${phoneDigits}:`, err?.message || err);
        await sock
          .sendMessage(
            remoteJid,
            { text: 'माफ़ कीजिए, अभी थोड़ी तकनीकी दिक्कत आ गई। कृपया "Hi" या "Menu" लिखकर दोबारा कोशिश करें।' },
            { quoted: msg },
          )
          .catch(() => null);
      } finally {
        await sock.sendPresenceUpdate('paused', remoteJid).catch(() => null);
      }
    }
  });
}

void startBridge();
