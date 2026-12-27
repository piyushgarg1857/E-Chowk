import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail, ShieldCheck, Mic, HelpCircle } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/e-chowk/shared";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/e-chowk/data";

export const Route = createFileRoute("/support")({
  head: () =>
    pageHead(
      "Support & Help · सहायता केंद्र",
      "Get help with your E-Chowk account, jobs, Voice AI, or data deletion requests.",
    ),
  component: SupportPage,
});

function SupportPage() {
  return (
    <>
      <SiteHeader />
      <main className="container py-12 max-w-3xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Support &amp; Help · सहायता केंद्र</h1>
          <p className="text-sm text-muted-foreground mt-2">
            ई-चौक से जुड़ी किसी भी मदद, शिकायत, या अकाउंट/डेटा अनुरोध के लिए हमसे संपर्क करें।
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl border bg-card space-y-2">
            <Mail className="h-5 w-5 text-primary" />
            <h2 className="font-semibold text-base">Email Support</h2>
            <p className="text-sm text-muted-foreground">
              For login issues, job disputes, or account deletion requests:
            </p>
            <a
              href="mailto:piyushgarg5931@gmail.com"
              className="text-sm font-medium text-primary underline inline-block"
            >
              piyushgarg5931@gmail.com
            </a>
          </div>

          <div className="p-5 rounded-xl border bg-card space-y-2">
            <Mic className="h-5 w-5 text-primary" />
            <h2 className="font-semibold text-base">Voice AI Help</h2>
            <p className="text-sm text-muted-foreground">
              बोलकर काम खोजें या रजिस्टर करें — माइक्रोफोन अनुमति देकर Voice AI का उपयोग करें।
            </p>
            <Button asChild size="sm" variant="outline">
              <Link to="/voice">Open Voice AI</Link>
            </Button>
          </div>
        </div>

        <div className="p-5 rounded-xl border bg-card space-y-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-primary" />
            <h2 className="font-semibold text-base">Frequently Asked Questions</h2>
          </div>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">Q: How do I sign in?</strong> Use{" "}
              <em>Continue with Google</em> or <em>Email OTP</em> on the{" "}
              <Link to="/login" className="text-primary underline">
                login page
              </Link>
              .
            </p>
            <p>
              <strong className="text-foreground">Q: How do I delete my account?</strong> Email{" "}
              <a href="mailto:piyushgarg5931@gmail.com" className="text-primary underline">
                piyushgarg5931@gmail.com
              </a>{" "}
              from your registered email address with the subject “Delete E-Chowk Account”.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground pt-2">
          <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
          <span>
            Review our{" "}
            <Link to="/privacy" className="text-primary underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link to="/terms" className="text-primary underline">
              Terms of Service
            </Link>
            .
          </span>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
