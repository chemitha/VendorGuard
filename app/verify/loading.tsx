import { ShieldCheck, Loader2 } from "lucide-react";

export default function VerifyLoading() {
  return (
    <div className="min-h-screen w-full bg-[#121318] text-zinc-100 flex flex-col items-center justify-center p-4 font-sans antialiased">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900/75 p-5 sm:p-6 shadow-2xl flex flex-col items-center text-center space-y-3.5">
        <div className="relative w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <ShieldCheck className="w-6 h-6" />
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400 absolute -bottom-1 -right-1 bg-[#121318] rounded-full" />
        </div>

        <div className="space-y-1">
          <h1 className="text-sm font-bold tracking-tight text-zinc-100">
            Initializing Verification Portal
          </h1>
          <p className="text-[11px] font-mono text-zinc-400">
            Loading cryptographic seal &amp; AP ledger...
          </p>
        </div>
      </div>
    </div>
  );
}
