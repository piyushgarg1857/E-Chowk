import { Body, Controller, Get, Headers, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import * as TwilioSDK from 'twilio';
import { AgentService } from '../agent/agent.service';
import { TwilioSignatureGuard } from '../voice/twilio-signature.guard';
import { WhatsappService } from './whatsapp.service';

const twilio = (TwilioSDK as any).default || TwilioSDK;

@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly agent: AgentService,
    private readonly whatsapp: WhatsappService,
  ) {}

  @Get('status')
  status() {
    const baseUrl = (process.env.PUBLIC_BASE_URL || 'https://api.15-207-205-202.sslip.io').replace(/\/$/, '');
    return {
      success: true,
      provider: 'meta_cloud_api',
      configured: this.whatsapp.isConfigured,
      webhook_url: `${baseUrl}/whatsapp/webhook`,
      verify_token_configured: Boolean(this.whatsapp.verifyToken),
      stats: this.whatsapp.stats,
    };
  }

  // Meta WhatsApp Cloud API Webhook Verification
  @Get('webhook')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: any,
  ) {
    if (mode === 'subscribe' && this.whatsapp.verifyToken && token === this.whatsapp.verifyToken) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }

  // Meta WhatsApp Cloud API Incoming Messages & Button/List/Voice Events
  @Post('webhook')
  webhook(@Body() body: any, @Res() res: any) {
    // Always ACK immediately with 200 so Meta never retries slow AI/STT turns
    res.status(200).json({ received: true });
    void this.whatsapp.handleWebhookPayload(body);
  }

  // Direct QR-Scan Bridge Telemetry Endpoint
  @Post('bridge/status')
  bridgeStatus(
    @Headers('x-bridge-secret') secret: string,
    @Body()
    body: {
      connected?: boolean;
      me_id?: string | null;
      last_jid_type?: string | null;
      send_ok?: boolean;
      error?: string | null;
    },
  ) {
    if (!this.whatsapp.bridgeSecret || secret !== this.whatsapp.bridgeSecret) {
      throw new UnauthorizedException('Invalid bridge secret');
    }
    return this.whatsapp.recordBridgeStatus(body || {});
  }

  // Direct QR-Scan Bridge Endpoint (Baileys running on EC2 24/7 or locally)
  @Post('bridge/message')
  async bridgeMessage(
    @Headers('x-bridge-secret') secret: string,
    @Body()
    body: {
      from?: string;
      wa_lid?: string;
      push_name?: string;
      text?: string;
      audio_base64?: string;
      mime_type?: string;
    },
  ) {
    if (!this.whatsapp.bridgeSecret || secret !== this.whatsapp.bridgeSecret) {
      throw new UnauthorizedException('Invalid bridge secret');
    }
    return this.whatsapp.handleBridgeMessage(body);
  }

  // Legacy Twilio WhatsApp webhook (kept for compatibility)
  @Post('incoming')
  @UseGuards(TwilioSignatureGuard)
  async incoming(@Req() req: any, @Res() res: any) {
    const from = String(req.body?.From || '').replace(/^whatsapp:/, '');
    const body = String(req.body?.Body || '').trim();
    const response = new twilio.twiml.MessagingResponse();

    if (!from || !body) {
      response.message('Namaste! E-Chowk mein aapka swagat hai. Aap kya karna chahte hain?');
      return res.type('text/xml').send(response.toString());
    }

    try {
      const result = await this.agent.chatForPhone(from, body, 'whatsapp');
      response.message(result.reply || 'Ji, batayein.');
    } catch (error) {
      console.error('[WhatsApp Agent Error]', error);
      response.message('Maaf kijiye, technical dikkat aa gayi hai. Kripya thodi der baad try karein.');
    }
    return res.type('text/xml').send(response.toString());
  }
}
