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

const AUTH_DIR = path.join(process.cwd(), 'auth_info');
const LID_MAP_PATH = path.join(AUTH_DIR, 'lid-map.json');
const logger = pino({ level: 'warn' });
const seenIds = new Set();
const lidMap = loadLidMap();

function loadLidMap() {
  try {
    if (fs.existsSync(LID_MAP_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LID_MAP_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore corrupt map file
  }
  return {};
}

function saveLidMapping(lidJid, phoneJid) {
  const lid = String(lidJid || '').replace(/@lid$/i, '').replace(/\D/g, '');
  const phone = String(phoneJid || '').replace(/@s\.whatsapp\.net$/i, '').replace(/\D/g, '');
  if (!lid || !phone) return;
  if (lidMap[lid] === phone) return;
  lidMap[lid] = phone;
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(LID_MAP_PATH, JSON.stringify(lidMap, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function extractPhoneDigitsFromJid(jid) {
  if (!jid || !String(jid).endsWith('@s.whatsapp.net')) return '';
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
}

function resolveSender(msg) {
  const remoteJid = msg.key.remoteJid || '';
  const lidDigits = remoteJid.endsWith('@lid')
    ? remoteJid.split('@')[0].split(':')[0].replace(/\D/g, '')
    : '';

  const candidates = [
    remoteJid,
    msg.key.remoteJidAlt,
    msg.key.participantAlt,
    msg.key.participant,
  ];
  for (const c of candidates) {
    const phone = extractPhoneDigitsFromJid(c);
    if (phone) {
      if (lidDigits) saveLidMapping(`${lidDigits}@lid`, `${phone}@s.whatsapp.net`);
      return { phoneDigits: phone, lidDigits };
    }
  }

  if (lidDigits && lidMap[lidDigits]) {
    return { phoneDigits: lidMap[lidDigits], lidDigits };
  }
  return { phoneDigits: '', lidDigits };
}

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

async function reportBridgeStatus(status) {
  try {
    await fetch(`${API_URL}/whatsapp/bridge/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-bridge-secret': BRIDGE_SECRET,
      },
      body: JSON.stringify(status),
    });
  } catch {
    // Non-fatal telemetry
  }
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

async function sendReplyRobust(sock, { remoteJid, phoneDigits, text }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return { ok: false, error: 'Empty reply text' };

  const targets = [];
  if (phoneDigits) {
    targets.push(`${phoneDigits}@s.whatsapp.net`);
  }
  if (remoteJid && !targets.includes(remoteJid)) {
    targets.push(remoteJid);
  }

  let lastErr = '';
  for (const jid of targets) {
    try {
      const sent = await sock.sendMessage(jid, { text: cleanText });
      const msgId = sent?.key?.id || 'ok';
      console.log(`✅ Replied to ${jid} (msgId=${msgId})`);
      return { ok: true, jid, msgId };
    } catch (err) {
      lastErr = `${jid}: ${err?.message || err}`;
      console.warn(`⚠️ sendMessage failed on ${lastErr}`);
    }
  }
  return { ok: false, error: lastErr || 'All target JIDs failed' };
}

async function startBridge() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger,
    auth: state,
    printQRInTerminal: false,
    browser: ['E-Chowk AI', 'Chrome', '1.0.0'],
  });

  sock.ev.on('creds.update', saveCreds);

  // Learn real @s.whatsapp.net phone <-> @lid privacy ID mappings from contacts sync
  const recordContacts = (contacts) => {
    if (!Array.isArray(contacts)) return;
    for (const c of contacts) {
      if (c?.lid && c?.id && String(c.id).endsWith('@s.whatsapp.net')) {
        saveLidMapping(c.lid, c.id);
      }
      if (c?.id && c?.phoneNumber) {
        if (String(c.id).endsWith('@lid')) {
          saveLidMapping(c.id, `${String(c.phoneNumber).replace(/\D/g, '')}@s.whatsapp.net`);
        }
      }
    }
  };
  sock.ev.on('contacts.upsert', recordContacts);
  sock.ev.on('contacts.update', recordContacts);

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
      void reportBridgeStatus({
        connected: true,
        me_id: sock.user?.id || null,
        error: null,
      });
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(`⚠️ Connection closed (code=${statusCode}). Reconnecting: ${shouldReconnect}`);
      void reportBridgeStatus({
        connected: false,
        error: `Connection closed (code=${statusCode || 'unknown'})`,
      });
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

      const { phoneDigits, lidDigits } = resolveSender(msg);
      if (!phoneDigits && !lidDigits) continue;
      const senderLabel = phoneDigits ? `+${phoneDigits}` : `LID:${lidDigits}`;

      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        '';
      const audioMsg = msg.message.audioMessage;

      if (!text && !audioMsg) continue;

      try {
        await sock.sendPresenceUpdate('composing', remoteJid);
        let payload = {
          ...(phoneDigits ? { from: phoneDigits } : {}),
          ...(lidDigits ? { wa_lid: lidDigits } : {}),
          ...(msg.pushName ? { push_name: msg.pushName } : {}),
          text,
        };

        if (audioMsg) {
          console.log(`🎙️ Voice note from ${senderLabel}`);
          const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger });
          payload = {
            ...(phoneDigits ? { from: phoneDigits } : {}),
            ...(lidDigits ? { wa_lid: lidDigits } : {}),
            ...(msg.pushName ? { push_name: msg.pushName } : {}),
            audio_base64: buffer.toString('base64'),
            mime_type: audioMsg.mimetype || 'audio/ogg',
          };
        } else {
          console.log(`💬 Message from ${senderLabel}: "${text.slice(0, 80)}"`);
        }

        const result = await callBackend(payload);
        if (result?.reply) {
          const sendRes = await sendReplyRobust(sock, {
            remoteJid,
            phoneDigits,
            text: result.reply,
          });
          void reportBridgeStatus({
            connected: true,
            last_jid_type: remoteJid.endsWith('@lid') ? 'lid' : 's.whatsapp.net',
            send_ok: sendRes.ok,
            error: sendRes.ok ? null : sendRes.error,
          });
        }
      } catch (err) {
        const errMsg = String(err?.message || err);
        console.error(`❌ Error handling message from ${senderLabel}:`, errMsg);
        void reportBridgeStatus({
          connected: true,
          send_ok: false,
          error: errMsg.slice(0, 240),
        });
        await sendReplyRobust(sock, {
          remoteJid,
          phoneDigits,
          text: 'माफ़ कीजिए, अभी थोड़ी तकनीकी दिक्कत आ गई। कृपया "Hi" या "Menu" लिखकर दोबारा कोशिश करें।',
        }).catch(() => null);
      } finally {
        await sock.sendPresenceUpdate('paused', remoteJid).catch(() => null);
      }
    }
  });
}

void startBridge();
