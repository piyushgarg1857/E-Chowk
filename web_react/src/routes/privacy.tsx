import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/components/e-chowk/shared";
import { pageHead } from "@/lib/e-chowk/data";

export const Route = createFileRoute("/privacy")({
  head: () =>
    pageHead(
      "Privacy Policy · गोपनीयता नीति",
      "How E-Chowk collects, uses, and protects your account, profile, and job data.",
    ),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="container py-12 max-w-3xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Privacy Policy · गोपनीयता नीति</h1>
          <p className="text-sm text-muted-foreground mt-2">Last updated: December 27, 2026</p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">1. Information We Collect</h2>
          <p>
            When you create an account or use E-Chowk, we collect the information you provide such as
            your name, email address, phone number (optional), role (worker or employer), skill
            category, daily wage preference, city/location, job posts, applications, ratings, and
            voice/chat assistant messages.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">2. How We Use Your Data</h2>
          <p>
            We use your information strictly to authenticate your account (via Amazon SES Email OTP
            or Google Sign-In), match workers with relevant jobs, enable voice/chat assistance,
            display ratings and notifications, and maintain platform safety and audit logs.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">3. Microphone &amp; Voice AI</h2>
          <p>
            The Android app and web Voice AI feature request microphone access only when you use
            voice search or voice registration. Audio is processed to transcribe your request and is
            not sold to third parties.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">4. Data Security &amp; Retention</h2>
          <p>
            E-Chowk encrypts all traffic over HTTPS/TLS and stores data securely in AWS RDS
            PostgreSQL (Mumbai, <code>ap-south-1</code>) behind restricted network access controls.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">5. Your Rights &amp; Data Deletion</h2>
          <p>
            You may update your profile details anytime in your account settings. To request account
            or data deletion, contact us at{" "}
            <a href="mailto:piyushgarg5931@gmail.com" className="text-primary underline">
              piyushgarg5931@gmail.com
            </a>{" "}
            or visit our{" "}
            <Link to="/support" className="text-primary underline">
              Support page
            </Link>
            .
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
