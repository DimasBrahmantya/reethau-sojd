import { requireSession } from "@/lib/auth/guard";
import { PageTopbar } from "@/components/layout/page-topbar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ProfileForm } from "@/components/profile/profile-form";

export default async function ProfilePage() {
  const user = await requireSession();

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Profil Saya"
        subtitle="Lihat informasi akun Anda dan perbarui nama tampilan."
      />

      <div className="mx-auto w-full max-w-2xl px-6 py-7 xl:px-8">
        <Card className="rounded-xl border-border shadow-none">
          <CardHeader>
            <CardTitle className="font-display text-base font-bold">
              Informasi Pengguna
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Perubahan nama akan langsung tampil pada sesi dan catatan
              aktivitas Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm user={user} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
