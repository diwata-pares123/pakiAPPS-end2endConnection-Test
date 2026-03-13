"use client";

import type { FormEvent, ReactNode } from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation"; // Added for routing
import SignupHeader from "./SignupHeader";
import styles from "./CustomerApplication.module.css";

// --- ICONS REMAIN UNCHANGED ---
function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20c0-3.4 2.8-6 7-6s7 2.6 7 6" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 3v4M16 3v4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

type FieldProps = {
  label: string;
  icon?: ReactNode;
  rightIcon?: ReactNode;
  children: ReactNode;
};

function Field({ label, icon, rightIcon, children }: FieldProps) {
  return (
    <label className={styles.fieldBlock}>
      <span className={styles.label}>{label}</span>
      <span className={styles.inputShell}>
        {icon ? <span className={styles.leadingIcon}>{icon}</span> : null}
        {children}
        {rightIcon ? <span className={styles.trailingIcon}>{rightIcon}</span> : null}
      </span>
    </label>
  );
}

function formatPhone(digits: string) {
  const part1 = digits.slice(0, 3);
  const part2 = digits.slice(3, 6);
  const part3 = digits.slice(6, 10);
  return [part1, part2, part3].filter(Boolean).join(" ");
}

export default function CustomerApplication() {
  const router = useRouter(); // Added router for redirecting

  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [email, setEmail] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [today, setToday] = useState("");

  // --- NEW STATES FOR BACKEND INTEGRATION ---
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setToday(new Date().toISOString().split("T")[0]);
  }, []);

  const phoneIsValid = phoneDigits.length === 10;
  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(email.trim());
  const passwordIsValid = /^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;
  const isFormComplete =
    fullName.trim().length > 0 &&
    birthDate.length > 0 &&
    phoneIsValid &&
    emailIsValid &&
    passwordIsValid &&
    passwordsMatch;

  // --- THE NEW ENGINE (API CONNECTION) ---
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isFormComplete) {
      setErrorMessage("Please complete all fields correctly.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(""); // Clear old errors

    try {
      // Format phone to E.164 format as required by your API docs
      const formattedPhone = `+63${phoneDigits}`;

      // ==========================================
      // STEP 1: SUPABASE REGISTRATION
      // ==========================================
      // Note: Replace these with your actual Supabase URL and Anon Key (or use process.env)
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "YOUR_SUPABASE_URL";
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "YOUR_SUPABASE_ANON_KEY";

      const authResponse = await fetch(`${supabaseUrl}/auth/v1/signup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": supabaseKey,
        },
        body: JSON.stringify({
          email: email,
          password: password,
          full_name: fullName,
          phone_number: formattedPhone,
          role: "CUSTOMER", // Based on your API doc requirements
        }),
      });

      const authData = await authResponse.json();

      if (!authResponse.ok) {
        throw new Error(authData.msg || authData.error_description || "Supabase Auth Failed");
      }

      // Extract the token we need for NestJS
      const accessToken = authData.access_token || authData.session?.access_token;

      if (!accessToken) {
        throw new Error("Registration successful, but no access token received.");
      }

      // ==========================================
      // STEP 2: NESTJS CRITICAL HANDOFF (Profile)
      // ==========================================
      const nestResponse = await fetch("http://localhost:3001/api/v1/users/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`, // Passing the token to bypass the Guard
        },
        body: JSON.stringify({
          full_name: fullName,
          phone_number: formattedPhone,
          role: "CUSTOMER",
          terms_accepted_at: new Date().toISOString(), // From your payload specs
        }),
      });

      const nestData = await nestResponse.json();

      if (!nestResponse.ok) {
        throw new Error(nestData.message || "Failed to sync profile with backend.");
      }

      // ==========================================
      // STEP 3: REDIRECT TO DASHBOARD
      // ==========================================
      router.push("/customer/dashboard"); // Replace this with your actual customer homepage path

    } catch (error: any) {
      console.error("Registration Error:", error);
      setErrorMessage(error.message || "An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <SignupHeader backHref="/signup" />
      <div className={styles.contentWrap}>
        <section className={styles.panel}>
          <p className={styles.kicker}>CUSTOMER APPLICATION FORM</p>
          <h1>Personal Details</h1>
          <p className={styles.subtitle}>
            Please provide your legal information for account security.
          </p>

          {/* ADDED: Error Message Display */}
          {errorMessage && (
            <div style={{ color: "red", backgroundColor: "#ffe6e6", padding: "10px", borderRadius: "5px", marginBottom: "15px", fontSize: "14px" }}>
              {errorMessage}
            </div>
          )}

          <form className={styles.formGrid} onSubmit={handleSubmit}>
            <Field label="FULL NAME" icon={<PersonIcon />}>
              <input
                type="text"
                placeholder="Juan Dela Cruz"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
                disabled={isLoading}
              />
            </Field>

            <Field label="DATE OF BIRTH" icon={<CalendarIcon />}>
              <input
                type="date"
                min="1950-01-01"
                max={today}
                value={birthDate}
                onChange={(event) => setBirthDate(event.target.value)}
                required
                disabled={isLoading}
              />
            </Field>

            <label className={styles.fieldBlock}>
              <span className={styles.label}>PHONE NUMBER</span>
              <span className={styles.phoneGroup}>
                <span className={styles.countryCode}>+63</span>
                <span className={styles.inputShell}>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="912 345 6789"
                    value={formatPhone(phoneDigits)}
                    onChange={(event) => {
                      const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 10);
                      setPhoneDigits(digitsOnly);
                    }}
                    maxLength={12}
                    pattern="\d{3}\s\d{3}\s\d{4}"
                    title="Use 10 digits in this format: 912 345 6789"
                    required
                    disabled={isLoading}
                  />
                </span>
              </span>
            </label>

            <Field label="EMAIL ADDRESS" icon={<MailIcon />}>
              <input
                type="email"
                placeholder="juandelacruz@email.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$"
                title="Email must be in a valid format: name@domain.tld"
                required
                disabled={isLoading}
              />
            </Field>

            <Field
              label="PASSWORD"
              icon={<LockIcon />}
              rightIcon={
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={isLoading}
                >
                  <EyeIcon />
                </button>
              }
            >
              <input
                type={showPassword ? "text" : "password"}
                placeholder="8+ chars, number, special char"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                pattern="^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$"
                title="At least 8 characters, with at least one number and one special character."
                required
                disabled={isLoading}
              />
            </Field>

            <Field
              label="CONFIRM PASSWORD"
              icon={<LockIcon />}
              rightIcon={
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() => setShowConfirmPassword((value) => !value)}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  disabled={isLoading}
                >
                  <EyeIcon />
                </button>
              }
            >
              <input
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Repeat password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                pattern="^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$"
                title="At least 8 characters, with at least one number and one special character."
                required
                disabled={isLoading}
              />
            </Field>

            {/* UPDATED: Dynamic Button Text based on isLoading state */}
            <button
              type="submit"
              disabled={isLoading || !isFormComplete}
              className={`${styles.submit} ${isFormComplete ? styles.submitReady : ""}`}
            >
              {isLoading ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}