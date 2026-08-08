<div align="center">

<br />
<br />

<h1>⚡ SeeVees Assessment Platform</h1>

<p><strong>Technical Assessment Platform for Employers & Candidates</strong></p>

<p>
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0.100+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React-18.0+-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/PostgreSQL-15+-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-Cache-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis" />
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

**SeeVees** is a production-ready, high-performance technical assessment platform built for modern recruitment. It empowers employers to create comprehensive technical quizzes (featuring multiple-choice and coding questions), distribute them securely to candidates via email invitation or signed shareable self-registration links, track real-time quiz progression with automatic grading, and export detailed telemetry results.

SeeVees ensures a highly engaging candidate experience without requiring tedious login registration, while providing employers with robust, role-based controls.

---

## ✨ Features

<table>
  <tr>
    <td width="50%">

### 📝 Test Management & Customization
Define core quiz constraints, duration limits, passing scores, and populate tests with rich MCQs or Coding questions.

    </td>
    <td width="50%">

### 🔗 Stateless Shareable Link Claims
Generate signed, secure shareable registration links with customizable expiration deadlines and optional access passwords.

    </td>
  </tr>
  <tr>
    <td width="50%">

### 📬 Automatic Background Mailers
Invite candidates by email or notify them of newly assigned assessments directly.

    </td>
    <td width="50%">

### ⏱️ Real-Time Telemetry & Grading
Track candidate status (assigned, started, submitted), save intermediate question drafts, and auto-grade responses instantly.

    </td>
  </tr>
  <tr>
    <td width="50%">

### 📊 Exportable Telemetry CSVs
Review quiz submissions, view detailed question-by-question scoring breakdowns, and export all results in CSV formats.

    </td>
    <td width="50%">

### 🛡️ Authentication & Rate Limiting
Secure employer/admin operations using HttpOnly cookie JWT tokens.

    </td>
  </tr>
</table>

---

## 🏗️ Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Backend API** | [FastAPI](https://fastapi.tiangolo.com/) | High-performance asynchronous REST services |
| **Frontend SPA** | [React](https://react.dev/) + [Vite](https://vite.dev/) | Premium glassmorphism single page interface |
| **Database** | [PostgreSQL](https://www.postgresql.org/) | Structured persistence for users, tests, and submissions |
| **Caching & Timers** | [Redis](https://redis.io/) | Real-time draft caching, rate limiting, and quiz timers |
| **ORM** | [SQLAlchemy](https://www.sqlalchemy.org/) | Async database mapping & transaction management |
| **Styling** | Vanilla CSS | Custom high-end animations, glassmorphic themes, and responsive layout |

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
| created_at       |                        | created_at       |
+------------------+                        +------------------+
        |                                      |
        | 1..*                                 | 1..*
        v                                      v
+------------------+                    +------------------+
| TestAssignment  |                    | Question         |
|------------------|                    |------------------|
| id               |                    | id               |
| test_id          |                    | test_id          |
| candidate_email  |                    | type             |
| unique_token     |                    | content          |
| status           |                    | options          |
| expires_at       |                    | test_cases       |
| created_at       |                    | correct_answer   |
+------------------+                    | points           |
        |                                | created_at       |
        | 0..1                           +------------------+
        v
+------------------+
| Submission      |
|------------------|
| id               |
| assignment_id    |
| candidate_email  |
| score            |
| is_passed        |
| answers          |
| submission_breakdown |
| submitted_at     |
+------------------+
```
In plain terms:

- one User can create many Tests
- one Test has many Questions
- one Test can have many TestAssignments
- one TestAssignment can have one Submission
- candidates are represented by their email address in assignments and submissions, not as separate User records
---

## 🚀 Getting Started

### 📋 Prerequisites
Make sure you have:
* Docker Desktop installed and running
* Python 3.10+ (for local development)
* Node.js v18+ (for frontend local environment)

### ⚙️ Quickstart (Docker Compose)
1. Open the project root directory.
2. Confirm your environment configuration file `.env` is present.
3. Launch the containerized application:
   ```bash
   docker compose up --build
   ```
This automatically boots:
- The FastAPI server on `http://localhost:8080` (with OpenAPI Swagger docs at `http://localhost:8080/docs`)
- PostgreSQL on database port `5432`
- Redis cache on port `6380`

### 💻 Local Development Setup
**Backend:**
1. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Start the local development server:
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

---

## 🔌 API Reference

Detailed API endpoints can be found in our [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

### 📋 Core Route Categories

| Namespace | Base Path | Description |
|-----------|-----------|-------------|
| **Auth** | `/api/v1/auth` | User signup, session login, and rate-limited password resets |
| **Employer** | `/api/v1/employer` | Test CRUD, shareable link configs, candidate CSV batch assignments |
| **Assessment** | `/api/v1/assessment` | Candidate registration, draft saving, telemetry submission, and results |
| **Admin** | `/api/v1/admin` | Platform-wide audit trails, all tests, and score tracking |

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

<br/>

**Designed & built with ⚡ for premium talent screening.**

</div>
