import Image from "next/image";
import LoginForm from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ nonaktif?: string }>;
}) {
  const { nonaktif } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Image src="/logo.png" alt="Barokah Ridho Ilahi" width={240} height={92} priority />
        </div>
        <div className="card p-6">
          <h1 className="text-xl font-bold">Masuk ke CRM</h1>
          <p className="mb-5 text-sm text-navy/60">Khusus tim internal Barokah Ridho Ilahi.</p>
          {nonaktif && (
            <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Akun kamu sedang dinonaktifkan. Hubungi admin.
            </p>
          )}
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-navy/50">
          Lupa kata sandi? Minta admin reset dari menu Tim.
        </p>
      </div>
    </main>
  );
}
