"use client";

import type { FormEvent, ReactNode } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import SignupHeader from "./SignupHeader";
import styles from "./DriverApplication.module.css"; 

// --- ICONS ---
function PersonIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M5 20c0-3.4 2.8-6 7-6s7 2.6 7 6" /></svg>; }
function CalendarIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 9h18M8 3v4M16 3v4" /></svg>; }
function MailIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>; }
function LockIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>; }
function EyeIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>; }
function UploadIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 16V6" /><path d="m8.5 9.5 3.5-3.5 3.5 3.5" /><path d="M4 15.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5" /></svg>; }

type FieldProps = { label: string; icon?: ReactNode; rightIcon?: ReactNode; children: ReactNode; };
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

export default function OperatorApplication() {
  const router = useRouter();

  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [email, setEmail] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [dtiFile, setDtiFile] = useState<File | null>(null);
  const [permitFile, setPermitFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const phoneIsValid = phoneDigits.length === 10;
  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(email.trim());
  const passwordIsValid = /^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;
  const isFormComplete = fullName.trim().length > 0 && birthDate.length > 0 && phoneIsValid && emailIsValid && passwordIsValid && passwordsMatch;

  function handlePersonalInfoSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isFormComplete) {
      setErrorMessage("Please complete all fields correctly.");
      return;
    }
    setCurrentStep(2);
  }

  const verificationReady = Boolean(dtiFile) && Boolean(permitFile) && Boolean(proofFile) && acceptedTerms;

  // --- THE NEW ENGINE (API CONNECTION) ---
  async function handleVerificationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verificationReady) return;
    
    setIsLoading(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const formattedPhone = `+63${phoneDigits}`;
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseKey) {
        throw new Error("Supabase environment variables are missing.");
      }

      // ==========================================
      // PRE-CHECK: VERIFY EMAIL & PHONE WITH NESTJS
      // ==========================================
      const checkUrl = `http://localhost:3001/api/v1/users/check-user?email=${encodeURIComponent(email)}&phone=${encodeURIComponent(formattedPhone)}`;
      const userCheckResponse = await fetch(checkUrl);
      
      if (!userCheckResponse.ok) {
        const errorData = await userCheckResponse.json();
        throw new Error(errorData.message || "This email or phone number is already registered.");
      }

      // ==========================================
      // STEP 1: SUPABASE REGISTRATION
      // ==========================================
      const authResponse = await fetch(`${supabaseUrl}/auth/v1/signup?redirect_to=http://localhost:3000/auth/callback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": supabaseKey,
        },
        body: JSON.stringify({
          email: email,
          password: password,
          data: {
            full_name: fullName,
            phone_number: formattedPhone,
            role: "OPERATOR", 
          }
        }),
      });

      const authData = await authResponse.json();

      if (!authResponse.ok) {
        throw new Error(authData.msg || authData.error_description || "Registration failed.");
      }

      // Supabase gives us the ID immediately, even if email confirmation is required!
      const userId = authData.id || authData.user?.id;
      if (!userId) throw new Error("Failed to get User ID from Supabase.");

      // ==========================================
      // STEP 2: IMMEDIATELY SYNC FILES WITH NESTJS
      // ==========================================
      const formData = new FormData();
      formData.append("user_id", userId);
      formData.append("full_name", fullName);
      formData.append("email", email); 
      formData.append("phone_number", formattedPhone);
      formData.append("role", "OPERATOR");
      formData.append("date_of_birth", birthDate);
      formData.append("terms_accepted_at", new Date().toISOString());

      // Append the actual files
      if (dtiFile) formData.append("dtiFile", dtiFile);
      if (permitFile) formData.append("permitFile", permitFile);
      if (proofFile) formData.append("proofFile", proofFile);

      const res = await fetch("http://localhost:3001/api/v1/users/profile", {
        method: "POST",
        // Note: No 'Authorization' header here! NestJS uses the 'user_id' in the FormData.
        body: formData,
      });

      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error(`NestJS Backend returned an invalid response (Is it running?). Status: ${res.status}`);
      }

      const resData = await res.json();
      if (!res.ok) {
        if (resData.message && (resData.message.includes("duplicate") || resData.message.includes("already exists"))) {
          throw new Error("This email or phone number is already registered.");
        }
        throw new Error(resData.message || "Profile creation failed.");
      }

      // ==========================================
      // STEP 3: SUCCESS / CHECK EMAIL
      // ==========================================
      const accessToken = authData.access_token || authData.session?.access_token;
      
      // If email confirmation is disabled on Supabase, they get a token instantly
      if (accessToken) {
        router.push("/operator/dashboard"); 
      } else {
        // If email confirmation is enabled, stop here and tell them to check their inbox
        setSuccessMessage("Account created & files uploaded! Please check your email inbox to verify your account before logging in.");
      }
      
    } catch (error: any) {
      console.error("Registration Error:", error); 
      setErrorMessage(error.message || "An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <SignupHeader backHref="/signup/operator" />
      <div className={styles.contentWrap}>
        <section className={styles.panel}>
          <div className={styles.steps}>
            <div className={`${styles.step} ${currentStep === 1 ? styles.stepActive : ""}`}>1. PERSONAL INFO</div>
            <div className={`${styles.step} ${currentStep === 2 ? styles.stepActive : ""}`}>2. VERIFICATION</div>
          </div>

          <div className={styles.body}>
            {errorMessage && (
              <div style={{ color: "#d32f2f", backgroundColor: "#ffebee", padding: "12px", borderRadius: "6px", marginBottom: "20px", fontSize: "14px", fontWeight: "500", border: "1px solid #ef9a9a" }}>
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div style={{ color: "#1b5e20", backgroundColor: "#e8f5e9", padding: "12px", borderRadius: "6px", marginBottom: "20px", fontSize: "14px", fontWeight: "600", border: "1px solid #c8e6c9" }}>
                {successMessage}
              </div>
            )}

            {currentStep === 1 ? (
              <>
                <p className={styles.kicker}>OPERATOR APPLICATION FORM</p>
                <h1>Personal Details</h1>
                <p className={styles.subtitle}>Please provide your legal information for account security.</p>
                
                <form className={styles.formGrid} onSubmit={handlePersonalInfoSubmit}>
                  <Field label="FULL NAME" icon={<PersonIcon />}>
                    <input type="text" placeholder="Juan Dela Cruz" value={fullName} onChange={(event) => setFullName(event.target.value)} required disabled={isLoading} />
                  </Field>

                  <Field label="DATE OF BIRTH" icon={<CalendarIcon />}>
                    <input type="date" min="1950-01-01" max="2008-12-31" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} required disabled={isLoading} />
                  </Field>

                  <label className={styles.fieldBlock}>
                    <span className={styles.label}>PHONE NUMBER</span>
                    <span className={styles.phoneGroup}>
                      <span className={styles.countryCode}>+63</span>
                      <span className={styles.inputShell}>
                        <input type="text" inputMode="numeric" placeholder="912 345 6789" value={formatPhone(phoneDigits)} onChange={(event) => {
                          const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 10);
                          setPhoneDigits(digitsOnly);
                        }} maxLength={12} pattern="\d{3}\s\d{3}\s\d{4}" title="Use 10 digits in this format: 912 345 6789" required disabled={isLoading} />
                      </span>
                    </span>
                  </label>

                  <Field label="EMAIL ADDRESS" icon={<MailIcon />}>
                    <input type="email" placeholder="juandelacruz@email.com" value={email} onChange={(event) => setEmail(event.target.value)} pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$" title="Email must be in a valid format: name@domain.tld" required disabled={isLoading} />
                  </Field>

                  <Field label="PASSWORD" icon={<LockIcon />} rightIcon={<button type="button" className={styles.iconButton} onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} disabled={isLoading}><EyeIcon /></button>}>
                    <input type={showPassword ? "text" : "password"} placeholder="8+ chars, number, special char" value={password} onChange={(event) => setPassword(event.target.value)} pattern="^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$" title="At least 8 characters, with at least one number and one special character." required disabled={isLoading} />
                  </Field>

                  <Field label="CONFIRM PASSWORD" icon={<LockIcon />} rightIcon={<button type="button" className={styles.iconButton} onClick={() => setShowConfirmPassword(!showConfirmPassword)} aria-label={showConfirmPassword ? "Hide password" : "Show password"} disabled={isLoading}><EyeIcon /></button>}>
                    <input type={showConfirmPassword ? "text" : "password"} placeholder="Repeat password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} pattern="^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$" title="At least 8 characters, with at least one number and one special character." required disabled={isLoading} />
                  </Field>

                  <button type="submit" className={`${styles.submit} ${isFormComplete ? styles.submitReady : ""}`} disabled={!isFormComplete || isLoading}>
                    PROCEED TO DOCUMENTS
                  </button>
                </form>
              </>
            ) : (
              <form className={styles.verifyForm} onSubmit={handleVerificationSubmit}>
                <section className={styles.verifyCard}>
                  <h2>Verification Requirements</h2>
                  <ul><li>DTI Registration</li><li>Mayor's Permit</li><li>Proof of Address</li></ul>
                </section>
                
                <label className={styles.uploadLabel}>DTI REGISTRATION</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".pdf,.jpg,.png" onChange={e => setDtiFile(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><UploadIcon /></span><strong>{dtiFile ? dtiFile.name : "Upload DTI"}</strong></div>
                </label>

                <label className={styles.uploadLabel}>MAYOR'S PERMIT</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".pdf,.jpg,.png" onChange={e => setPermitFile(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><UploadIcon /></span><strong>{permitFile ? permitFile.name : "Upload Permit"}</strong></div>
                </label>

                <label className={styles.uploadLabel}>PROOF OF ADDRESS</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".pdf,.jpg,.png" onChange={e => setProofFile(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><UploadIcon /></span><strong>{proofFile ? proofFile.name : "Upload Proof"}</strong></div>
                </label>

                <label className={styles.termsBox}>
                  <input type="checkbox" checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} disabled={isLoading} />
                  <span>I accept the Terms and Privacy Policy.</span>
                </label>

                <button type="submit" disabled={isLoading || !verificationReady} className={`${styles.submit} ${verificationReady ? styles.submitReady : ""}`}>
                  {isLoading ? "UPLOADING..." : "SUBMIT APPLICATION"}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}