import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Job } from './job.entity';
import { JobApplication } from './application.entity';
import { JobAssignment } from './assignment.entity';
import { CreateJobDto, SearchJobsDto } from './job.dto';
import { User } from '../auth/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class JobsService {
  constructor(
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    @InjectRepository(JobApplication) private readonly applications: Repository<JobApplication>,
    @InjectRepository(JobAssignment) private readonly assignments: Repository<JobAssignment>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  private async enrichJobs(jobs: Job[]) {
    if (!jobs.length) return [];
    const jobIds = jobs.map((j) => j.id);
    const employerIds = [...new Set(jobs.map((j) => j.employer_id).filter(Boolean))];
    const assignments = await this.assignments.find({ where: { job_id: In(jobIds) } });
    const assignmentByJob = new Map(assignments.map((a) => [a.job_id, a]));
    const workerIds = [...new Set(assignments.map((a) => a.worker_id).filter(Boolean))];
    const userIds = [...new Set([...employerIds, ...workerIds])];
    const users = userIds.length
      ? await this.users.find({
          select: ['id', 'full_name', 'phone_number', 'skill_category', 'rating', 'current_location'],
          where: { id: In(userIds) },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return jobs.map((job) => {
      const employer = userMap.get(job.employer_id);
      const assignment = assignmentByJob.get(job.id);
      const assignedWorker = assignment ? userMap.get(assignment.worker_id) : undefined;
      return {
        ...job,
        employer_name: employer?.full_name ?? null,
        employer_phone: employer?.phone_number ?? null,
        assigned_worker_id: assignment?.worker_id ?? null,
        assigned_worker_name: assignedWorker?.full_name ?? null,
        assigned_worker_phone: assignedWorker?.phone_number ?? null,
        assignment_status: assignment?.status ?? null,
      };
    });
  }

  private async enrichApplications(apps: JobApplication[]) {
    if (!apps.length) return [];
    const workerIds = [...new Set(apps.map((a) => a.worker_id).filter(Boolean))];
    const workers = workerIds.length
      ? await this.users.find({
          select: ['id', 'full_name', 'phone_number', 'skill_category', 'rating', 'current_location'],
          where: { id: In(workerIds) },
        })
      : [];
    const workerMap = new Map(workers.map((u) => [u.id, u]));
    return apps.map((app) => {
      const w = workerMap.get(app.worker_id);
      return {
        ...app,
        worker_name: w?.full_name ?? null,
        worker_phone: w?.phone_number ?? null,
        worker_skill: w?.skill_category ?? null,
        worker_rating: w?.rating ?? null,
        worker_location: w?.current_location ?? null,
      };
    });
  }

  async create(employerId: string, dto: CreateJobDto) {
    const employer = await this.users.findOne({ where: { id: employerId } });
    if (!employer || employer.role !== 'employer') throw new ForbiddenException('Employer role required');
    const description = dto.description
      ? (dto.title && !dto.description.includes(dto.title) ? `${dto.title} - ${dto.description}` : dto.description)
      : (dto.title ?? null);
    const job = this.jobs.create({
      employer_id: employerId,
      required_skill: dto.required_skill,
      description,
      location: dto.location,
      offered_wage: dto.offered_wage ?? null,
      duration_days: dto.duration_days ?? 1,
      starts_at: dto.starts_at ? new Date(dto.starts_at) : null,
      status: dto.status === 'draft' ? 'draft' : 'open',
    });
    const saved = await this.jobs.save(job);
    await this.audit.record(employerId, 'job.created', 'job', saved.id, { required_skill: saved.required_skill, location: saved.location });
    const candidates = await this.users.createQueryBuilder('user')
      .where('user.role = :role', { role: 'worker' })
      .andWhere('user.is_active = true AND user.is_available = true')
      .andWhere('LOWER(user.skill_category) LIKE LOWER(:skill)', { skill: '%' + saved.required_skill + '%' })
      .andWhere('(user.current_location IS NULL OR LOWER(user.current_location) LIKE LOWER(:location))', { location: '%' + saved.location + '%' })
      .take(25)
      .getMany();
    await Promise.all(candidates.map((worker) =>
      this.notifications.create(
        worker.id,
        'job_match',
        'New work near you',
        saved.required_skill + ' ka naya kaam ' + saved.location + ' mein available hai.',
      ),
    ));
    const [enriched] = await this.enrichJobs([saved]);
    return enriched;
  }

  async mine(employerId: string) {
    const rows = await this.jobs.find({ where: { employer_id: employerId }, order: { created_at: 'DESC' } });
    return this.enrichJobs(rows);
  }

  async myWork(workerId: string) {
    const assignments = await this.assignments.find({
      where: { worker_id: workerId },
      order: { assigned_at: 'DESC' },
    });
    if (!assignments.length) return [];
    const jobIds = assignments.map((a) => a.job_id);
    const jobs = await this.jobs.find({ where: { id: In(jobIds) } });
    const jobMap = new Map(jobs.map((j) => [j.id, j]));
    const ordered = jobIds.map((id) => jobMap.get(id)).filter((j): j is Job => Boolean(j));
    return this.enrichJobs(ordered);
  }

  async myApplications(workerId: string) {
    const apps = await this.applications.find({ where: { worker_id: workerId }, order: { applied_at: 'DESC' } });
    return apps;
  }

  async search(dto: SearchJobsDto) {
    const qb = this.jobs.createQueryBuilder('job').where('job.status = :status', { status: 'open' });
    if (dto.skill) qb.andWhere('LOWER(job.required_skill) LIKE LOWER(:skill)', { skill: '%' + dto.skill + '%' });
    if (dto.location) qb.andWhere('LOWER(job.location) LIKE LOWER(:location)', { location: '%' + dto.location + '%' });
    const rows = await qb.orderBy('job.created_at', 'DESC').take(dto.limit ?? 20).getMany();
    return this.enrichJobs(rows);
  }

  async get(id: string) {
    const job = await this.jobs.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    const [enriched] = await this.enrichJobs([job]);
    return enriched;
  }

  private async getEntity(id: string) {
    const job = await this.jobs.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }

  async apply(workerId: string, jobId: string) {
    const worker = await this.users.findOne({ where: { id: workerId } });
    if (!worker || worker.role !== 'worker') throw new ForbiddenException('Worker role required');
    const job = await this.getEntity(jobId);
    if (job.status !== 'open') throw new BadRequestException('Job is not open');

    const existing = await this.applications.findOne({ where: { job_id: jobId, worker_id: workerId } });
    if (existing) return existing;
    const application = await this.applications.save(this.applications.create({ job_id: jobId, worker_id: workerId, status: 'pending' }));
    await this.notifications.create(job.employer_id, 'job_application', 'New worker application', `${worker.full_name || 'A worker'} applied for your ${job.required_skill} job.`);
    await this.audit.record(workerId, 'job.application_created', 'job_application', application.id, { job_id: jobId });
    return application;
  }

  async applicationStatus(workerId: string, jobId: string) {
    const application = await this.applications.findOne({ where: { worker_id: workerId, job_id: jobId } });
    if (!application) throw new NotFoundException('Application not found');
    return application;
  }

  async listApplications(employerId: string, jobId: string) {
    const job = await this.getEntity(jobId);
    if (job.employer_id !== employerId) throw new ForbiddenException('Not your job');
    const apps = await this.applications.find({ where: { job_id: jobId }, order: { applied_at: 'DESC' } });
    return this.enrichApplications(apps);
  }

  async decide(employerId: string, applicationId: string, status: 'accepted' | 'rejected') {
    const saved = await this.dataSource.transaction(async (manager) => {
      const appRepo = manager.getRepository(JobApplication);
      const jobRepo = manager.getRepository(Job);
      const assignRepo = manager.getRepository(JobAssignment);

      const app = await appRepo.findOne({ where: { id: applicationId } });
      if (!app) throw new NotFoundException('Application not found');
      const job = await jobRepo.findOne({ where: { id: app.job_id } });
      if (!job) throw new NotFoundException('Job not found');
      if (job.employer_id !== employerId) throw new ForbiddenException('Not your job');

      if (app.status !== 'pending') {
        throw new BadRequestException(`Only pending applications can be updated (current: ${app.status})`);
      }

      if (status === 'accepted') {
        if (job.status !== 'open') throw new BadRequestException('Only open jobs can be assigned');
        const existingAssignment = await assignRepo.findOne({ where: { job_id: job.id } });
        if (existingAssignment) throw new BadRequestException('Job already assigned');
        const accepted = await appRepo.findOne({ where: { job_id: job.id, status: 'accepted' } });
        if (accepted) throw new BadRequestException('Job already assigned');

        app.status = 'accepted';
        job.status = 'assigned';
        await jobRepo.save(job);
        await assignRepo.save(assignRepo.create({
          job_id: job.id,
          worker_id: app.worker_id,
          application_id: app.id,
          status: 'assigned',
          started_at: null,
          completed_at: null,
        }));
        await appRepo
          .createQueryBuilder()
          .update(JobApplication)
          .set({ status: 'rejected' })
          .where('job_id = :jobId AND id != :id AND status = :status', { jobId: job.id, id: app.id, status: 'pending' })
          .execute();
      } else {
        app.status = 'rejected';
      }

      return appRepo.save(app);
    });

    await this.audit.record(employerId, 'job.application_decided', 'job_application', saved.id, { status });
    await this.notifications.create(
      saved.worker_id,
      'application_update',
      status === 'accepted' ? 'Job assigned to you!' : 'Application update',
      status === 'accepted' ? 'Your application was accepted. Open the job to start work.' : 'Your application was rejected.',
    );
    const [enriched] = await this.enrichApplications([saved]);
    return enriched;
  }

  async start(workerId: string, jobId: string) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const appRepo = manager.getRepository(JobApplication);
      const jobRepo = manager.getRepository(Job);
      const assignRepo = manager.getRepository(JobAssignment);

      const app = await appRepo.findOne({ where: { job_id: jobId, worker_id: workerId, status: 'accepted' } });
      if (!app) throw new ForbiddenException('Only the assigned worker can start this job');
      const job = await jobRepo.findOne({ where: { id: jobId } });
      if (!job) throw new NotFoundException('Job not found');
      if (job.status !== 'assigned') throw new BadRequestException(`Job must be assigned before starting (current: ${job.status})`);
      const assignment = await assignRepo.findOne({ where: { job_id: jobId, worker_id: workerId } });
      if (!assignment || assignment.status !== 'assigned') throw new ForbiddenException('Assignment is not startable');

      assignment.status = 'in_progress';
      assignment.started_at = new Date();
      job.status = 'in_progress';
      await assignRepo.save(assignment);
      return jobRepo.save(job);
    });

    await this.notifications.create(saved.employer_id, 'job_started', 'Job started', 'The assigned worker has started the job.');
    await this.audit.record(workerId, 'job.started', 'job', saved.id);
    const [enriched] = await this.enrichJobs([saved]);
    return enriched;
  }

  async complete(workerId: string, jobId: string) {
    const { savedApp, job } = await this.dataSource.transaction(async (manager) => {
      const appRepo = manager.getRepository(JobApplication);
      const jobRepo = manager.getRepository(Job);
      const assignRepo = manager.getRepository(JobAssignment);

      const app = await appRepo.findOne({ where: { job_id: jobId, worker_id: workerId, status: 'accepted' } });
      if (!app) throw new ForbiddenException('Only the assigned worker can complete this job');
      const jobEntity = await jobRepo.findOne({ where: { id: jobId } });
      if (!jobEntity) throw new NotFoundException('Job not found');
      if (jobEntity.status !== 'in_progress') throw new BadRequestException(`Job must be in progress before completion (current: ${jobEntity.status})`);
      const assignment = await assignRepo.findOne({ where: { job_id: jobId, worker_id: workerId } });
      if (!assignment || assignment.status !== 'in_progress') throw new ForbiddenException('Assignment is not completable');

      assignment.status = 'completed';
      assignment.completed_at = new Date();
      jobEntity.status = 'completed';
      app.status = 'completed';
      app.completed_at = new Date();
      await assignRepo.save(assignment);
      await jobRepo.save(jobEntity);
      const updatedApp = await appRepo.save(app);
      return { savedApp: updatedApp, job: jobEntity };
    });

    await this.notifications.create(job.employer_id, 'job_completed', 'Job completed', 'The assigned worker marked the job completed.');
    await this.audit.record(workerId, 'job.completed', 'job', job.id);
    return savedApp;
  }

  async cancel(employerId: string, jobId: string) {
    const { savedJob, assignedWorkerId } = await this.dataSource.transaction(async (manager) => {
      const jobRepo = manager.getRepository(Job);
      const appRepo = manager.getRepository(JobApplication);
      const assignRepo = manager.getRepository(JobAssignment);

      const job = await jobRepo.findOne({ where: { id: jobId } });
      if (!job) throw new NotFoundException('Job not found');
      if (job.employer_id !== employerId) throw new ForbiddenException('Not your job');
      if (!['draft', 'open', 'assigned'].includes(job.status)) {
        throw new BadRequestException(`Cannot cancel job in status "${job.status}"`);
      }

      job.status = 'cancelled';
      await jobRepo.save(job);

      const assignment = await assignRepo.findOne({ where: { job_id: job.id } });
      if (assignment && assignment.status === 'assigned') {
        assignment.status = 'cancelled';
        await assignRepo.save(assignment);
      }

      await appRepo
        .createQueryBuilder()
        .update(JobApplication)
        .set({ status: 'rejected' })
        .where('job_id = :jobId AND status = :status', { jobId: job.id, status: 'pending' })
        .execute();

      return { savedJob: job, assignedWorkerId: assignment?.worker_id ?? null };
    });

    if (assignedWorkerId) {
      await this.notifications.create(assignedWorkerId, 'job_cancelled', 'Job cancelled', 'The employer cancelled this job.');
    }
    await this.audit.record(employerId, 'job.cancelled', 'job', savedJob.id);
    const [enriched] = await this.enrichJobs([savedJob]);
    return enriched;
  }
}
