<div align="center">

<br />
<br />

<h1>⚡ SeeVees Assessment Platform</h1>

<p><strong>AI-Powered Technical Assessment Platform for Employers, Users & Candidates</strong></p>

<p>
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0.100+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React-19.0+-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/PostgreSQL-15+-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-Cache-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/LiteLLM-Groq-00E5FF?style=for-the-badge&logo=groq&logoColor=white" alt="LiteLLM" />
  <img src="https://img.shields.io/badge/Oxlint-00B0F0?style=for-the-badge&logo=oxc&logoColor=white" alt="Oxlint" />
  <img src="https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge" alt="License" />
</p>

<p>
  <a href="#-overview">Overview</a> •
  <a href="#-features">Features</a> •
  <a href="#-tech-stack">Tech Stack</a> •
  <a href="#-data-model">Data Model</a> •
  <a href="#-getting-started">Getting Started</a> •
  <a href="#-api-reference">API Reference</a>
</p>

</div>

---

## 📖 Overview

**SeeVees** is a production-ready, AI-powered technical assessment platform built for modern recruitment. It serves **three authenticated roles** — Admins, Employers, and regular Users — plus **token-based candidate access** that requires no account.

The platform combines the full test lifecycle — creation, distribution, execution, and automatic grading — with modern AI tooling:

- **Interactive AI chat** that drafts complete tests conversationally.
- **One-click AI test generation** for employers.
- **Reusable question banks** (templates, categories, filters).
- **Automatic grading** for MCQ, sandboxed Python coding, and LLM-graded essays.

Employers build and distribute assessments via email invitation or signed shareable self-registration links. Users chat with the AI, generate and take their own practice tests, and track their submissions. Candidates (invitees) simply open a secure link, take the quiz in a timed, draftable session, and get their result instantly.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🤖 **AI Quiz Generation** | Draft complete tests (MCQ, CODING, ESSAY) from a plain-language prompt. Available conversationally in the user chat and via a one-click "Generate with AI" flow for employers. Full question data (answers, options, rubrics) is kept intact for employers. |
| 💬 **Interactive AI Chat** | Session-aware chat (SSE streaming) that helps users create and take tests. Emits structured draft events that the UI renders as reviewable test cards. |
| 👤 **Role-Based Dashboards** | Distinct experiences for **Admin** (platform-wide tests & submissions), **Employer** (create/manage tests, question bank, assign & export), and **User** (AI chat, take tests, submissions, analytics). |
| 🗂️ **Question Bank** | Save any question as a reusable template with title, category, and difficulty. Create, edit, delete, rename categories, filter/search, and bulk-import templates straight into a test. |
| 📝 **Test Management** | Define duration, passing score, and rich MCQ / Coding / Essay questions. Duplicate, edit metadata, overwrite questions, and soft-delete tests. |
| 🧠 **AI Auto-Grading** | MCQ compared automatically; Python coding answers executed in a sandbox and compared against expected stdout; essays scored by an LLM with a constructive explanation and optional rubric. |
| 🐍 **Python Linting & Execution** | In-browser CodeMirror editor backed by a server-side Python linter and a sandboxed code runner for safe candidate practice. |
| 🔗 **Stateless Shareable Links** | Signed self-registration links with expiration deadlines and optional access passwords — no account required for candidates. |
| 🔄 **Employer-to-Employer Test Sharing** | Share an entire test with another registered employer by email; a new independent instance is created under the recipient's account and appears in their "My Tests" list. |
| 📄 **Report Downloads** | Render markdown content into styled PDF or DOCX documents (`POST /api/v1/users/download`) for exporting test results and reports. |
| 📬 **Automatic Background Mailers** | Candidate invitations, submission-result links, and password-reset emails sent via Resend. |
| ⏱️ **Timed Sessions, Drafts & Retakes** | Redis-backed quiz timers, per-answer draft caching, and the ability for users to retake their own tests. |
| 📊 **Exportable Telemetry CSVs** | Question-by-question scoring breakdowns and one-click CSV export of all submissions per test. |
| 🛡️ **Authentication, Lockout & Rate Limiting** | JWT access + HttpOnly refresh cookies, Redis-backed login lockout, and per-route rate limits. |
| 🧹 **Linting** | Frontend linted with **Oxlint**; candidate Python snippets linted server-side before execution. |

---

