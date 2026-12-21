import { GoogleAuth } from "google-auth-library";

let auth: GoogleAuth | undefined;

/** Uses Google-managed ADC or workload federation. Do not pass keys to the mobile app. */
export async function firebaseAccessToken(): Promise<string | null> {
  auth ??= new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/firebase.messaging"] });
  return (await auth.getAccessToken()) || null;
}
