import { VeloceLogo } from "../components/VeloceLogo";
import { LoginForm } from "../components/login-form";
import {
  GLASS_PANEL,
  PAGE_AMBIENT_OVERLAY,
  PAGE_GRADIENT_BG,
} from "../lib/theme";

function Login() {
  return (
    <main className={`relative flex min-h-screen w-full items-center justify-center overflow-hidden ${PAGE_GRADIENT_BG} px-4 py-12 text-white`}>
      {/* Background Effects */}
      <div aria-hidden className={PAGE_AMBIENT_OVERLAY} />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-500/15 blur-[140px]" />

      <div className="relative z-10 w-full max-w-lg">
        {/* Brand */}
        <div className="mb-7 flex flex-col items-center text-center">
          <VeloceLogo size="lg" />

          <p className="mt-4 text-sm font-medium tracking-tight text-indigo-100">
            Veloce AI
          </p>
        </div>

        {/* Login Card */}
        <div className={`rounded-3xl p-6 sm:p-9 ${GLASS_PANEL}`}>
          <LoginForm />
        </div>

        {/* Footer */}
     

        <p className="mt-8 text-center text-xs text-zinc-600">
          Powered by intelligent automation
        </p>
      </div>
    </main>
  );
}

export default Login;