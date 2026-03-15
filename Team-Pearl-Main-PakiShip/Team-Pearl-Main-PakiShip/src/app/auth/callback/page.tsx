"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

export default function AuthCallback() {
  const router = useRouter();
  const [status, setStatus] = useState("Verifying your email...");

  useEffect(() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    async function handleCallback() {
      try {
        // Supabase reads the URL hash to verify the email
        const { data: { session }, error } = await supabase.auth.getSession();

        if (error || !session) {
          setStatus("Verification failed or link expired. Redirecting to login...");
          setTimeout(() => router.push("/login"), 3000);
          return;
        }

        // We don't need to hit NestJS here anymore! The profile + files 
        // were already synced during the initial registration screen.
        setStatus("Email verified! Taking you to Login...");
        setTimeout(() => router.push("/login?verified=true"), 1500);

      } catch (err) {
        console.error("Unexpected error during callback:", err);
        setStatus("An unexpected error occurred. Redirecting...");
        setTimeout(() => router.push("/login"), 3000);
      }
    }

    handleCallback();
  }, [router]);

  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", fontFamily: "sans-serif" }}>
      <h2>{status}</h2>
    </div>
  );
}