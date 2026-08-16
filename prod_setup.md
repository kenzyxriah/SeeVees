# Production Deployment Guide: SeeVees

This guide outlines the step-by-step process to deploy SeeVees in production using **Render** (unified Docker container hosting), **Neon** (PostgreSQL database), **Upstash** (Redis cache), **Resend** (transactional email service), and **Windows Task Scheduler** (Keep-Alive monitor).

---

## Step 1: Set Up Neon (PostgreSQL)

Neon provides a serverless PostgreSQL database with a permanent free tier.

1. **Sign Up**:
   - Visit [neon.tech](https://neon.tech) and click **Sign Up** (signing in with your Google or GitHub account is easiest).
2. **Create a Project**:
   - Give your project a name (e.g., `SeeVees`).
   - Select a PostgreSQL version (e.g., v16).
   - Choose a region close to your target audience (e.g., `US East (Ohio)`).
   - Click **Create Project**.
3. **Get Connection Credentials**:
   - After creation, you will see a connection string dialog.
   - Select the **Connection string** dropdown and look for the parts of the URI:
     * **Host**: `ep-young-firefly-axai4dbo.c-4.us-east-2.aws.neon.tech` (or your specific host)
     * **Database Name**: `neondb` (default database name)
     * **Port**: `5432`
     * **User**: `neondb_owner`
     * **Password**: Your unique generated password string.

---

## Step 2: Set Up Upstash (Redis)

Upstash provides a serverless Redis database with a permanent free tier.

1. **Sign Up**:
   - Visit [upstash.com](https://upstash.com) and log in using your GitHub or Google account.
2. **Create a Redis Database**:
   - From the console, click **Create Database**.
   - **Name**: `seevees-redis`
   - **Type**: `Standard`
   - **Region**: Choose the same region as your database or closest to your Render server to minimize latency.
   - Click **Create**.
3. **Get Connection Credentials**:
   - Scroll down to the **Endpoint** and **Credentials** section.
   - Copy the following details:
     * **Endpoint / Host**: The hostname (e.g., `redis-xxxx.upstash.io`)
     * **Port**: The SSL port listed (usually `6379`)
     * **Password**: Click the eye icon next to password to copy your unique token.

---

## Step 3: Set Up Resend (Email)

Resend is a developer-friendly transactional email service that ensures your invitations and results land in candidates' primary Inboxes.

1. **Sign Up**:
   - Visit [resend.com](https://resend.com) and create a free account.
2. **Add Your Domain**:
   - Go to **Domains** on the Resend dashboard and click **Add Domain**.
   - Enter your domain: `seevees.name.ng`.
3. **Configure DNS Records at Whogohost**:
   - Go to Whogohost's client portal and open **DNS Management** for your domain.
   - Click **Create DNS Zone** and enter **`216.24.57.1`** (this is Render's load balancer IP address) when prompted for the IP address.
   - Click **+ Add DNS Record** to add each of the following records displayed in your Resend dashboard:
     * **Record 1 (DKIM)**: 
       * **Record Type**: `TXT`
       * **Name**: `resend._domainkey`
       * **RDATA**: `[Paste your unique p=MIGfMA... content]`
     * **Record 2 (SPF - MX)**: 
       * **Record Type**: `MX`
       * **Name**: `send`
       * **Preference**: `10` (Whogohost's name for Priority)
       * **Mail Exchange Server**: `[Paste your feedback...ses.com content]`
     * **Record 3 (SPF - TXT)**: 
       * **Record Type**: `TXT`
       * **Name**: `send`
       * RDATA: `[Paste your v=spf1... content]`
     * **Record 4 (DMARC)**: 
       * **Record Type**: `TXT`
       * **Name**: `_dmarc`
       * **RDATA**: `v=DMARC1; p=none;`

> [!NOTE]
> **Subdomain vs. Main Mail Records**
> Whogohost creates a default `mail CNAME seevees.name.ng` record when initializing your DNS zone. The new Resend records will **not conflict** with it because Resend uses a dedicated subdomain **`send`** (`send.seevees.name.ng`) specifically to dispatch invites, leaving other subdomains untouched.

4. **Verify Domain**:
   - Go back to Resend and click **Verify**. Propagation can take a few minutes.
5. **Generate API Key**:
   - Go to **API Keys** on Resend, click **Create API Key**, give it a name (e.g., `SeeVees Prod`), set permissions to *Sending Access*, and copy the key (starts with `re_...`).

---

## Step 4: Set Up Google OAuth (Single Sign-In)

Google Sign-In is completely free and manages fast, secure OIDC authentication for your users.

1. **Create Google Cloud Project**:
   - Visit the [Google Cloud Console](https://console.cloud.google.com/) and log in.
   - Click the project dropdown selector and click **New Project**.
   - Name your project **`SeeVees`** and click **Create**. Select the project once it is ready.
2. **Configure Google Auth Platform Consent Screen**:
   - Go to **APIs & Services** > **OAuth consent screen** and click **Get started**.
   - **App Information**: Set App Name to `SeeVees` and select your support email. Click **Next**.
   - **Audience**: Select **External** (allowing any Gmail user to log in) and click **Next**.
   - **Contact Information**: Enter your developer contact email. Click **Next** and click **Create**.
3. **Configure Scopes (Data Access)**:
   - Click **Data Access** in the left menu.
   - Click **Add or remove scopes**.
   - In the right-hand panel, select the checkmarks for:
     * `.../auth/userinfo.email`
     * `.../auth/userinfo.profile`
     * `openid`
   - Scroll to the bottom and click **Update**.
4. **Generate Client Credentials**:
   - Click **Clients** in the left menu.
   - Click **Create Client** and select **Web application**.
   - Set Name to `SeeVees App`.
   - Under **Authorized redirect URIs**, click **Add URI** and add:
     * Production callback URI: `https://seevees.onrender.com/api/v1/auth/google/callback`
     * Local development callback URI: `http://localhost:8080/api/v1/auth/google/callback`
   - Click **Create** and copy the generated **Client ID** and **Client Secret**.
5. **Publish the App**:
   - Click **Audience** in the left menu.
   - Under "Publishing status", click the **Publish App** button and confirm so your live users do not see unverified app warnings.

---

## Step 5: Deploy on Render

Render hosts your unified Docker container. It pulls your repository, compiles React assets, bundles it with the FastAPI backend, and serves it on the `.onrender.com` subdomain.

1. **Sign Up**:
   - Go to [render.com](https://render.com) and log in using your **GitHub account**.
2. **Create a Web Service**:
   - Click the **New+** button in the top right and select **Web Service**.
   - Select **Build and deploy from a Git repository**.
   - Connect your `SeeVees` repository (`https://github.com/kenzyxriah/SeeVees`).
3. **Configure Service Settings**:
   - **Name**: `seevees`
   - **Branch**: `main` (or the branch you want to deploy from).
   - **Runtime**: Select **Docker**.
   - **Instance Type**: Select **Free**.
4. **Configure Environment Variables**:
   - Under **Environment Variables**, add the following key-value pairs:
     * `ENVIRONMENT` = `production`
     * `SECRET_KEY` = `[Generate a secure 64-character random string]`
     * `BASE_URL` = `https://seevees.onrender.com`
     * `X_API_KEY` = `[Your API Key]`
     * `POSTGRES_USER` = `neondb_owner`
     * `POSTGRES_PASSWORD` = `[Your Neon Password]`
     * `POSTGRES_HOST` = `[Your Neon Host]`
     * `POSTGRES_PORT` = `5432`
     * `POSTGRES_DB` = `neondb`
     * `REDIS_HOST` = `[Your Upstash Endpoint Host]`
     * `REDIS_PORT` = `[Your Upstash Port]`
     * `REDIS_PASSWORD` = `[Your Upstash Password]`
     * `RESEND_API_KEY` = `[Your Resend API Key starting with re_...]`
     * `GOOGLE_CLIENT_ID` = `[Your Google Client ID]`
     * `GOOGLE_CLIENT_SECRET` = `[Your Google Client Secret]`
     * `GOOGLE_REDIRECT_URI` = `https://seevees.onrender.com/api/v1/auth/google/callback`
   - Click **Create Web Service**.
5. **Add Your Custom Domain- if custom domain**:
   - Once the service starts deploying, go to **Settings** > **Custom Domains** inside your Render service dashboard.
   - Add your custom domain: `seevees.name.ng` (and optionally `www.seevees.name.ng`).
   - Log into your DNS provider (where you registered `seevees.name.ng`) and configure the records Render instructs you to add (typically an `A` record pointing to Render's IP address and a `CNAME` for the `www` subdomain pointing to your Render hostname).

---

## Step 5: Configure Silent Windows Keep-Alive Task

Because Render's free tier spins down your application after 15 minutes of inactivity, you can configure your local Windows PC to automatically ping it every 12 minutes to keep it running while your computer is on, without any command windows flashing.

### Setup Instructions:

1. Create a file named `keep_alive.vbs` in your project root folder with the following content:
   ```vbs
   CreateObject("Wscript.Shell").Run "powershell.exe -NoProfile -Command Invoke-RestMethod -Uri https://seevees.onrender.com/health -Method Get", 0, True
   ```

2. Open **PowerShell** and register the task to execute this script silently:
   ```powershell
   schtasks /create /tn "SeeVeesKeepAlive" /tr "wscript.exe C:\path\to\your\project\keep_alive.vbs" /sc minute /mo 12 /f
   ```

### What this does:
1. Registers a new scheduled task named `SeeVeesKeepAlive` repeating every 12 minutes (`/mo 12`).
2. Runs the lightweight VBScript script silently using `wscript.exe` with window mode `0` (totally hidden).
3. Executes the background PowerShell request without ever displaying a command console window.
