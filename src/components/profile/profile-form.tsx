"use client";

import { useState, useTransition } from "react";
import { Loader2, Save } from "lucide-react";
import { updateOwnProfileAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthenticatedUser } from "@/types/domain";

interface ProfileFormProps {
  user: AuthenticatedUser;
}

export function ProfileForm({ user }: ProfileFormProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const result = await updateOwnProfileAction({ fullName });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Profil berhasil diperbarui.",
        });
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {feedback && (
        <div
          role="alert"
          className={
            feedback.type === "success"
              ? "relative overflow-hidden rounded-lg border border-primary bg-card py-2.5 pr-3.5 pl-4 text-sm text-foreground"
              : "relative overflow-hidden rounded-lg border border-danger-border bg-card py-2.5 pr-3.5 pl-4 text-sm text-destructive"
          }
        >
          <span
            aria-hidden="true"
            className={
              feedback.type === "success"
                ? "absolute inset-y-0 left-0 w-1.5 bg-primary"
                : "absolute inset-y-0 left-0 w-1.5 bg-destructive"
            }
          />
          {feedback.text}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="profile-email">Email</Label>
        <Input id="profile-email" value={user.email} disabled readOnly />
      </div>

      <div className="space-y-1.5">
        <Label>Role</Label>
        <div className="flex items-center gap-2 pt-1">
          <span
            className={
              user.role === "admin"
                ? "inline-flex h-6 min-w-[72px] items-center justify-center rounded-md bg-brand-soft px-2.5 text-xs font-semibold text-brand-text"
                : "inline-flex h-6 min-w-[72px] items-center justify-center rounded-md bg-secondary px-2.5 text-xs font-semibold text-secondary-foreground"
            }
          >
            {user.role === "admin" ? "Admin" : "User"}
          </span>
          <span className="text-xs text-muted-foreground">
            Role hanya dapat diubah oleh Administrator.
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="profile-fullname">Nama Lengkap</Label>
        <Input
          id="profile-fullname"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          minLength={2}
          maxLength={120}
          disabled={isPending}
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Menyimpan...
          </>
        ) : (
          <>
            <Save className="mr-2 h-4 w-4" />
            Simpan Perubahan
          </>
        )}
      </Button>
    </form>
  );
}
