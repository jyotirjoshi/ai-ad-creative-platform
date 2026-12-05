"use client";
import { signIn } from "next-auth/react";
import { useState } from "react";
export default function LoginPage() {
  const [error, setError] = useState("");
  return <main className="flex min-h-screen items-center justify-center p-6"><div className="w-full max-w-md space-y-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8">
    <p className="font-bold text-indigo-400">InBFF</p><h1 className="text-3xl font-semibold">Your next creative starts here.</h1><p className="text-zinc-400">Sign in securely to access your workspace.</p>
    {error && <p role="alert" className="text-red-400">{error}</p>}
    <button className="w-full rounded-lg bg-indigo-500 px-5 py-3 font-medium hover:bg-indigo-400" onClick={() => signIn("google", { callbackUrl: "/dashboard" }).catch(() => setError("Sign-in is unavailable. Please try again."))}>Continue with Google</button>
  </div></main>;
}
