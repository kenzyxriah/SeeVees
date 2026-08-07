# Production Deployment Guide: SeeVees

This guide outlines the step-by-step process to deploy SeeVees in production using **Render** (unified Docker container hosting), **Neon** (PostgreSQL database), **Upstash** (Redis cache), and **Windows Task Scheduler** (Keep-Alive monitor).

---

## Step 1: Set Up Neon (PostgreSQL)

Neon provides a serverless PostgreSQL database with a permanent free tier.

1. **Sign Up**:
   - Visit [neon.tech](https://neon.tech) and click **Sign Up** 
2. **Create a Project**:
   - Give your project a name (e.g., `SeeVees`).
   - Select a PostgreSQL version (e.g., v16).
   - Choose a region close to your target audience (e.g., `US East (Ohio)`).
   - Click **Create Project**.
3. **Get Connection Credentials**:
   - After creation, you will see a connection string dialog.
   - Select the **Connection string** dropdown and look for the parts of the URI:
     * **Host**: `ep-young....us-east-x.aws.neon.tech` (or your specific host)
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
   - **Region**: Choose the same region as your Supabase database or closest to your Render server to minimize latency.
   - Click **Create**.
3. **Get Connection Credentials**:
   - Scroll down to the **Endpoint** and **Credentials** section.
   - Copy the following details:
     * **Endpoint / Host**: The hostname (e.g., `redis-xxxx.upstash.io`)
     * **Port**: The SSL port listed (usually `6379`)
     * **Password**: Click the eye icon next to password to copy your unique token.

---

## Step 3: Deploy on Render

Render will host your unified Docker container. It automatically pulls your codebase from GitHub, compiles the React frontend assets, bundles it with the FastAPI backend, and serves it on port 8080.

1. **Sign Up**:
   - Go to [render.com](https://render.com) and sign up using your **GitHub account** (this links your repositories automatically).
2. **Create a Web Service**:
   - Click the **New+** button in the top right and select **Web Service**.
   - Select **Build and deploy from a Git repository**.
   - Connect your `SeeVees` repository (`https://github.com/kenzyxriah/SeeVees`).
3. **Configure Service Settings**:
   - **Name**: `seevees`
   - **Region**: Choose the same region as your databases.
   - **Branch**: `q_dev` (or the branch you want to deploy from).
   - **Runtime**: Select **Docker** (Render will automatically look for the root `Dockerfile` and run `./entrypoint.sh`).
   - **Instance Type**: Select **Free**.
4. **Configure Environment Variables**:
   - Under the **Environment Variables** section, add the following key-value pairs:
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
     * `SMTP_SERVER` = `smtp.gmail.com`
     * `SENDER_EMAIL` = `[Your Gmail Address]`
     * `SENDER_PASSWORD` = `[Your Gmail App Password]`
   - Click **Create Web Service**.
5. **Add Your Custom Domain- If custom domain**:
   - Once the service starts deploying, go to **Settings** > **Custom Domains** inside your Render service dashboard.
   - Add your custom domain: `seevees.name.ng` (and optionally `www.seevees.name.ng`).
   - Log into your DNS provider (where you registered `seevees.name.ng`) and configure the records Render instructs you to add (typically an `A` record pointing to Render's IP address and a `CNAME` for the `www` subdomain pointing to your Render hostname).

---

## Step 4: Configure Silent Windows Keep-Alive Task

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


