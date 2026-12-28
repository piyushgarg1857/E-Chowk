import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  MapPin,
  Mic,
  MicOff,
  Phone,
  Sparkles,
  UserRound,
  UsersRound,
  Wallet,
  Wrench,
  PenLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Avatar, Brand, IconBox, Pill } from "@/components/e-chowk/shared";
import { useDemo } from "@/lib/e-chowk/store";
import { api, ApiError, getSession, resizeImageToDataUrl, setSession } from "@/lib/e-chowk/api";
import { hindiSkills, pageHead, skills, type Role } from "@/lib/e-chowk/data";
import { toast } from "sonner";

export const Route = createFileRoute("/onboarding")({
  head: () =>
    pageHead(
      "Setup Your Profile · प्रोफाइल बनाएँ",
      "Choose your role and create your E-Chowk profile manually or by speaking with AI.",
    ),
  component: OnboardingPage,
});

const SKILL_KEYWORDS: Record<string, string[]> = {
  Plumber: ["plumber", "plumbing", "pipe", "nal", "tap", "प्लंबर", "नल", "पाइप"],
  Electrician: ["electrician", "electric", "bijli", "wiring", "fan", "इलेक्ट्रीशियन", "बिजली", "वायरिंग"],
  Carpenter: ["carpenter", "wood", "furniture", "badhai", "कारपेंटर", "बढ़ई", "लकड़ी", "फर्नीचर"],
  Painter: ["painter", "paint", "putty", "rang", "पेंटर", "पेंट", "पुट्टी", "रंगाई"],
  Mason: ["mason", "mistri", "rajmistri", "brick", "plaster", "मिस्त्री", "राजमिस्त्री", "चिनाई", "प्लास्टर"],
  Driver: ["driver", "car", "auto", "gaadi", "ड्राइवर", "गाड़ी", "ड्राइविंग"],
  Helper: ["helper", "labour", "labor", "mazdoor", "majdur", "सहायक", "हेल्पर", "मज़दूर", "मजदूर"],
};

const KNOWN_CITIES = [
  "Jaipur", "Mansarovar", "Vaishali Nagar", "Malviya Nagar", "Jagatpura",
  "C-Scheme", "Tonk Road", "Sanganer", "Civil Lines", "Ajmer", "Jodhpur",
  "Udaipur", "Kota", "Delhi", "Noida", "Gurgaon", "Gurugram", "Mumbai",
  "Pune", "Indore", "Bhopal", "Lucknow", "Ahmedabad", "Surat", "Chandigarh",
];

