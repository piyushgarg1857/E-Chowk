import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Phone,
  ArrowRight,
  ArrowLeft,
  Mic,
  ShieldCheck,
  UserRound,
  UsersRound,
  Check,
  MapPin,
  Bell,
  BriefcaseBusiness,
  Star,
  Wallet,
  History,
  CalendarDays,
  Download,
  Save,
  Languages,
  CircleCheck,
  LockKeyhole,
  RefreshCw,
  Camera,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useDemo } from "@/lib/e-chowk/store";
import {
  api,
  ApiError,
  isProfileComplete,
  resizeImageToDataUrl,
  setSession,
  type Session,
} from "@/lib/e-chowk/api";
import { skills, rupees, dateLabel, type Role, type User } from "@/lib/e-chowk/data";
import {
  Brand,
  AppShell,
  PageHeading,
  DemoNote,
  Pill,
  Avatar,
  Rating,
  IconBox,
  Stat,
  Confirm,
} from "./shared";
import { toast } from "sonner";
import {
  isFirebaseConfigured,
  setupRecaptcha,
  sendFirebaseOtp,
  confirmFirebaseOtp,
  getGoogleIdToken,
} from "@/lib/e-chowk/firebase";
export function Login() {
  const navigate = useNavigate();
  const { setRole, signIn } = useDemo();
  const [pending, setPending] = useState<Session | null>(null);
  const fail = (e: unknown) => {
    const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Something went wrong. Please try again.";
    setError(msg);
    toast.error(msg);
  };
  const [step, setStep] = useState<"phone" | "otp" | "role">("phone");
  const [channel, setChannel] = useState<"sms" | "whatsapp" | "email">("email");
  const [confirmationResult, setConfirmationResult] = useState<any>(null);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<Role>("worker");

  const completeSignIn = (res: unknown) => {
    const r = res as unknown as Record<string, unknown>;
    const token = String(r["access_token"] ?? r["accessToken"] ?? "");
    if (!token || !r["user"]) throw new ApiError("Unexpected sign-in response.", 500);
    const s = { access_token: token, user: r["user"] as Session["user"] };
    if (s.user.role === "worker" || s.user.role === "employer" || s.user.role === "admin") {
      signIn(s);
      setRole(s.user.role);
      if (s.user.role === "admin") {
        toast.success("Admin signed in · स्वागत है");
        void navigate({ to: "/admin" });
      } else if (!isProfileComplete(s.user)) {
        toast.success("स्वागत है! अपनी प्रोफाइल पूरी करें।");
        void navigate({ to: "/onboarding" });
      } else {
        toast.success("Signed in · स्वागत है");
        void navigate({ to: s.user.role === "worker" ? "/worker" : "/employer" });
      }
    } else {
      setPending(s);
      signIn(s);
      setStep("role");
    }
  };

  const handleGoogleLogin = async () => {
    setError("");
    setBusy(true);
    try {
      const idToken = await getGoogleIdToken();
      const res = await api.googleLogin({ idToken });
      completeSignIn(res);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-layout">
      <aside className="auth-brand-panel">
        <Brand />
        <div>
          <IconBox tone="green">
            <Mic />
          </IconBox>
          <h1 className="mt-6">
            Har hunar ko kaam.
            <br />
            Har kaam ko kaamgar.
          </h1>
          <p>आपकी पहचान, आपका हुनर, आपका चौक। One identity across phone, app, and web.</p>
          <div className="action-row mt-6">
            <Pill>Hindi + English</Pill>
            <Pill>Phone-first identity</Pill>
          </div>
        </div>
        <small>Secure phone sign-in · सुरक्षित लॉगिन</small>
      </aside>
      <main className="auth-form-panel">
        <div className="auth-form">
          <IconBox>
            <ShieldCheck />
          </IconBox>
          <h1>
            {step === "phone"
              ? "Welcome to your Chowk."
              : step === "otp"
                ? "Verify your number."
                : "How will you use E-Chowk?"}
          </h1>
          <p className="muted small">
            {step === "phone"
              ? channel === "email"
                ? "अपना ईमेल डालें (Amazon SES से असली OTP आएगा) या Google से लॉगिन करें।"
                : "नमस्ते! अपना मोबाइल नंबर डालिए।"
              : step === "otp"
                ? channel === "email"
                  ? `ईमेल में आया 6-अंकों का कोड डालिए। Sent to ${email}.`
                  : `SMS में आया कोड डालिए। Sent to +91 ${phone}.`
                : "आप काम ढूँढ रहे हैं या कामगार?"}
          </p>
          <div className="mt-5">
            <DemoNote>
              {step === "otp"
                ? `Code is valid for a few minutes · ${
                    channel === "email"
                      ? "Email पर भेजा गया है"
                      : channel === "whatsapp"
                        ? "WhatsApp पर भेजा गया है"
                        : "SMS से भेजा गया है"
                  }`
                : "Email OTP (AWS SES), Google Sign-In, या SMS/WhatsApp चुनें।"}
            </DemoNote>
          </div>
          <div id="recaptcha-container"></div>
          {step === "phone" && (
            <div className="flex items-center gap-1.5 mt-4 mb-2">
              <button
                type="button"
                onClick={() => setChannel("email")}
                className={`flex-1 py-1.5 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                  channel === "email"
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted"
                }`}
              >
                <span>📧</span> Email OTP
              </button>
              <button
                type="button"
                onClick={() => setChannel("sms")}
                className={`flex-1 py-1.5 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                  channel === "sms"
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted"
                }`}
              >
                <span>📲</span> SMS
              </button>
              <button
                type="button"
                onClick={() => setChannel("whatsapp")}
                className={`flex-1 py-1.5 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                  channel === "whatsapp"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                    : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted"
                }`}
              >
                <span>💬</span> WhatsApp
              </button>
            </div>
          )}
          {step !== "role" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setError("");
                if (step === "phone") {
                  if (channel === "email") {
                    const cleanEmail = email.trim().toLowerCase();
                    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                      setError("Enter a valid email address.");
                      return;
                    }
                    setBusy(true);
                    api
                      .sendEmailOtp(cleanEmail)
                      .then((r) => {
                        setStep("otp");
                        toast.success(r.message || "Email OTP sent · ईमेल पर कोड भेजा गया");
                      })
                      .catch(fail)
                      .finally(() => setBusy(false));
                    return;
                  }

                  if (!/^[6-9]\d{9}$/.test(phone)) {
                    setError("Enter a valid 10-digit Indian mobile number.");
                    return;
                  }
                  setBusy(true);
                  const formattedPhone = `+91${phone}`;

                  if (channel === "sms" && isFirebaseConfigured()) {
                    try {
                      const verifier = setupRecaptcha("recaptcha-container");
                      if (verifier) {
                        sendFirebaseOtp(formattedPhone, verifier)
                          .then((conf) => {
                            setConfirmationResult(conf);
                            setStep("otp");
                            toast.success("SMS sent via Firebase · फ़ोन पर SMS भेजा गया");
                          })
                          .catch((fbErr) => {
                            console.warn("Firebase send failed, falling back to backend:", fbErr);
                            api
                              .sendOtp(formattedPhone, "sms")
                              .then((r) => {
                                setStep("otp");
                                toast.success(r.message || "OTP sent · कोड भेज दिया");
                              })
                              .catch(fail);
                          })
                          .finally(() => setBusy(false));
                        return;
                      }
                    } catch (e) {
                      console.warn("Firebase recaptcha error:", e);
                    }
                  }

                  api
                    .sendOtp(formattedPhone, channel)
                    .then((r) => {
                      setStep("otp");
                      toast.success(r.message || `${channel.toUpperCase()} OTP sent · कोड भेज दिया`);
                    })
                    .catch(fail)
                    .finally(() => setBusy(false));
                } else {
                  if (!/^\d{6}$/.test(otp)) {
                    setError("Enter the 6-digit code.");
                    return;
                  }
                  if (channel === "email") {
                    setBusy(true);
                    api
                      .verifyEmailOtp(email.trim().toLowerCase(), otp)
                      .then(completeSignIn)
                      .catch(fail)
                      .finally(() => setBusy(false));
                    return;
                  }

                  setBusy(true);
                  const formattedPhone = `+91${phone}`;

                  const handleSuccess = completeSignIn;

                  if (confirmationResult) {
                    confirmFirebaseOtp(confirmationResult, otp)
                      .then((userCred) => {
                        return userCred.user.getIdToken().then((idToken) => {
                          return api.firebaseLogin({
                            phone: formattedPhone,
                            idToken,
                            role: chosen,
                          });
                        });
                      })
                      .then(handleSuccess)
                      .catch((fbErr) => {
                        console.warn("Firebase confirm error, trying backend verify:", fbErr);
                        api.verifyOtp(formattedPhone, otp).then(handleSuccess).catch(fail);
                      })
                      .finally(() => setBusy(false));
                    return;
                  }

                  api
                    .verifyOtp(formattedPhone, otp)
                    .then(handleSuccess)
                    .catch(fail)
                    .finally(() => setBusy(false));
                }
              }}
            >
              {step === "phone" ? (
                channel === "email" ? (
                  <label className="form-field">
                    <span>Email address · ईमेल पता</span>
                    <input
                      aria-label="Email address"
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                ) : (
                  <label className="form-field">
                    <span>Mobile number · मोबाइल नंबर</span>
                    <div className="auth-phone">
                      <span>🇮🇳 +91</span>
                      <input
                        aria-label="Indian mobile number"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        placeholder="98765 43210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                      />
                    </div>
                  </label>
                )
              ) : (
                <label className="form-field">
                  <span>6-digit OTP · सत्यापन कोड</span>
                  <input
                    aria-label="OTP"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="• • • • • •"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  />
                </label>
              )}
              {error && (
                <p role="alert" className="text-destructive text-xs mb-4">
                  {error}
                </p>
              )}
              <Button type="submit" className="button-large" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : step === "phone"
                    ? "Get OTP · कोड प्राप्त करें"
                    : "Verify · पुष्टि करें"}
                <ArrowRight />
              </Button>
              {step === "phone" && isFirebaseConfigured() && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full mt-2.5"
                  disabled={busy}
                  onClick={() => void handleGoogleLogin()}
                >
                  <span>🔵</span> Continue with Google · Google से लॉगिन करें
                </Button>
              )}
              {step === "otp" && (
                <div className="between mt-3">
                  <Button
                    variant="link"
                    size="sm"
                    type="button"
                    onClick={() => {
                      setStep("phone");
                      setOtp("");
                    }}
                  >
                    {channel === "email" ? "Change email" : "Change number"}
                  </Button>
                  <Button
                    variant="link"
                    size="sm"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      const resendPromise =
                        channel === "email"
                          ? api.sendEmailOtp(email.trim().toLowerCase())
                          : api.sendOtp(`+91${phone}`, channel);
                      resendPromise
                        .then(() => toast.success("New code sent · नया कोड भेजा"))
                        .catch(fail)
                        .finally(() => setBusy(false));
                    }}
                  >
                    Resend code
                  </Button>
                </div>
              )}
            </form>
          ) : (
            <>
              <div className="role-choice">
                <Button
                  variant={chosen === "worker" ? "default" : "outline"}
                  onClick={() => setChosen("worker")}
                >
                  <UserRound className="h-6! w-6!" />
                  <span>Find work · काम ढूँढें</span>
                </Button>
                <Button
                  variant={chosen === "employer" ? "default" : "outline"}
                  onClick={() => setChosen("employer")}
                >
                  <UsersRound className="h-6! w-6!" />
                  <span>Hire workers</span>
                </Button>
              </div>
              {error && (
                <p role="alert" className="text-destructive text-xs mb-4">
                  {error}
                </p>
              )}
              <Button
                className="button-large"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setBusy(true);
                  api
                    .setRole(chosen)
                    .then((res) => {
                      const r = (res ?? {}) as Record<string, unknown>;
                      const token = String(
                        r["access_token"] ?? r["accessToken"] ?? pending?.access_token ?? "",
                      );
                      const user = (r["user"] ??
                        (r["id"] ? r : null) ?? {
                          ...pending?.user,
                          role: chosen,
                        }) as Session["user"];
                      signIn({
                        access_token: token,
                        user: { ...user, role: user.role ?? chosen },
                      });
                      setRole(chosen);
                      toast.success("Welcome · स्वागत है");
                      void navigate({ to: chosen === "worker" ? "/worker" : "/employer" });
                    })
                    .catch(fail)
                    .finally(() => setBusy(false));
                }}
              >
                Enter your Chowk <ArrowRight />
              </Button>
            </>
          )}
          <div className="mt-4">
            <Button asChild variant="outline" className="button-large">
              <Link to="/voice">
                <Mic className="h-4 w-4" />
                In-App Voice AI · बोलकर काम
              </Link>
            </Button>
          </div>
          <p className="small muted mt-5">
            Your verified email, Google account, or phone number identifies you securely.
          </p>
          <Link to="/" className="auth-back">
            <ArrowLeft />
            Back to E-Chowk
          </Link>
        </div>
      </main>
    </div>
  );
}
export function Profile() {
  const { role, currentUser, updateProfile, live, refresh, switchRole } = useDemo();
  const [editing, setEditing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    skill: "Plumber",
    city: "",
    wage: "",
    experience: "",
    bio: "",
    avatar_url: "",
  });
  const [prefs, setPrefs] = useState({
    jobs: true,
    applications: true,
    calls: true,
    updates: false,
  });

  const openEditModal = () => {
    setForm({
      name: currentUser?.full_name || "",
      phone: currentUser?.phone_number ? currentUser.phone_number.replace(/^\+91/, "") : "",
      skill: skills.includes(currentUser?.skill_category) ? currentUser.skill_category : "Plumber",
      city:
        currentUser?.current_location && currentUser.current_location !== "—"
          ? currentUser.current_location
          : "",
      wage: currentUser?.daily_wage ? String(currentUser.daily_wage) : "",
      experience: currentUser?.experience ? String(currentUser.experience) : "",
      bio: currentUser?.bio || "",
      avatar_url: currentUser?.avatar_url || "",
    });
    setEditing(true);
  };

  const handlePhotoFile = async (file: File | undefined, saveImmediately = false) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      if (saveImmediately) {
        await updateProfile({ avatar_url: dataUrl });
      } else {
        setForm((prev) => ({ ...prev, avatar_url: dataUrl }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not process image · फ़ोटो प्रोसेस नहीं हो सकी।");
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const completenessItems = [
    Boolean(currentUser?.full_name?.trim()),
    Boolean(currentUser?.phone_number && currentUser.phone_number.replace(/\D/g, "").length >= 10),
    Boolean(currentUser?.current_location && currentUser.current_location !== "—"),
    Boolean(currentUser?.avatar_url),
    ...(role === "worker"
      ? [
          Boolean(currentUser?.skill_category && currentUser.skill_category !== "—"),
          Boolean(currentUser?.daily_wage && currentUser.daily_wage > 0),
        ]
      : [Boolean(currentUser?.bio?.trim())]),
  ];
  const completeness = Math.round(
    (completenessItems.filter(Boolean).length / completenessItems.length) * 100,
  );
  const missingPhone =
    !currentUser?.phone_number || currentUser.phone_number.replace(/\D/g, "").length < 10;

  return (
    <AppShell>
      <PageHeading
        title="Your profile"
        hindi="आपकी पहचान, आपका हुनर। Your work story starts here."
        action={
          <div className="action-row">
            <Button
              variant="outline"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                await refresh();
                setRefreshing(false);
                toast.success("Profile synced with E-Chowk · डेटा रीफ्रेश हो गया");
              }}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Sync
            </Button>
            <Button className="button-large" onClick={openEditModal}>
              <UserRound />
              Edit profile
            </Button>
          </div>
        }
      />

      {live && missingPhone && (
        <div className="notice warm mb-6 flex-wrap">
          <Phone />
          <span className="flex-1">
            <strong>Mobile / Contact number missing · मोबाइल नंबर जोड़ें:</strong>{" "}
            Email ya Google se login karne ke baad apna 10-digit contact number add karein taaki
            employers / workers aapko call ya WhatsApp kar sakein.
          </span>
          <Button size="sm" onClick={openEditModal}>
            Add mobile number
          </Button>
        </div>
      )}

      <div className="details-grid">
        <div className="stack">
          <section className="panel">
            <div className="panel-title">
              <h3>Personal information</h3>
              <Pill tone={missingPhone ? "warm" : "success"}>
                <ShieldCheck className="h-3 w-3" />
                {missingPhone ? "Add mobile number" : "Verified"}
              </Pill>
            </div>
            {[
              ["Full name", currentUser?.full_name || "Not set"],
              [
                "Mobile / Contact",
                currentUser?.phone_number ? `+91 ${currentUser.phone_number}` : "Not added yet",
              ],
              ["Email", currentUser?.email || "—"],
              [
                "Role",
                role === "admin"
                  ? "Admin"
                  : role === "worker"
                    ? "Worker / कारीगर"
                    : "Employer / नियोक्ता",
              ],
              [
                "City / location",
                currentUser?.current_location && currentUser.current_location !== "—"
                  ? currentUser.current_location
                  : "Not set",
              ],
              ["About / Bio", currentUser?.bio || "Not added yet"],
              ["Registration source", currentUser?.source || "web"],
            ].map(([label, value]) => (
              <div key={label} className="profile-fact">
                <span className="muted">{label}</span>
                <strong className={value === "Not added yet" || value === "Not set" ? "text-muted-foreground font-normal" : ""}>
                  {value}
                </strong>
              </div>
            ))}
            <div className="preference-row mt-4 pt-3 border-t">
              <div>
                <strong>
                  Active Mode:{" "}
                  {role === "worker" ? "Worker (Find Work)" : role === "employer" ? "Employer (Hire Workers)" : "Admin"}
                </strong>
                <p>Switch between seeking jobs as a worker and posting jobs as an employer.</p>
              </div>
              {role !== "admin" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => switchRole(role === "worker" ? "employer" : "worker")}
                >
                  Switch to {role === "worker" ? "Employer" : "Worker"}
                </Button>
              )}
            </div>
          </section>
          {role === "worker" && (
            <section className="panel">
              <h3>Work preferences · काम की पसंद</h3>
              <div className="profile-fact mt-3">
                <span className="muted">Primary skill</span>
                <strong>{currentUser?.skill_category || "Not set"}</strong>
              </div>
              <div className="profile-fact">
                <span className="muted">Daily wage expectation</span>
                <strong>
                  {currentUser?.daily_wage ? `${rupees(currentUser.daily_wage)}/day` : "Not set"}
                </strong>
              </div>
              <div className="profile-fact">
                <span className="muted">Experience</span>
                <strong>
                  {currentUser?.experience ? `${currentUser.experience} years` : "Not set"}
                </strong>
              </div>
              <div className="preference-row">
                <div>
                  <strong>Available for work</strong>
                  <p>काम के लिए उपलब्ध · Visible to employers on E-Chowk</p>
                </div>
                <Switch
                  checked={currentUser?.is_available ?? false}
                  onCheckedChange={(value: boolean) => updateProfile({ is_available: value })}
                  aria-label="Profile availability"
                />
              </div>
            </section>
          )}
          <section className="panel">
            <h3>Notification preferences</h3>
            {(
              [
                {
                  key: "jobs",
                  label: role === "employer" ? "New applicants" : "Job opportunities",
                  text: "Relevant local opportunities and requests.",
                },
                {
                  key: "applications",
                  label: "Application updates",
                  text: "Keep up with decisions and job progress.",
                },
                {
                  key: "calls",
                  label: "Voice & call events",
                  text: "Registration and voice session activity.",
                },
                {
                  key: "updates",
                  label: "Product updates",
                  text: "Occasional updates about E-Chowk.",
                },
              ] as const
            ).map((p) => (
              <div key={p.key} className="preference-row">
                <div>
                  <strong>{p.label}</strong>
                  <p>{p.text}</p>
                </div>
                <Switch
                  aria-label={p.label}
                  checked={prefs[p.key]}
                  onCheckedChange={(checked: boolean) => {
                    setPrefs((prev) => ({ ...prev, [p.key]: checked }));
                    toast.success("Preference updated · सेटिंग सेव हो गई");
                  }}
                />
              </div>
            ))}
          </section>
        </div>
        <aside className="stack">
          <section className="panel profile-summary">
            <div className="relative inline-block">
              <Avatar
                name={currentUser?.full_name || "U"}
                src={currentUser?.avatar_url}
                large
              />
              {live && (
                <button
                  type="button"
                  aria-label="Upload profile photo"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md hover:opacity-90 cursor-pointer border-2 border-background"
                >
                  <Camera className="h-4 w-4" />
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handlePhotoFile(e.target.files?.[0], true)}
              />
            </div>
            <h2>{currentUser?.full_name || "Your profile"}</h2>
            <p>
              {role === "worker"
                ? currentUser?.skill_category && currentUser.skill_category !== "—"
                  ? currentUser.skill_category
                  : "Worker"
                : role === "employer"
                  ? "Employer"
                  : "Admin"}
              {currentUser?.current_location && currentUser.current_location !== "—"
                ? ` · ${currentUser.current_location}`
                : ""}
            </p>
            {currentUser?.rating ? (
              <Rating value={currentUser.rating} />
            ) : (
              <span className="muted small">No ratings yet</span>
            )}
            {live && (
              <div className="flex items-center justify-center gap-2 mt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingPhoto ? "Uploading..." : currentUser?.avatar_url ? "Change photo" : "Upload photo"}
                </Button>
                {currentUser?.avatar_url && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Remove profile photo"
                    onClick={() => void updateProfile({ avatar_url: "" })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                )}
              </div>
            )}
            <hr className="rule" />
            <div className="between small mb-2">
              <strong>Profile completeness</strong>
              <span>{completeness}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${completeness}%` }} />
            </div>
            <p className="mt-2">
              {completeness === 100
                ? "Your profile is complete and ready!"
                : "Add your photo, mobile number, and work details to stand out."}
            </p>
          </section>
          <section className="panel">
            <IconBox tone="green">
              <Phone />
            </IconBox>
            <h3 className="mt-4">Bolo aur jud jao.</h3>
            <p className="small muted mt-2">
              Explore the phone-first registration flow, built for workers who prefer speaking.
            </p>
            <Link to="/voice" className="text-link mt-4">
              Try voice registration <ArrowRight />
            </Link>
          </section>
          <DemoNote>
            One identity across web and mobile app. Changes save directly to AWS RDS PostgreSQL.
          </DemoNote>
        </aside>
      </div>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogTitle>Edit your profile · प्रोफाइल एडिट करें</DialogTitle>
          <DialogDescription>
            Update your name, contact number, photo, location, and work details.
          </DialogDescription>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (savingProfile) return;
              const digits = form.phone.replace(/\D/g, "");
              if (digits && digits.length < 10) {
                toast.error("Please enter a valid 10-digit mobile number · सही 10-अंकों का मोबाइल नंबर डालें");
                return;
              }
              setSavingProfile(true);
              void (async () => {
                try {
                  const payload: Record<string, unknown> = {
                    full_name: form.name.trim(),
                    current_location: form.city.trim(),
                    phone_number: digits ? digits.slice(-10) : "",
                    bio: form.bio.trim(),
                    avatar_url: form.avatar_url,
                  };
                  if (role === "worker") {
                    payload.skill_category = form.skill;
                    if (form.wage.trim() !== "") payload.daily_wage = Number(form.wage);
                    if (form.experience.trim() !== "") {
                      payload.experience_years = Number(form.experience);
                    }
                  }
                  const saved = await updateProfile(payload as Partial<User>);
                  if (saved) setEditing(false);
                } finally {
                  setSavingProfile(false);
                }
              })();
            }}
          >
            {/* Photo preview & picker */}
            <div className="flex items-center gap-4 p-3 rounded-xl border bg-muted/30">
              <Avatar name={form.name || "U"} src={form.avatar_url} large />
              <div className="flex-1 space-y-2">
                <div className="text-xs font-semibold">Profile photo · प्रोफाइल फोटो</div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border bg-background hover:bg-muted cursor-pointer">
                    <Camera className="h-3.5 w-3.5" />
                    Choose image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handlePhotoFile(e.target.files?.[0], false)}
                    />
                  </label>
                  {form.avatar_url && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setForm((prev) => ({ ...prev, avatar_url: "" }))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <label className="form-field">
              <span>Full name · पूरा नाम</span>
              <input
                required
                value={form.name}
                placeholder="e.g. Ramesh Kumar"
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>Mobile / Contact number · मोबाइल नंबर (+91)</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={14}
                placeholder="e.g. 9876543210"
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>City / Area · शहर / इलाका</span>
              <input
                required
                value={form.city}
                placeholder="e.g. Mansarovar, Jaipur"
                onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
              />
            </label>

            {role === "worker" && (
              <div className="grid-2">
                <label className="form-field">
                  <span>Primary skill · मुख्य काम</span>
                  <select
                    value={form.skill}
                    onChange={(e) => setForm((prev) => ({ ...prev, skill: e.target.value }))}
                  >
                    {skills.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>Wage · ₹/day</span>
                  <input
                    type="number"
                    min={100}
                    placeholder="e.g. 800"
                    value={form.wage}
                    onChange={(e) => setForm((prev) => ({ ...prev, wage: e.target.value }))}
                  />
                </label>
                <label className="form-field">
                  <span>Experience (years)</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    placeholder="e.g. 5"
                    value={form.experience}
                    onChange={(e) => setForm((prev) => ({ ...prev, experience: e.target.value }))}
                  />
                </label>
              </div>
            )}

            <label className="form-field">
              <span>About / Bio · अपने बारे में</span>
              <textarea
                rows={3}
                maxLength={500}
                placeholder={
                  role === "worker"
                    ? "Apne kaam aur experience ke baare mein 1-2 line likhein..."
                    : "Apne business ya kaam ki zaroorat ke baare mein likhein..."
                }
                value={form.bio}
                onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))}
              />
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingProfile || uploadingPhoto}>
                <Save />
                {savingProfile ? "Saving..." : "Confirm & save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
export function Notifications() {
  const { notifications, markRead } = useDemo();
  const [filter, setFilter] = useState("all");
  const shown = notifications.filter((n) => filter !== "unread" || !n.read);
  const icons = {
    job: BriefcaseBusiness,
    application: Check,
    voice: Phone,
    payment: Wallet,
    rating: Star,
  };
  return (
    <AppShell>
      <PageHeading
        title="Notifications"
        hindi="आपके चौक की हर खबर। Stay up to date."
        action={
          <Button
            variant="outline"
            className="button-large"
            onClick={() => {
              markRead();
              toast.success("All notifications marked read · सभी सूचनाएं पढ़ी गईं");
            }}
          >
            <Check />
            Mark all read
          </Button>
        }
      />
      <div className="action-row mb-5">
        <Button
          variant={filter === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("all")}
        >
          All updates
        </Button>
        <Button
          variant={filter === "unread" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("unread")}
        >
          Unread ({notifications.filter((n) => !n.read).length})
        </Button>
      </div>
      <div className="panel p-0 overflow-hidden">
        {shown.length ? (
          shown.map((n) => {
            const Icon = icons[n.type];
            return (
              <div key={n.id} className={`notification-row ${n.read ? "" : "unread"}`}>
                <IconBox tone={n.type === "job" ? "green" : n.type === "payment" ? "orange" : ""}>
                  <Icon />
                </IconBox>
                <div className="flex-1 min-w-0">
                  <h3>{n.title}</h3>
                  <p>{n.body}</p>
                  {!n.read && (
                    <Button
                      variant="link"
                      size="sm"
                      className="p-0 h-auto mt-2"
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
                <div className="text-right">
                  <small>{n.time}</small>
                  {!n.read && <span className="dot block ml-auto mt-2" />}
                </div>
              </div>
            );
          })
        ) : (
          <div className="empty-state border-0">
            <Bell />
            <h3>You’re all caught up.</h3>
            <p className="mt-2">कोई नई सूचना नहीं है। New updates will appear here.</p>
          </div>
        )}
      </div>
      <div className="mt-6">
        <DemoNote>
          Notifications reflect live job, application, voice, payment, and rating events.
        </DemoNote>
      </div>
    </AppShell>
  );
}
interface LivePaymentRow {
  id: string;
  job_id?: string;
  amount: number;
  status: string;
  provider?: string;
  created_at?: string;
}

interface LiveRatingRow {
  id: string;
  job_id?: string;
  score: number;
  comment?: string;
  created_at?: string;
}

export function HistoryPage() {
  const { jobs, live, currentUser, role } = useDemo();
  const [filter, setFilter] = useState("all");
  const [paymentList, setPaymentList] = useState<LivePaymentRow[]>([]);
  const [ratingList, setRatingList] = useState<LiveRatingRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!live || !currentUser?.id) {
      setPaymentList([]);
      setRatingList([]);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.allSettled([
      api.payments(),
      api.ratingsForUser(currentUser.id),
    ])
      .then(([pRes, rRes]) => {
        if (!active) return;
        if (pRes.status === "fulfilled") {
          setPaymentList(
            pRes.value.map((p) => ({
              id: String(p["id"] ?? ""),
              job_id: p["job_id"] ? String(p["job_id"]) : undefined,
              amount: Number(p["amount"] ?? 0) || 0,
              status: String(p["status"] ?? "pending").toLowerCase(),
              provider: p["provider"] ? String(p["provider"]) : "Manual / Cash",
              created_at: p["created_at"] ? String(p["created_at"]) : undefined,
            })),
          );
        } else {
          setPaymentList([]);
        }
        if (rRes.status === "fulfilled") {
          setRatingList(
            rRes.value.map((r) => ({
              id: String(r["id"] ?? ""),
              job_id: r["job_id"] ? String(r["job_id"]) : undefined,
              score: Number(r["score"] ?? 0) || 0,
              comment: r["comment"] ? String(r["comment"]) : undefined,
              created_at: r["created_at"] ? String(r["created_at"]) : undefined,
            })),
          );
        } else {
          setRatingList([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [live, currentUser?.id]);

  const completed = jobs.filter((j) => j.status === "completed");
  const filteredPayments = paymentList.filter((p) =>
    filter === "all" ? true : p.status === filter,
  );
  const confirmedTotal = paymentList
    .filter((p) => ["confirmed", "completed", "recorded", "paid"].includes(p.status))
    .reduce((sum, p) => sum + p.amount, 0);
  const estimatedCompletedTotal = completed.reduce(
    (sum, j) => sum + (j.offered_wage || 0) * (j.duration_days || 1),
    0,
  );
  const avgRating =
    ratingList.length > 0
      ? (ratingList.reduce((s, r) => s + r.score, 0) / ratingList.length).toFixed(1)
      : currentUser?.rating
        ? currentUser.rating.toFixed(1)
        : "—";
  const pendingCount = paymentList.filter((p) => p.status === "pending").length;

  const downloadCsv = () => {
    const escapeCsv = (value: unknown) => {
      const text = String(value ?? "");
      const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv =
      ["Job", "Amount", "Method", "Status", "Date"].map(escapeCsv).join(",") +
      "\n" +
      paymentList
        .map((p) =>
          [
            jobs.find((j) => j.id === p.job_id)?.title || p.job_id || "Work",
            p.amount,
            p.provider || "Manual",
            p.status,
            p.created_at ? dateLabel(p.created_at) : "",
          ]
            .map(escapeCsv)
            .join(","),
        )
        .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "e-chowk-khata.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Khata downloaded · खाता डाउनलोड हो गया");
  };

  return (
    <AppShell>
      <PageHeading
        title="Digital Khata"
        hindi="मेहनत का हिसाब, साफ़ और सरल। Your live work, earnings, and trust."
        action={
          live && paymentList.length > 0 ? (
            <Button variant="outline" className="button-large" onClick={downloadCsv}>
              <Download />
              Download record
            </Button>
          ) : undefined
        }
      />

      {!live ? (
        <section className="panel mt-4">
          <div className="empty-state">
            <Wallet />
            <h3>Sign in to view your Digital Khata</h3>
            <p className="mt-2">
              अपने असली काम, कमाई और रेटिंग देखने के लिए लॉगिन करें।
            </p>
            <Button asChild className="mt-5">
              <Link to="/login">
                Go to login <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <>
          <div className="stats-row">
            <Stat
              label={role === "employer" ? "Total recorded paid" : "Recorded earnings"}
              value={rupees(confirmedTotal > 0 ? confirmedTotal : estimatedCompletedTotal)}
              note={
                confirmedTotal > 0
                  ? `${paymentList.length} verified records`
                  : completed.length > 0
                    ? "Estimated from completed jobs"
                    : "No earnings recorded yet"
              }
              icon={<Wallet />}
            />
            <Stat
              label="Completed jobs"
              value={completed.length}
              note="Live AWS RDS records"
              icon={<BriefcaseBusiness />}
            />
            <Stat
              label="Average rating"
              value={avgRating}
              note={
                ratingList.length > 0
                  ? `From ${ratingList.length} review(s)`
                  : "No ratings yet"
              }
              icon={<Star />}
            />
            <Stat
              label="Pending payments"
              value={pendingCount}
              note={pendingCount > 0 ? "Awaiting confirmation" : "All settled"}
              icon={<ShieldCheck />}
            />
          </div>

          <div className="stack">
            <section className="panel">
              <div className="panel-title">
                <h3>Payment records · भुगतान का हिसाब</h3>
                <select
                  className="filter-input w-auto! text-xs!"
                  aria-label="Transaction status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All records</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
              {loading ? (
                <div className="empty-state">Loading payment records...</div>
              ) : filteredPayments.length ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>WORK</th>
                        <th>DATE</th>
                        <th>AMOUNT</th>
                        <th>METHOD</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPayments.map((p) => {
                        const job = jobs.find((j) => j.id === p.job_id);
                        return (
                          <tr key={p.id}>
                            <td>
                              {p.job_id ? (
                                <Link to="/jobs/$jobId" params={{ jobId: p.job_id }}>
                                  <strong>{job?.title || "Work record"}</strong>
                                  <small>{job?.location || "E-Chowk"}</small>
                                </Link>
                              ) : (
                                <strong>Work record</strong>
                              )}
                            </td>
                            <td>{p.created_at ? dateLabel(p.created_at) : "—"}</td>
                            <td>
                              <strong className="text-primary">{rupees(p.amount)}</strong>
                            </td>
                            <td>{p.provider || "Manual"}</td>
                            <td>
                              <Pill tone={p.status === "pending" ? "warm" : "success"}>
                                {p.status}
                              </Pill>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <Wallet />
                  <h3>No payment records yet</h3>
                  <p className="mt-2">
                    अभी कोई भुगतान रिकॉर्ड नहीं है। Complete a job to build your Digital Khata.
                  </p>
                </div>
              )}
            </section>

            <section className="panel">
              <h3>Your completed work · पूरा हुआ काम</h3>
              {completed.length === 0 ? (
                <div className="empty-state">
                  <BriefcaseBusiness />
                  <h3>No completed jobs yet</h3>
                  <p className="mt-2">
                    {role === "employer"
                      ? "जब कोई कामगार आपका काम पूरा करेगा, वह यहाँ दिखेगा।"
                      : "जब आप अपना पहला काम पूरा करेंगे, वह यहाँ रेटिंग और हिसाब के साथ दिखेगा।"}
                  </p>
                  <Button asChild variant="outline" className="mt-5">
                    <Link to={role === "employer" ? "/create-job" : "/find-work"}>
                      {role === "employer" ? "Post a job" : "Find work"} <ArrowRight />
                    </Link>
                  </Button>
                </div>
              ) : (
                completed.map((j) => {
                  const review = ratingList.find((r) => r.job_id === j.id);
                  return (
                    <div className="list-row" key={j.id}>
                      <IconBox tone="green">
                        <Check />
                      </IconBox>
                      <div className="list-row-content">
                        <h4>{j.title}</h4>
                        <p>
                          {role === "employer"
                            ? j.assigned_worker_name || "Worker"
                            : j.employer}{" "}
                          · {j.location} · {j.duration_days} days
                        </p>
                        {review?.comment && <p>“{review.comment}”</p>}
                      </div>
                      <div className="text-right">
                        <strong className="text-primary text-sm">
                          {rupees(j.offered_wage * j.duration_days)}
                        </strong>
                        <div>
                          {review ? (
                            <Rating value={review.score} />
                          ) : (
                            <span className="small muted">No rating yet</span>
                          )}
                        </div>
                      </div>
                      <Link
                        to="/jobs/$jobId"
                        params={{ jobId: j.id }}
                        aria-label={`View completed ${j.title}`}
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}