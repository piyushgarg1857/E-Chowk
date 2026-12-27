import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { User } from '../auth/user.entity';
import { Job } from '../jobs/job.entity';
import { JobApplication } from '../jobs/application.entity';
import { Rating } from '../trust/rating.entity';
import { AuditEvent } from '../audit/audit.entity';

class AdminUpdateUserDto {
  @IsOptional() @IsString() @MaxLength(100) full_name?: string;
  @IsOptional() @IsIn(['worker', 'employer', 'admin']) role?: 'worker' | 'employer' | 'admin';
  @IsOptional() @IsString() @MaxLength(50) skill_category?: string;
  @IsOptional() @IsString() @MaxLength(200) current_location?: string;
  @IsOptional() @IsNumber() @Min(0) daily_wage?: number;
  @IsOptional() @IsBoolean() is_available?: boolean;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

class AdminUpdateJobDto {
  @IsOptional() @IsString() @MaxLength(50) required_skill?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
  @IsOptional() @IsNumber() @Min(0) offered_wage?: number;
  @IsOptional() @IsNumber() @Min(1) duration_days?: number;
  @IsOptional()
  @IsIn(['draft', 'open', 'assigned', 'in_progress', 'completed', 'cancelled'])
  status?: 'draft' | 'open' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
}

@Controller('admin')
@UseGuards(AuthGuard)
export class AdminController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    @InjectRepository(JobApplication) private readonly applications: Repository<JobApplication>,
    @InjectRepository(Rating) private readonly ratings: Repository<Rating>,
    @InjectRepository(AuditEvent) private readonly audit: Repository<AuditEvent>,
  ) {}

  private ensureAdmin(user: { role?: string }) {
    if (user?.role !== 'admin') throw new ForbiddenException('Admin role required');
  }

  @Get('overview')
  async overview(@Req() req: any) {
    this.ensureAdmin(req.user);
    const [users, workers, employers, admins, activeJobs, allJobs, applications, ratings, auditEvents] =
      await Promise.all([
        this.users.count(),
        this.users.count({ where: { role: 'worker', is_active: true } }),
        this.users.count({ where: { role: 'employer', is_active: true } }),
        this.users.count({ where: { role: 'admin' } }),
        this.jobs.count({ where: { status: 'open' } }),
        this.jobs.count(),
        this.applications.count(),
        this.ratings.count(),
        this.audit.count(),
      ]);
    return {
      users,
      workers,
      employers,
      admins,
      open_jobs: activeJobs,
      total_jobs: allJobs,
      applications,
      ratings,
      audit_events: auditEvents,
      generated_at: new Date().toISOString(),
    };
  }

  @Get('jobs')
  jobsList(@Req() req: any) {
    this.ensureAdmin(req.user);
    return this.jobs.find({ order: { created_at: 'DESC' }, take: 200 });
  }

  @Patch('jobs/:id')
  async updateJob(@Req() req: any, @Param('id') id: string, @Body() dto: AdminUpdateJobDto) {
    this.ensureAdmin(req.user);
    const job = await this.jobs.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    Object.assign(job, dto);
    const saved = await this.jobs.save(job);
    await this.audit.save(
      this.audit.create({
        actor_user_id: req.user.sub,
        action: 'admin.job.updated',
        entity_type: 'job',
        entity_id: id,
        metadata: dto as Record<string, any>,
      }),
    );
    return saved;
  }

  @Delete('jobs/:id')
  async deleteJob(@Req() req: any, @Param('id') id: string) {
    this.ensureAdmin(req.user);
    const job = await this.jobs.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    await this.jobs.remove(job);
    await this.audit.save(
      this.audit.create({
        actor_user_id: req.user.sub,
        action: 'admin.job.deleted',
        entity_type: 'job',
        entity_id: id,
        metadata: { skill: job.required_skill, location: job.location },
      }),
    );
    return { success: true, id };
  }

  @Get('users')
  usersList(@Req() req: any) {
    this.ensureAdmin(req.user);
    return this.users.find({
      select: [
        'id',
        'phone_number',
        'email',
        'full_name',
        'role',
        'skill_category',
        'daily_wage',
        'is_available',
        'rating',
        'current_location',
        'registration_source',
        'is_active',
        'created_at',
      ],
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  @Patch('users/:id')
  async updateUser(@Req() req: any, @Param('id') id: string, @Body() dto: AdminUpdateUserDto) {
    this.ensureAdmin(req.user);
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    Object.assign(user, dto);
    const saved = await this.users.save(user);
    await this.audit.save(
      this.audit.create({
        actor_user_id: req.user.sub,
        action: 'admin.user.updated',
        entity_type: 'user',
        entity_id: id,
        metadata: dto as Record<string, any>,
      }),
    );
    return saved;
  }

  @Delete('users/:id')
  async deleteUser(@Req() req: any, @Param('id') id: string) {
    this.ensureAdmin(req.user);
    if (req.user.sub === id) {
      throw new BadRequestException('You cannot delete your own admin account');
    }
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    await this.users.remove(user);
    await this.audit.save(
      this.audit.create({
        actor_user_id: req.user.sub,
        action: 'admin.user.deleted',
        entity_type: 'user',
        entity_id: id,
        metadata: { email: user.email, phone_number: user.phone_number, role: user.role },
      }),
    );
    return { success: true, id };
  }

  @Get('audit')
  auditList(@Req() req: any) {
    this.ensureAdmin(req.user);
    return this.audit.find({ order: { created_at: 'DESC' }, take: 100 });
  }
}
