import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { redeemBetaInvite } from "@/lib/beta-invite";

export const Route = createFileRoute("/join/$code")({
  component: JoinPage,
  head: () => ({
    meta: [
      { title: "Join Primal Directive" },
      {
        name: "description",
        content: "Redeem a friends-beta invite for Primal Directive.",
      },
    ],
  }),
});

type InviteResult = { accepted: boolean; signedIn: boolean; vip: boolean };

function JoinPage() {
  const { code } = Route.useParams();
  const [result, setResult] = useState<InviteResult | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    redeemBetaInvite({ data: { code } })
      .then((redeemed) => {
        if (active) setResult(redeemed);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const accepted = result?.accepted === true;

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
        <BrandLogo variant="apkallu" className="mx-auto size-16" />
        {!result && !failed ? (
          <>
            <h1 className="mt-5 font-display text-2xl font-extrabold">Checking your invite…</h1>
            <p className="mt-2 text-sm text-muted">One moment while we verify the link.</p>
          </>
        ) : accepted ? (
          <>
            <h1 className="mt-5 font-display text-2xl font-extrabold">
              You&apos;re on the friends list.
            </h1>
            <p className="mt-2 text-sm text-muted">
              {result?.vip
                ? "VIP access is active on this account. Everything in the workspace is unlocked."
                : "Your invite is saved to this browser. Sign in and VIP access activates automatically."}
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#EA580C] px-5 text-sm font-bold text-white hover:bg-[#D35400]"
            >
              {result?.signedIn ? "Open workspace" : "Sign in to activate"}
            </Link>
          </>
        ) : (
          <>
            <h1 className="mt-5 font-display text-2xl font-extrabold">
              This invite isn&apos;t active.
            </h1>
            <p className="mt-2 text-sm text-muted">
              The link may have expired or been mistyped. Ask for a fresh invite link, or sign in
              normally.
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-line-strong px-5 text-sm font-bold text-fg hover:border-[#EA580C]/50"
            >
              Go to Primal Directive
            </Link>
          </>
        )}
        <p className="mt-5 text-[11px] text-muted">Primal Directive · friends beta</p>
      </section>
    </main>
  );
}
