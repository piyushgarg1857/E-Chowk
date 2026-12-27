import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/components/e-chowk/shared";
import { pageHead } from "@/lib/e-chowk/data";

export const Route = createFileRoute("/terms")({
  head: () =>
    pageHead(
      "Terms of Service · सेवा की शर्तें",
      "Terms and conditions for using the E-Chowk labour marketplace platform.",
    ),
  component: TermsPage,
});

function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main className="container py-12 max-w-3xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Terms of Service · सेवा की शर्तें</h1>
          <p className="text-sm text-muted-foreground mt-2">Last updated: December 27, 2026</p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">1. Acceptance of Terms</h2>
          <p>
            By accessing or using the E-Chowk website or Android application, you agree to be bound
            by these Terms of Service and our{" "}
            <Link to="/privacy" className="text-primary underline">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">2. Accounts &amp; Honest Information</h2>
          <p>
            Users must provide accurate information regarding skills, wages, job descriptions, and
            locations. Spam, impersonation, fraudulent job postings, or abusive conduct will result
            in account suspension.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">3. Marketplace Role &amp; Payments</h2>
          <p>
            E-Chowk connects independent workers and employers directly. The in-app Khata feature
            tracks payment records between parties; E-Chowk does not currently hold, collect, or
            escrow funds. All work agreements and wage settlements are directly between worker and
            employer.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">4. Safety &amp; Contact</h2>
          <p>
            Please verify work details before visiting a site. For help or to report misuse, reach
            us through our{" "}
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
