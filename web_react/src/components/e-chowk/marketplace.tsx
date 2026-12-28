import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Mic,
  MessageCircle,
  ArrowRight,
  Search,
  BriefcaseBusiness,
  MapPin,
  Wallet,
  Star,
  Bell,
  Check,
  Clock3,
  Plus,
  Phone,
  CalendarDays,
  UsersRound,
  ShieldCheck,
  TrendingUp,
  Filter,
  Wrench,
  ChevronRight,
  Share2,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  AppShell,
  PageHeading,
  Stat,
  Pill,
  IconBox,
  JobCard,
  Avatar,
  Rating,
  Confirm,
  DemoNote,
  Timeline,
} from "./shared";
import { useDemo } from "@/lib/e-chowk/store";
import { api, ApiError } from "@/lib/e-chowk/api";
import { skills, hindiSkills, rupees, dateLabel, type Job, type User } from "@/lib/e-chowk/data";
import { toast } from "sonner";

async function shareItem(title: string, text: string, url: string) {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, text, url, dialogTitle: "Share on E-Chowk" });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return;
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast.success("Link copied · लिंक कॉपी हो गया");
  } catch {
    // user cancelled share dialog
  }
}
export function VoiceBand({ employer = false }: { employer?: boolean }) {
  return (
    <div className="voice-band">
      <div className="flex-row">
        <span className="voice-circle">
          <Mic />
        </span>
        <div>
          <h2>
            {employer ? "Need the right person? Just ask." : "Apni baat bolo. Kaam hum samjhenge."}
          </h2>
          <p>
            {employer
              ? "“Mansarovar mein kal ek plumber chahiye.”"
              : "“Bhai, mujhe kal Jaipur mein plumber ka kaam chahiye.”"}
          </p>
        </div>
      </div>
      <Button asChild variant="secondary" className="button-large">
        <Link to="/voice">
          <Mic />
          Voice AI <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}
export function WorkerDashboard() {
  const { currentUser, updateProfile, jobs, applications, notifications, live } = useDemo();
  const workerApps = applications.filter((a) => a.worker_id === currentUser?.id || (!live && a.worker_id === "w1"));
  const active = jobs.find(
    (j) =>
      (j.status === "in_progress" || j.status === "assigned") &&
      (j.assigned_worker_id === currentUser?.id ||
        workerApps.some((a) => a.job_id === j.id && a.status === "accepted")),
  );
  const pendingCount = workerApps.filter((a) => a.status === "pending").length;
  const completedCount = workerApps.filter((a) => a.status === "completed").length;
  const ratingVal = currentUser?.rating ? currentUser.rating.toFixed(1) : "—";
  const wageLabel = currentUser?.daily_wage ? rupees(currentUser.daily_wage) : "Not set";
  const profileScore = [
    currentUser?.full_name,
    currentUser?.skill_category && currentUser.skill_category !== "—",
    currentUser?.current_location && currentUser.current_location !== "—",
    currentUser?.daily_wage,
  ].filter(Boolean).length * 25;

  const appStatusLabel = (appStatus: string, jobStatus?: string) => {
    if (appStatus === "completed" || jobStatus === "completed")
      return { text: "Completed · पूर्ण", tone: "success" };
    if (appStatus === "rejected") return { text: "Rejected", tone: "neutral" };
    if (appStatus === "accepted" && jobStatus === "in_progress")
      return { text: "In progress · चालू", tone: "success" };
    if (appStatus === "accepted") return { text: "Assigned · काम मिला", tone: "success" };
    return { text: "In review · समीक्षा में", tone: "warm" };
  };

  return (
    <AppShell area="worker">
      <PageHeading
        title={`Namaste, ${currentUser?.full_name ? currentUser.full_name.split(" ")[0] : "Karmik"}`}
        hindi="आपका अपना चौक। Let’s find your next opportunity."
        action={
          <div className={`availability-row ${currentUser?.is_available ? "available" : ""}`}>
            <span className="dot" />
            <span>{currentUser?.is_available ? "Available for work" : "Not available"}</span>
            <Switch
              aria-label="Available for work"
              checked={currentUser?.is_available ?? false}
              onCheckedChange={(checked: boolean) => updateProfile({ is_available: checked })}
            />
          </div>
        }
      />
      <div className="stats-row">
        <Stat
          label="Applications"
          value={pendingCount}
          note="Awaiting employer review"
          icon={<BriefcaseBusiness />}
        />
        <Stat label="Completed jobs" value={completedCount} note="Verified jobs" icon={<Check />} />
        <Stat
          label="Expected wage"
          value={wageLabel}
          note="Per day rate"
          icon={<Wallet />}
        />
        <Stat label="Your rating" value={ratingVal} note="Marketplace trust score" icon={<Star />} />
      </div>
      {active && (
        <section className="panel active-job mb-6">
          <div className="between">
            <Pill tone="success">
              <span className="dot" />
              {active.status === "assigned" ? "ASSIGNED TO YOU · काम मिला" : "WORK IN PROGRESS · काम चालू"}
            </Pill>
            <Pill tone="neutral">{active.status.replace("_", " ")}</Pill>
          </div>
          <h3 className="mt-3">{active.title}</h3>
          <p className="small muted">
            {active.employer} · {active.location}
          </p>
          <div className="between mt-4 flex-wrap gap-3">
            <span className="job-wage">
              {rupees(active.offered_wage)}
              <small> / day</small>
            </span>
            <Button asChild size="sm">
              <Link to="/jobs/$jobId" params={{ jobId: active.id }}>
                {active.status === "assigned" ? "Open & start work" : "Open & mark complete"}{" "}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      )}
      <VoiceBand />
      <div className="dashboard-columns">
        <div className="stack">
          <div>
            <div className="section-title">
              <div>
                <h2 className="text-xl!">Recommended for you</h2>
                <p>
                  {currentUser?.skill_category && currentUser.skill_category !== "—"
                    ? `आपके हुनर (${currentUser.skill_category}) के लिए`
                    : "Jobs near you"}
                </p>
              </div>
              <Link to="/find-work" className="text-link">
                View all <ArrowRight />
              </Link>
            </div>
            {jobs.filter((j) => j.status === "open").length > 0 ? (
              <div className="grid-3">
                {jobs
                  .filter((j) => j.status === "open")
                  .slice(0, 4)
                  .map((j) => (
                    <JobCard key={j.id} job={j} />
                  ))}
              </div>
            ) : (
              <div className="panel empty-state">
                <BriefcaseBusiness />
                <h3>No open jobs right now</h3>
                <p className="mt-2">अभी कोई नया काम उपलब्ध नहीं है। Keep your profile updated to get matched first.</p>
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/find-work">Browse all jobs <ArrowRight /></Link>
                </Button>
              </div>
            )}
          </div>
          <section className="panel">
            <div className="panel-title">
              <h3>Your applications</h3>
              <Pill>{workerApps.filter((a) => a.status !== "completed" && a.status !== "rejected").length} active</Pill>
            </div>
            {workerApps.length === 0 ? (
              <p className="small muted py-4">You haven’t applied to any jobs yet.</p>
            ) : (
              workerApps.map((a) => {
                const j = jobs.find((job) => job.id === a.job_id);
                const badge = appStatusLabel(a.status, j?.status);
                return (
                  <div className="list-row" key={a.id}>
                    <IconBox>
                      <BriefcaseBusiness />
                    </IconBox>
                    <div className="list-row-content">
                      <h4>{j ? j.title : "Job application"}</h4>
                      <p>
                        {j ? `${j.employer} · ${j.location} · ` : ""}
                        {dateLabel(a.created_at)}
                      </p>
                    </div>
                    <Pill tone={badge.tone}>{badge.text}</Pill>
                    <Link
                      to="/jobs/$jobId"
                      params={{ jobId: a.job_id }}
                      aria-label={`View ${j?.title || "job"}`}
                    >
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  </div>
                );
              })
            )}
          </section>
        </div>
        <aside className="dashboard-aside stack">
          <section className="panel">
            <div className="flex-row">
              <Avatar
                name={currentUser?.full_name || "U"}
                src={currentUser?.avatar_url}
                large
              />
              <div>
                <h3>{currentUser?.full_name || "Your profile"}</h3>
                <p className="small muted mt-1">
                  {currentUser?.skill_category && currentUser.skill_category !== "—"
                    ? currentUser.skill_category
                    : "Skill not set"}
                  {currentUser?.experience ? ` · ${currentUser.experience} yrs` : ""}
                </p>
                {currentUser?.rating ? <Rating value={currentUser.rating} /> : null}
              </div>
            </div>
            <hr className="rule" />
            <div className="profile-fact">
              <span className="muted">Location</span>
              <strong>
                {currentUser?.current_location && currentUser.current_location !== "—"
                  ? currentUser.current_location
                  : "Not set"}
              </strong>
            </div>
            <div className="profile-fact">
              <span className="muted">Expected wage</span>
              <strong>
                {currentUser?.daily_wage ? `${rupees(currentUser.daily_wage)}/day` : "Not set"}
              </strong>
            </div>
            <div className="between small mt-4 mb-2">
              <span>Profile completion</span>
              <strong>{profileScore}%</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${profileScore}%` }} />
            </div>
            <Link to="/profile" className="text-link mt-4">
              {profileScore < 100 ? "Complete your profile" : "Edit your profile"} <ArrowRight />
            </Link>
          </section>
          <section className="panel">
            <div className="panel-title">
              <h3>Notifications</h3>
              <Link to="/notifications" className="text-link">
                View all
              </Link>
            </div>
            <div className="mini-list">
              {notifications.length > 0 ? (
                notifications.slice(0, 3).map((n) => (
                  <Link to="/notifications" className="list-row" key={n.id}>
                    <IconBox tone={n.type === "job" ? "green" : ""}>
                      {n.type === "job" ? <BriefcaseBusiness /> : <Bell />}
                    </IconBox>
                    <div className="list-row-content">
                      <h4>{n.title}</h4>
                      <p>{n.time}</p>
                    </div>
                    {!n.read && <span className="dot" />}
                  </Link>
                ))
              ) : (
                <p className="small muted py-3">No new notifications yet.</p>
              )}
            </div>
          </section>
          <section className="panel">
            <IconBox tone="orange">
              <Phone />
            </IconBox>
            <h3 className="mt-4">Phone se bhi jud sakte hain.</h3>
            <p className="small muted mt-2">
              Prefer speaking? Explore voice registration — no typing needed.
            </p>
            <Link to="/voice" className="text-link mt-4">
              Try voice registration <ArrowRight />
            </Link>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
export function FindWork() {
  const { jobs, live, refresh } = useDemo();
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("All");
  const [location, setLocation] = useState("All Jaipur");
  const [sort, setSort] = useState("nearby");
  const [loading, setLoading] = useState(false);
  const filtered = jobs
    .filter(
      (j) =>
        j.status === "open" &&
        (skill === "All" || j.required_skill === skill) &&
        `${j.title} ${j.location} ${j.required_skill}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (location === "All Jaipur" || j.location.includes(location)),
    )
    .sort((a, b) => (sort === "wage" ? b.offered_wage - a.offered_wage : a.distance - b.distance));
  return (
    <AppShell area="worker">
      <PageHeading
        title="Find work near you"
        hindi="आपके हुनर के लिए सही काम। Local work, fair opportunities."
        action={
          <Button asChild variant="outline" className="button-large">
            <Link to="/voice">
              <Mic />
              Voice AI · बोलकर काम
            </Link>
          </Button>
        }
      />
      {!live && (
        <DemoNote>
          Sign in with your Email OTP or Google account to view live opportunities.
        </DemoNote>
      )}
      <div className="filters">
        <label className="filter-search">
          <Search />
          <input
            className="filter-input"
            aria-label="Search jobs"
            placeholder="Search work, skill, or neighbourhood"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className="filter-input"
          aria-label="Required skill"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
        >
          <option value="All">All skills</option>
          {skills.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className="filter-input"
          aria-label="Job location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        >
          {["All Jaipur", "Mansarovar", "Vaishali Nagar", "Jagatpura", "Malviya Nagar"].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select
          className="filter-input"
          aria-label="Sort jobs"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="nearby">Nearest first</option>
          <option value="wage">Highest wage</option>
        </select>
      </div>
      <div className="between mb-5">
        <span className="small muted">
          <strong className="text-foreground">{filtered.length} jobs</strong> available {live ? "live" : "in the demo"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            setLoading(true);
            if (live) await refresh();
            setTimeout(() => {
              setLoading(false);
              toast.success("Job list refreshed · काम की सूची अपडेट हो गई");
            }, 500);
          }}
        >
          Refresh
        </Button>
      </div>
      {loading ? (
        <div className="grid-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="panel animate-pulse h-60 bg-muted" />
          ))}
        </div>
      ) : filtered.length ? (
        <div className="grid-3">
          {filtered.map((j) => (
            <JobCard key={j.id} job={j} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Search />
          <h3>No work matches these filters</h3>
          <p className="mt-2">अभी कोई काम नहीं मिला। Try another skill or neighbourhood.</p>
          <Button
            variant="outline"
            className="mt-5"
            onClick={() => {
              setQuery("");
              setSkill("All");
              setLocation("All Jaipur");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
    </AppShell>
  );
}
export function WorkerCard({ worker, index = 0 }: { worker: User; index?: number }) {
  return (
    <article className="panel worker-card">
      <div className="between">
        <div className="flex-row">
          <Avatar name={worker.full_name} tone={index % 3} />
          <div>
            <h3>{worker.full_name}</h3>
            <small>
              {worker.skill_category} · {hindiSkills[worker.skill_category]}
            </small>
          </div>
        </div>
        <Rating value={worker.rating} />
      </div>
      <Pill tone={worker.is_available ? "success" : "neutral"}>
        {worker.is_available ? (
          <>
            <span className="dot" />
            Available tomorrow
          </>
        ) : (
          "Currently working"
        )}
      </Pill>
      <div className="worker-info">
        <span>
          <MapPin />
          {worker.distance} km away
        </span>
        <span>
          <Wrench />
          {worker.experience} years experience
        </span>
        <span className="col-span-2">
          <MapPin />
          {worker.current_location}
        </span>
      </div>
      <div className="worker-card-footer">
        <span className="job-wage">
          {rupees(worker.daily_wage)}
          <small> / day</small>
        </span>
        <div className="flex items-center gap-1.5">
          {worker.phone_number ? (
            <>
              <Button asChild variant="outline" size="sm">
                <a href={`tel:+91${worker.phone_number.replace(/\D/g, "").slice(-10)}`}>
                  <Phone />
                  Call
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" aria-label="WhatsApp worker">
                <a
                  href={`https://wa.me/91${worker.phone_number.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(`Namaste ${worker.full_name}, I found your profile on E-Chowk.`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle />
                </a>
              </Button>
            </>
          ) : (
            <Confirm
              title={`Contact ${worker.full_name}?`}
              description={`Request contact with ${worker.full_name}, ${worker.skill_category}, at ${rupees(worker.daily_wage)}/day.`}
              trigger={
                <Button variant="outline" size="sm">
                  <Phone />
                  Call worker
                </Button>
              }
              label="Confirm contact request"
              onConfirm={() => toast.success("Contact request logged · कॉल रिक्वेस्ट")}
            />
          )}
        </div>
      </div>
    </article>
  );
}
export function FindWorkers() {
  const { users } = useDemo();
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("All");
  const [available, setAvailable] = useState(false);
  const [wage, setWage] = useState("all");
  const [rating, setRating] = useState("all");
  const [location, setLocation] = useState("All Jaipur");
  const workers = users.filter(
    (u) =>
      u.role === "worker" &&
      (skill === "All" || u.skill_category === skill) &&
      (!available || u.is_available) &&
      (wage === "all" || u.daily_wage <= Number(wage)) &&
      (rating === "all" || u.rating >= Number(rating)) &&
      (location === "All Jaipur" || u.current_location.includes(location)) &&
      `${u.full_name} ${u.skill_category} ${u.current_location}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <AppShell area="employer">
      <PageHeading
        title="Find skilled workers"
        hindi="सही काम के लिए सही कामगार। Skilled people, close to you."
        action={
          <Button asChild className="button-large">
            <Link to="/assistant">
              <MessageCircle />
              AI Assistant
            </Link>
          </Button>
        }
      />
      <div className="filters">
        <label className="filter-search">
          <Search />
          <input
            className="filter-input"
            placeholder="Search name, skill, or location"
            aria-label="Search workers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className="filter-input"
          aria-label="Worker skill"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
        >
          <option value="All">All skills</option>
          {skills.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className="filter-input"
          aria-label="Wage range"
          value={wage}
          onChange={(e) => setWage(e.target.value)}
        >
          <option value="all">Any wage</option>
          <option value="700">Up to ₹700/day</option>
          <option value="800">Up to ₹800/day</option>
          <option value="900">Up to ₹900/day</option>
        </select>
        <select
          className="filter-input"
          aria-label="Minimum rating"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
        >
          <option value="all">Any rating</option>
          <option value="4.8">4.8 stars & above</option>
          <option value="4.5">4.5 stars & above</option>
        </select>
      </div>
      <div className="between mb-6 flex-wrap">
        <div className="action-row">
          <select
            className="filter-input w-auto! text-xs!"
            aria-label="Worker location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          >
            {[
              "All Jaipur",
              "Mansarovar",
              "Vaishali Nagar",
              "Malviya Nagar",
              "Jagatpura",
              "Sanganer",
              "Civil Lines",
            ].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <label className="flex-row small">
            <Switch
              checked={available}
              onCheckedChange={setAvailable}
              aria-label="Available workers only"
            />
            Available only
          </label>
        </div>
        <span className="small muted">{workers.length} workers</span>
      </div>
      {workers.length ? (
        <div className="grid-3">
          {workers.map((w, i) => (
            <WorkerCard key={w.id} worker={w} index={i} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <UsersRound />
          <h3>No workers match these filters</h3>
          <p className="mt-2">Try a different wage or skill.</p>
          <Button
            className="mt-5"
            variant="outline"
            onClick={() => {
              setQuery("");
              setSkill("All");
              setAvailable(false);
              setWage("all");
              setRating("all");
              setLocation("All Jaipur");
            }}
          >
            Reset filters
          </Button>
        </div>
      )}
      <div className="mt-6">
        <DemoNote>
          Verified worker profiles and ratings from the live E-Chowk marketplace.
        </DemoNote>
      </div>
    </AppShell>
  );
}
export function EmployerDashboard() {
  const { jobs, applications, users, currentUser, reviewApplication, live } = useDemo();
  const own = jobs.filter((j) => j.employer_id === currentUser?.id || (!live && j.employer_id === "e1"));
  const candidates = applications.filter(
    (a) => a.status === "pending" && own.some((j) => j.id === a.job_id),
  );
  return (
    <AppShell area="employer">
      <PageHeading
        title={`Namaste, ${currentUser?.full_name ? currentUser.full_name.split(" ")[0] : "Employer"}`}
        hindi="आपकी टीम, आपका भरोसा। Let’s get the work done."
        action={
          <Button asChild className="button-large">
            <Link to="/create-job">
              <Plus />
              Post a job
            </Link>
          </Button>
        }
      />
      <div className="stats-row">
        <Stat
          label="Open requests"
          value={own.filter((j) => j.status === "open").length}
          note="Ready for applications"
          icon={<BriefcaseBusiness />}
        />
        <Stat
          label="Candidates"
          value={candidates.length}
          note="Waiting for your review"
          icon={<UsersRound />}
        />
        <Stat
          label="In progress"
          value={own.filter((j) => j.status === "in_progress").length}
          note="Work happening today"
          icon={<Clock3 />}
        />
        <Stat label="Employer rating" value={currentUser?.rating ? currentUser.rating.toFixed(1) : "—"} note="Verified employer profile" icon={<Star />} />
      </div>
      <VoiceBand employer />
      <div className="panel-title">
        <h3>Your job pipeline</h3>
        <Pill tone={live ? "success" : "neutral"}>{live ? "Live pipeline" : "Sign in to manage"}</Pill>
      </div>
      <div className="pipeline">
        {(["open", "assigned", "in_progress", "completed"] as const).map((status) => (
          <div key={status} className={`pipeline-step ${status === "open" ? "active" : ""}`}>
            <strong>{own.filter((j) => j.status === status).length}</strong>
            {status.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
          </div>
        ))}
      </div>
      <div className="dashboard-columns">
        <div className="stack">
          <section className="panel">
            <div className="panel-title">
              <h3>Active job requests</h3>
              <Link to="/create-job" className="text-link">
                <Plus />
                New request
              </Link>
            </div>
            {own.filter((j) => j.status !== "completed" && j.status !== "cancelled").length > 0 ? (
              own
                .filter((j) => j.status !== "completed" && j.status !== "cancelled")
                .map((j) => (
                  <div className="list-row" key={j.id}>
                    <IconBox>
                      <BriefcaseBusiness />
                    </IconBox>
                    <div className="list-row-content">
                      <h4>{j.title}</h4>
                      <p>
                        {j.location} · {rupees(j.offered_wage)}/day
                        {j.assigned_worker_name ? ` · Assigned: ${j.assigned_worker_name}` : ""}
                      </p>
                    </div>
                    <Pill tone={j.status === "open" || j.status === "in_progress" ? "success" : "neutral"}>
                      {j.status.replace("_", " ")}
                    </Pill>
                    <Link to="/jobs/$jobId" params={{ jobId: j.id }} aria-label={`View ${j.title}`}>
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                ))
            ) : (
              <div className="empty-state py-6">
                <BriefcaseBusiness />
                <h3>No active job requests</h3>
                <p className="mt-2">Post a job to start receiving applications from nearby skilled workers.</p>
                <Button asChild className="mt-4" size="sm">
                  <Link to="/create-job"><Plus /> Post a job</Link>
                </Button>
              </div>
            )}
          </section>
          <section className="panel">
            <div className="panel-title">
              <h3>Review candidates</h3>
              <Pill tone="warm">{candidates.length} pending</Pill>
            </div>
            {candidates.length ? (
              candidates.map((a) => {
                const user = users.find((u) => u.id === a.worker_id);
                const job = jobs.find((j) => j.id === a.job_id);
                const workerName = a.worker_name || user?.full_name || "Worker";
                const workerSkill = a.worker_skill || user?.skill_category || "Skill";
                return (
                  <div className="list-row flex-wrap" key={a.id}>
                    <Avatar name={workerName} />
                    <div className="list-row-content">
                      <h4>{workerName}</h4>
                      <p>
                        {job?.title} · {workerSkill}
                        {a.worker_location ? ` · ${a.worker_location}` : ""}
                      </p>
                    </div>
                    <div className="action-row">
                      <Confirm
                        title="Accept this candidate?"
                        description={`Assign ${job?.title} to ${workerName}. Other pending applications for this job will be rejected automatically.`}
                        trigger={
                          <Button size="sm">
                            <Check />
                            Accept
                          </Button>
                        }
                        onConfirm={() => reviewApplication(a.id, "accepted")}
                      />
                      <Confirm
                        title="Reject this application?"
                        description={`Mark ${workerName}'s application as rejected.`}
                        trigger={
                          <Button variant="outline" size="sm">
                            Reject
                          </Button>
                        }
                        onConfirm={() => reviewApplication(a.id, "rejected")}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="small muted py-5">All caught up. No pending applications.</div>
            )}
          </section>
        </div>
        <aside className="stack dashboard-aside">
          <section className="panel">
            <div className="panel-title">
              <h3>Workers nearby</h3>
              <Link to="/find-workers" className="text-link">
                View all
              </Link>
            </div>
            {users.filter((u) => u.role === "worker" && u.is_available).length > 0 ? (
              users
                .filter((u) => u.role === "worker" && u.is_available)
                .slice(0, 3)
                .map((w, i) => (
                  <div className="list-row" key={w.id}>
                    <Avatar name={w.full_name} tone={i} />
                    <div className="list-row-content">
                      <h4>{w.full_name}</h4>
                      <p>
                        {w.skill_category}
                        {w.current_location && w.current_location !== "—" ? ` · ${w.current_location}` : ""}
                      </p>
                    </div>
                    {w.rating ? <Rating value={w.rating} /> : null}
                  </div>
                ))
            ) : (
              <p className="small muted py-3">No available workers found nearby yet.</p>
            )}
          </section>
          <section className="panel">
            <IconBox tone="green">
              <ShieldCheck />
            </IconBox>
            <h3 className="mt-4">Hire with clarity.</h3>
            <p className="small muted mt-2">
              Set the wage, duration, and location before posting. Every assignment needs your
              approval.
            </p>
            <Link to="/architecture" className="text-link mt-4">
              Our safety approach <ArrowRight />
            </Link>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
export function JobDetails({ jobId }: { jobId: string }) {
  const { jobs, role, applications, apply, updateJobStatus, reviewApplication, users, currentUser, live } = useDemo();
  const job = jobs.find((j) => j.id === jobId);
  if (!job)
    return (
      <AppShell>
        <div className="empty-state">
          <BriefcaseBusiness />
          <h3>Job not found</h3>
          <p className="mt-2">This job may have been completed or removed.</p>
          <Button asChild className="mt-5">
            <Link to={role === "employer" ? "/employer" : "/find-work"}>
              {role === "employer" ? "Back to dashboard" : "Find other work"}
            </Link>
          </Button>
        </div>
      </AppShell>
    );
  const app = applications.find((a) => a.job_id === jobId && (a.worker_id === currentUser?.id || (!live && a.worker_id === "w1")));
  const own = role === "employer" && (job.employer_id === currentUser?.id || (!live && job.employer_id === "e1"));
  const isAssignedWorker =
    role === "worker" &&
    (job.assigned_worker_id === currentUser?.id ||
      app?.status === "accepted" ||
      app?.status === "completed");
  const candidates = applications.filter((a) => a.job_id === jobId);
  const assignedPhone = job.assigned_worker_phone
    ? job.assigned_worker_phone.replace(/\D/g, "").slice(-10)
    : "";
  const employerPhone = job.employer_phone
    ? job.employer_phone.replace(/\D/g, "").slice(-10)
    : "";
  const hasApplications = candidates.length > 0 || Boolean(app);
  const isAssignedOrBeyond = ["assigned", "in_progress", "completed"].includes(job.status);

  return (
    <AppShell>
      <Link to={role === "employer" ? "/employer" : "/find-work"} className="text-link mb-6">
        ← Back to {role === "employer" ? "your jobs" : "jobs"}
      </Link>
      <PageHeading
        title={job.title}
        hindi={`${job.required_skill}${hindiSkills[job.required_skill] ? ` · ${hindiSkills[job.required_skill]}` : ""} · ${job.location}`}
        action={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void shareItem(
                  job.title,
                  `${job.title} (${job.required_skill}) · ${rupees(job.offered_wage)}/day · ${job.location} — E-Chowk`,
                  `https://echowk.15-207-205-202.sslip.io/jobs/${job.id}`,
                )
              }
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </Button>
            <Pill tone={job.status === "open" || job.status === "in_progress" || job.status === "completed" ? "success" : "neutral"}>
              {job.status.replace("_", " ").toUpperCase()}
            </Pill>
          </div>
        }
      />
      <div className="details-grid">
        <div className="stack">
          <section className="panel">
            <h3>About the work · काम की जानकारी</h3>
            <p className="mt-4 text-sm text-muted-foreground leading-7">
              {job.description || "No additional description provided."}
            </p>
            <div className="detail-facts">
              {[
                { icon: Wallet, label: "Offered wage", value: `${rupees(job.offered_wage)} / day` },
                {
                  icon: CalendarDays,
                  label: "Start date",
                  value: job.starts_at ? dateLabel(job.starts_at) : "Flexible",
                },
                { icon: Clock3, label: "Duration", value: `${job.duration_days} days` },
                { icon: MapPin, label: "Location", value: job.location },
              ].map((f) => (
                <div className="detail-fact" key={f.label}>
                  <IconBox>
                    <f.icon />
                  </IconBox>
                  <div>
                    <span>{f.label}</span>
                    <strong>{f.value}</strong>
                  </div>
                </div>
              ))}
            </div>
            <hr className="rule" />
            <div className="between flex-wrap gap-3">
              <div className="flex-row">
                <Avatar name={job.employer} />
                <div>
                  <strong>{job.employer}</strong>
                  <p className="small muted">Employer · E-Chowk</p>
                </div>
              </div>
              {isAssignedWorker && employerPhone && (
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={`tel:+91${employerPhone}`}>
                      <Phone />
                      Call
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`https://wa.me/91${employerPhone}?text=${encodeURIComponent(`Namaste, I am assigned to your ${job.required_skill} job on E-Chowk.`)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle />
                    </a>
                  </Button>
                </div>
              )}
            </div>
          </section>
          <section className="panel">
            <h3>{own ? "Job lifecycle · काम की स्थिति" : "Application timeline · आवेदन का सफर"}</h3>
            <Timeline
              items={[
                {
                  title: own
                    ? "Job published"
                    : app
                      ? "Application submitted"
                      : "Review the job",
                  description: own
                    ? hasApplications
                      ? `${candidates.length} applicant(s) received.`
                      : "Waiting for skilled workers to apply."
                    : app
                      ? `Submitted ${dateLabel(app.created_at)}`
                      : "Check wage, location, and work details.",
                  done: own ? true : Boolean(app),
                },
                {
                  title:
                    job.status === "cancelled"
                      ? "Job cancelled"
                      : app?.status === "rejected"
                        ? "Application rejected"
                        : isAssignedOrBeyond
                          ? `Assigned${job.assigned_worker_name ? ` to ${job.assigned_worker_name}` : ""}`
                          : "Employer review & assignment",
                  description:
                    job.status === "cancelled"
                      ? "This job was cancelled by the employer."
                      : app?.status === "rejected"
                        ? "The employer declined this application."
                        : isAssignedOrBeyond
                          ? own
                            ? "Waiting for worker to start work."
                            : "Congratulations! Open below to start work."
                          : "Employer reviews applications before assigning work.",
                  done: isAssignedOrBeyond || app?.status === "rejected" || job.status === "cancelled",
                },
                {
                  title: "Work in progress",
                  description: "The assigned worker starts work once on site.",
                  done: job.status === "in_progress" || job.status === "completed",
                },
                {
                  title: "Completed & recorded",
                  description: "Worker marks work done and record appears in digital khata.",
                  done: job.status === "completed",
                },
              ]}
            />
          </section>
          {own && (
            <section className="panel">
              <div className="panel-title">
                <h3>Applicants ({candidates.length})</h3>
                {job.assigned_worker_name && (
                  <Pill tone="success">Assigned: {job.assigned_worker_name}</Pill>
                )}
              </div>
              {candidates.length ? (
                candidates.map((a) => {
                  const u = users.find((x) => x.id === a.worker_id);
                  const name = a.worker_name || u?.full_name || "Worker";
                  const phone = (a.worker_phone || u?.phone_number || "").replace(/\D/g, "").slice(-10);
                  return (
                    <div className="list-row flex-wrap" key={a.id}>
                      <Avatar name={name} />
                      <div className="list-row-content">
                        <h4>{name}</h4>
                        <p>
                          {a.worker_skill || u?.skill_category || "Skill"}
                          {a.worker_location ? ` · ${a.worker_location}` : ""}
                        </p>
                        <div className="mt-1">
                          <Pill tone={a.status === "accepted" || a.status === "completed" ? "success" : a.status === "rejected" ? "neutral" : "warm"}>
                            {a.status}
                          </Pill>
                        </div>
                      </div>
                      <div className="action-row">
                        {phone && (a.status === "accepted" || a.status === "pending") && (
                          <Button asChild variant="outline" size="sm">
                            <a href={`tel:+91${phone}`}>
                              <Phone className="h-3.5 w-3.5" />
                              Call
                            </a>
                          </Button>
                        )}
                        {a.status === "pending" && job.status === "open" && (
                          <>
                            <Confirm
                              title="Accept application?"
                              description={`Assign this job to ${name}. Other pending applications will be rejected automatically.`}
                              trigger={<Button size="sm">Accept & Assign</Button>}
                              onConfirm={() => reviewApplication(a.id, "accepted")}
                            />
                            <Confirm
                              title="Reject application?"
                              description={`Mark ${name}'s application as rejected.`}
                              trigger={
                                <Button variant="outline" size="sm">
                                  Reject
                                </Button>
                              }
                              onConfirm={() => reviewApplication(a.id, "rejected")}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="small muted mt-4">No applications yet.</p>
              )}
            </section>
          )}
          {job.status === "completed" && (
            <CompletionActions
              job={job}
              isEmployer={own}
              isWorker={isAssignedWorker}
            />
          )}
        </div>
        <aside className="stack">
          <section className="panel">
            <span className="small muted">Expected earnings · अनुमानित कमाई</span>
            <strong className="block text-3xl text-primary mt-2">
              {rupees(job.offered_wage * job.duration_days)}
            </strong>
            <p className="small muted mt-2">
              {rupees(job.offered_wage)} × {job.duration_days} days
            </p>
            <hr className="rule" />
            {own ? (
              <>
                {job.status === "open" && (
                  <>
                    <p className="small muted mb-4">
                      Review applicants on the left and click <strong>Accept &amp; Assign</strong> to assign this job.
                    </p>
                    <Confirm
                      title="Cancel this job?"
                      description="This job will stop accepting new applications and pending requests will be closed."
                      trigger={
                        <Button variant="outline" className="w-full">
                          Cancel job
                        </Button>
                      }
                      onConfirm={() => updateJobStatus(jobId, "cancelled")}
                    />
                  </>
                )}
                {job.status === "assigned" && (
                  <>
                    <Pill tone="success">Assigned to {job.assigned_worker_name || "worker"}</Pill>
                    <p className="small muted mt-3 mb-4">
                      Waiting for the assigned worker to click <strong>Start work</strong> on their device.
                    </p>
                    {assignedPhone && (
                      <div className="action-row mb-3">
                        <Button asChild variant="outline" size="sm" className="flex-1">
                          <a href={`tel:+91${assignedPhone}`}>
                            <Phone /> Call worker
                          </a>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <a
                            href={`https://wa.me/91${assignedPhone}?text=${encodeURIComponent(`Namaste ${job.assigned_worker_name || ""}, I assigned you the ${job.required_skill} job on E-Chowk.`)}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MessageCircle />
                          </a>
                        </Button>
                      </div>
                    )}
                    <Confirm
                      title="Cancel this assigned job?"
                      description="The assigned worker will be notified that the job is cancelled."
                      trigger={
                        <Button variant="outline" className="w-full">
                          Cancel job
                        </Button>
                      }
                      onConfirm={() => updateJobStatus(jobId, "cancelled")}
                    />
                  </>
                )}
                {job.status === "in_progress" && (
                  <>
                    <Pill tone="success">Work in progress</Pill>
                    <p className="small muted mt-3">
                      {job.assigned_worker_name || "The assigned worker"} has started this job and will mark it complete when finished.
                    </p>
                    {assignedPhone && (
                      <Button asChild variant="outline" size="sm" className="w-full mt-3">
                        <a href={`tel:+91${assignedPhone}`}>
                          <Phone /> Call {job.assigned_worker_name || "worker"}
                        </a>
                      </Button>
                    )}
                  </>
                )}
                {job.status === "completed" && (
                  <>
                    <Pill tone="success">Completed · पूर्ण</Pill>
                    <p className="small muted mt-3">
                      Work has been marked completed. Check your Digital Khata for details.
                    </p>
                  </>
                )}
                {job.status === "cancelled" && (
                  <Pill tone="neutral">Job cancelled</Pill>
                )}
              </>
            ) : isAssignedWorker ? (
              <>
                {job.status === "assigned" && (
                  <>
                    <Pill tone="success">Assigned to you · काम मिल गया</Pill>
                    <p className="small muted mt-3 mb-4">
                      Employer ne aapko yeh kaam assign kar diya hai. Jab aap kaam shuru karein, neeche click karein.
                    </p>
                    <Confirm
                      title="Start this job?"
                      description="Confirm that you are starting work now. The employer will be notified."
                      trigger={
                        <Button className="button-large w-full">
                          Start work · काम शुरू करें
                        </Button>
                      }
                      onConfirm={() => updateJobStatus(jobId, "in_progress")}
                    />
                  </>
                )}
                {job.status === "in_progress" && (
                  <>
                    <Pill tone="success">Work in progress · काम चालू है</Pill>
                    <p className="small muted mt-3 mb-4">
                      Kaam poora hone par neeche click karke completion confirm karein.
                    </p>
                    <Confirm
                      title="Mark work completed?"
                      description="Confirm that you have completed this job. The employer will be notified."
                      trigger={
                        <Button className="button-large w-full">
                          <Check />
                          Mark completed · काम पूरा हुआ
                        </Button>
                      }
                      onConfirm={() => updateJobStatus(jobId, "completed")}
                    />
                  </>
                )}
                {job.status === "completed" && (
                  <>
                    <Pill tone="success">Completed · काम पूरा</Pill>
                    <p className="small muted mt-3">
                      Shabaash! Aapne yeh kaam poora kar liya hai.
                    </p>
                  </>
                )}
                {job.status === "cancelled" && (
                  <>
                    <Pill tone="neutral">Job cancelled</Pill>
                    <p className="small muted mt-3">The employer cancelled this job.</p>
                  </>
                )}
              </>
            ) : app ? (
              <>
                <Pill tone={app.status === "accepted" || app.status === "completed" ? "success" : app.status === "rejected" ? "neutral" : "warm"}>
                  Application {app.status}
                </Pill>
                <p className="small muted mt-3">
                  {app.status === "pending"
                    ? "आपका आवेदन समीक्षा में है। We’ll show the employer’s decision here."
                    : app.status === "rejected"
                      ? "This application was declined. Explore another opportunity."
                      : "Your application is saved."}
                </p>
              </>
            ) : job.status === "open" ? (
              <Confirm
                title="Apply for this job?"
                description={`${job.title} · ${rupees(job.offered_wage)}/day · ${job.duration_days} days. Your worker profile will be submitted with this application.`}
                trigger={
                  <Button className="button-large w-full">
                    <BriefcaseBusiness />
                    Apply now · आवेदन करें
                  </Button>
                }
                label="Confirm application"
                onConfirm={() => apply(job)}
              />
            ) : (
              <Pill tone="neutral">Applications closed</Pill>
            )}
            <div className="flex-row small muted mt-4">
              <ShieldCheck className="h-4 w-4" />
              You approve every action.
            </div>
          </section>
          <DemoNote>
            Backend validation in production: authenticated role, job status, ownership, and
            duplicate application checks.
          </DemoNote>
          <section className="panel">
            <IconBox tone="green">
              <Mic />
            </IconBox>
            <h3 className="mt-4">Need help understanding?</h3>
            <p className="small muted mt-2">
              Ask about the work in Hindi or English. काम के बारे में पूछिए।
            </p>
            <Button asChild variant="outline" className="mt-4 w-full">
              <Link to="/assistant">
                AI Assistant <ArrowRight />
              </Link>
            </Button>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}

function CompletionActions({
  job,
  isEmployer,
  isWorker,
}: {
  job: Job;
  isEmployer: boolean;
  isWorker: boolean;
}) {
  const { refresh } = useDemo();
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState("");
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratedDone, setRatedDone] = useState(false);

  const [paymentRow, setPaymentRow] = useState<{
    id: string;
    amount: number;
    status: string;
    provider?: string;
  } | null>(null);
  const [payAmount, setPayAmount] = useState(
    String(Math.max(0, (job.offered_wage || 0) * (job.duration_days || 1))),
  );
  const [payMethod, setPayMethod] = useState("cash");
  const [payBusy, setPayBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .payments()
      .then((rows) => {
        if (!active) return;
        const found = rows.find((r) => String(r["job_id"] ?? "") === job.id);
        if (found) {
          setPaymentRow({
            id: String(found["id"] ?? ""),
            amount: Number(found["amount"] ?? 0) || 0,
            status: String(found["status"] ?? "pending").toLowerCase(),
            provider: found["provider"] ? String(found["provider"]) : "manual",
          });
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [job.id]);

  const handleRecordPayment = async () => {
    if (!job.assigned_worker_id) {
      toast.error("Assigned worker details missing · कारीगर की जानकारी उपलब्ध नहीं है");
      return;
    }
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Please enter a valid payment amount · सही राशि दर्ज करें");
      return;
    }
    setPayBusy(true);
    try {
      const created = await api.createPayment({
        job_id: job.id,
        payee_id: job.assigned_worker_id,
        amount: amt,
        provider: payMethod,
      });
      setPaymentRow({
        id: String(created["id"] ?? ""),
        amount: Number(created["amount"] ?? amt),
        status: String(created["status"] ?? "pending").toLowerCase(),
        provider: String(created["provider"] ?? payMethod),
      });
      toast.success("Payment recorded · भुगतान दर्ज हो गया");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not record payment · भुगतान दर्ज नहीं हो सका");
    } finally {
      setPayBusy(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!paymentRow?.id) return;
    setPayBusy(true);
    try {
      const confirmed = await api.confirmPayment(paymentRow.id);
      setPaymentRow({
        id: String(confirmed["id"] ?? paymentRow.id),
        amount: Number(confirmed["amount"] ?? paymentRow.amount),
        status: String(confirmed["status"] ?? "paid").toLowerCase(),
        provider: String(confirmed["provider"] ?? paymentRow.provider),
      });
      toast.success("Payment confirmed as paid · भुगतान पूर्ण!");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not confirm payment · भुगतान कन्फ़र्म नहीं हो सका");
    } finally {
      setPayBusy(false);
    }
  };

  const handleSubmitRating = async () => {
    setRatingBusy(true);
    try {
      await api.rateJob(job.id, score, comment.trim() || undefined);
      setRatedDone(true);
      await refresh();
      toast.success("Rating submitted · रेटिंग सेव हो गई!");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not submit rating";
      if (msg.toLowerCase().includes("already rated")) {
        setRatedDone(true);
        toast.info("You have already rated this job · आप इस काम को पहले ही रेटिंग दे चुके हैं।");
      } else {
        toast.error(msg);
      }
    } finally {
      setRatingBusy(false);
    }
  };

  const isPaid = paymentRow && ["paid", "confirmed"].includes(paymentRow.status);

  return (
    <section className="panel space-y-5">
      <div className="between">
        <h3>Completion record · काम पूरा हुआ</h3>
        <Pill tone="success">Completed</Pill>
      </div>

      {/* Payment Ledger Block */}
      <div className="p-4 rounded-xl border bg-muted/30 space-y-3">
        <div className="between flex-wrap gap-2">
          <div>
            <strong className="text-sm">Payment · भुगतान का हिसाब</strong>
            <p className="small muted">
              Expected: {rupees(job.offered_wage * job.duration_days)}
            </p>
          </div>
          {paymentRow ? (
            <Pill tone={isPaid ? "success" : "warm"}>
              {isPaid ? "Paid · पूर्ण" : "Pending · बाकी"}
            </Pill>
          ) : (
            <Pill tone="neutral">Not recorded yet</Pill>
          )}
        </div>

        {paymentRow ? (
          <div className="between flex-wrap gap-2 pt-1">
            <span className="small">
              <strong>{rupees(paymentRow.amount)}</strong> via {paymentRow.provider || "manual"}
            </span>
            {isEmployer && !isPaid && (
              <Button size="sm" disabled={payBusy} onClick={() => void handleConfirmPayment()}>
                <Check className="h-3.5 w-3.5" />
                {payBusy ? "Confirming..." : "Mark as Paid · भुगतान हो गया"}
              </Button>
            )}
          </div>
        ) : isEmployer ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <input
              type="number"
              min={1}
              className="filter-input w-full"
              aria-label="Payment amount"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Amount ₹"
            />
            <select
              className="filter-input w-full"
              aria-label="Payment method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
            >
              <option value="cash">Cash · नकद</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank Transfer</option>
            </select>
            <Button size="sm" disabled={payBusy} onClick={() => void handleRecordPayment()}>
              <Wallet className="h-3.5 w-3.5" />
              {payBusy ? "Saving..." : "Record payment"}
            </Button>
          </div>
        ) : (
          <p className="small muted">Employer will record and confirm your payment here.</p>
        )}
      </div>

      {/* Rating Block */}
      {(isEmployer || isWorker) && (
        <div className="p-4 rounded-xl border bg-background space-y-3">
          <div className="between">
            <strong className="text-sm">
              {isEmployer
                ? `Rate ${job.assigned_worker_name || "worker"} · कारीगर को रेटिंग दें`
                : `Rate ${job.employer || "employer"} · नियोक्ता को रेटिंग दें`}
            </strong>
            {ratedDone && <Pill tone="success">Rated · धन्यवाद!</Pill>}
          </div>

          {!ratedDone && (
            <>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} stars`}
                    onClick={() => setScore(n)}
                    className="p-1 cursor-pointer transition-transform hover:scale-110"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        n <= score
                          ? "fill-amber-400 text-amber-400"
                          : "text-muted-foreground/40"
                      }`}
                    />
                  </button>
                ))}
                <span className="small muted ml-2">{score}/5</span>
              </div>
              <textarea
                rows={2}
                className="filter-input w-full"
                placeholder="Write a short review (optional) · अपना अनुभव लिखें..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <Button size="sm" disabled={ratingBusy} onClick={() => void handleSubmitRating()}>
                {ratingBusy ? "Submitting..." : "Submit rating · रेटिंग भेजें"}
              </Button>
            </>
          )}
        </div>
      )}

      <Link to="/history" className="text-link">
        View digital khata <ArrowRight />
      </Link>
    </section>
  );
}