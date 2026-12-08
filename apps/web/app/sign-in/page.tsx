"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api-client";

function SignInInner() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const sp = useSearchParams();
  const returnTo = sp.get("returnTo") ?? "/";
  const authError = sp.get("authError");
  const isDevPrompt = sp.get("dev") === "1";

  const [devOpen, setDevOpen] = React.useState(isDevPrompt);
  const [devAuthEnabled, setDevAuthEnabled] = React.useState(
    isDevPrompt || process.env.NODE_ENV !== "production",
  );
  const [devEmail, setDevEmail] = React.useState("owner@stylishworld.in");
  const [devName, setDevName] = React.useState("Vidit");
  const [loading, setLoading] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    void apiFetch<{ devAuthEnabled: boolean }>("/api/v1/auth/config")
      .then((res) => setDevAuthEnabled(res.devAuthEnabled))
      .catch(() => {});
  }, []);

  const handleGoogleStart = () => {
    window.location.href = `/api/v1/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`;
  };

  const handleDevSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrMsg(null);
    try {
      await apiFetch("/api/v1/auth/dev-login", {
        method: "POST",
        json: {
          email: devEmail.trim(),
          name: devName.trim(),
          emailVerified: true,
        },
      });
      await queryClient.invalidateQueries();
      router.push(returnTo.startsWith("/") ? returnTo : "/");
      router.refresh();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-[400px] space-y-6 text-center">
        <Link href="/" className="inline-block">
          <img
            src="/brand/sw-lockup.svg"
            alt="Stylish World"
            className="mx-auto h-[84px] w-auto"
          />
        </Link>

        <h1 className="font-display text-[32px] font-normal text-ink">
          Welcome
        </h1>
        <p className="text-[15px] leading-[24px] text-graphite">
          Sign in to save your bag, track orders, and check out faster.
        </p>

        {authError === "cancelled" ? (
          <Banner tone="info">
            Sign-in was cancelled. You can try again anytime.
          </Banner>
        ) : null}

        {errMsg ? <Banner tone="error">{errMsg}</Banner> : null}

        <Button
          fullWidth
          variant="secondary"
          onClick={handleGoogleStart}
          className="border-mist hover:border-ink"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Continue with Google
        </Button>

        {devAuthEnabled ? (
          <div className="border-t border-mist pt-4 text-left">
            <button
              type="button"
              onClick={() => setDevOpen((v) => !v)}
              className="w-full text-center text-[13px] text-pewter underline"
            >
              {devOpen ? "Hide local dev sign-in" : "Local dev / test sign-in"}
            </button>
            {devOpen ? (
              <form onSubmit={handleDevSignIn} className="mt-4 space-y-3">
                <Input
                  label="Google email (dev)"
                  type="email"
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                  required
                />
                <Input
                  label="Display name"
                  value={devName}
                  onChange={(e) => setDevName(e.target.value)}
                  required
                />
                <Button type="submit" fullWidth loading={loading}>
                  Sign in (Dev)
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}

        <p className="text-[12px] text-pewter">
          By continuing, you agree to our{" "}
          <Link href="/terms" className="underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <SignInInner />
    </React.Suspense>
  );
}
