# TODO — Manual Console Setup & Current Platform Limitations

> **Note:** These items reflect **current platform, billing, and external console limitations for now** and are **outside what can be implemented automatically right now**. Do **not** attempt to implement or work around the upgraded-tier features below until the external prerequisites in Sections 1 and 2 have been completed manually.

---

## 1. Firebase Console Authentication Setup (Required for Live Logins)

- [ ] **Enable Email/Password Sign-In**
  - Open Firebase Console (`gen-lang-client-0799788486`) → **Authentication → Sign-in method** → enable **Email/Password**.
- [ ] **Configure Facebook OAuth**
  - Create or open your app in the Meta for Developers Console and enable **Facebook Login**.
  - Add the Firebase OAuth redirect URI to your Meta App's Valid OAuth Redirect URIs:
    `https://gen-lang-client-0799788486.firebaseapp.com/__/auth/handler`
  - Copy the **App ID** and **App Secret** into Firebase Console → **Authentication → Sign-in method → Facebook** and enable it.
- [ ] **Verify Authorized Domains & Email Action URLs**
  - Ensure your deployment/preview domains (`ais-dev-gqcqqpyex5kcwobwc7k6nj-967729612847.europe-west2.run.app`, `ais-pre-gqcqqpyex5kcwobwc7k6nj-967729612847.europe-west2.run.app`, and `localhost`) are listed under **Authentication → Settings → Authorized domains**.
  - *(Optional)* Customize the **Email address verification** and **Password reset** templates under **Authentication → Templates** and configure the action URL to point to your app URL.

---

## 2. Upgrade from Firebase Starter Tier (Required Before Passwordless Passkey Login)

DriveDeck currently runs on a **Google-hosted Starter Tier** Firebase project (`gen-lang-client-0799788486`). On Starter Tier, Cloud IAM cannot be modified, so the backend cannot read Firestore passkeys or mint Firebase custom sign-in tokens (`createCustomToken`).

- [ ] **Upgrade ("Grow Out") the Project to a User-Owned Google Cloud Project**
  - Open the Google Cloud Console (`https://console.cloud.google.com/welcome`), attach a Cloud Billing account to `gen-lang-client-0799788486`, and complete the **Upgrade** flow (`https://docs.cloud.google.com/docs/starter-tier`).
- [ ] **Grant Server Runtime IAM Roles (Only After Upgrade)**
  - Grant the preview/production runtime service account only the minimum required roles:
    - `roles/datastore.user` (or `roles/datastore.viewer`) for server-side passkey credential lookups on database `ai-studio-remixdrivedeck-dcc3be3e-8016-417a-8e42-201c0d35362a`.
    - `roles/firebaseauth.admin` (plus token-signing permission if required) for `getAuth().createCustomToken(uid)`.

---

## 3. Deferred Features Blocked Until Section 2 Is Completed

*(Do not implement until the project is upgraded and IAM permissions are granted.)*

- [ ] **Full Logged-Out Passkey Login (`createCustomToken` + `signInWithCustomToken`)**
  - Add a server verification endpoint that looks up the user's stored WebAuthn public key in Firestore, verifies the cryptographic assertion, and mints a Firebase custom token so selecting a passkey from Apple iCloud Keychain, Chrome, Android Credential Manager, or browser extensions signs the user straight into Firebase without a password.
- [ ] **Conditional Password Field Skipping on Email Step**
  - After entering an email on Sign In Step 1, check whether the account has registered passkeys and trigger WebAuthn passkey sign-in directly instead of showing the password field (falling back to password only when no passkey exists or the user cancels).

---

## 4. Pre-Launch Security Check

- [ ] **Review Firestore Security Rules**
  - Audit and test `firestore.rules` and `security_spec.md` before sharing the app broadly.