## 🏗️ Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Backend API** | [FastAPI](https://fastapi.tiangolo.com/) | High-performance asynchronous REST + SSE streaming |
| **AI / LLM** | [LiteLLM](https://docs.litellm.ai/) → Groq | Chat, structured test-draft generation, and essay grading |
| **Frontend SPA** | [React 19](https://react.dev/) + [Vite](https://vite.dev/) | Role-based single-page application |
| **Frontend Linter** | [Oxlint](https://oxc.rs/) | Fast JS/JSX linting (`npm run lint`) |
| **Editor** | [CodeMirror](https://codemirror.net/) | In-browser Python editor with linting & one-dark theme |
| **Markdown** | `react-markdown` + `remark-gfm` | AI chat rendering with GFM tables |
| **Database** | [PostgreSQL](https://www.postgresql.org/) | Structured persistence for users, tests, questions, templates, and submissions |
| **Cache & Timers** | [Redis](https://redis.io/) | Draft caching, chat session history, quiz timers, rate limiting, token revocation |
| **ORM** | [SQLAlchemy](https://www.sqlalchemy.org/) | Async database mapping & transactions |
| **Emails** | [Resend](https://resend.com) | Transactional invites, results, and password resets |
| **Styling** | Vanilla CSS | Glassmorphic theme, animated modals, responsive layout |

---

## 🗂️ Data Model

```text
+------------------+        1      1..*        +------------------+
| User             |<----------------------->| Test             |
|------------------|                        |------------------|
| id               |                        | id               |
| email            |                        | created_by_id    |
| password_hash    |                        | title            |
| role             |                        | pass_score       |
| first_name       |                        | duration_minutes |
| last_name        |                        | deleted          |
| overview         |                        | created_at       |
| skills           |                        +------------------+
| token_version    |
| created_at       |
+------------------+
        |                                      |
        | 1..*                                 | 1..*
        v                                      v
+------------------+                    +------------------+
| QuestionTemplate |                    | Question         |
|------------------|                    |------------------|
| id               |                    | id               |
| created_by_id    |                    | test_id          |
| title            |                    | type             |
| category         |                    | content          |
| difficulty       |                    | options          |
| type             |                    | test_cases       |
| content          |                    | correct_answer   |
| options          |                    | points           |
| test_cases       |                    | created_at       |
| correct_answer   |                    +------------------+
| points           |
| created_at       |
+------------------+

+------------------+
| TestAssignment   |        1          0..1
|------------------|<----------------------->+------------------+
| id               |                         | Submission      |
| test_id          |                         |------------------|
| candidate_email  |                         | id               |
| unique_token     |                         | assignment_id    |
| status           |                         | candidate_email  |
| expires_at       |                         | score            |
| created_at       |                         | is_passed        |
+------------------+                         | answers          |
                                             | submission_breakdown |
                                             | submitted_at     |
                                             +------------------+
```

In plain terms:

- one `User` can create many `Test`s and many `QuestionTemplate`s
- one `Test` has many `Question`s and many `TestAssignment`s
- one `TestAssignment` can have one `Submission`
- candidates are represented by their email in assignments and submissions, not as separate `User` records
- `QuestionTemplate` rows form an employer's reusable question bank (organizable by `category` and `difficulty`)

---

## 🚀 Getting Started

### 📋 Prerequisites
Make sure you have:
* Docker Desktop installed and running
* Python 3.10+ (for local development)
* Node.js v18+ (for frontend local environment)

### ⚙️ Quickstart (Docker Compose)
1. Open the project root directory.
2. Confirm your environment configuration file `.env` is present (see `prod_setup.md` for the required environment variables).
3. Launch the containerized application:
   ```bash
   docker compose up --build
   ```
This automatically boots:
- The FastAPI server on `http://localhost:8080` (OpenAPI Swagger docs at `http://localhost:8080/docs`)
- PostgreSQL on database port `5432`
- Redis cache on port `6380`

### 💻 Local Development Setup
**Backend:**
1. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Start the local development server (auto-reloads on save):
   ```bash
   uvicorn main:app --reload
   ```

**Frontend:**
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm packages and start Vite:
   ```bash
   npm install
   npm run dev
   ```

**Lint:**
```bash
npm run lint   # runs Oxlint over the frontend (from the frontend/ directory)
```

---

## 🔌 API Reference

Detailed endpoint specifications (auth, users, employer, question bank, assessment, admin, validation, and AI) can be found in [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

### 📋 Core Route Categories

| Namespace | Base Path | Description |
|-----------|-----------|-------------|
| **Auth** | `/api/v1/auth` | Register, login, refresh, logout, and password resets |
| **Users** | `/api/v1/users` | Profile, AI chat session + streaming, AI draft → test, take/submit/retake own tests, submissions, report download (PDF/DOCX) |
| **Employer** | `/api/v1/employer` | Test CRUD, AI draft generation, assignments, share links, employer-to-employer test sharing, submissions, score overrides, CSV export |
| **Question Bank** | `/api/v1/employer/templates*` | Reusable question templates, categories, and filters |
| **Assessment** | `/api/v1/assessment` | Token-based candidate instructions, take, drafts, submit, results |
| **Admin** | `/api/v1/admin` | Platform-wide tests and submissions |
| **Validation** | `/api/v1/validation` | Server-side Python linting and sandboxed code execution |

---

## 📄 License

This project is released under the **MIT License**.

---

<div align="center">

<br/>

**Designed & built with ⚡ for premium talent screening.**

</div>
