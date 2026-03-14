"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function handleLoginRedirect(accessToken: string) {
  // 1. Await the cookies() function (Next.js 15 requirement)
  const cookieStore = await cookies();
  
  // Store Token Securely (httpOnly cookie)
  cookieStore.set("session_token", accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 1 week
  });

  // 2. Fetch Profile from NestJS
  try {
    const response = await fetch("http://localhost:3001/api/v1/users/profile", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    // Handle Backend Errors (from Sequence Diagram)
    if (response.status === 404) {
      redirect("/complete-profile"); // Zombie State
    }
    
    if (response.status === 400 || response.status === 500 || response.status === 503) {
      redirect("/error"); 
    }

    if (response.ok) {
      const { data: profile } = await response.json();

      // 3. Role-Based Redirect Logic
      if (profile.role === "CUSTOMER") {
        redirect("/customer/dashboard");
      } 
      
      if (profile.role === "DRIVER") {
        if (profile.status === "ACTIVE") redirect("/driver/dashboard");
        if (profile.status === "PENDING_APPROVAL") redirect("/driver/awaiting-verification");
        if (profile.status === "REJECTED") redirect("/driver/rejected");
      }

      if (profile.role === "OPERATOR") {
        if (profile.status === "ACTIVE") redirect("/operator/dashboard");
        if (profile.status === "PENDING_APPROVAL") redirect("/operator/awaiting-verification");
        if (profile.status === "REJECTED") redirect("/operator/rejected");
      }
    }
  } catch (error) {
    console.error("Error fetching profile during redirect:", error);
    redirect("/error");
  }
}