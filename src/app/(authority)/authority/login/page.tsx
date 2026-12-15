"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Landmark, Lock, ShieldHalf } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { authoritySignInAction } from "@/lib/actions/authority";
import { useT } from "@/lib/i18n/use-t";
import { LanguageSwitcher } from "@/components/dashboard/language-switcher";

export default function AuthorityLoginPage() {
  return (
    <React.Suspense fallback={null}>
      <AuthorityLoginForm />
    </React.Suspense>
  );
}

function AuthorityLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    searchParams.get("error") === "not-authority" ? "This account does not have control-room access." : null
  );
  const { t } = useT();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const result = await authoritySignInAction(email, password);
    setPending(false);
    if (!result.success) { setError(result.message ?? "Sign-in failed."); return; }
    router.push("/authority/dashboard");
    router.refresh();
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-1 flex justify-end"><LanguageSwitcher /></div>
          <div className="mb-2 flex size-11 items-center justify-center rounded-2xl bg-gradient-brand text-white">
            <Landmark className="size-5.5" />
          </div>
          <CardTitle>{t("authority.title")}</CardTitle>
          <CardDescription>For police control rooms &amp; municipal safety desks monitoring active journeys in their jurisdiction.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Official email</Label>
              <Input id="email" type="email" autoComplete="username" placeholder="officer@police.gov.in" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">{t("authority.password")}</Label>
              <Input id="password" type="password" autoComplete="current-password" placeholder="********" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <Button type="submit" className="w-full gap-2" disabled={pending}>
              <Lock className="size-4" /> {t("authority.signInToControlRoom")}
            </Button>
            <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              Access is limited to accounts an administrator has granted the authority role. Contact your control-room administrator if you need access.
            </p>
          </form>
        </CardContent>
      </Card>
      <Link href="/dashboard" className="absolute bottom-6 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ShieldHalf className="size-3.5" /> {t("authority.backToApp")}
      </Link>
    </div>
  );
}
