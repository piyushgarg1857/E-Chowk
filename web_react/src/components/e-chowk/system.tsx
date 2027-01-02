import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  UsersRound,
  BriefcaseBusiness,
  BrainCircuit,
  ShieldCheck,
  Phone,
  Smartphone,
  Globe,
  MessageCircle,
  ArrowRight,
  Activity,
  ScrollText,
  Check,
  LockKeyhole,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  AppShell,
  PageHeading,
  Stat,
  Pill,
  IconBox,
  ArchitectureStrip,
  SiteHeader,
  SiteFooter,
  DemoNote,
} from "./shared";
import { api, ApiError, getSession, onSessionChange } from "@/lib/e-chowk/api";
import { rupees, dateLabel, skills, type Role, type JobStatus } from "@/lib/e-chowk/data";
import { toast } from "sonner";
export function ArchitecturePage() {
  return (
    <>
      <SiteHeader />
      <main className="container architecture-page">
        <div className="architecture-hero">
          <Pill>THE E-CHOWK PLATFORM</Pill>
          <h1>Many channels. One connected Chowk.</h1>
          <p>
            Built around the real Flutter + NestJS + PostgreSQL architecture. This web experience is
            a product prototype, not a replacement for the existing project.
          </p>
        </div>
        <div className="architecture-flow">
          <ArchitectureStrip large />
        </div>
        <div className="notice mb-8">
          <ShieldCheck />
          <span>
            <strong>The golden rule:</strong> LLM decides what the user means. Backend decides what
            the system is allowed to do. The LLM never accesses SQL or bypasses authorization.
          </span>
        </div>
        <div className="grid-2">
          <section className="panel">
            <h3>From conversation to safe action</h3>
            <div className="mt-4">
              {[
                "User speaks or types across a channel",
                "STT / text enters the AI agent",
                "Context and user memory inform intent",
                "Agent selects a defined marketplace tool",
                "NestJS validates identity, role, and permissions",
                "Marketplace performs an authorized database action",
                "Tool result returns to the AI agent",
                "AI responds through TTS or text",
              ].map((s, i) => (
                <div className="flow-step" key={s}>
                  <span className="step-number">{i + 1}</span>
                  <span>{s}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="panel">
            <h3>One identity, across every channel</h3>
            <div className="mt-4">
              {[
                {
                  icon: Phone,
                  title: "Phone AI",
                  text: "Twilio & Hindi voice flow prototypes",
                  status: "Prototype",
                },
                {
                  icon: Smartphone,
                  title: "Flutter mobile app",
                  text: "Existing worker and employer screens",
                  status: "Existing project",
                },
                {
                  icon: Globe,
                  title: "Responsive web",
                  text: "This interactive UI/product demo",
                  status: "UI prototype",
                },
                {
                  icon: MessageCircle,
                  title: "WhatsApp",
                  text: "Later channel, same identity and marketplace",
                  status: "Coming soon",
                },
              ].map((c) => (
                <div className="list-row" key={c.title}>
                  <IconBox>
                    <c.icon />
                  </IconBox>
                  <div className="list-row-content">
                    <h4>{c.title}</h4>
                    <p>{c.text}</p>
                  </div>
                  <Pill tone={c.status === "Coming soon" ? "warm" : "neutral"}>{c.status}</Pill>
                </div>
              ))}
            </div>
            <hr className="rule" />
            <h3>Trust & safety</h3>
            <p className="small muted mt-3">
              Phone OTP identity, explicit role permissions, backend input validation, and an audit
              trail. Consequential actions always require user confirmation.
            </p>
          </section>
        </div>
        <section className="home-section">
          <div className="section-title">
            <div>
              <h2>Aligned with the real data model.</h2>
              <p>These canonical entities shape the mock records and service boundaries.</p>
            </div>
          </div>
          <div className="footer-badges">
            {[
              "users",
              "otp_sessions",
              "jobs",
              "job_applications",
              "audit_events",
              "agent_conversations",
              "notifications",
              "ratings",
              "payments",
            ].map((e) => (
              <Pill key={e} tone="neutral">
                {e}
              </Pill>
            ))}
          </div>
          <div className="grid-3 mt-7">
            {[
              {
                title: "Existing project foundation",
                text: "Flutter mobile application, NestJS backend, PostgreSQL entities, phone OTP authentication, and worker/employer screens.",
              },
              {
                title: "Prototype integrations",
                text: "Twilio voice, Groq LLM, and Hindi voice flows are repository prototypes. This UI does not connect to them.",
              },
              {
                title: "Coming soon",
                text: "WhatsApp, advanced matching, production payments, production AI tool calling, and production observability.",
              },
            ].map((c) => (
              <div key={c.title} className="benefit-item">
                <h3>{c.title}</h3>
                <p>{c.text}</p>
              </div>
            ))}
          </div>
          <div className="action-row mt-8">
            <Button asChild>
              <Link to="/admin">
                Explore system demo <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href="https://github.com/piyushgarg1857/E-Chowk" target="_blank" rel="noreferrer">
                View GitHub repository ↗
              </a>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
const tabs = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/jobs", label: "Jobs" },
  { to: "/admin/ai-logs", label: "AI Logs" },
  { to: "/admin/audit", label: "Audit" },
  { to: "/admin/system", label: "System" },
] as const;
interface AdminOverview {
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
}

interface AdminUserRow {
  id: string;
  phone_number?: string | null;
  email?: string | null;
  full_name?: string | null;
  role: Role;
  skill_category?: string | null;
  daily_wage?: number | string | null;
  is_available?: boolean;
  rating?: number | string | null;
  current_location?: string | null;
  registration_source?: string | null;
  is_active?: boolean;
  created_at?: string;
}

interface AdminJobRow {
  id: string;
  employer_id?: string | null;
  required_skill?: string | null;
  description?: string | null;
  location?: string | null;
  offered_wage?: number | string | null;
  duration_days?: number | string | null;
  status: JobStatus;
  created_at?: string;
}

interface AdminAuditRow {
  id: string;
  actor_user_id?: string | null;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
}

const JOB_STATUSES: JobStatus[] = [
  "draft",
  "open",
  "assigned",
  "in_progress",
  "completed",
  "cancelled",
];

export function AdminPage({ section = "overview" }: { section?: string }) {
  const [session, setSessionState] = useState(() => getSession());
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [jobs, setJobs] = useState<AdminJobRow[]>([]);
  const [auditRows, setAuditRows] = useState<AdminAuditRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sortBy, setSortBy] = useState<
    "newest" | "name" | "email" | "phone" | "role" | "missing_phone"
  >("newest");

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [userForm, setUserForm] = useState({
    full_name: "",
    role: "worker" as Role,
    skill_category: "",
    current_location: "",
    daily_wage: "",
    is_available: true,
    is_active: true,
  });
  const [savingUser, setSavingUser] = useState(false);

  // Edit job modal state
  const [editingJob, setEditingJob] = useState<AdminJobRow | null>(null);
  const [jobForm, setJobForm] = useState({
    required_skill: "",
    location: "",
    offered_wage: "",
    duration_days: "1",
    status: "open" as JobStatus,
    description: "",
  });
  const [savingJob, setSavingJob] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "user" | "job";
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onSessionChange((s) => setSessionState(s));
    return () => {
      unsub();
    };
  }, []);

  const isAdmin = session?.user?.role === "admin";
  const currentUserId = session?.user?.id ?? "";

  const loadData = useCallback(
    async (silent = false) => {
      if (!isAdmin) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [ov, us, js, au] = await Promise.all([
          api.adminOverview(),
          api.adminUsers(),
          api.adminJobs(),
          api.adminAudit(),
        ]);
        setOverview(ov);
        setUsers(us as unknown as AdminUserRow[]);
        setJobs(js as unknown as AdminJobRow[]);
        setAuditRows(au as unknown as AdminAuditRow[]);
        if (silent) toast.success("Live AWS RDS data refreshed");
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : "Could not load admin data from server.";
        setError(msg);
        if (silent) toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    setQuery("");
    setFilter("all");
  }, [section]);

  const openEditUser = (u: AdminUserRow) => {
    setEditingUser(u);
    setUserForm({
      full_name: u.full_name ?? "",
      role: u.role,
      skill_category: u.skill_category ?? "",
      current_location: u.current_location ?? "",
      daily_wage: u.daily_wage !== null && u.daily_wage !== undefined ? String(u.daily_wage) : "",
      is_available: Boolean(u.is_available),
      is_active: u.is_active !== false,
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingUser(true);
    try {
      const payload: Record<string, unknown> = {
        full_name: userForm.full_name.trim(),
        role: userForm.role,
        skill_category: userForm.skill_category.trim(),
        current_location: userForm.current_location.trim(),
        is_available: userForm.is_available,
        is_active: userForm.is_active,
      };
      if (userForm.daily_wage.trim() !== "") {
        const n = Number(userForm.daily_wage);
        if (!Number.isFinite(n) || n < 0) {
          toast.error("Please enter a valid daily wage");
          setSavingUser(false);
          return;
        }
        payload.daily_wage = n;
      }
      await api.adminUpdateUser(editingUser.id, payload);
      toast.success("User updated in database");
      setEditingUser(null);
      await loadData(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update user");
    } finally {
      setSavingUser(false);
    }
  };

  const openEditJob = (j: AdminJobRow) => {
    setEditingJob(j);
    setJobForm({
      required_skill: j.required_skill ?? "",
      location: j.location ?? "",
      offered_wage:
        j.offered_wage !== null && j.offered_wage !== undefined ? String(j.offered_wage) : "",
      duration_days:
        j.duration_days !== null && j.duration_days !== undefined ? String(j.duration_days) : "1",
      status: j.status,
      description: j.description ?? "",
    });
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    setSavingJob(true);
    try {
      const payload: Record<string, unknown> = {
        required_skill: jobForm.required_skill.trim(),
        location: jobForm.location.trim(),
        status: jobForm.status,
        description: jobForm.description.trim(),
      };
      if (jobForm.offered_wage.trim() !== "") {
        const n = Number(jobForm.offered_wage);
        if (!Number.isFinite(n) || n < 0) {
          toast.error("Please enter a valid offered wage");
          setSavingJob(false);
          return;
        }
        payload.offered_wage = n;
      }
      if (jobForm.duration_days.trim() !== "") {
        const d = Number(jobForm.duration_days);
        if (!Number.isFinite(d) || d < 1) {
          toast.error("Duration must be at least 1 day");
          setSavingJob(false);
          return;
        }
        payload.duration_days = d;
      }
      await api.adminUpdateJob(editingJob.id, payload);
      toast.success("Job updated in database");
      setEditingJob(null);
      await loadData(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update job");
    } finally {
      setSavingJob(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "user") {
        await api.adminDeleteUser(deleteTarget.id);
        toast.success("User deleted from database");
      } else {
        await api.adminDeleteJob(deleteTarget.id);
        toast.success("Job deleted from database");
      }
      setDeleteTarget(null);
      await loadData(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const title =
    section === "overview"
      ? "Platform overview"
      : section === "ai-logs"
        ? "AI & admin logs"
        : section === "audit"
          ? "Audit events"
          : section === "system"
            ? "System & architecture"
            : section === "users"
              ? "Marketplace users"
              : "Marketplace jobs";

  const filteredUsers = users
    .filter((u) => {
      const matchesRole = filter === "all" || u.role === filter;
      const hay =
        `${u.full_name ?? ""} ${u.email ?? ""} ${u.phone_number ?? ""} ${u.skill_category ?? ""} ${u.current_location ?? ""}`.toLowerCase();
      return matchesRole && hay.includes(query.toLowerCase());
    })
    .sort((a, b) => {
      if (sortBy === "name") return (a.full_name ?? "").localeCompare(b.full_name ?? "");
      if (sortBy === "email") return (a.email ?? "zzz").localeCompare(b.email ?? "zzz");
      if (sortBy === "phone") return (a.phone_number ?? "zzz").localeCompare(b.phone_number ?? "zzz");
      if (sortBy === "role") return a.role.localeCompare(b.role);
      if (sortBy === "missing_phone") {
        const am = a.phone_number ? 1 : 0;
        const bm = b.phone_number ? 1 : 0;
        if (am !== bm) return am - bm;
      }
      return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
    });

  const filteredJobs = jobs.filter((j) => {
    const matchesStatus = filter === "all" || j.status === filter;
    const hay =
      `${j.required_skill ?? ""} ${j.description ?? ""} ${j.location ?? ""} ${j.id}`.toLowerCase();
    return matchesStatus && hay.includes(query.toLowerCase());
  });

  return (
    <AppShell area="admin">
      <PageHeading
        title={title}
        hindi="Live AWS RDS management console — edit and verify users, jobs, and audit logs."
        action={
          isAdmin ? (
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void loadData(true)}
            >
              <RefreshCw className={loading ? "animate-spin" : ""} />
              {loading ? "Refreshing..." : "Refresh live data"}
            </Button>
          ) : undefined
        }
      />
      <nav className="admin-tabs">
        {tabs.map((t) => (
          <Link key={t.to} to={t.to} activeOptions={{ exact: true }}>
            {t.label}
          </Link>
        ))}
      </nav>

      {!isAdmin ? (
        <section className="panel mt-6">
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <IconBox>
              <LockKeyhole />
            </IconBox>
            <div>
              <h2>Admin login required</h2>
              <p className="small muted mt-2 max-w-md">
                {session?.user
                  ? `You are signed in with role "${session.user.role ?? "user"}". Please sign out and sign in with your admin account (piyushgarg8764@gmail.com) to view and edit live AWS RDS users & jobs.`
                  : "Sign in with your admin Google account (piyushgarg8764@gmail.com) to manage live users, jobs, and audit events."}
              </p>
            </div>
            <div className="action-row">
              <Button asChild>
                <Link to="/login">
                  Go to login <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <DemoNote>
            Connected live to AWS RDS PostgreSQL ({overview?.users ?? users.length} users ·{" "}
            {overview?.total_jobs ?? jobs.length} jobs ·{" "}
            {overview?.audit_events ?? auditRows.length} audit events). Changes apply immediately.
          </DemoNote>

          {error && (
            <div className="notice mt-4">
              <LockKeyhole />
              <span className="flex-1">{error}</span>
              <Button variant="outline" size="sm" onClick={() => void loadData(true)}>
                Retry
              </Button>
            </div>
          )}

          {section === "overview" ? (
            <>
              <div className="stats-row mt-6">
                <Stat
                  label="Marketplace users"
                  value={overview?.users ?? users.length}
                  note={`${overview?.workers ?? 0} workers · ${overview?.employers ?? 0} employers`}
                  icon={<UsersRound />}
                />
                <Stat
                  label="Open / total jobs"
                  value={`${overview?.open_jobs ?? 0} / ${overview?.total_jobs ?? jobs.length}`}
                  note="Live in AWS RDS"
                  icon={<BriefcaseBusiness />}
                />
                <Stat
                  label="Applications"
                  value={overview?.applications ?? 0}
                  note="Verified DB records"
                  icon={<ScrollText />}
                />
                <Stat
                  label="Audit events"
                  value={overview?.audit_events ?? auditRows.length}
                  note={`${overview?.ratings ?? 0} ratings logged`}
                  icon={<BrainCircuit />}
                />
              </div>
              <div className="grid-2">
                <section className="panel">
                  <div className="panel-title">
                    <h3>Users by role</h3>
                    <Pill tone="success">Live RDS</Pill>
                  </div>
                  {[
                    {
                      role: "Worker",
                      count: overview?.workers ?? users.filter((u) => u.role === "worker").length,
                      note: "Active worker accounts",
                      icon: UsersRound,
                    },
                    {
                      role: "Employer",
                      count:
                        overview?.employers ?? users.filter((u) => u.role === "employer").length,
                      note: "Active employer accounts",
                      icon: BriefcaseBusiness,
                    },
                    {
                      role: "Admin",
                      count: overview?.admins ?? users.filter((u) => u.role === "admin").length,
                      note: "Full management access",
                      icon: ShieldCheck,
                    },
                  ].map((r) => (
                    <div className="list-row" key={r.role}>
                      <IconBox>
                        <r.icon />
                      </IconBox>
                      <div className="list-row-content">
                        <h4>{r.role}</h4>
                        <p>{r.note}</p>
                      </div>
                      <strong className="text-lg text-primary">{r.count}</strong>
                    </div>
                  ))}
                  <div className="action-row mt-4">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/admin/users">
                        Manage users <ArrowRight />
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link to="/admin/jobs">
                        Manage jobs <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-title">
                    <h3>System health</h3>
                    <Pill tone="success">AWS Live</Pill>
                  </div>
                  <HealthRows />
                </section>
              </div>
              <section className="panel mt-6">
                <div className="panel-title">
                  <h3>Recent audit & admin activity</h3>
                  <Link to="/admin/audit" className="text-link">
                    All logs <ArrowRight />
                  </Link>
                </div>
                <AuditTable rows={auditRows.slice(0, 10)} loading={loading} />
              </section>
              <div className="grid-3 mt-6">
                <div className="panel">
                  <IconBox tone="green">
                    <ShieldCheck />
                  </IconBox>
                  <h3 className="mt-4">Role-based access</h3>
                  <p className="small muted mt-2">
                    Only verified admin JWTs can read, edit, or delete records here.
                  </p>
                </div>
                <div className="panel">
                  <IconBox>
                    <Activity />
                  </IconBox>
                  <h3 className="mt-4">Last synced</h3>
                  <p className="small muted mt-2">
                    {overview?.generated_at
                      ? new Date(overview.generated_at).toLocaleString("en-IN")
                      : "Waiting for sync"}
                  </p>
                </div>
                <div className="panel">
                  <IconBox tone="orange">
                    <BriefcaseBusiness />
                  </IconBox>
                  <h3 className="mt-4">Direct editing</h3>
                  <p className="small muted mt-2">
                    Open Users or Jobs tabs to edit roles, skills, wages, or remove invalid rows.
                  </p>
                </div>
              </div>
            </>
          ) : section === "users" ? (
            <>
              <div className="filters">
                <label className="filter-search">
                  <Search />
                  <input
                    aria-label="Search users"
                    className="filter-input"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name, email, phone, skill, or city"
                  />
                </label>
                <select
                  className="filter-input"
                  aria-label="Filter user role"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All roles</option>
                  <option value="worker">Worker</option>
                  <option value="employer">Employer</option>
                  <option value="admin">Admin</option>
                </select>
                <select
                  className="filter-input"
                  aria-label="Sort users"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="missing_phone">Sort: Missing Mobile First</option>
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="email">Sort: Email (A–Z)</option>
                  <option value="phone">Sort: Mobile Number</option>
                  <option value="role">Sort: Role</option>
                </select>
              </div>
              <div className="panel table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>USER</th>
                      <th>EMAIL</th>
                      <th>MOBILE</th>
                      <th>ROLE</th>
                      <th>LOCATION</th>
                      <th>SKILL / WAGE</th>
                      <th>SOURCE</th>
                      <th>STATUS</th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <strong>{u.full_name || "Unnamed user"}</strong>
                        </td>
                        <td>
                          <span className="small">{u.email || "—"}</span>
                        </td>
                        <td>
                          {u.phone_number ? (
                            <span className="small font-medium">{u.phone_number}</span>
                          ) : (
                            <Pill tone="warm">Missing</Pill>
                          )}
                        </td>
                        <td>
                          <Pill tone={u.role === "admin" ? "warm" : ""}>{u.role}</Pill>
                        </td>
                        <td>{u.current_location || "—"}</td>
                        <td>
                          <div>{u.skill_category || "—"}</div>
                          <small>
                            {u.daily_wage ? `${rupees(Number(u.daily_wage))}/day` : "No wage set"}
                          </small>
                        </td>
                        <td>{u.registration_source || "—"}</td>
                        <td>
                          <Pill tone={u.is_active === false ? "warm" : u.is_available ? "success" : "neutral"}>
                            {u.is_active === false
                              ? "Inactive"
                              : u.is_available
                                ? "Available"
                                : "Busy"}
                          </Pill>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Edit ${u.full_name || "user"}`}
                              onClick={() => openEditUser(u)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={u.id === currentUserId}
                              aria-label={`Delete ${u.full_name || "user"}`}
                              title={
                                u.id === currentUserId
                                  ? "Cannot delete your own admin account"
                                  : "Delete user"
                              }
                              onClick={() =>
                                setDeleteTarget({
                                  type: "user",
                                  id: u.id,
                                  label: u.full_name || u.email || u.phone_number || u.id,
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {loading && filteredUsers.length === 0 && (
                  <div className="empty-state">Loading users from AWS RDS...</div>
                )}
                {!loading && filteredUsers.length === 0 && (
                  <div className="empty-state">No users match this filter.</div>
                )}
              </div>
            </>
          ) : section === "jobs" ? (
            <>
              <div className="filters">
                <label className="filter-search">
                  <Search />
                  <input
                    className="filter-input"
                    aria-label="Search admin jobs"
                    placeholder="Search skill, description, or location"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <select
                  className="filter-input"
                  aria-label="Filter job status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  {JOB_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div className="panel table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>JOB</th>
                      <th>WAGE / DAY</th>
                      <th>DAYS</th>
                      <th>CREATED</th>
                      <th>STATUS</th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredJobs.map((j) => (
                      <tr key={j.id}>
                        <td>
                          <Link to="/jobs/$jobId" params={{ jobId: j.id }}>
                            <strong>{j.required_skill || "General job"}</strong>
                            <small>
                              {j.location || "—"}
                              {j.description ? ` · ${j.description.slice(0, 60)}` : ""}
                            </small>
                          </Link>
                        </td>
                        <td>{j.offered_wage ? rupees(Number(j.offered_wage)) : "—"}</td>
                        <td>{j.duration_days ?? 1}d</td>
                        <td>{j.created_at ? dateLabel(j.created_at) : "—"}</td>
                        <td>
                          <Pill tone={j.status === "open" ? "success" : "neutral"}>
                            {j.status.replace("_", " ")}
                          </Pill>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Edit job ${j.required_skill || j.id}`}
                              onClick={() => openEditJob(j)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Delete job ${j.required_skill || j.id}`}
                              onClick={() =>
                                setDeleteTarget({
                                  type: "job",
                                  id: j.id,
                                  label: `${j.required_skill || "Job"} (${j.location || j.id})`,
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {loading && filteredJobs.length === 0 && (
                  <div className="empty-state">Loading jobs from AWS RDS...</div>
                )}
                {!loading && filteredJobs.length === 0 && (
                  <div className="empty-state">No jobs in this state.</div>
                )}
              </div>
            </>
          ) : section === "ai-logs" || section === "audit" ? (
            <>
              <section className="panel mt-6">
                <div className="panel-title">
                  <h3>
                    {section === "audit"
                      ? "Live database audit trail"
                      : "AI & admin execution logs"}
                  </h3>
                  <Pill tone="success">Live RDS ({auditRows.length})</Pill>
                </div>
                <AuditTable rows={auditRows} loading={loading} />
              </section>
              <div className="notice mt-6">
                <ShieldCheck />
                <span>
                  Every admin edit/delete and backend action is recorded in PostgreSQL{" "}
                  <code>audit_events</code>. No SQL is exposed to the LLM.
                </span>
              </div>
              <section className="panel mt-6">
                <h3>Validation rules enforced by the API</h3>
                <div className="grid-3 mt-5">
                  {[
                    "Worker applies only to an open job.",
                    "Employer reviews only owned job requests.",
                    "Profile edits apply only to the current identity.",
                    "Duplicate applications are rejected.",
                    "Admin role is verified on every /admin/* request.",
                    "Admins cannot delete their own active account.",
                  ].map((r) => (
                    <div key={r} className="flex-row small">
                      <Check className="h-4 w-4 text-success shrink-0" />
                      {r}
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              <div className="grid-2 mt-6">
                <section className="panel">
                  <h3>System component status</h3>
                  <div className="mt-4">
                    <HealthRows />
                  </div>
                </section>
                <section className="panel">
                  <h3>Architecture</h3>
                  <ArchitectureStrip />
                  <p className="small muted mt-4">
                    Channels connect to NestJS, which coordinates Auth, AI Agent and Marketplace
                    services before authorized PostgreSQL reads or writes.
                  </p>
                  <Link to="/architecture" className="text-link mt-5">
                    Full architecture <ArrowRight />
                  </Link>
                </section>
              </div>
              <section className="panel mt-6">
                <h3>Future capabilities</h3>
                <div className="grid-3 mt-5">
                  {[
                    "WhatsApp channel",
                    "Advanced matching engine",
                    "Production payments",
                    "Production AI tool calling",
                    "Production observability",
                  ].map((s) => (
                    <div className="between small" key={s}>
                      <strong>{s}</strong>
                      <Pill tone="warm">Coming soon</Pill>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* Edit User Dialog */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(o) => !o && setEditingUser(null)}>
        <DialogContent>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>
            {editingUser?.email || editingUser?.phone_number || editingUser?.id}
          </DialogDescription>
          <form onSubmit={handleSaveUser} className="grid gap-4 mt-2">
            <label className="grid gap-1 small">
              <span>Full name</span>
              <input
                className="filter-input w-full"
                value={userForm.full_name}
                onChange={(e) => setUserForm((f) => ({ ...f, full_name: e.target.value }))}
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 small">
                <span>Role</span>
                <select
                  className="filter-input w-full"
                  value={userForm.role}
                  onChange={(e) =>
                    setUserForm((f) => ({ ...f, role: e.target.value as Role }))
                  }
                >
                  <option value="worker">worker</option>
                  <option value="employer">employer</option>
                  <option value="admin">admin</option>
                </select>
              </label>
              <label className="grid gap-1 small">
                <span>Daily wage (₹)</span>
                <input
                  type="number"
                  min={0}
                  className="filter-input w-full"
                  value={userForm.daily_wage}
                  onChange={(e) => setUserForm((f) => ({ ...f, daily_wage: e.target.value }))}
                  placeholder="e.g. 600"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 small">
                <span>Skill category</span>
                <input
                  list="echowk-skills-list"
                  className="filter-input w-full"
                  value={userForm.skill_category}
                  onChange={(e) => setUserForm((f) => ({ ...f, skill_category: e.target.value }))}
                  placeholder="e.g. Electrician"
                />
                <datalist id="echowk-skills-list">
                  {skills.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
              <label className="grid gap-1 small">
                <span>Current location</span>
                <input
                  className="filter-input w-full"
                  value={userForm.current_location}
                  onChange={(e) =>
                    setUserForm((f) => ({ ...f, current_location: e.target.value }))
                  }
                  placeholder="City / Area"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="flex items-center gap-2 small cursor-pointer">
                <Switch
                  checked={userForm.is_available}
                  onCheckedChange={(v) => setUserForm((f) => ({ ...f, is_available: v }))}
                />
                <span>Available for work</span>
              </label>
              <label className="flex items-center gap-2 small cursor-pointer">
                <Switch
                  checked={userForm.is_active}
                  onCheckedChange={(v) => setUserForm((f) => ({ ...f, is_active: v }))}
                />
                <span>Account active</span>
              </label>
            </div>
            <DialogFooter className="mt-2">
              <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingUser}>
                {savingUser ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Job Dialog */}
      <Dialog open={Boolean(editingJob)} onOpenChange={(o) => !o && setEditingJob(null)}>
        <DialogContent>
          <DialogTitle>Edit job</DialogTitle>
          <DialogDescription>Job ID: {editingJob?.id}</DialogDescription>
          <form onSubmit={handleSaveJob} className="grid gap-4 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 small">
                <span>Required skill</span>
                <input
                  list="echowk-job-skills-list"
                  className="filter-input w-full"
                  value={jobForm.required_skill}
                  onChange={(e) => setJobForm((f) => ({ ...f, required_skill: e.target.value }))}
                  required
                />
                <datalist id="echowk-job-skills-list">
                  {skills.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
              <label className="grid gap-1 small">
                <span>Status</span>
                <select
                  className="filter-input w-full"
                  value={jobForm.status}
                  onChange={(e) =>
                    setJobForm((f) => ({ ...f, status: e.target.value as JobStatus }))
                  }
                >
                  {JOB_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="grid gap-1 small">
              <span>Location</span>
              <input
                className="filter-input w-full"
                value={jobForm.location}
                onChange={(e) => setJobForm((f) => ({ ...f, location: e.target.value }))}
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 small">
                <span>Offered wage (₹/day)</span>
                <input
                  type="number"
                  min={0}
                  className="filter-input w-full"
                  value={jobForm.offered_wage}
                  onChange={(e) => setJobForm((f) => ({ ...f, offered_wage: e.target.value }))}
                />
              </label>
              <label className="grid gap-1 small">
                <span>Duration (days)</span>
                <input
                  type="number"
                  min={1}
                  className="filter-input w-full"
                  value={jobForm.duration_days}
                  onChange={(e) => setJobForm((f) => ({ ...f, duration_days: e.target.value }))}
                />
              </label>
            </div>
            <label className="grid gap-1 small">
              <span>Description</span>
              <textarea
                rows={3}
                className="filter-input w-full"
                value={jobForm.description}
                onChange={(e) => setJobForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <DialogFooter className="mt-2">
              <Button type="button" variant="outline" onClick={() => setEditingJob(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingJob}>
                {savingJob ? "Saving..." : "Save job"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogTitle>Confirm delete</DialogTitle>
          <DialogDescription>
            Are you sure you want to permanently delete this {deleteTarget?.type}:{" "}
            <strong>{deleteTarget?.label}</strong>? This action cannot be undone.
          </DialogDescription>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
function HealthRows() {
  return (
    <>
      {[
        { name: "NestJS backend (AWS EC2)", status: "Live", tone: "success" },
        { name: "AWS RDS PostgreSQL 16", status: "Connected", tone: "success" },
        { name: "Email OTP (AWS SES) & Google Sign-In", status: "Live", tone: "success" },
        { name: "AWS Polly + Groq Whisper Voice AI", status: "Live", tone: "success" },
        { name: "GitHub Actions CI/CD (Web + APK/AAB)", status: "Automated", tone: "success" },
      ].map((h) => (
        <div className="health-row" key={h.name}>
          <span>{h.name}</span>
          <Pill tone={h.tone}>{h.status}</Pill>
        </div>
      ))}
    </>
  );
}
function AuditTable({ rows, loading }: { rows: AdminAuditRow[]; loading?: boolean }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>TIME</th>
            <th>ACTION</th>
            <th>ENTITY</th>
            <th>DETAILS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td>
                {e.created_at ? new Date(e.created_at).toLocaleString("en-IN") : "—"}
              </td>
              <td>
                <Pill tone={e.action.includes("deleted") ? "warm" : "success"}>{e.action}</Pill>
              </td>
              <td>
                <div>{e.entity_type || "—"}</div>
                <small>{e.entity_id ? e.entity_id.slice(0, 8) : "—"}</small>
              </td>
              <td>
                <small className="break-all">
                  {e.metadata && Object.keys(e.metadata).length > 0
                    ? JSON.stringify(e.metadata)
                    : "—"}
                </small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {loading && rows.length === 0 && (
        <div className="empty-state">Loading audit events...</div>
      )}
      {!loading && rows.length === 0 && (
        <div className="empty-state">No audit events recorded yet.</div>
      )}
    </div>
  );
}