function extractProfileFromText(text: string): {
  full_name?: string;
  skill_category?: string;
  current_location?: string;
  daily_wage?: number;
  role?: "worker" | "employer";
} {
  const result: {
    full_name?: string;
    skill_category?: string;
    current_location?: string;
    daily_wage?: number;
    role?: "worker" | "employer";
  } = {};
  const lower = text.toLowerCase();

  // Role hint
  if (/employer|hire|chahiye|need a |chaahiye|नियोक्ता|चाहिए|रखना/.test(lower)) {
    result.role = "employer";
  } else if (/worker|mazdoor|kaam chahiye|काम चाहिए|कारीगर|मजदूर|मज़दूर/.test(lower)) {
    result.role = "worker";
  }

  // Name extraction (English + Hindi)
  const namePatterns = [
    /(?:my name is|i am|i'm|mera naam|naam)\s+([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+)?)/i,
    /(?:मेरा नाम|नाम)\s+([\u0900-\u097Fa-zA-Z]+(?:\s+[\u0900-\u097Fa-zA-Z]+)?)/i,
  ];
  for (const pat of namePatterns) {
    const m = text.match(pat);
    if (m?.[1]) {
      const cleaned = m[1].replace(/\b(hai|hain|hun|hoon|है|हूँ|हूं|से|in|from)\b.*/i, "").trim();
      if (cleaned.length >= 2) {
        result.full_name = cleaned;
        break;
      }
    }
  }

  // Skill extraction
  for (const [skill, kws] of Object.entries(SKILL_KEYWORDS)) {
    if (kws.some((kw) => lower.includes(kw))) {
      result.skill_category = skill;
      break;
    }
  }

  // Location extraction
  for (const city of KNOWN_CITIES) {
    if (lower.includes(city.toLowerCase())) {
      result.current_location = city === "Jaipur" ? "Jaipur" : `${city}`;
      break;
    }
  }
  if (!result.current_location) {
    if (text.includes("जयपुर")) result.current_location = "Jaipur";
    else if (text.includes("मानसरोवर")) result.current_location = "Mansarovar, Jaipur";
    else if (text.includes("वैशाली नगर")) result.current_location = "Vaishali Nagar, Jaipur";
    else if (text.includes("मालवीय नगर")) result.current_location = "Malviya Nagar, Jaipur";
    else if (text.includes("जगतपुरा")) result.current_location = "Jagatpura, Jaipur";
    else if (text.includes("सांगानेर")) result.current_location = "Sanganer, Jaipur";
    else if (text.includes("अजमेर")) result.current_location = "Ajmer";
    else if (text.includes("दिल्ली")) result.current_location = "Delhi";
    else if (text.includes("जोधपुर")) result.current_location = "Jodhpur";
    else if (text.includes("उदयपुर")) result.current_location = "Udaipur";
    else if (text.includes("कोटा")) result.current_location = "Kota";
  }

  // Daily wage extraction (numbers between 200 and 5000)
  const wageMatch = text.match(/(?:₹|rs\.?|rupees?|रुपये|दिहाड़ी|wage)?\s*(\d{3,4})\s*(?:₹|rs\.?|rupees?|रुपये|\/day|per day|roj|रोज़|रोज|दिहाड़ी)?/i);
  if (wageMatch?.[1]) {
    const n = Number(wageMatch[1]);
    if (n >= 200 && n <= 5000) result.daily_wage = n;
  }

  return result;
}

type SpeechRecInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function OnboardingPage() {
  const navigate = useNavigate();
  const { currentUser, session, signIn, setRole, refresh } = useDemo();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedRole, setSelectedRole] = useState<"worker" | "employer">(
    currentUser?.role === "employer" ? "employer" : "worker",
  );
  const [fullName, setFullName] = useState(currentUser?.full_name || "");
  const [phone, setPhone] = useState(
    currentUser?.phone_number ? currentUser.phone_number.replace(/^\+91/, "") : "",
  );
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatar_url || "");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [skill, setSkill] = useState(
    skills.includes(currentUser?.skill_category) ? currentUser.skill_category : "Electrician",
  );
  const [location, setLocation] = useState(
    currentUser?.current_location && currentUser.current_location !== "—"
      ? currentUser.current_location
      : "",
  );
  const [wage, setWage] = useState(currentUser?.daily_wage ? String(currentUser.daily_wage) : "750");
  const [available, setAvailable] = useState(true);

  // AI Voice / Text state
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const recRef = useRef<SpeechRecInstance | null>(null);

  useEffect(() => {
    if (!session && typeof window !== "undefined") {
      void navigate({ to: "/login" });
      return;
    }
    if (session?.user?.role === "admin") {
      void navigate({ to: "/admin" });
    }
  }, [session, navigate]);

  const toggleVoice = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      toast.error("Voice input is not supported in this browser. Please type your details below.");
      return;
    }
    const rec = new SR();
    rec.lang = "hi-IN";
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (event: any) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setAiText(transcript.trim());
    };
    rec.onerror = () => {
      setListening(false);
      toast.error("माइक से आवाज़ नहीं मिली — कृपया दोबारा बोलें या लिखें।");
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleAiFill = async () => {
    const clean = aiText.trim();
    if (!clean) {
      setError("कृपया पहले बोलें या 1 वाक्य में अपनी जानकारी लिखें।");
      return;
    }
    setError("");
    setAiBusy(true);
    try {
      // Extract structured fields reliably
      const parsed = extractProfileFromText(clean);
      if (parsed.role) setSelectedRole(parsed.role);
      if (parsed.full_name) setFullName(parsed.full_name);
      if (parsed.skill_category) setSkill(parsed.skill_category);
      if (parsed.current_location) setLocation(parsed.current_location);
      if (parsed.daily_wage) setWage(String(parsed.daily_wage));

      // Also sync message with live E-Chowk AI backend (best-effort)
      void api.agentMessage(clean).catch(() => null);

      const filledCount = Object.keys(parsed).length;
      if (filledCount > 0) {
        toast.success(`AI ने ${filledCount} विवरण भर दिए! कृपया जांचकर सेव करें।`);
      } else {
        toast.info("कृपया नीचे फ़ॉर्म में अपने विवरण की पुष्टि कर लें।");
      }
      setStep(3);
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) {
      setError("कृपया अपना नाम भरें।");
      return;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 10) {
      setError("कृपया अपना 10-अंकों का मोबाइल / संपर्क नंबर भरें।");
      return;
    }
    if (!location.trim()) {
      setError("कृपया अपना शहर या इलाका भरें।");
      return;
    }
    const wageNum = Number(wage);
    if (selectedRole === "worker" && (!Number.isFinite(wageNum) || wageNum <= 0)) {
      setError("कृपया सही दिहाड़ी (₹/दिन) भरें।");
      return;
    }

    setSaving(true);
    try {
      const current = getSession();
      const isAdmin = current?.user?.role === "admin";
      if (!isAdmin && current && current.user.role !== selectedRole) {
        const roleRes = await api.setRole(selectedRole);
        const token =
          (roleRes as unknown as Record<string, unknown>)["access_token"] ?? current.access_token;
        const updatedSession = {
          access_token: String(token),
          user: { ...current.user, ...(roleRes.user ?? {}), role: selectedRole },
        };
        setSession(updatedSession);
        signIn(updatedSession);
      }

      const updated = await api.updateProfile({
        full_name: fullName.trim(),
        phone_number: phoneDigits.slice(-10),
        avatar_url: avatarUrl || undefined,
        skill_category: skill,
        current_location: location.trim(),
        daily_wage: Number.isFinite(wageNum) && wageNum > 0 ? wageNum : undefined,
        is_available: selectedRole === "worker" ? available : true,
        ...(isAdmin ? {} : { role: selectedRole }),
      });

      const latest = getSession();
      if (latest) {
        const merged = {
          ...latest,
          user: {
            ...latest.user,
            ...updated,
            role: (isAdmin ? "admin" : selectedRole) as Role,
          },
        };
        setSession(merged);
        signIn(merged);
      }
      setRole(isAdmin ? "admin" : selectedRole);
      await refresh();
      toast.success("प्रोफाइल सेव हो गई! E-Chowk में आपका स्वागत है 🎉");
      void navigate({
        to: isAdmin ? "/admin" : selectedRole === "employer" ? "/employer" : "/worker",
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "प्रोफाइल सेव करने में दिक्कत आई।";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-layout">
      <aside className="auth-brand-panel">
        <Brand />
        <div>
          <IconBox tone="green">
            <Sparkles />
          </IconBox>
          <h1 className="mt-6">
            अपनी प्रोफाइल बनाएँ।
            <br />
            सही काम से जुड़ें।
          </h1>
          <p>
            सिर्फ़ 30 सेकंड में अपनी पहचान पूरी करें — बोलकर AI से या खुद मैन्युअल फ़ॉर्म भरकर।
          </p>
          <div className="action-row mt-6">
            <Pill>Voice + AI Auto-Fill</Pill>
            <Pill>Hindi + English</Pill>
          </div>
        </div>
        <small>Step {step} of 3 · सुरक्षित प्रोफाइल सेटअप</small>
      </aside>

      <main className="auth-form-panel">
        <div className="w-full max-w-xl mx-auto">
          {/* Progress stepper */}
          <div className="flex items-center gap-2 mb-6">
            {[
              { n: 1 as const, label: "भूमिका" },
              { n: 2 as const, label: "तरीका" },
              { n: 3 as const, label: "प्रोफाइल" },
            ].map((s, idx) => (
              <div key={s.n} className="flex items-center flex-1 gap-2">
                <button
                  type="button"
                  onClick={() => setStep(s.n)}
                  className={`flex items-center gap-2 text-xs font-semibold transition-colors ${
                    step >= s.n ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <span
                    className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold border ${
                      step > s.n
                        ? "bg-primary text-primary-foreground border-primary"
                        : step === s.n
                          ? "bg-primary/10 text-primary border-primary"
                          : "bg-muted text-muted-foreground border-border"
                    }`}
                  >
                    {step > s.n ? <Check className="h-3.5 w-3.5" /> : s.n}
                  </span>
                  <span className="hidden sm:inline">{s.label}</span>
                </button>
                {idx < 2 && (
                  <div
                    className={`h-0.5 flex-1 rounded ${
                      step > s.n ? "bg-primary" : "bg-border"
                    }`}
                  />
                )}
              </div>
            ))}
          </div>

          {/* STEP 1: Role Selection */}
          {step === 1 && (
            <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">आप E-Chowk कैसे उपयोग करेंगे?</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  How will you use E-Chowk? अपना मुख्य रोल चुनें:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRole("worker")}
                  className={`text-left p-5 rounded-xl border-2 transition-all ${
                    selectedRole === "worker"
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border hover:border-primary/40 bg-background"
                  }`}
                >
                  <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3">
                    <UserRound className="h-5 w-5" />
                  </div>
                  <div className="font-bold text-base">Worker · कारीगर</div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    मुझे काम चाहिए — इलेक्ट्रीशियन, प्लंबर, पेंटर, मिस्त्री, कारपेंटर, ड्राइवर, या हेल्पर।
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole("employer")}
                  className={`text-left p-5 rounded-xl border-2 transition-all ${
                    selectedRole === "employer"
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border hover:border-primary/40 bg-background"
                  }`}
                >
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-3">
                    <UsersRound className="h-5 w-5" />
                  </div>
                  <div className="font-bold text-base">Employer · नियोक्ता</div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    मुझे कारीगर चाहिए — घर, दुकान, ऑफिस या कंस्ट्रक्शन साइट के काम के लिए।
                  </p>
                </button>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Link
                  to={selectedRole === "employer" ? "/employer" : "/worker"}
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                >
                  बाद में करें (Skip)
                </Link>
                <Button type="button" onClick={() => setStep(2)}>
                  आगे बढ़ें · Continue
                  <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: AI Voice vs Manual Choice */}
          {step === 2 && (
            <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">प्रोफाइल कैसे बनाना चाहेंगे?</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  बोलकर या लिखकर <strong>AI</strong> से तुरंत भरवाएँ, या खुद मैन्युअल फ़ॉर्म भरें।
                </p>
              </div>

              {/* AI Voice / Text Card */}
              <div className="p-4 rounded-xl border-2 border-primary/30 bg-primary/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <strong className="text-sm">AI से प्रोफाइल बनाएँ (Auto-Fill)</strong>
                  </div>
                  <Pill tone="success">Fastest</Pill>
                </div>
                <p className="text-xs text-muted-foreground">
                  उदाहरण:{" "}
                  <em>
                    {selectedRole === "worker"
                      ? '"मेरा नाम रमेश है, मैं जयपुर में इलेक्ट्रीशियन हूँ और 850 रुपये रोज़ लेता हूँ"'
                      : '"मेरा नाम सुरेश शर्मा है, मैं मानसरोवर जयपुर से हूँ और मुझे प्लंबर चाहिए"'}
                  </em>
                </p>
                <textarea
                  rows={3}
                  value={aiText}
                  onChange={(e) => setAiText(e.target.value)}
                  placeholder="यहाँ बोलें या लिखें (Hindi / English)..."
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                {error && <p className="text-xs text-destructive">{error}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={listening ? "destructive" : "outline"}
                    size="sm"
                    onClick={toggleVoice}
                  >
                    {listening ? (
                      <>
                        <MicOff className="h-4 w-4 mr-1.5" /> रुकें · Stop Listening
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4 mr-1.5" /> बोलकर भरें · Speak (Hindi)
                      </>
                    )}
                  </Button>
                  <Button type="button" size="sm" disabled={aiBusy} onClick={() => void handleAiFill()}>
                    <Sparkles className="h-4 w-4 mr-1.5" />
                    {aiBusy ? "AI भर रहा है…" : "AI से फ़ॉर्म भरें"}
                  </Button>
                </div>
              </div>

              {/* Manual Card */}
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(3);
                }}
                className="w-full p-4 rounded-xl border bg-background hover:border-primary/50 transition-all flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center">
                    <PenLine className="h-4 w-4 text-foreground" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm">खुद मैन्युअल फ़ॉर्म भरें</div>
                    <div className="text-xs text-muted-foreground">नाम, काम, शहर और दिहाड़ी खुद चुनें</div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </button>

              <div className="flex items-center justify-between pt-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4 mr-1" /> वापस
                </Button>
                <Link
                  to={selectedRole === "employer" ? "/employer" : "/worker"}
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                >
                  Skip for now
                </Link>
              </div>
            </div>
          )}

          {/* STEP 3: Structured Profile Form */}
          {step === 3 && (
            <form onSubmit={handleSave} className="p-6 rounded-2xl border bg-card shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">
                    {selectedRole === "worker" ? "कारीगर प्रोफाइल" : "नियोक्ता प्रोफाइल"}
                  </h1>
                  <p className="text-xs text-muted-foreground mt-1">
                    अपनी जानकारी की पुष्टि करें और सेव करें।
                  </p>
                </div>
                <Pill tone="neutral">
                  {selectedRole === "worker" ? "Worker" : "Employer"}
                </Pill>
              </div>

              {/* Optional photo upload */}
              <div className="flex items-center gap-4 p-3 rounded-xl border bg-muted/30">
                <Avatar name={fullName || "U"} src={avatarUrl} large />
                <div className="flex-1 space-y-1">
                  <div className="text-xs font-semibold">प्रोफाइल फोटो (Optional)</div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border bg-background hover:bg-muted cursor-pointer">
                      <Camera className="h-3.5 w-3.5" />
                      {uploadingPhoto ? "Uploading..." : avatarUrl ? "Change photo" : "Upload photo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingPhoto(true);
                          void resizeImageToDataUrl(file, 256)
                            .then((url) => setAvatarUrl(url))
                            .catch((err) =>
                              toast.error(err instanceof Error ? err.message : "Invalid image"),
                            )
                            .finally(() => setUploadingPhoto(false));
                        }}
                      />
                    </label>
                    {avatarUrl && (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground underline"
                        onClick={() => setAvatarUrl("")}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <label className="form-field">
                <span className="flex items-center gap-1.5">
                  <UserRound className="h-3.5 w-3.5" /> पूरा नाम · Full Name
                </span>
                <input
                  type="text"
                  placeholder="जैसे: रमेश कुमार / Suresh Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </label>

              <label className="form-field">
                <span className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> मोबाइल / संपर्क नंबर · Mobile Number (+91)
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={14}
                  required
                  placeholder="जैसे: 9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <span className="text-[11px] text-muted-foreground">
                  कॉल और WhatsApp संपर्क के लिए जरूरी है।
                </span>
              </label>

              <div className="form-field">
                <span className="flex items-center gap-1.5">
                  <Wrench className="h-3.5 w-3.5" />{" "}
                  {selectedRole === "worker"
                    ? "आपका मुख्य काम · Primary Skill"
                    : "किस तरह का कामगार चाहिए? · Hiring Need"}
                </span>
                <div className="flex flex-wrap gap-2 mt-1">
                  {skills.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSkill(s)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                        skill === s
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-background text-foreground border-border hover:border-primary/40"
                      }`}
                    >
                      {s} · {hindiSkills[s]}
                    </button>
                  ))}
                </div>
              </div>

              <label className="form-field">
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> शहर / इलाका · City / Area
                </span>
                <input
                  type="text"
                  placeholder="जैसे: Mansarovar, Jaipur"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </label>

              {selectedRole === "worker" && (
                <>
                  <label className="form-field">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="h-3.5 w-3.5" /> अपेक्षित दिहाड़ी (₹ / दिन) · Daily Wage
                    </span>
                    <input
                      type="number"
                      min={100}
                      max={10000}
                      value={wage}
                      onChange={(e) => setWage(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {["550", "700", "800", "950", "1200"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWage(preset)}
                          className={`px-2.5 py-0.5 rounded text-[11px] border ${
                            wage === preset
                              ? "bg-primary/10 text-primary border-primary font-semibold"
                              : "bg-muted/50 text-muted-foreground border-transparent hover:border-border"
                          }`}
                        >
                          ₹{preset}
                        </button>
                      ))}
                    </div>
                  </label>

                  <div className="flex items-center justify-between p-3 rounded-lg border bg-background">
                    <div>
                      <div className="text-xs font-semibold">अभी काम के लिए उपलब्ध हूँ</div>
                      <div className="text-[11px] text-muted-foreground">
                        नियोक्ता आपको तुरंत काम के लिए संपर्क कर सकेंगे।
                      </div>
                    </div>
                    <Switch checked={available} onCheckedChange={setAvailable} />
                  </div>
                </>
              )}

              {error && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between pt-2 gap-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setStep(2)}>
                  <ArrowLeft className="h-4 w-4 mr-1" /> AI / वापस
                </Button>
                <Button type="submit" disabled={saving} className="min-w-[180px]">
                  {saving ? "सेव हो रहा है…" : "प्रोफाइल सेव करें & शुरू करें"}
                  <Check className="h-4 w-4 ml-1.5" />
                </Button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
