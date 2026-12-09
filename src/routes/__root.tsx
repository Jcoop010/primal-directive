import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PLAN_META } from "@/lib/billing-policy";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { AppShell } from "@/components/app-shell";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";

const APP_NAME = "Primal Directive";
const PRODUCTION_ORIGIN = "https://primal-directive-loose-ends-co.vercel.app";
const CORRIDOR_STATES = "WV, PA, OH, KY, VA, DC, TN, NC, IN, IL";

const usd = (plan: keyof typeof PLAN_META) =>
  (PLAN_META[plan].unitAmountCents / 100).toString();

const SOFTWARE_APPLICATION_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: APP_NAME,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: PRODUCTION_ORIGIN,
  description:
    "Autonomous Band OS for independent musicians: booking intelligence, settlement and merch leak auditing, 10-state corridor routing, and approval-gated outreach.",
  offers: [
    { "@type": "Offer", name: PLAN_META.weekend_pass.title, price: usd("weekend_pass"), priceCurrency: "USD" },
    { "@type": "Offer", name: PLAN_META.audit_pass.title, price: usd("audit_pass"), priceCurrency: "USD" },
    { "@type": "Offer", name: PLAN_META.tour_pro.title, price: usd("tour_pro"), priceCurrency: "USD" },
    { "@type": "Offer", name: PLAN_META.roster_command.title, price: usd("roster_command"), priceCurrency: "USD" },
    { "@type": "Offer", name: PLAN_META.off_season_vault.title, price: usd("off_season_vault"), priceCurrency: "USD" },
  ],
};

const FAQ_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Primal Directive?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Primal Directive is an Autonomous Band OS for independent musicians: booking intelligence, venue CRM, show and tour economics, merch inventory, settlement leak auditing, and human-approved outreach.",
      },
    },
    {
      "@type": "Question",
      name: "How much does Primal Directive cost?",
      acceptedAnswer: {
        "@type": "Answer",
        text: `Weekend / Short-Run Pass $${usd("weekend_pass")} (up to 5 shows, 21 days), Full Tour Audit Pass $${usd("audit_pass")} (up to 20 shows, 60 days), Tour Manager & Venue Pro $${usd("tour_pro")}/mo, Roster & Agency Command $${usd("roster_command")}/mo, and an Off-Season Vault retention tier at $${usd("off_season_vault")}/mo.`,
      },
    },
    {
      "@type": "Question",
      name: "Which states does the touring corridor cover?",
      acceptedAnswer: {
        "@type": "Answer",
        text: `The 10-state corridor covers ${CORRIDOR_STATES}, with detour-mile, fuel, and avails gap scoring.`,
      },
    },
    {
      "@type": "Question",
      name: "What does the settlement leak auditor check?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Eight deterministic rules across deal formula shortfalls, over-cap promoter expenses, ticket-tier box-office mismatches, unapproved facility or card fees, PRO royalty over-deductions, uncredited advance deposits, unverified withholding, and Square merch split variances.",
      },
    },
    {
      "@type": "Question",
      name: "Does Primal Directive send emails automatically?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Outreach is approval-gated and every message requires explicit human review before sending.",
      },
    },
  ],
};

const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { title: APP_NAME },
      { name: "theme-color", content: "#0B1524" },
      { property: "og:image", content: "https://primaldirective.tech/og-image.svg" },
      { name: "twitter:image", content: "https://primaldirective.tech/og-image.svg" },
      {
        name: "description",
        content:
          "Artist command center — growth advisor, gig pipeline, people, calendar, and real gig economics.",
      },
      { property: "og:title", content: APP_NAME },
      {
        property: "og:description",
        content:
          "Autonomous Band OS: booking intelligence, settlement and merch leak auditing, 10-state corridor routing, and approval-gated outreach.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: APP_NAME },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Syne:wght@600;700;800&display=swap",
      },
    ],
    scripts: [
      { type: "application/ld+json", children: jsonLd(SOFTWARE_APPLICATION_LD) },
      { type: "application/ld+json", children: jsonLd(FAQ_LD) },
    ],
  }),
  component: () => (
    <html lang="en" className="antialiased" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="bg-bg text-fg">
        <PreviewHostBridge />
        <AuthProvider>
          <AppShell>
            <Outlet />
          </AppShell>
          <Toaster
            theme="dark"
            position="bottom-center"
            toastOptions={{
              className:
                "bg-fg text-accent-fg border-0 font-semibold text-xs tracking-wide",
            }}
          />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
