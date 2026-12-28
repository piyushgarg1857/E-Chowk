import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  type Role,
  type User,
  type Job,
  type JobApplication,
  type Notification,
  type AgentConversation,
} from "./data";
import { api, ApiError, getSession, onSessionChange, setSession, toUser, type Session } from "./api";
const errText = (e: unknown) =>
  e instanceof ApiError ? e.message : "Something went wrong. Please try again.";
function useDemoState() {
  const [role, setRole] = useState<Role>("worker");
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const workspaceRole: Role = ["/employer", "/find-workers", "/create-job"].includes(pathname)
    ? "employer"
    : ["/worker", "/find-work"].includes(pathname)
      ? "worker"
      : pathname.startsWith("/admin")
        ? "admin"
        : role;
  useEffect(() => {
    setRole(workspaceRole);
  }, [workspaceRole]);
  const [users, setUsers] = useState<User[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [messages, setMessages] = useState<AgentConversation[]>([
    {
      id: "hello",
      role: "assistant",
      parts: [
        {
          type: "text",
          text: "नमस्ते! मैं ई-चौक हूँ। Tell me what work you need, or what worker you’re looking for. कैसे मदद करूँ?",
        },
      ],
    },
  ]);
  const [session, setSessionState] = useState<Session | null>(() => getSession());
  const [me, setMe] = useState<User | null>(() => {
    const s = getSession();
    return s?.user ? toUser(s.user as Record<string, unknown>) : null;
  });
  const [liveJobs, setLiveJobs] = useState<Job[] | null>(null);
  const [liveApps, setLiveApps] = useState<JobApplication[]>([]);
  const [liveNotes, setLiveNotes] = useState<Notification[] | null>(null);
  const [liveWorkers, setLiveWorkers] = useState<User[]>([]);
  const [agentSessionId, setAgentSessionId] = useState<string | null>(null);
  useEffect(() => {
    const initial = getSession();
    if (initial) {
      setSessionState(initial);
      if (initial.user) setMe(toUser(initial.user as Record<string, unknown>));
    }
    return onSessionChange((s) => {
      setSessionState(s);
      if (s?.user) setMe(toUser(s.user as Record<string, unknown>));
      else setMe(null);
    }) as unknown as () => void;
  }, []);
  const loggedIn = !!session;
  const live = !!session?.user?.role;
  const liveRole = (session?.user?.role ?? null) as Role | null;
  const effectiveRole: Role = live && liveRole ? liveRole : workspaceRole;
  async function refresh() {
    const current = getSession();
    if (!current?.user?.role) return;
    const [meR, notesR] = await Promise.allSettled([api.me(), api.notifications()]);
    let activeUserRole = current.user.role;
    if (meR.status === "fulfilled") {
      const freshMe = meR.value;
      setMe(freshMe);
      if (freshMe.role && freshMe.role !== current.user.role) {
        activeUserRole = freshMe.role;
        const updated = { ...current, user: { ...current.user, ...freshMe, role: freshMe.role } };
        setSession(updated);
        setSessionState(updated);
      }
    }
    if (notesR.status === "fulfilled") setLiveNotes(notesR.value);
    else setLiveNotes([]);

    if (activeUserRole === "worker") {
      const [jobsR, myWorkR, appsR] = await Promise.allSettled([
        api.matchingJobs(50),
        api.myWork(),
        api.myApplications(),
      ]);
      const matched = jobsR.status === "fulfilled" ? jobsR.value : [];
      const myWork = myWorkR.status === "fulfilled" ? myWorkR.value : [];
      const apps = appsR.status === "fulfilled" ? appsR.value : [];
      const openPool =
        matched.length > 0 ? matched : await api.jobs({ limit: 50 }).catch(() => []);
      const jobMap = new Map<string, Job>();
      myWork.forEach((j) => jobMap.set(j.id, j));
      openPool.forEach((j) => {
        if (!jobMap.has(j.id)) jobMap.set(j.id, j);
      });
      // Also fetch any job referenced in worker's applications (e.g. rejected/cancelled) not yet in pool
      const missingIds = [...new Set(apps.map((a) => a.job_id).filter((id) => !jobMap.has(id)))];
      if (missingIds.length > 0) {
        const fetched = await Promise.allSettled(missingIds.map((id) => api.job(id)));
        fetched.forEach((r) => {
          if (r.status === "fulfilled") jobMap.set(r.value.id, r.value);
        });
      }
      setLiveJobs([...jobMap.values()]);
      setLiveApps(apps);
      setLiveWorkers([]);
    } else if (activeUserRole === "employer") {
      const jobsR = await api.myJobs().catch(() => []);
      setLiveJobs(jobsR);
      const apps = await Promise.allSettled(jobsR.map((j) => api.applications(j.id)));
      setLiveApps(apps.flatMap((a) => (a.status === "fulfilled" ? a.value : [])));
      const workers = await Promise.allSettled(jobsR.map((j) => api.matchingWorkersForJob(j.id)));
      const unique = new Map<string, User>();
      workers.forEach((r) => r.status === "fulfilled" && r.value.forEach((w) => unique.set(w.id, w)));
      if (unique.size === 0) {
        const generalWorkers = (await api.matchWorkers({ limit: 25 }).catch(() => [])) as User[];
        generalWorkers.forEach((w) => unique.set(w.id, w));
      }
      setLiveWorkers([...unique.values()]);
    } else {
      const jobsR = await api.jobs({ limit: 50 }).catch(() => []);
      setLiveJobs(jobsR);
      setLiveApps([]);
      setLiveWorkers([]);
    }
  }

  async function switchRole(targetRole: Role) {
    if (live) {
      try {
        await api.setRole(targetRole);
        const current = getSession();
        if (current) {
          const updated = { ...current, user: { ...current.user, role: targetRole } };
          setSession(updated);
          setSessionState(updated);
        }
        setRole(targetRole);
        await refresh();
        toast.success(targetRole === "worker" ? "Switched to Worker · कारीगर मोड चालू" : "Switched to Employer · नियोक्ता मोड चालू");
      } catch (e) {
        toast.error(errText(e));
      }
    } else {
      setRole(targetRole);
      toast.success("Role switched · भूमिका बदली गई");
    }
  }

  useEffect(() => {
    const handleFocus = () => {
      if (live) void refresh();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [live]);
  useEffect(() => {
    setAgentSessionId(null);
    setMessages([
      { id: "hello", role: "assistant", parts: [{ type: "text", text: "नमस्ते! मैं ई-चौक हूँ। Tell me what work you need, or what worker you’re looking for. कैसे मदद करूँ?" }] },
    ]);
    if (live) void refresh();
    else {
      setMe(null);
      setLiveJobs(null);
      setLiveNotes(null);
      setLiveApps([]);
      setLiveWorkers([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, session?.access_token]);
  function signIn(newSession: Session) {
    setSession(newSession);
    setSessionState(newSession);
    if (newSession.user?.role) {
      setRole(newSession.user.role as Role);
    }
    void refresh();
  }

  function setLoggedIn(value: boolean) {
    if (!value) {
      signOut();
    }
  }

  function signOut() {
    setSession(null);
    setSessionState(null);
    setMe(null);
    setLiveJobs(null);
    setLiveNotes(null);
    setLiveApps([]);
    setLiveWorkers([]);
  }
  async function ensureJob(id: string) {
    if (!live) return;
    try {
      const job = await api.job(id);
      setLiveJobs((prev) => [job, ...(prev ?? []).filter((j) => j.id !== id)]);
      if (liveRole === "employer") {
        const apps = await api.applications(id).catch(() => []);
        setLiveApps((prev) => [...prev.filter((a) => a.job_id !== id), ...apps]);
      } else if (liveRole === "worker") {
        const apps = await api.myApplications().catch(() => []);
        setLiveApps(apps);
      }
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) toast.error(errText(e));
    }
  }
  const liveUser = me || (session?.user ? toUser(session.user as Record<string, unknown>) : null);
  const emptyUser: User = {
    id: "",
    role: workspaceRole,
    full_name: "",
    phone_number: "",
    skill_category: "",
    current_location: "",
    daily_wage: 0,
    is_available: false,
    rating: 0,
    source: "web",
    experience: 0,
    distance: 0,
  };
  const currentUser: User = live && liveUser ? liveUser : emptyUser;
  async function updateProfile(patch: Partial<User>): Promise<boolean> {
    if (live) {
      try {
        const updated = await api.updateProfile(patch as Record<string, unknown>);
        setMe(updated);
        const current = getSession();
        if (current) {
          const updatedSession = { ...current, user: { ...current.user, ...updated } };
          setSession(updatedSession);
          setSessionState(updatedSession);
        }
        toast.success("Profile updated · प्रोफाइल अपडेट हो गई");
        return true;
      } catch (e) {
        toast.error(errText(e));
        return false;
      }
    }
    toast.error("Please sign in first to update your profile · प्रोफाइल अपडेट करने के लिए लॉगिन करें।");
    return false;
  }
  async function apply(job: Job) {
    if (live) {
      if (liveRole !== "worker") return void toast.error("Only a worker account can apply · सिर्फ़ कारीगर अकाउंट ही आवेदन कर सकता है।");
      try {
        await api.apply(job.id);
        toast.success("Application sent · आवेदन भेज दिया");
        void refresh();
      } catch (e) {
        toast.error(errText(e));
      }
      return;
    }
    toast.error("Please sign in first to apply for jobs · आवेदन करने के लिए पहले लॉगिन करें।");
    return;
  }
  async function createJob(
    job: Omit<Job, "id" | "employer_id" | "employer" | "distance">,
  ): Promise<string | null> {
    if (live) {
      try {
        const payload: Record<string, unknown> = {
          required_skill: job.required_skill,
          title: job.title || undefined,
          description: job.description || job.title || undefined,
          location: job.location,
          offered_wage: job.offered_wage ? Number(job.offered_wage) : undefined,
          duration_days: job.duration_days ? Number(job.duration_days) : 1,
          starts_at: job.starts_at || undefined,
          status: job.status === "draft" ? "draft" : "open",
        };
        const created = await api.createJob(payload);
        setLiveJobs((prev) => [created, ...(prev ?? [])]);
        toast.success("Job published · काम पोस्ट हो गया");
        return created.id || null;
      } catch (e) {
        toast.error(errText(e));
        return null;
      }
    }
    const id = crypto.randomUUID();
    setJobs((prev) => [
      {
        ...job,
        id,
        employer_id: "e1",
        employer: users.find((u) => u.id === "e1")?.full_name || "Sample employer",
        distance: 0,
      },
      ...prev,
    ]);
    toast.success("Job published · काम पोस्ट हो गया");
    return id;
  }
  async function reviewApplication(id: string, status: JobApplication["status"]) {
    if (live) {
      if (status !== "accepted" && status !== "rejected") return;
      try {
        const updated = await api.decideApplication(id, status);
        setLiveApps((prev) => prev.map((a) => (a.id === id ? updated : a)));
        await refresh();
        toast.success(`Application ${status} · आवेदन अपडेट हो गया`);
      } catch (e) {
        toast.error(errText(e));
      }
      return;
    }
    const app = applications.find((a) => a.id === id);
    if (!app) return;
    setApplications((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    if (status === "accepted")
      setJobs((prev) => prev.map((j) => (j.id === app.job_id ? { ...j, status: "assigned" } : j)));
    toast.success(`Application ${status} · आवेदन अपडेट हो गया`);
  }
  function markRead(id?: string) {
    if (live) {
      (id ? api.markRead(id) : api.markAllRead())
        .then(() =>
          setLiveNotes((prev) =>
            (prev ?? []).map((n) => (!id || n.id === id ? { ...n, read: true } : n)),
          ),
        )
        .catch((e) => toast.error(errText(e)));
      return;
    }
    setNotifications((prev) => prev.map((n) => (!id || n.id === id ? { ...n, read: true } : n)));
  }
  async function sendAgentMessage(text: string) {
    if (live) {
      try {
        const result = agentSessionId
        ? await api.agentSessionMessage(agentSessionId, text)
        : await api.agentMessage(text);
        setMessages((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: "assistant", parts: [{ type: "text", text: result.reply }] },
        ]);
        if (result.session_id) setAgentSessionId(result.session_id);
        void refresh();
        return result;
      } catch (e) {
        toast.error(errText(e));
        return null;
      }
    }
    return null;
  }
  async function updateJobStatus(id: string, status: Job["status"]) {
    if (live) {
      try {
        if (status === "in_progress") {
          const updated = await api.startJob(id);
          setLiveJobs((prev) => (prev ?? []).map((j) => (j.id === id ? updated : j)));
        } else if (status === "completed") {
          await api.completeJob(id);
        } else if (status === "cancelled") {
          const updated = await api.cancelJob(id);
          setLiveJobs((prev) => (prev ?? []).map((j) => (j.id === id ? updated : j)));
        } else {
          toast.info("This job action is not available here · यह विकल्प अभी उपलब्ध नहीं है।");
          return;
        }
        await refresh();
        toast.success(`Job ${status.replace("_", " ")} · स्थिति अपडेट हो गई`);
      } catch (e) {
        toast.error(errText(e));
      }
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status } : j)));
    toast.success(`Job ${status.replace("_", " ")} · स्थिति अपडेट हो गई`);
  }
  return {
    role: effectiveRole,
    setRole,
    live,
    session,
    signIn,
    signOut,
    ensureJob,
    users: live ? [currentUser, ...liveWorkers] : [],
    jobs: live ? (liveJobs ?? []) : [],
    applications: live ? liveApps : [],
    notifications: live ? (liveNotes ?? []) : [],
    messages,
    setMessages,
    loggedIn,
    setLoggedIn,
    currentUser,
    updateProfile,
    apply,
    createJob,
    reviewApplication,
    markRead,
    updateJobStatus,
    sendAgentMessage,
    refresh,
    switchRole,
  };
}
type DemoState = ReturnType<typeof useDemoState>;
const DemoContext = createContext<DemoState | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const state = useDemoState();
  return <DemoContext.Provider value={state}>{children}</DemoContext.Provider>;
}
export function useDemo() {
  const context = useContext(DemoContext);
  if (!context) throw new Error("DemoProvider is required");
  return context;
}