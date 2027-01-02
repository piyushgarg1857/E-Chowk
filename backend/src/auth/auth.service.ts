import { Injectable, BadRequestException, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';
import * as twilio from 'twilio';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { AuthTokenService } from './auth-token.service';
import { FirebaseLoginDto, GoogleLoginDto } from './dto/auth.dto';

interface VolatileOtp {
  code: string;
  expiresAt: number;
  channel: 'sms' | 'whatsapp' | 'email';
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly twilioClient?: twilio.Twilio;
  private readonly sesClient = new SESClient({
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'ap-south-1',
  });
  private readonly volatileEmailOtps = new Map<string, VolatileOtp>();

  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly tokens: AuthTokenService,
  ) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (accountSid && authToken) this.twilioClient = new twilio.Twilio(accountSid, authToken);
  }

  async onModuleInit() {
    try {
      await this.userRepository.query(`
        CREATE TABLE IF NOT EXISTS email_otps (
          email VARCHAR(255) PRIMARY KEY,
          code VARCHAR(10) NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await this.userRepository.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
        ON users (LOWER(email))
        WHERE email IS NOT NULL;
      `);
    } catch {
      // Non-fatal in unit test environments without live Postgres
    }
  }

  private async findByEmail(rawEmail?: string | null): Promise<User | null> {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email) return null;
    const found = await this.userRepository.findOne({ where: { email } });
    if (found) return found;
    if (typeof this.userRepository.createQueryBuilder === 'function') {
      return this.userRepository
        .createQueryBuilder('u')
        .where('LOWER(u.email) = :email', { email })
        .getOne();
    }
    return null;
  }

  private async findByIdentity(email?: string | null, rawPhone?: string | null): Promise<User | null> {
    const phone = rawPhone ? this.normalizePhone(rawPhone) : '';
    if (phone) {
      const byPhone = await this.userRepository.findOne({ where: { phone_number: phone } });
      if (byPhone) return byPhone;
    }
    return this.findByEmail(email);
  }

  async sendOtp(phone: string, channel: 'sms' | 'whatsapp' = 'sms') {
    const formattedPhone = this.normalizePhone(phone);
    if (!formattedPhone) {
      throw new BadRequestException('Valid phone number is required');
    }

    const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
    if (this.twilioClient && verifyServiceSid) {
      try {
        const verification = await this.twilioClient.verify.v2
          .services(verifyServiceSid)
          .verifications.create({ to: formattedPhone, channel });
        return { success: true, message: `OTP sent via ${channel.toUpperCase()}`, status: verification.status, channel };
      } catch (err: any) {
        console.warn(`Twilio ${channel} OTP error:`, err?.message || err);
        throw new BadRequestException(
          `${channel.toUpperCase()} OTP service is unavailable right now. Please use Email OTP or Continue with Google.`,
        );
      }
    }

    throw new BadRequestException(
      `${channel.toUpperCase()} OTP gateway is not configured. Please use Email OTP or Continue with Google.`,
    );
  }

  async verifyOtp(phone: string, otp: string) {
    const formattedPhone = this.normalizePhone(phone);
    if (!formattedPhone) {
      throw new BadRequestException('Valid phone number is required');
    }

    // Check Twilio Verify
    if (this.twilioClient && process.env.TWILIO_VERIFY_SERVICE_SID) {
      try {
        const result = await this.twilioClient.verify.v2
          .services(process.env.TWILIO_VERIFY_SERVICE_SID)
          .verificationChecks.create({ to: formattedPhone, code: otp });

        if (result.status === 'approved') {
          let user = await this.userRepository.findOne({ where: { phone_number: formattedPhone } });
          if (!user) user = this.userRepository.create({ phone_number: formattedPhone, role: 'worker', registration_source: 'sms' });
          user.phone_verified_at = new Date();
          user.last_seen_at = new Date();
          user.is_active = true;
          user = await this.userRepository.save(user);

          return {
            success: true,
            access_token: this.tokens.sign({ sub: user.id, role: user.role }),
            user: this.publicUser(user),
          };
        }
      } catch (err: any) {
        console.warn('Twilio verify check error:', err?.message || err);
      }
    }

    throw new UnauthorizedException('Invalid or expired OTP (अमान्य या समाप्त OTP)');
  }

  async verifyFirebaseLogin(dto: FirebaseLoginDto) {
    if (!dto.idToken) {
      throw new UnauthorizedException('Firebase ID token is required');
    }
    const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
    if (!apiKey) {
      throw new BadRequestException('Firebase backend verification is not configured');
    }

    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: dto.idToken }),
      },
    );
    const payload: any = await res.json().catch(() => null);
    const fbUser = payload?.users?.[0];
    if (!res.ok || !fbUser?.phoneNumber) {
      throw new UnauthorizedException('Invalid or expired Firebase phone token');
    }

    const verifiedPhone = this.normalizePhone(String(fbUser.phoneNumber));
    const formattedPhone = this.normalizePhone(dto.phone);
    if (!verifiedPhone || verifiedPhone !== formattedPhone) {
      throw new UnauthorizedException('Verified phone number does not match request');
    }

    const fbEmail = fbUser.email ? String(fbUser.email).trim().toLowerCase() : null;
    let user = await this.findByIdentity(fbEmail, verifiedPhone);
    if (!user) {
      user = this.userRepository.create({
        phone_number: verifiedPhone,
        ...(fbEmail ? { email: fbEmail } : {}),
        full_name: dto.fullName || 'E-Chowk User',
        role: dto.role === 'employer' ? 'employer' : 'worker',
        registration_source: 'firebase_sms',
        is_available: true,
      });
    } else {
      if (!user.phone_number) user.phone_number = verifiedPhone;
      if (!user.email && fbEmail) user.email = fbEmail;
      if (dto.role && user.role !== 'admin') user.role = dto.role === 'employer' ? 'employer' : 'worker';
      if (dto.fullName && (!user.full_name || user.full_name === 'E-Chowk User')) {
        user.full_name = dto.fullName;
      }
    }

    user.phone_verified_at = new Date();
    user.last_seen_at = new Date();
    user.is_active = true;
    user = await this.userRepository.save(user);

    return {
      success: true,
      access_token: this.tokens.sign({ sub: user.id, role: user.role }),
      user: this.publicUser(user),
    };
  }

  async sendEmailOtp(rawEmail: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Valid email address is required');
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    try {
      await this.userRepository.query(
        `INSERT INTO email_otps (email, code, expires_at, created_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (email) DO UPDATE SET code = $2, expires_at = $3, created_at = NOW()`,
        [email, code, expiresAt.toISOString()],
      );
    } catch {
      this.volatileEmailOtps.set(email, {
        code,
        expiresAt: expiresAt.getTime(),
        channel: 'email',
      });
    }

    const fromEmail = process.env.SES_FROM_EMAIL?.trim() || 'piyushgarg5931@gmail.com';
    try {
      await this.sesClient.send(
        new SendEmailCommand({
          Source: `E-Chowk <${fromEmail}>`,
          Destination: { ToAddresses: [email] },
          Message: {
            Subject: { Data: `E-Chowk Login OTP: ${code}`, Charset: 'UTF-8' },
            Body: {
              Text: {
                Data: `Namaste!\n\nAapka E-Chowk login OTP code hai: ${code}\n\nYeh code 10 minute ke liye valid hai. Kisi ke saath share na karein.\n\n- Team E-Chowk`,
                Charset: 'UTF-8',
              },
              Html: {
                Data: `<div style="font-family:sans-serif;max-width:420px;margin:auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;">
                  <h2 style="margin:0 0 8px;color:#0f172a;">E-Chowk Login OTP</h2>
                  <p style="color:#475569;margin:0 0 16px;">Namaste! Apna login verify karne ke liye yeh 6-digit code daalein:</p>
                  <div style="font-size:28px;font-weight:700;letter-spacing:6px;padding:12px 16px;background:#f8fafc;border-radius:8px;text-align:center;color:#0f172a;">${code}</div>
                  <p style="color:#64748b;font-size:12px;margin:16px 0 0;">Yeh code 10 minute ke liye valid hai.</p>
                </div>`,
                Charset: 'UTF-8',
              },
            },
          },
        }),
      );
      return {
        success: true,
        message: `OTP sent to ${email} via Amazon SES`,
        channel: 'email',
      };
    } catch (err: any) {
      const msg = String(err?.message || err);
      console.warn('[SES Email OTP Error]', msg);
      if (msg.toLowerCase().includes('not verified')) {
        throw new BadRequestException(
          `SES Sandbox: ${email} is not verified yet in AWS SES. Use verified email or Google Sign-In.`,
        );
      }
      throw new BadRequestException('Could not send email OTP. Please try Continue with Google.');
    }
  }

  async verifyEmailOtp(rawEmail: string, otp: string) {
    const email = (rawEmail || '').trim().toLowerCase();
    let valid = false;

    try {
      const rows = (await this.userRepository.query(
        `SELECT code, expires_at FROM email_otps WHERE email = $1 LIMIT 1`,
        [email],
      )) as Array<{ code: string; expires_at: string }>;
      const row = rows?.[0];
      if (row && row.code === otp && new Date(row.expires_at).getTime() > Date.now()) {
        valid = true;
        await this.userRepository.query(`DELETE FROM email_otps WHERE email = $1`, [email]);
      }
    } catch {
      const cached = this.volatileEmailOtps.get(email);
      if (cached && cached.expiresAt > Date.now() && cached.code === otp) {
        valid = true;
        this.volatileEmailOtps.delete(email);
      }
    }

    if (!valid) {
      throw new UnauthorizedException('Invalid or expired Email OTP (अमान्य या समाप्त OTP)');
    }

    let user = await this.findByIdentity(email, null);
    if (!user) {
      const nameGuess = email.split('@')[0]?.replace(/[._-]+/g, ' ') || 'E-Chowk User';
      user = this.userRepository.create({
        email,
        full_name: nameGuess,
        role: 'worker',
        registration_source: 'email',
        is_available: true,
      });
    } else if (!user.email) {
      user.email = email;
    }
    user.phone_verified_at = new Date();
    user.last_seen_at = new Date();
    user.is_active = true;
    user = await this.userRepository.save(user);

    return {
      success: true,
      access_token: this.tokens.sign({ sub: user.id, role: user.role }),
      user: this.publicUser(user),
    };
  }

  async verifyGoogleLogin(dto: GoogleLoginDto) {
    const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
    if (!apiKey) {
      throw new BadRequestException('Google/Firebase backend verification is not configured');
    }

    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: dto.idToken }),
      },
    );

    const payload: any = await res.json().catch(() => null);
    const fbUser = payload?.users?.[0];
    if (!res.ok || !fbUser?.email) {
      throw new UnauthorizedException('Invalid or expired Google sign-in token');
    }

    const email = String(fbUser.email).trim().toLowerCase();
    const fbPhone = fbUser.phoneNumber ? this.normalizePhone(String(fbUser.phoneNumber)) : '';
    const displayName = String(fbUser.displayName || '').trim() || email.split('@')[0] || 'E-Chowk User';

    let user = await this.findByIdentity(email, fbPhone || null);
    if (!user) {
      user = this.userRepository.create({
        email,
        ...(fbPhone ? { phone_number: fbPhone } : {}),
        full_name: displayName,
        role: dto.role || 'worker',
        registration_source: 'google',
        is_available: true,
      });
    } else {
      if (!user.email) user.email = email;
      if (!user.phone_number && fbPhone) user.phone_number = fbPhone;
      if (!user.full_name || user.full_name === 'E-Chowk User') {
        user.full_name = displayName;
      }
    }

    user.phone_verified_at = new Date();
    user.last_seen_at = new Date();
    user.is_active = true;
    user = await this.userRepository.save(user);

    return {
      success: true,
      access_token: this.tokens.sign({ sub: user.id, role: user.role }),
      user: this.publicUser(user),
    };
  }

  async setRole(id: string, role: 'worker' | 'employer') {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.role === 'admin') {
      throw new BadRequestException('Admin role cannot be changed from this endpoint');
    }
    user.role = role;
    const saved = await this.userRepository.save(user);
    return {
      success: true,
      access_token: this.tokens.sign({ sub: saved.id, role: saved.role }),
      user: this.publicUser(saved),
    };
  }

  private normalizePhone(phone: string) {
    const raw = (phone || '').trim();
    if (!raw || raw.includes('@lid')) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10) return '+91' + digits;
    if (digits.length === 12 && digits.startsWith('91')) return '+' + digits;
    if (digits.length === 11 && digits.startsWith('1')) return '+' + digits;
    if (digits.length === 11 && digits.startsWith('0')) return '+91' + digits.slice(1);
    if (digits.length >= 10 && digits.length <= 13) return '+' + digits;
    return '';
  }

  private publicUser(user: User) {
    return { ...user, phone_verified: true };
  }
}
