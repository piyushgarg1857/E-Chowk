import type { Job, JobApplication, Notification, Role, User } from "./data";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "https://api.15-207-205-202.sslip.io"
).replace(/\/+$/, "");
const SESSION_KEY = "echowk.session";

export interface ApiUser {
  id: string;
  role?: Role | null;
  [key: string]: unknown;
}
export interface Session {
  access_token: string;
  user: ApiUser;
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

type Listener = (session: Session | null) => void;
const listeners = new Set<Listener>();
export function onSessionChange(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function isProfileComplete(u?: ApiUser | null): boolean {
  if (!u) return false;
  if (u.role === "admin") return true;
  const name = String(u["full_name"] ?? "").trim();
  const loc = String(u["current_location"] ?? "").trim();
  const phone = String(u["phone_number"] ?? "").replace(/\D/g, "");
  const skill = String(u["skill_category"] ?? "").trim();
  if (!name || !loc || phone.length < 10) return false;
  if (u.role === "worker" && !skill) return false;
  return true;
}

export async function resizeImageToDataUrl(file: File, size = 256): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a JPG, PNG, or WebP image.");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Image must be smaller than 8 MB.");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Image processing unavailable."));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function setSession(session: Session | null) {
  if (typeof window === "undefined") return;
  if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(SESSION_KEY);
  listeners.forEach((fn) => fn(session));
}

function unwrap(body: unknown): unknown {
  if (body && typeof body === "object" && "success" in body && "data" in body)
    return (body as { data: unknown }).data;
  return body;
}
function errorMessage(body: unknown, status: number) {
  const b = body as { error?: { message?: string }; message?: string | string[] } | null;
  const msg = b?.error?.message ?? b?.message;
  if (Array.isArray(msg)) return msg.join(", ");
  return msg || `Request failed (${status})`;
}

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.auth !== false) {
    const token = getSession()?.access_token;
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : null,
    });
  } catch {
    throw new ApiError("E-Chowk server is unreachable. Please check your connection.", 0);
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    if (res.status === 401 && options.auth !== false && getSession()) {
      setSession(null);
      if (typeof window !== "undefined" && window.location.pathname !== "/login")
        window.location.assign("/login");
    }
    throw new ApiError(errorMessage(body, res.status), res.status);
  }
  return unwrap(body) as T;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") s.set(k, String(v));
  });
  const str = s.toString();
  return str ? `?${str}` : "";
};
const list = (v: unknown): Record<string, unknown>[] => {
  if (Array.isArray(v)) return v as Record<string, unknown>[];
  const o = v as Record<string, unknown> | null;
  for (const k of ["items", "data", "jobs", "workers", "notifications", "applications", "results"])
    if (o && Array.isArray(o[k])) return o[k] as Record<string, unknown>[];
  return [];
};
const pick = (o: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};
const str = (v: unknown, d = "") => (v === undefined || v === null ? d : String(v));
const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

