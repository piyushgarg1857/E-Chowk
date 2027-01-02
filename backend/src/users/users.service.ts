import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../auth/user.entity';
import { UpdateProfileDto } from './profile.dto';

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async onModuleInit() {
    // Ensure new profile columns exist safely without requiring manual DDL
    try {
      await this.users.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS experience_years INT DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS wa_lid VARCHAR(64);
      `);
    } catch {
      // Non-fatal in case schema already matches or read-only test env
    }
  }

  normalizePhone(phone: string): string {
    const raw = (phone || '').trim();
    if (!raw || raw.includes('@lid')) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    // Reject WhatsApp LIDs (14-15 digit internal privacy IDs that don't start with 91+10 digits)
    if (digits.length === 10) return '+91' + digits;
    if (digits.length === 12 && digits.startsWith('91')) return '+' + digits;
    if (digits.length === 11 && digits.startsWith('1')) return '+' + digits;
    if (digits.length === 11 && digits.startsWith('0')) return '+91' + digits.slice(1);
    if (digits.length >= 10 && digits.length <= 13) return '+' + digits;
    return '';
  }

  async findByPhone(rawPhone: string) {
    const phone = this.normalizePhone(rawPhone);
    if (!phone) return null;
    return this.users.findOne({ where: { phone_number: phone } });
  }

  async findByWaLid(waLid: string) {
    const clean = (waLid || '').replace(/@lid$/i, '').replace(/\D/g, '');
    if (!clean) return null;
    return this.users.findOne({ where: { wa_lid: clean } });
  }

  async linkWaLid(userId: string, waLid: string) {
    const clean = (waLid || '').replace(/@lid$/i, '').replace(/\D/g, '');
    if (!clean) return;
    // Ensure one LID maps to only one active user
    await this.users.update({ wa_lid: clean }, { wa_lid: null });
    await this.users.update({ id: userId }, { wa_lid: clean });
  }

  async findOrCreateByPhone(rawPhone: string, source = 'voice') {
    const phone = this.normalizePhone(rawPhone);
    if (!phone) {
      throw new BadRequestException('Valid mobile number is required');
    }
    let user = await this.users.findOne({ where: { phone_number: phone } });
    if (!user) {
      user = await this.users.save(
        this.users.create({ phone_number: phone, role: 'worker', registration_source: source, is_available: true }),
      );
    }
    return user;
  }

  async getById(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.selfUser(user);
  }

  async update(id: string, dto: UpdateProfileDto) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    if (dto.phone_number !== undefined) {
      const trimmed = dto.phone_number.trim();
      if (trimmed === '') {
        user.phone_number = null;
      } else {
        const digits = trimmed.replace(/\D/g, '');
        if (digits.length < 10) {
          throw new BadRequestException('Please enter a valid 10-digit mobile number');
        }
        const normalized = this.normalizePhone(trimmed);
        const existing = await this.users.findOne({ where: { phone_number: normalized } });
        if (existing && existing.id !== user.id) {
          throw new ConflictException('This mobile number is already linked to another account');
        }
        user.phone_number = normalized;
      }
    }

    if (dto.avatar_url !== undefined) {
      const url = dto.avatar_url.trim();
      if (url === '') {
        user.avatar_url = null;
      } else if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url) || /^https?:\/\//i.test(url)) {
        user.avatar_url = url;
      } else {
        throw new BadRequestException('Invalid profile photo format. Use JPG, PNG, or WebP.');
      }
    }

    if (dto.full_name !== undefined) user.full_name = dto.full_name.trim();
    if (dto.skill_category !== undefined) user.skill_category = dto.skill_category.trim();
    if (dto.daily_wage !== undefined) user.daily_wage = dto.daily_wage;
    if (dto.is_available !== undefined) user.is_available = dto.is_available;
    if (dto.current_location !== undefined) user.current_location = dto.current_location.trim();
    if (dto.bio !== undefined) user.bio = dto.bio.trim();
    if (dto.experience_years !== undefined) user.experience_years = dto.experience_years;
    if (dto.role !== undefined && user.role !== 'admin') user.role = dto.role;

    return this.selfUser(await this.users.save(user));
  }

  async setRole(id: string, role: 'worker' | 'employer') {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    user.role = role;
    return this.selfUser(await this.users.save(user));
  }

  publicUser(user: User) {
    const { phone_number, ...safe } = user;
    return { ...safe, phone_verified: true };
  }

  private selfUser(user: User) {
    return { ...user, phone_verified: true };
  }
}
