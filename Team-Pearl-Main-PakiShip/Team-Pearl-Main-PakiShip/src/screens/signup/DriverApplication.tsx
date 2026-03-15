"use client";

import type { FormEvent, ReactNode } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import SignupHeader from "./SignupHeader";
import styles from "./DriverApplication.module.css";

// --- SVG Icons (Kept for UI) ---
function PersonIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M5 20c0-3.4 2.8-6 7-6s7 2.6 7 6" /></svg>; }
function CalendarIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 9h18M8 3v4M16 3v4" /></svg>; }
function MailIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>; }
function LockIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>; }
function EyeIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>; }
function UploadIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 16V6" /><path d="m8.5 9.5 3.5-3.5 3.5 3.5" /><path d="M4 15.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5" /></svg>; }
function CameraIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 8.5h2.8l1.3-2h6.8l1.3 2h2.8a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V10.5a2 2 0 0 1 2-2Z" /><circle cx="12" cy="14" r="2.8" /></svg>; }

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

export default function DriverApplication() {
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
  
  const [driverLicenseFront, setDriverLicenseFront] = useState<File | null>(null);
  const [driverLicenseBack, setDriverLicenseBack] = useState<File | null>(null);
  const [vehicleFile, setVehicleFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const phoneIsValid = phoneDigits.length === 10;
  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(email.trim());
  const passwordIsValid = /^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;
  const isFormComplete = fullName.trim().length > 0 && birthDate.length > 0 && phoneIsValid && emailIsValid && passwordIsValid && passwordsMatch;

  const handlePersonalInfoSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isFormComplete) {
      setErrorMessage("Please complete all fields correctly.");
      return;
    }
    setCurrentStep(2);
  };

  const verificationReady = !!(driverLicenseFront && driverLicenseBack && vehicleFile && selfieFile && acceptedTerms);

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
            role: "DRIVER",
          }
        }),
      });

      const authData = await authResponse.json();

      if (!authResponse.ok) {
        throw new Error(authData.msg || authData.error_description || "Supabase Auth Failed.");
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
      formData.append("role", "DRIVER"); 
      formData.append("date_of_birth", birthDate); 
      formData.append("terms_accepted_at", new Date().toISOString());

      // Append the driver specific files
      if (driverLicenseFront) formData.append("driverLicenseFront", driverLicenseFront);
      if (driverLicenseBack) formData.append("driverLicenseBack", driverLicenseBack);
      if (vehicleFile) formData.append("vehicleFile", vehicleFile);
      if (selfieFile) formData.append("selfieFile", selfieFile);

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
        router.push("/driver/dashboard"); 
      } else {
        // If email confirmation is enabled, stop here and tell them to check their inbox
        setSuccessMessage("Account created & files uploaded! Please check your email inbox to verify your account before logging in.");
      }
      
    } catch (err: any) {
      console.error("Registration Error:", err);
      setErrorMessage(err.message || "An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <SignupHeader backHref="/signup/driver" />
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
                <p className={styles.kicker}>DRIVER APPLICATION FORM</p>
                <h1>Personal Details</h1>
                <form className={styles.formGrid} onSubmit={handlePersonalInfoSubmit}>
                  <Field label="FULL NAME" icon={<PersonIcon />}>
                    <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Juan dela Cruz" required disabled={isLoading} />
                  </Field>
                  <Field label="DATE OF BIRTH" icon={<CalendarIcon />}>
                    <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} required disabled={isLoading} />
                  </Field>
                  <label className={styles.fieldBlock}>
                    <span className={styles.label}>PHONE NUMBER</span>
                    <span className={styles.phoneGroup}>
                      <span className={styles.countryCode}>+63</span>
                      <span className={styles.inputShell}>
                        <input type="text" inputMode="numeric" value={formatPhone(phoneDigits)} onChange={e => setPhoneDigits(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="912 345 6789" required disabled={isLoading} />
                      </span>
                    </span>
                  </label>
                  <Field label="EMAIL" icon={<MailIcon />}>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="juan@example.com" pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$" title="Email must be in a valid format: name@domain.tld" required disabled={isLoading} />
                  </Field>
                  <Field label="PASSWORD" icon={<LockIcon />} rightIcon={<button type="button" className={styles.iconButton} onClick={() => setShowPassword(!showPassword)} disabled={isLoading}><EyeIcon /></button>}>
                    <input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="8+ chars, number, special char" pattern="^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$" title="At least 8 characters, with at least one number and one special character." required disabled={isLoading} />
                  </Field>
                  <Field label="CONFIRM PASSWORD" icon={<LockIcon />} rightIcon={<button type="button" className={styles.iconButton} onClick={() => setShowConfirmPassword(!showConfirmPassword)} disabled={isLoading}><EyeIcon /></button>}>
                    <input type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Repeat password" pattern="^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$" title="At least 8 characters, with at least one number and one special character." required disabled={isLoading} />
                  </Field>
                  <button type="submit" className={`${styles.submit} ${isFormComplete ? styles.submitReady : ""}`} disabled={isLoading || !isFormComplete}>PROCEED TO DOCUMENTS</button>
                </form>
              </>
            ) : (
              <form className={styles.verifyForm} onSubmit={handleVerificationSubmit}>
                <section className={styles.verifyCard}>
                  <h2>Verification Requirements</h2>
                  <ul><li>Driver's License (Front & Back)</li><li>Vehicle OR/CR</li><li>Selfie with ID</li></ul>
                </section>
                
                <label className={styles.uploadLabel}>DRIVER'S LICENSE (FRONT)</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".jpg,.png" onChange={e => setDriverLicenseFront(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><UploadIcon /></span><strong>{driverLicenseFront ? driverLicenseFront.name : "Upload Front"}</strong></div>
                </label>

                <label className={styles.uploadLabel}>DRIVER'S LICENSE (BACK)</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".jpg,.png" onChange={e => setDriverLicenseBack(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><UploadIcon /></span><strong>{driverLicenseBack ? driverLicenseBack.name : "Upload Back"}</strong></div>
                </label>

                <label className={styles.uploadLabel}>VEHICLE OR/CR</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".jpg,.png" onChange={e => setVehicleFile(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><UploadIcon /></span><strong>{vehicleFile ? vehicleFile.name : "Upload OR/CR"}</strong></div>
                </label>

                <label className={styles.uploadLabel}>SELFIE WITH VALID ID</label>
                <label className={styles.uploadBox}>
                  <input className={styles.hiddenFile} type="file" accept=".jpg,.png" onChange={e => setSelfieFile(e.target.files?.[0] ?? null)} disabled={isLoading} />
                  <div className={styles.uploadInner}><span className={styles.uploadIcon}><CameraIcon /></span><strong>{selfieFile ? selfieFile.name : "Upload Selfie"}</strong></div>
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