export function toUser(o: Record<string, unknown>): User {
  return {
    id: str(o["id"]),
    role: (str(pick(o, "role"), "worker") as Role) || "worker",
    full_name: str(pick(o, "full_name", "fullName", "name"), ""),
    phone_number: str(pick(o, "phone_number", "phoneNumber", "phone")).replace(/^\+91/, ""),
    email: str(pick(o, "email")) || undefined,
    avatar_url: str(pick(o, "avatar_url", "avatarUrl", "photo_url")) || undefined,
    bio: str(pick(o, "bio")) || undefined,
    skill_category: str(pick(o, "skill_category", "skillCategory", "skill"), "—"),
    current_location: str(pick(o, "current_location", "currentLocation", "location"), "—"),
    daily_wage: num(pick(o, "daily_wage", "dailyWage")),
    is_available: Boolean(pick(o, "is_available", "isAvailable") ?? false),
    rating: num(pick(o, "rating", "average_rating", "averageRating")),
    source: (str(pick(o, "source", "registration_source"), "web") as User["source"]) || "web",
    experience: num(pick(o, "experience", "experience_years", "experienceYears")),
    distance: num(pick(o, "distance", "distance_km", "distanceKm")),
  };
}
export function toJob(o: Record<string, unknown>): Job {
  const employer = pick(o, "employer") as Record<string, unknown> | string | undefined;
  const requiredSkill = str(pick(o, "required_skill", "requiredSkill", "skill"), "General");
  const description = str(pick(o, "description"));
  const explicitTitle = str(pick(o, "title")).trim();
  const derivedTitle =
    explicitTitle ||
    (description.trim()
      ? description.trim().split(" - ")[0].slice(0, 60)
      : `${requiredSkill} work`);
  const employerName =
    str(pick(o, "employer_name", "employerName")) ||
    (typeof employer === "object" && employer
      ? str(pick(employer, "full_name", "fullName", "name"), "Employer")
      : str(employer, "Employer"));
  return {
    id: str(o["id"]),
    employer_id: str(pick(o, "employer_id", "employerId")),
    required_skill: requiredSkill,
    title: derivedTitle,
    description,
    location: str(pick(o, "location")),
    offered_wage: num(pick(o, "offered_wage", "offeredWage", "wage")),
    duration_days: num(pick(o, "duration_days", "durationDays"), 1),
    starts_at: str(pick(o, "starts_at", "startsAt", "start_date", "created_at", "createdAt")),
    status: (str(pick(o, "status"), "open").toLowerCase() as Job["status"]) || "open",
    employer: employerName,
    employer_phone: str(pick(o, "employer_phone", "employerPhone")) || undefined,
    assigned_worker_id: str(pick(o, "assigned_worker_id", "assignedWorkerId")) || undefined,
    assigned_worker_name: str(pick(o, "assigned_worker_name", "assignedWorkerName")) || undefined,
    assigned_worker_phone: str(pick(o, "assigned_worker_phone", "assignedWorkerPhone")) || undefined,
    distance: num(pick(o, "distance", "distance_km")),
  };
}
export function toApplication(o: Record<string, unknown>): JobApplication {
  return {
    id: str(o["id"]),
    job_id: str(pick(o, "job_id", "jobId")),
    worker_id: str(pick(o, "worker_id", "workerId")),
    status:
      (str(pick(o, "status"), "pending").toLowerCase() as JobApplication["status"]) || "pending",
    created_at: str(pick(o, "created_at", "createdAt", "applied_at", "appliedAt")),
    worker_name: str(pick(o, "worker_name", "workerName")) || undefined,
    worker_phone: str(pick(o, "worker_phone", "workerPhone")) || undefined,
    worker_skill: str(pick(o, "worker_skill", "workerSkill")) || undefined,
    worker_rating: pick(o, "worker_rating", "workerRating") !== undefined
      ? num(pick(o, "worker_rating", "workerRating"))
      : undefined,
    worker_location: str(pick(o, "worker_location", "workerLocation")) || undefined,
  };
}
export function toNotification(o: Record<string, unknown>): Notification {
  const t = str(pick(o, "type"), "job").toLowerCase();
  const created = str(pick(o, "created_at", "createdAt"));
  return {
    id: str(o["id"]),
    title: str(pick(o, "title"), "Update"),
    body: str(pick(o, "body", "message", "content")),
    type: (["job", "application", "voice", "payment", "rating"].find((k) => t.includes(k)) ??
      "job") as Notification["type"],
    read: Boolean(pick(o, "read", "is_read", "isRead") ?? pick(o, "read_at", "readAt")),
    time: created ? new Date(created).toLocaleString("en-IN") : "",
  };
}

