import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  MessageCircle,
  ArrowRight,
  BriefcaseBusiness,
  ShieldCheck,
  UserRound,
  UsersRound,
  Clock3,
  Check,
  Volume2,
  VolumeX,
  Languages,
  Sparkles,
  Send,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Tool, ToolHeader, ToolContent } from "@/components/ai-elements/tool";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { useDemo } from "@/lib/e-chowk/store";
import { api } from "@/lib/e-chowk/api";
import { mockMarketplaceService } from "@/lib/e-chowk/mock-service";
import {
  AppShell,
  PageHeading,
  Brand,
  Pill,
  IconBox,
  JobCard,
  Confirm,
  DemoNote,
  ArchitectureStrip,
} from "./shared";
import { toast } from "sonner";
export function VoiceExperience() {
  const { jobs, role, currentUser, live, sendAgentMessage, refresh } = useDemo();
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [typedInput, setTypedInput] = useState("");
  const [callState, setCallState] = useState<"idle" | "ringing" | "connected" | "ended">("idle");
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [lastAiReply, setLastAiReply] = useState("");
  const [micPermission, setMicPermission] = useState<"unknown" | "granted" | "denied">("unknown");
  const [micErrorDetail, setMicErrorDetail] = useState<string>("");
  const [isRecordingFallback, setIsRecordingFallback] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const callStateRef = useRef(callState);
  const isMutedRef = useRef(isMuted);
  const speakerOnRef = useRef(speakerOn);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const ringTimerRef = useRef<number | null>(null);
  const micResumeTimerRef = useRef<number | null>(null);
  const speakFallbackTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const finalTranscriptRef = useRef("");
  const handleSendRef = useRef<(text: string) => Promise<void>>(async () => {});
  const startMicSafeRef = useRef<() => void>(() => {});

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    speakerOnRef.current = speakerOn;
  }, [speakerOn]);
  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);
  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  const buildPersonalizedGreeting = () => {
    if (!live || !currentUser) {
      return "Namaste! E-Chowk helpline mein aapka swagat hai. Apna naam, kaam aur shahar batayein, main aapka registration karne mein madad karunga.";
    }
    const firstName = currentUser.full_name?.trim().split(/\s+/)[0] || "";
    const namePart = firstName ? ` ${firstName}` : "";
    const hasSkill = Boolean(currentUser.skill_category && currentUser.skill_category !== "—");
    const hasLocation = Boolean(currentUser.current_location && currentUser.current_location !== "—");

    if (role === "worker") {
      if (hasSkill && hasLocation) {
        return `Namaste${namePart}! E-Chowk mein aapka swagat hai. Aapki ${currentUser.skill_category} profile (${currentUser.current_location}) active hai. Bataiye, aaj aapko kaam dhoondhna hai ya profile mein kuch update karna hai?`;
      }
      if (hasSkill) {
        return `Namaste${namePart}! Aapki ${currentUser.skill_category} profile active hai. Bataiye, aap kis shahar mein kaam dhoondh rahe hain?`;
      }
      return `Namaste${namePart}! Aapka worker account ready hai. Chaliye profile poori karte hain — aapka main kaam aur shahar batayein.`;
    }

    if (role === "employer") {
      if (hasLocation) {
        return `Namaste${namePart}! E-Chowk mein aapka swagat hai. ${currentUser.current_location} mein aapko kaunse kaamgar ki zaroorat hai? Bataiye, main abhi madad karta hoon.`;
      }
      return `Namaste${namePart}! Aapka employer account ready hai. Bataiye, aapko kis shahar mein aur kaunse kaamgar ki zaroorat hai?`;
    }

    return `Namaste${namePart}! E-Chowk Live Voice AI mein aapka swagat hai. Bataiye, main aapki kaise madad karoon?`;
  };

  useEffect(() => {
    if (callState !== "connected") return;
    const id = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [callState]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const stopRingtone = () => {
    if (ringTimerRef.current) {
      window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => null);
      audioCtxRef.current = null;
    }
  };

  const playGentleRing = () => {
    if (typeof window === "undefined") return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audioCtxRef.current = ctx;
      const gain = ctx.createGain();
      gain.gain.value = 0.04;
      gain.connect(ctx.destination);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.frequency.value = 440;
      osc2.frequency.value = 480;
      osc1.connect(gain);
      osc2.connect(gain);
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.9);
      osc2.stop(ctx.currentTime + 0.9);
    } catch {
      // Browser may block autoplay before gesture
    }
  };

  const clearMicTimers = () => {
    if (micResumeTimerRef.current) {
      window.clearTimeout(micResumeTimerRef.current);
      micResumeTimerRef.current = null;
    }
    if (speakFallbackTimerRef.current) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
  };

  const startMicSafe = () => {
    if (
      callStateRef.current !== "connected" ||
      isMutedRef.current ||
      isSpeakingRef.current ||
      isProcessingRef.current ||
      !recognitionRef.current
    ) {
      return;
    }
    try {
      finalTranscriptRef.current = "";
      recognitionRef.current.start();
    } catch {
      // already started — ignore InvalidStateError
    }
  };
  startMicSafeRef.current = startMicSafe;

  const scheduleMicResume = (delayMs = 350) => {
    if (micResumeTimerRef.current) window.clearTimeout(micResumeTimerRef.current);
    micResumeTimerRef.current = window.setTimeout(() => {
      micResumeTimerRef.current = null;
      startMicSafeRef.current();
    }, delayMs);
  };

  const describeMicError = (err: unknown): string => {
    const e = err as { name?: string; message?: string };
    const name = String(e?.name || "");
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "माइक्रोफ़ोन permission बंद है। Android में: Phone Settings → Apps → E-Chowk → Permissions → Microphone → Allow करें। Browser में: Address bar के 🔒 icon से Microphone Allow करें।";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return "इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला। कृपया headset/mic जांचें।";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "माइक्रोफ़ोन अभी किसी दूसरी app (जैसे Phone Call / Recorder) में व्यस्त है। उसे बंद करके दोबारा कोशिश करें।";
    }
    if (name === "SecurityError") {
      return "माइक्रोफ़ोन के लिए सुरक्षित (HTTPS) कनेक्शन ज़रूरी है।";
    }
    return `माइक्रोफ़ोन चालू नहीं हो पाया (${name || e?.message || "Unknown error"})। कृपया Settings में जाकर E-Chowk को Microphone अनुमति दें।`;
  };

  const requestMicPermission = async (): Promise<boolean> => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicErrorDetail(
        "इस डिवाइस के WebView/ब्राउज़र में माइक्रोफ़ोन API उपलब्ध नहीं है। आप नीचे लिखकर भी चैट कर सकते हैं।",
      );
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermission("granted");
      setMicErrorDetail("");
      return true;
    } catch (err) {
      const detail = describeMicError(err);
      setMicPermission("denied");
      setMicErrorDetail(detail);
      toast.error(detail);
      return false;
    }
  };

  const stopMediaRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingFallback(false);
  };

  const startMediaRecordingFallback = async (): Promise<boolean> => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const msg = "इस डिवाइस में माइक्रोफ़ोन recording उपलब्ध नहीं है। कृपया लिखकर संदेश भेजें।";
      setMicErrorDetail(msg);
      toast.error(msg);
      return false;
    }
    if (typeof MediaRecorder === "undefined") {
      const msg = "इस Android WebView में MediaRecorder support नहीं है। कृपया Android System WebView अपडेट करें या नीचे लिखकर बोलें।";
      setMicErrorDetail(msg);
      toast.error(msg);
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        setIsRecordingFallback(false);
        setIsListening(false);
        if (!chunks.length) {
          toast.info("आवाज़ रिकॉर्ड नहीं हुई। माइक दबाकर थोड़ा तेज़ बोलें।");
          return;
        }
        const blob = new Blob(chunks, { type: finalMime });
        if (!live) {
          toast.info("Voice recording के लिए पहले लॉगिन करें या नीचे लिखें।");
          return;
        }
        try {
          setIsProcessing(true);
          isProcessingRef.current = true;
          const b64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Read failed"));
            reader.readAsDataURL(blob);
          });
          const res = await api.transcribeVoice(b64, finalMime);
          setIsProcessing(false);
          isProcessingRef.current = false;
          if (res?.text?.trim()) {
            setMicErrorDetail("");
            await handleSendRef.current(res.text.trim());
          } else {
            toast.info("आवाज़ साफ़ समझ नहीं आई। कृपया दोबारा बोलें या लिखकर भेजें।");
          }
        } catch (err) {
          setIsProcessing(false);
          isProcessingRef.current = false;
          const msg = err instanceof Error ? err.message : "Transcription failed";
          setMicErrorDetail(`आवाज़ text में बदलने में दिक्कत आई: ${msg}`);
          toast.error("आवाज़ प्रोसेस नहीं हो पाई। कृपया दोबारा कोशिश करें।");
        }
      };

      recorder.start();
      setMicPermission("granted");
      setMicErrorDetail("");
      setIsRecordingFallback(true);
      setIsListening(true);
      toast.info("🎙️ सुन रहा हूँ… बोलकर दोबारा माइक दबाएं (Stop & Send)");
      return true;
    } catch (err) {
      const detail = describeMicError(err);
      setMicPermission("denied");
      setMicErrorDetail(detail);
      toast.error(detail);
      return false;
    }
  };

  const startAiCall = () => {
    stopSpeaking();
    stopRingtone();
    clearMicTimers();
    setCallSeconds(0);
    setIsMuted(false);
    setTranscript("");
    setCallState("ringing");
    playGentleRing();

    // Request mic permission directly inside user click gesture so Chrome allows it
    void requestMicPermission();
    // Sync latest user profile before greeting (best-effort)
    if (live) void refresh();

    ringTimerRef.current = window.setTimeout(() => {
      stopRingtone();
      setCallState("connected");
      const greeting = buildPersonalizedGreeting();
      setLastAiReply(greeting);
      setHistory((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: greeting,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      speak(greeting, true);
    }, 1500);
  };

  const endAiCall = () => {
    stopRingtone();
    stopSpeaking();
    clearMicTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setCallState("ended");
    toast.success("Call ended · कॉल समाप्त हुई");
  };
  const [history, setHistory] = useState<
    Array<{ id: string; role: "user" | "assistant"; text: string; time: string }>
  >([
    {
      id: "initial",
      role: "assistant",
      text: "नमस्ते! मैं ई-चौक लाइव वॉइस असिस्टेंट हूँ। आप माइक दबाकर सीधे हिंदी या English में बोल सकते हैं—जैसे अपना नाम, हुनर, शहर बदलना या काम खोजना। बोलिए, मैं सुन रहा हूँ!",
      time: "Just now",
    },
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = typeof window !== "undefined" ? (window as unknown as Record<string, any>) : {};
    const SpeechRecognitionAPI = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) return;

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "hi-IN";

      recognition.onstart = () => {
        setIsListening(true);
        setTranscript("");
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        let current = "";
        for (let i = 0; i < event.results.length; i++) {
          current += event.results[i][0].transcript;
        }
        finalTranscriptRef.current = current;
        setTranscript(current);
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onerror = (event: any) => {
        setIsListening(false);
        if (event.error === "service-not-allowed") {
          void startMediaRecordingFallback();
          return;
        }
        if (event.error === "not-allowed") {
          setMicPermission("denied");
          const msg =
            "माइक्रोफ़ोन permission बंद है। Android में: Settings → Apps → E-Chowk → Permissions → Microphone → Allow करें। Browser में: 🔒 icon से Microphone Allow करें।";
          setMicErrorDetail(msg);
          toast.error(msg);
          return;
        }
        if (event.error === "no-speech") {
          if (
            callStateRef.current === "connected" &&
            !isMutedRef.current &&
            !isSpeakingRef.current &&
            !isProcessingRef.current
          ) {
            scheduleMicResume(450);
          }
          return;
        }
        if (event.error !== "aborted") {
          toast.error(`Microphone notice (${event.error}) · माइक में दिक्कत आई, नीचे लिख भी सकते हैं।`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const spoken = finalTranscriptRef.current.trim();
        finalTranscriptRef.current = "";
        if (callStateRef.current === "connected" && spoken) {
          void handleSendRef.current(spoken);
        } else if (
          callStateRef.current === "connected" &&
          !isMutedRef.current &&
          !isSpeakingRef.current &&
          !isProcessingRef.current
        ) {
          scheduleMicResume(450);
        }
      };

      recognitionRef.current = recognition;
    } catch (e) {
      console.warn("Speech recognition not initialized:", e);
    }

    return () => {
      stopRingtone();
      clearMicTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speechQueueRef = useRef<string[]>([]);
  const speechSessionRef = useRef(0);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices() || [];
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const prepareSpeechText = (raw: string) =>
    raw
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[*#_~`>|]/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/₹\s*(\d[\d,]*)/g, "$1 रुपये")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
      .replace(/\s*\/\s*/g, " या ")
      .replace(/\s+/g, " ")
      .trim();

  const splitSpeechChunks = (text: string): string[] => {
    const cleaned = prepareSpeechText(text);
    if (!cleaned) return [];
    const rawParts = cleaned
      .split(/(?<=[।.!?\n])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const chunks: string[] = [];
    for (const part of rawParts) {
      if (part.length <= 140) {
        chunks.push(part);
      } else {
        const words = part.split(" ");
        let buf = "";
        for (const w of words) {
          if ((buf + " " + w).trim().length > 130) {
            if (buf.trim()) chunks.push(buf.trim());
            buf = w;
          } else {
            buf = (buf + " " + w).trim();
          }
        }
        if (buf.trim()) chunks.push(buf.trim());
      }
    }
    return chunks;
  };

  const pickBestVoice = (sampleText: string): SpeechSynthesisVoice | null => {
    const voices = voicesRef.current.length
      ? voicesRef.current
      : typeof window !== "undefined" && "speechSynthesis" in window
        ? window.speechSynthesis.getVoices()
        : [];
    if (!voices.length) return null;
    const hasDevanagari = /[\u0900-\u097F]/.test(sampleText);
    const preferred = [
      (v: SpeechSynthesisVoice) => v.name.includes("Google हिन्दी"),
      (v: SpeechSynthesisVoice) => v.name.toLowerCase().includes("swara"),
      (v: SpeechSynthesisVoice) => v.name.toLowerCase().includes("madhur"),
      (v: SpeechSynthesisVoice) => v.lang.toLowerCase() === "hi-in",
      (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith("hi"),
      (v: SpeechSynthesisVoice) => !hasDevanagari && v.lang.toLowerCase() === "en-in",
      (v: SpeechSynthesisVoice) => v.lang.toLowerCase().includes("-in"),
    ];
    for (const test of preferred) {
      const match = voices.find(test);
      if (match) return match;
    }
    return voices[0] ?? null;
  };

  const speak = (text: string, resumeMicAfter = false, messageId?: string) => {
    if (speakFallbackTimerRef.current) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
    const sessionToken = ++speechSessionRef.current;
    speechQueueRef.current = [];

    if (
      !speakerOnRef.current ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      if (resumeMicAfter && callStateRef.current === "connected") {
        scheduleMicResume(250);
      }
      return;
    }

    const chunks = splitSpeechChunks(text);
    if (!chunks.length) {
      if (resumeMicAfter && callStateRef.current === "connected") {
        scheduleMicResume(250);
      }
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }

    speechQueueRef.current = chunks;
    const bestVoice = pickBestVoice(text);
    isSpeakingRef.current = true;
    setIsSpeaking(true);
    setSpeakingMsgId(messageId ?? null);

    const finishAll = () => {
      if (speechSessionRef.current !== sessionToken) return;
      if (speakFallbackTimerRef.current) {
        window.clearTimeout(speakFallbackTimerRef.current);
        speakFallbackTimerRef.current = null;
      }
      speechQueueRef.current = [];
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setSpeakingMsgId(null);
      if (resumeMicAfter && callStateRef.current === "connected" && !isMutedRef.current) {
        scheduleMicResume(300);
      }
    };

    const speakNext = () => {
      if (speechSessionRef.current !== sessionToken) return;
      const next = speechQueueRef.current.shift();
      if (!next) {
        finishAll();
        return;
      }
      if (speakFallbackTimerRef.current) {
        window.clearTimeout(speakFallbackTimerRef.current);
      }
      const utterance = new SpeechSynthesisUtterance(next);
      const hasDevanagari = /[\u0900-\u097F]/.test(next);
      utterance.lang = hasDevanagari ? "hi-IN" : bestVoice?.lang || "en-IN";
      if (bestVoice) utterance.voice = bestVoice;
      utterance.rate = 0.96;
      utterance.pitch = 1.0;

      let advanced = false;
      const advance = () => {
        if (advanced || speechSessionRef.current !== sessionToken) return;
        advanced = true;
        if (speakFallbackTimerRef.current) {
          window.clearTimeout(speakFallbackTimerRef.current);
          speakFallbackTimerRef.current = null;
        }
        window.setTimeout(speakNext, 60);
      };

      utterance.onend = advance;
      utterance.onerror = advance;

      // Safety fallback per chunk so Chrome never stalls silently
      const chunkTimeout = Math.min(18000, Math.max(4000, next.length * 105));
      speakFallbackTimerRef.current = window.setTimeout(advance, chunkTimeout);

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        advance();
      }
    };

    // Slight pause after cancel() fixes Chrome cutting off the very first word
    window.setTimeout(speakNext, 80);
  };

  const stopSpeaking = () => {
    speechSessionRef.current += 1;
    speechQueueRef.current = [];
    if (speakFallbackTimerRef.current) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setSpeakingMsgId(null);
  };

  const handleSend = async (textToSend: string) => {
    const text = textToSend.trim();
    if (!text || isProcessing) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    stopSpeaking();

    const userMsgId = crypto.randomUUID();
    const userMsg = {
      id: userMsgId,
      role: "user" as const,
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setHistory((prev) => [...prev, userMsg]);
    setTranscript("");
    setTypedInput("");
    isProcessingRef.current = true;
    setIsProcessing(true);

    try {
      let reply = "";
      if (live) {
        const res = await sendAgentMessage(text);
        if (!res?.reply) {
          throw new Error("Empty reply");
        }
        reply = res.reply;
        void refresh();
      } else {
        const understood = await mockMarketplaceService.understand(text, role, jobs);
        reply =
          understood.parts.map((p) => p.text).join(" ") ||
          "मैंने आपकी बात समझ ली है। कृपया अपने वर्कस्पेस में चेक करें।";
      }

      const botId = crypto.randomUUID();
      const botMsg = {
        id: botId,
        role: "assistant" as const,
        text: reply,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setHistory((prev) => [...prev, botMsg]);
      setLastAiReply(reply);
      speak(reply, callStateRef.current === "connected", botId);
    } catch {
      toast.error("AI Assistant request failed · कृपया दोबारा कोशिश करें।");
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  };
  handleSendRef.current = handleSend;

  const toggleListen = () => {
    if (isRecordingFallback) {
      stopMediaRecording();
      setIsListening(false);
      return;
    }
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
      if (transcript.trim()) {
        void handleSend(transcript);
      }
    } else {
      stopSpeaking();
      setTranscript("");
      setMicErrorDetail("");
      const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
      const isAndroidWebView = /;\s*wv\)/i.test(ua) || (/\bAndroid\b/i.test(ua) && /\bVersion\/\d/i.test(ua));
      if (!recognitionRef.current || isAndroidWebView) {
        // Android WebView often lacks working Google SpeechRecognition — use native MediaRecorder + Whisper STT!
        void startMediaRecordingFallback();
        return;
      }
      void requestMicPermission().then((ok) => {
        if (!ok) return;
        try {
          finalTranscriptRef.current = "";
          recognitionRef.current.start();
        } catch {
          void startMediaRecordingFallback();
        }
      });
    }
  };

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history, isProcessing, transcript]);

  const presets = [
    "मेरा नाम राहुल है, मैं जयपुर में बढ़ई हूँ और ₹850 रोज़ लेता हूँ",
    "मुझे कल के लिए 2 पेंटर चाहिए ₹700 में",
    "जयपुर में उपलब्ध इलेक्ट्रीशियन के काम दिखाओ",
    "मेरी प्रोफाइल और दैनिक मजदूरी चेक करो",
  ];

  return (
    <AppShell>
      <div className="voice-page">
        <div className="between">
          <Link to="/" className="text-link">
            ← Back to E-Chowk
          </Link>
          <div className="flex items-center gap-2">
            <Pill tone="success">LIVE IN-APP VOICE AI</Pill>
            {live && (
              <Pill tone="neutral">
                {currentUser?.role === "employer" ? "Employer" : "Worker"} · {currentUser?.full_name || "Active"}
              </Pill>
            )}
          </div>
        </div>

        {/* ─── Microphone Diagnostic Banner (shows exact OS/permission reason if blocked) ─── */}
        {micErrorDetail && (
          <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start gap-2">
              <MicOff className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <strong className="block text-xs uppercase tracking-wide text-rose-800">
                  Microphone Diagnostic · माइक समस्या
                </strong>
                <span className="text-xs leading-snug">{micErrorDetail}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void requestMicPermission()}
              >
                Retry Mic
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMicErrorDetail("")}
              >
                Hide
              </Button>
            </div>
          </div>
        )}

        {/* ─── Real Phone-Call Style AI Helpline Card ─── */}
        {callState === "idle" && (
          <section className="mb-6 p-5 rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-50/80 via-card to-card shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
                <Phone className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <strong className="text-base">E-Chowk AI Helpline Call</strong>
                  <Pill tone="success">₹0 Free · Live</Pill>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  बिल्कुल असली फ़ोन कॉल की तरह हिंदी में बात करें और Worker / Employer रजिस्टर करें।
                </p>
              </div>
            </div>
            <Button
              size="lg"
              onClick={startAiCall}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-6 shrink-0 w-full sm:w-auto"
            >
              <Phone className="h-4 w-4 mr-2" />
              Call E-Chowk AI · अभी कॉल करें
            </Button>
          </section>
        )}

        {(callState === "ringing" || callState === "connected") && (
          <section className="mb-6 rounded-3xl bg-slate-950 text-white p-6 sm:p-8 shadow-xl border border-slate-800 max-w-md mx-auto w-full text-center space-y-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                E-Chowk Voice AI
              </span>
              <span className="font-mono">
                {callState === "ringing" ? "Ringing…" : formatTimer(callSeconds)}
              </span>
            </div>

            <div className="py-2 flex flex-col items-center gap-3">
              <div
                className={`h-24 w-24 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg ${
                  callState === "ringing" || isSpeaking || isListening
                    ? "ring-8 ring-emerald-500/25 animate-pulse"
                    : ""
                }`}
              >
                <Phone className="h-10 w-10 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">E-Chowk AI Helpline</h2>
                <p className="text-xs text-emerald-300 mt-1">
                  {callState === "ringing"
                    ? "कॉल लग रही है… Ringing"
                    : isProcessing
                      ? "सोच रहा हूँ… Processing"
                      : isSpeaking
                        ? "AI बोल रहा है… Speaking (Hindi)"
                        : isMuted
                          ? "माइक म्यूट है · Muted"
                          : isListening
                            ? "सुन रहा हूँ… बोलिए"
                            : "कनेक्टेड · बोलने के लिए माइक दबाएं"}
                </p>
              </div>
            </div>

            {micPermission === "denied" && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-2.5 text-xs text-amber-200 flex items-center justify-between gap-2 text-left">
                <span>माइक की अनुमति बंद है। ब्राउज़र में Allow करें या नीचे लिखें।</span>
                <button
                  type="button"
                  onClick={() => {
                    void requestMicPermission().then((ok) => {
                      if (ok) startMicSafe();
                    });
                  }}
                  className="underline font-semibold shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {(transcript || lastAiReply) && (
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-left text-xs space-y-1.5 max-h-28 overflow-y-auto">
                {transcript ? (
                  <p className="text-emerald-300">
                    <strong>आप:</strong> {transcript}
                  </p>
                ) : (
                  <p className="text-slate-200">
                    <strong>AI:</strong> {lastAiReply}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-5 pt-2">
              <button
                type="button"
                aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                onClick={() => {
                  const next = !isMuted;
                  setIsMuted(next);
                  isMutedRef.current = next;
                  if (next && recognitionRef.current) {
                    clearMicTimers();
                    try {
                      recognitionRef.current.stop();
                    } catch {
                      // ignore
                    }
                  } else if (!next && callState === "connected" && !isSpeaking) {
                    void requestMicPermission().then((ok) => {
                      if (ok) startMicSafe();
                    });
                  }
                }}
                className={`h-14 w-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isMuted ? "bg-amber-500 text-slate-950" : "bg-slate-800 hover:bg-slate-700 text-white"
                }`}
              >
                {isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              </button>

              <button
                type="button"
                aria-label="End call"
                onClick={endAiCall}
                className="h-16 w-16 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer"
              >
                <PhoneOff className="h-7 w-7" />
              </button>

              <button
                type="button"
                aria-label={speakerOn ? "Mute AI voice" : "Enable AI voice"}
                onClick={() => {
                  const next = !speakerOn;
                  setSpeakerOn(next);
                  if (!next) stopSpeaking();
                }}
                className={`h-14 w-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  !speakerOn ? "bg-amber-500 text-slate-950" : "bg-slate-800 hover:bg-slate-700 text-white"
                }`}
              >
                {speakerOn ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}
              </button>
            </div>
          </section>
        )}

        {callState === "ended" && (
          <section className="mb-6 p-5 rounded-2xl border bg-card flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <strong className="text-sm">Call ended · कॉल समाप्त ({formatTimer(callSeconds)})</strong>
              <p className="text-xs text-muted-foreground mt-0.5">
                आपकी बातचीत नीचे ट्रांस्क्रिप्ट में सेव है।
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={startAiCall} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Phone className="h-3.5 w-3.5 mr-1.5" /> Call again
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to={role === "employer" ? "/employer" : "/worker"}>Dashboard</Link>
              </Button>
            </div>
          </section>
        )}

        {/* ─── Gemini-Style Scrollable Chat + Sticky Bottom Mic Bar ─── */}
        <section className="flex flex-col rounded-3xl border bg-card shadow-sm overflow-hidden min-h-[58vh] max-h-[72vh]">
          {/* Top bar inside chat */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b bg-muted/30 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">E-Chowk Gemini Voice AI</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {isListening
                    ? "Listening… सुन रहा हूँ, बोलिए"
                    : isProcessing
                      ? "Thinking… जवाब तैयार हो रहा है"
                      : isSpeaking
                        ? "Speaking… हिंदी में बोल रहा हूँ"
                        : "Real-Time Sync · Hindi & Hinglish"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isSpeaking && (
                <Button size="sm" variant="outline" onClick={stopSpeaking} className="h-8 text-xs">
                  <VolumeX className="h-3.5 w-3.5 mr-1" />
                  Stop
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  stopSpeaking();
                  setHistory([
                    {
                      id: "initial",
                      role: "assistant",
                      text: "नमस्ते! मैं ई-चौक हूँ। आपकी क्या मदद करूँ?",
                      time: "Just now",
                    },
                  ]);
                }}
              >
                Clear
              </Button>
            </div>
          </div>

          {/* Scrollable Messages Area */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {history.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${
                  msg.role === "user" ? "flex-row-reverse" : "flex-row"
                }`}
              >
                <span
                  className={`h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                    msg.role === "assistant"
                      ? "bg-primary/10 text-primary"
                      : "bg-slate-800 text-white"
                  }`}
                >
                  {msg.role === "assistant" ? <Sparkles className="h-4 w-4" /> : "ME"}
                </span>
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-sm"
                      : "bg-muted/70 text-foreground border rounded-tl-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  <div
                    className={`flex items-center justify-between gap-3 mt-1.5 text-[11px] ${
                      msg.role === "user" ? "text-primary-foreground/75" : "text-muted-foreground"
                    }`}
                  >
                    <span>{msg.time}</span>
                    {msg.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => {
                          if (speakingMsgId === msg.id) stopSpeaking();
                          else speak(msg.text, false, msg.id);
                        }}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
                      >
                        {speakingMsgId === msg.id ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5" /> Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" /> Read aloud
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isProcessing && (
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                  <Sparkles className="h-4 w-4 animate-pulse" />
                </span>
                <div className="rounded-2xl bg-muted/70 border px-4 py-2.5 text-sm text-muted-foreground">
                  सोच रहा हूँ… Gemini Flash AI
                </div>
              </div>
            )}

            {/* Quick presets shown when chat is fresh */}
            {history.length <= 1 && (
              <div className="pt-2">
                <span className="text-xs text-muted-foreground block mb-2">
                  आप ऐसा बोल या लिख सकते हैं:
                </span>
                <div className="flex flex-wrap gap-2">
                  {presets.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={isProcessing}
                      onClick={() => void handleSend(preset)}
                      className="text-xs bg-background hover:bg-accent border px-3 py-2 rounded-xl text-left transition-colors cursor-pointer"
                    >
                      “{preset}”
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={chatBottomRef} />
          </div>

          {/* Live transcript floating bar when speaking */}
          {transcript && (
            <div className="mx-3 mb-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
              <span className="text-foreground truncate">
                <strong className="text-emerald-700 mr-1">सुन रहा हूँ:</strong> “{transcript}”
              </span>
              <Button
                size="sm"
                className="h-7 text-xs shrink-0"
                disabled={isProcessing}
                onClick={() => void handleSend(transcript)}
              >
                Send
              </Button>
            </div>
          )}

          {/* Bottom Gemini-style Composer Bar (Text + Big Mic + Send) */}
          <div className="border-t bg-background p-3 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typedInput.trim()) void handleSend(typedInput);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                placeholder="हिंदी या English में बोलें या लिखें…"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                disabled={isProcessing}
                className="flex-1 h-12 rounded-full border bg-muted/40 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button
                type="button"
                aria-label={isListening ? "Stop listening and send" : "Tap to speak"}
                onClick={toggleListen}
                disabled={isProcessing}
                className={`h-12 w-12 rounded-full flex items-center justify-center shrink-0 transition-all shadow-md cursor-pointer ${
                  isListening
                    ? "bg-red-600 text-white ring-4 ring-red-500/30 animate-pulse"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                {isListening ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="submit"
                aria-label="Send message"
                disabled={isProcessing || !typedInput.trim()}
                className="h-12 w-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-5 w-5" />
              </button>
            </form>
            <div className="flex items-center justify-between mt-2 px-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                Powered by Gemini Flash AI · E-Chowk verified tools
              </span>
              <span className="hidden sm:inline">माइक दबाएं और बोलकर काम करवाएं</span>
            </div>
          </div>
        </section>

        <div className="mt-5 flex justify-center gap-3">
          <Button asChild className="button-large">
            <Link to={role === "employer" ? "/employer" : "/worker"}>
              View Your Workspace <ArrowRight className="h-4 w-4 ml-1" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="button-large">
            <Link to="/profile">
              <UserRound className="h-4 w-4 mr-1" />
              Check Profile
            </Link>
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
export function Assistant() {
  const { messages, setMessages, jobs, role, apply, live, sendAgentMessage } = useDemo();
  const [status, setStatus] = useState<"ready" | "submitted">("ready");
  const [input, setInput] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    mounted.current = true;
    textarea.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);
  async function send(text: string) {
    if (!text.trim() || status === "submitted") return;
    const msg = {
      id: crypto.randomUUID(),
      role: "user" as const,
      parts: [{ type: "text" as const, text }],
    };
    setMessages((prev) => [...prev, msg]);
    setStatus("submitted");
    setInput("");
    textarea.current?.focus();
    try {
      if (live) {
        await sendAgentMessage(text);
      } else {
        const result = await mockMarketplaceService.understand(text, role, jobs);
        if (!mounted.current) return;
        setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "assistant", ...result }]);
      }
    } catch {
      if (mounted.current)
        toast.error("Could not complete request · कृपया दोबारा कोशिश करें।");
    } finally {
      if (mounted.current) {
        setStatus("ready");
        textarea.current?.focus();
      }
    }
  }
  const suggested = jobs.find((j) => j.status === "open" && j.required_skill === "Plumber");
  return (
    <AppShell>
      <PageHeading
        title="AI Assistant"
        hindi="Chat in Hindi or English · लिखकर अपनी बात कहिए"
        action={
          <Button variant="outline" size="sm" onClick={() => setHistoryOpen(!historyOpen)}>
            <Clock3 />
            Session history ({messages.filter((m) => m.role === "user").length})
          </Button>
        }
      />
      {historyOpen && (
        <div className="panel mb-5">
          <h3>This conversation</h3>
          <p className="small muted mt-2">
            Session-only history. A page refresh clears the demo conversation.
          </p>
          {messages.filter((m) => m.role === "user").length ? (
            messages
              .filter((m) => m.role === "user")
              .map((m) => (
                <p key={m.id} className="small mt-3">
                  {m.parts.map((p) => p.text).join(" ")}
                </p>
              ))
          ) : (
            <p className="small muted mt-3">Your messages will appear here.</p>
          )}
        </div>
      )}
      <div
        className={`chat-layout ${messages.some((m) => m.role === "user") ? "" : "chat-layout-empty"}`}
      >
        <section className="chat-main">
          <div className="chat-header">
            <div className="flex-row">
              <Brand compact />
              <span className="dot" />
            </div>
            <Pill tone="neutral">{live ? "Live AI assistant" : "Sign in for AI"}</Pill>
          </div>
          <Conversation
            className="chat-transcript"
            initial={messages.some((m) => m.role === "user") ? "smooth" : false}
            resize="smooth"
          >
            <ConversationContent className="chat-message-stack">
              {messages.map((m) => (
                <Message key={m.id} from={m.role}>
                  <MessageContent>
                    <>
                      {m.parts.map((part, i) =>
                        part.type === "text" ? (
                          <MessageResponse key={i}>{part.text}</MessageResponse>
                        ) : null,
                      )}
                      {m.tool && (
                        <Tool defaultOpen={false} className="mt-4">
                          <ToolHeader
                            type="tool-marketplace"
                            state="output-available"
                            title="Marketplace action"
                          />
                          <ToolContent>
                            <div className="notice">
                              <ShieldCheck />
                              <span>{m.tool}</span>
                            </div>
                            <p className="small muted mt-3">
                              No direct database access. Backend permission checks are represented
                              here as a simulation.
                            </p>
                          </ToolContent>
                        </Tool>
                      )}
                      {m.tool?.includes("find_job") && suggested && (
                        <div className="mt-3">
                          <Link
                            to="/jobs/$jobId"
                            params={{ jobId: suggested.id }}
                            className="text-link"
                          >
                            Review {suggested.title} <ArrowRight />
                          </Link>
                          <div className="mt-3">
                            <Confirm
                              title="Apply for this job?"
                              description={`${suggested.title} · ₹${suggested.offered_wage}/day. The backend must check role, open status, and duplicates.`}
                              trigger={<Button size="sm">Confirm application</Button>}
                              onConfirm={() => apply(suggested)}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  </MessageContent>
                </Message>
              ))}
              {!messages.some((m) => m.role === "user") && (
                <div className="chat-starters">
                  <h3>What can we do today?</h3>
                  <p className="muted small">कैसे मदद करूँ?</p>
                  <div className="starter-grid">
                    {[
                      {
                        label: role === "employer" ? "Find workers" : "Find a job",
                        hindi: role === "employer" ? "कामगार ढूँढें" : "काम ढूँढें",
                        icon: role === "employer" ? UsersRound : BriefcaseBusiness,
                        prompt:
                          role === "employer"
                            ? "Find a plumber worker near Mansarovar."
                            : "Bhai mujhe kal Jaipur mein plumber ka kaam chahiye.",
                      },
                      {
                        label: "Update profile",
                        hindi: "प्रोफाइल बदलें",
                        icon: UserRound,
                        prompt: "Help me update my profile.",
                      },
                      {
                        label: "Check application",
                        hindi: "आवेदन की स्थिति",
                        icon: Clock3,
                        prompt: "Check my application status.",
                      },
                    ].map((starter) => (
                      <Button
                        key={starter.label}
                        variant="outline"
                        className="starter-prompt"
                        disabled={status === "submitted"}
                        onClick={() => void send(starter.prompt)}
                      >
                        <starter.icon />
                        <span>
                          {starter.label}
                          <small className="bilingual-subtext">{starter.hindi}</small>
                        </span>
                        <ArrowRight className="ml-auto" />
                      </Button>
                    ))}
                  </div>
                  <p className="starter-example">
                    {role === "employer"
                      ? "“Mansarovar mein kal ek plumber chahiye.”"
                      : "“Bhai, mujhe kal Jaipur mein plumber ka kaam chahiye.”"}
                  </p>
                </div>
              )}
              {status === "submitted" && (
                <Message from="assistant">
                  <MessageContent>
                    <Shimmer>समझ रहा हूँ… Understanding your request</Shimmer>
                  </MessageContent>
                </Message>
              )}
            </ConversationContent>
            {messages.some((m) => m.role === "user") && <ConversationScrollButton />}
          </Conversation>
          <div className="chat-composer">
            <PromptInput onSubmit={(msg) => send(msg.text)}>
              <PromptInputTextarea
                ref={textarea}
                aria-label="Message E-Chowk"
                placeholder="Kaam ke baare mein bataiye… Type in Hindi or English"
                value={input}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInput(e.target.value)}
              />
              <PromptInputFooter>
                <Button asChild variant="ghost" size="sm" title="Voice AI / बोलकर काम">
                  <Link to="/voice">
                    <Mic /> Voice AI
                  </Link>
                </Button>
                <span className="text-xs text-muted-foreground">हिंदी / English</span>
                <PromptInputSubmit
                  status={status}
                  disabled={status === "submitted" || !input.trim()}
                  aria-label="Send message"
                />
              </PromptInputFooter>
            </PromptInput>
            <p className="chat-footnote">
              {live ? "Live AI responses · Backend agent connected. You confirm every consequential action." : "Mock AI responses · No live model calls. You confirm every consequential action."}
            </p>
          </div>
        </section>
        <aside className="chat-aside">
          {messages.some((m) => m.role === "user") && (
            <section className="panel">
              <h3>What can we do today?</h3>
              <p>कैसे मदद करूँ?</p>
              <div className="context-actions">
                {[
                  {
                    text: "Find a job",
                    icon: BriefcaseBusiness,
                    prompt: "Bhai mujhe kal Jaipur mein plumber ka kaam chahiye.",
                  },
                  { text: "Update profile", icon: UserRound, prompt: "Help me update my profile." },
                  {
                    text: "Check application",
                    icon: Clock3,
                    prompt: "Check my application status.",
                  },
                  {
                    text: "Find workers",
                    icon: UsersRound,
                    prompt: "Find a plumber worker near Mansarovar.",
                  },
                ].map((c) => (
                  <Button
                    key={c.text}
                    disabled={status === "submitted"}
                    variant="outline"
                    onClick={() => void send(c.prompt)}
                  >
                    <c.icon />
                    {c.text}
                    <ArrowRight className="ml-auto" />
                  </Button>
                ))}
              </div>
            </section>
          )}
          <section className="panel">
            <IconBox tone="green">
              <ShieldCheck />
            </IconBox>
            <h3 className="mt-4">You stay in control.</h3>
            <p>
              AI interprets your request. The backend validates the action. You confirm before
              anything changes.
            </p>
            <Link to="/architecture" className="text-link mt-4">
              How AI works <ArrowRight />
            </Link>
          </section>
          <DemoNote>
            Advanced AI tool calling is coming soon. This conversation is a UI simulation with
            session-only history.
          </DemoNote>
        </aside>
      </div>
    </AppShell>
  );
}