export const api = {
  sendOtp: (phone: string, channel: "sms" | "whatsapp" = "sms") =>
    request<{ success: boolean; message: string; channel?: string; debugCode?: string }>("/auth/send-otp", {
      method: "POST",
      body: { phone, channel },
      auth: false,
    }),
  verifyOtp: (phone: string, otp: string) =>
    request<Session>("/auth/verify-otp", { method: "POST", body: { phone, otp }, auth: false }),
  firebaseLogin: (body: { phone: string; idToken?: string; role?: Role; fullName?: string }) =>
    request<Session>("/auth/firebase-login", { method: "POST", body, auth: false }),
  sendEmailOtp: (email: string) =>
    request<{ success: boolean; message: string; channel?: string }>("/auth/send-email-otp", {
      method: "POST",
      body: { email },
      auth: false,
    }),
  verifyEmailOtp: (email: string, otp: string) =>
    request<Session>("/auth/verify-email-otp", { method: "POST", body: { email, otp }, auth: false }),
  googleLogin: (body: { idToken: string; role?: Role }) =>
    request<Session>("/auth/google-login", { method: "POST", body, auth: false }),
  setRole: (role: Role) =>
    request<Partial<Session> & { user?: ApiUser }>("/auth/role", {
      method: "PATCH",
      body: { role },
    }),
  me: async () => toUser(await request<Record<string, unknown>>("/users/me")),
  jobs: async (p: { skill?: string; location?: string; limit?: number } = {}) =>
    list(await request(`/jobs${qs(p)}`)).map(toJob),
  job: async (id: string) =>
    toJob(await request<Record<string, unknown>>(`/jobs/${encodeURIComponent(id)}`)),
  createJob: async (body: Record<string, unknown>) =>
    toJob(await request<Record<string, unknown>>("/jobs", { method: "POST", body })),
  apply: (jobId: string) =>
    request<Record<string, unknown>>(`/jobs/${encodeURIComponent(jobId)}/applications`, {
      method: "POST",
      body: {},
    }),
  applications: async (jobId: string) =>
    list(await request(`/jobs/${encodeURIComponent(jobId)}/applications`)).map(toApplication),
  matchWorkers: async (p: { skill?: string; location?: string; limit?: number } = {}) =>
    list(await request(`/matching/workers${qs(p)}`)).map((w) => ({
      ...toUser((w["worker"] as Record<string, unknown>) ?? w),
      role: "worker" as Role,
    })),
  updateProfile: async (body: Record<string, unknown>) => toUser(await request<Record<string, unknown>>("/users/me", { method: "PATCH", body })),
  myJobs: async () => list(await request("/jobs/mine")).map(toJob),
  myWork: async () => list(await request("/jobs/my-work")).map(toJob),
  myApplications: async () => list(await request("/jobs/my-applications")).map(toApplication),
  decideApplication: (applicationId: string, status: "accepted" | "rejected") => request<Record<string, unknown>>("/jobs/applications/" + encodeURIComponent(applicationId), { method: "PATCH", body: { status } }).then(toApplication),
  startJob: (jobId: string) => request<Record<string, unknown>>("/jobs/" + encodeURIComponent(jobId) + "/start", { method: "POST" }).then(toJob),
  completeJob: (jobId: string) => request<Record<string, unknown>>("/jobs/" + encodeURIComponent(jobId) + "/complete", { method: "POST" }),
  cancelJob: (jobId: string) => request<Record<string, unknown>>("/jobs/" + encodeURIComponent(jobId) + "/cancel", { method: "POST" }).then(toJob),
  matchingJobs: async (limit = 20) => list(await request("/matching/jobs?limit=" + encodeURIComponent(limit))).map(toJob),
  matchingWorkersForJob: async (jobId: string) => list(await request("/matching/jobs/" + encodeURIComponent(jobId) + "/workers")).map((w) => ({ ...toUser(w), role: "worker" as Role })),
  agentMessage: (message: string) => request<{ reply: string; session_id: string }>("/agent/message", { method: "POST", body: { message } }),
  transcribeVoice: (audio_base64: string, mime_type: string) =>
    request<{ success: boolean; text: string }>("/voice/transcribe", {
      method: "POST",
      body: { audio_base64, mime_type },
    }),
  agentSessionMessage: (sessionId: string, message: string) => request<{ reply: string; session_id: string }>("/agent/sessions/" + encodeURIComponent(sessionId) + "/messages", { method: "POST", body: { message } }),
  payments: async () => list(await request("/payments")),
  createPayment: (body: { job_id: string; payee_id: string; amount: number; provider?: string }) => request<Record<string, unknown>>("/payments", { method: "POST", body }),
  confirmPayment: (id: string, provider_reference?: string) => request<Record<string, unknown>>("/payments/" + encodeURIComponent(id) + "/confirm", { method: "POST", body: { provider_reference } }),
  ratingsForUser: async (userId: string) => list(await request("/trust/users/" + encodeURIComponent(userId))),
  rateJob: (jobId: string, score: number, comment?: string) => request<Record<string, unknown>>("/trust/jobs/" + encodeURIComponent(jobId) + "/rating", { method: "POST", body: { score, comment } }),
  notifications: async () => list(await request("/notifications")).map(toNotification),
  markRead: (id: string) =>
    request(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }),
  markAllRead: () => request("/notifications/read-all", { method: "POST" }),
  adminOverview: () =>
    request<{
      users: number;
      workers: number;
      employers: number;
      admins: number;
      open_jobs: number;
      total_jobs: number;
      applications: number;
      ratings: number;
      audit_events: number;
      generated_at: string;
    }>("/admin/overview"),
  adminUsers: () => request<Record<string, unknown>[]>("/admin/users"),
  adminUpdateUser: (id: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
    }),
  adminDeleteUser: (id: string) =>
    request<{ success: boolean; id: string }>(`/admin/users/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  adminJobs: () => request<Record<string, unknown>[]>("/admin/jobs"),
  adminUpdateJob: (id: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/admin/jobs/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
    }),
  adminDeleteJob: (id: string) =>
    request<{ success: boolean; id: string }>(`/admin/jobs/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  adminAudit: () => request<Record<string, unknown>[]>("/admin/audit"),
};