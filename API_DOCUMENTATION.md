# SeeVees API Documentation

This document provides a comprehensive specification of all endpoints available in the SeeVees assessment platform backend.

---

## 🌐 Base URL

All API paths listed below are relative to:

```text
http://localhost:8080      (local / Docker)
https://seevees.onrender.com  (production)
```

Live Swagger UI is served at `/docs`.

---

## 🔐 Authentication

Most endpoints require a JWT **Bearer** token in the `Authorization: Bearer <token>` header. A rotating refresh token is stored in the `refresh_token` HTTPOnly cookie and used by `/auth/refresh`.

### Roles

| Role | Access |
|------|--------|
| `ADMIN` | Admin dashboard (all tests & submissions) |
| `EMPLOYER` | Test management, question bank, assignments, exports |
| `USER` | AI chat, take/retake own tests, submissions |

Candidates taking an **assigned** test do **not** have an account — they authenticate via a unique assignment token.

---

## 🔒 Authentication Endpoints (`/api/v1/auth`)

### 1. Register User
Registers a new platform user with the chosen role.

- **Method/Path**: `POST /api/v1/auth/register`
- **Rate Limit**: 5 requests per minute
- **Request Body**:
  ```json
  {
    "email": "employer@example.com",
    "password": "strongpassword",
    "first_name": "Jane",
    "last_name": "Doe",
    "role": "EMPLOYER"
  }
  ```
- **Response**: Sets the `refresh_token` HTTPOnly cookie and returns the `access_token`.
  ```json
  {
    "succeeded": true,
    "entity": {
      "access_token": "eyJhbGciOiJIUzI1...",
      "token_type": "bearer"
    },
    "message": "User registered and logged in successfully"
  }
  ```

### 2. Login User
Authenticates an existing user and sets session cookies. Failed attempts are tracked in Redis; **5 consecutive failures lock the account for 15 minutes**.

- **Method/Path**: `POST /api/v1/auth/login`
- **Rate Limit**: 5 requests per minute
- **Request Body**:
  ```json
  {
    "email": "employer@example.com",
    "password": "strongpassword"
  }
  ```

### 3. Refresh Session
Rotates the refresh token (from cookie) and returns a fresh access token. Refresh tokens are signed JWTs carrying the user's `token_version`; any session whose `token_version` no longer matches the user's is rejected (e.g. after logout).

- **Method/Path**: `POST /api/v1/auth/refresh`
- **Requires**: `refresh_token` HTTPOnly cookie.

### 4. Logout User
Revokes the access token in Redis, bumps the user's `token_version` (invalidating all issued refresh tokens), and clears cookies.

- **Method/Path**: `POST /api/v1/auth/logout`

### 5. Forgot Password Request
Emails a temporary password and reset link.

- **Method/Path**: `POST /api/v1/auth/forgot-password`
- **Rate Limit**: 3 requests per day
- **Request Body**:
  ```json
  { "email": "employer@example.com" }
  ```

### 6. Process Password Reset
Landing endpoint for reset links. Applies the new password, logs the user in, and redirects to the dashboard.

- **Method/Path**: `GET /api/v1/auth/reset-password?token=<reset_token>`
- **Response**: `303` redirect to `/` on success, or `/#/login?error=...` on failure.

### 7. Google Login Redirect
Initiates the Google OIDC Single Sign-In flow.

- **Method/Path**: `GET /api/v1/auth/google/login`
- **Response**: Generates a secure CSRF state token, sets an `oauth_state` cookie, and returns a `303 See Other` redirect to Google's OIDC consent page.

### 8. Google Login Callback
Callback endpoint targeted by Google after user approval.

- **Method/Path**: `GET /api/v1/auth/google/callback?code=<auth_code>&state=<state_token>`
- **Requires**: `code` and `state` query parameters, and a matching `oauth_state` cookie.
- **Response**:
  - **Success**: Exchanges the code for Google's ID token, validates the signature, authenticates the email against existing users, sets the `refresh_token` HTTPOnly cookie, and returns a `303 See Other` redirect to `/`.
  - **Failure**: Returns a `303 See Other` redirect to `/#/login?error=<url_encoded_error>`.

---

## 👤 User Endpoints (`/api/v1/users`)

All endpoints in this section require a Bearer token.

### 1. Retrieve Profile
- **Method/Path**: `GET /api/v1/users/profile`

### 2. Update Profile
- **Method/Path**: `PATCH /api/v1/users/profile`
- **Request Body** (all fields optional):
  ```json
  {
    "first_name": "Jane",
    "last_name": "Smith",
    "username": "janesmith",
    "password": "newsecurepassword",
    "old_password": "oldpassword"
  }
  ```

### 3. Create Chat Session
Generates a `session_token` used to namespace a user's AI chat history in Redis.

- **Method/Path**: `POST /api/v1/users/chat/session`
- **Response**:
  ```json
  { "succeeded": true, "entity": { "session_token": "8f6c..." }, "message": "Chat session created successfully" }
  ```

### 4. Stream AI Chat Response
Session-aware interactive chat. The response is an **SSE stream** (`text/event-stream`).

- **Method/Path**: `POST /api/v1/users/chat`
- **Request Body**:
  ```json
  {
    "session_token": "8f6c...",
    "user_prompt": "Create a 7-question basic Python quiz"
  }
  ```
- **Response**: `text/event-stream`. When the AI calls the draft tool, a structured event is emitted:
  ```text
  data: {"tool": "generate_test_draft", "result": {"test_title": "...", "duration_minutes": 30, "pass_score": 17, "generated_questions": [...]}}
  ```
  followed by streamed text chunks of the assistant's reply.

### 5. Create Test from AI Draft
Persists a test from the questions the user accepted after reviewing an AI draft.

- **Method/Path**: `POST /api/v1/users/tests/create-from-ai-draft`
- **Request Body**:
  ```json
  {
    "title": "Basic Python Quiz",
    "duration_minutes": 30,
    "pass_score": 15,
    "accepted_questions": [
      {
        "type": "MCQ",
        "content": "What is the output of print(2**3)?",
        "correct_answer": "B",
        "points": 5,
        "options": { "A": "6", "B": "8", "C": "9" },
        "test_cases": null
      }
    ]
  }
  ```

### 6. Get Own Test Questions
Retrieves the user's own test with **sanitized** questions (no correct answers, test cases, or rubrics) so it can be taken honestly.

- **Method/Path**: `GET /api/v1/users/tests/{test_id}/questions`

### 7. Save Answer Draft
Caches in-progress answers for a user's own test in Redis.

- **Method/Path**: `POST /api/v1/users/tests/save-draft`
- **Request Body**:
  ```json
  { "test_id": 1, "answers": { "q_id_1": "answer_text" } }
  ```

### 8. Submit Own Test
Grades and records the user's submission for their own test.

- **Method/Path**: `POST /api/v1/users/tests/submit`
- **Request Body**:
  ```json
  { "test_id": 1, "answers": { "q_id_1": "B" } }
  ```

### 9. List Own Submissions
- **Method/Path**: `GET /api/v1/users/submissions?start=0&limit=10`

### 10. Get Submission Details
- **Method/Path**: `GET /api/v1/users/submissions/{submission_id}`

### 11. Retake Own Test
Starts a retake of a test the user created themselves, from a past submission (only when not tied to an assigned test).

- **Method/Path**: `POST /api/v1/users/submissions/retake`
- **Request Body**:
  ```json
  { "submission_id": "uuid-here" }
  ```

### 12. Convert & Download Report
Converts markdown content into a styled DOCX or PDF report and returns it as a file download. Requires the `EMPLOYER` or `USER` role.

- **Method/Path**: `POST /api/v1/users/download`
- **Request Body**:
  ```json
  {
    "content": "# My Report\n\nSome **markdown** content here.",
    "type": "pdf"
  }
  ```
- **Request Body Fields**:
  - `content` (string, required): Markdown text to render into the document.
  - `type` (string, required): Output format — either `"pdf"` or `"docx"`.
- **Response**: Binary file download (`application/pdf` for PDF, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` for DOCX). The temporary file is cleaned up in a background task after streaming.

---

## 🏢 Employer Endpoints (`/api/v1/employer`)

All employer routes require a Bearer token and the `EMPLOYER` role.

### 1. Create Test
- **Method/Path**: `POST /api/v1/employer/tests/create`
- **Request Body**:
  ```json
  {
    "title": "Backend Engineering Assessment",
    "duration_minutes": 60,
    "pass_score": 75,
    "questions": [
      {
        "type": "MCQ",
        "content": "What is the output of print(2**3)?",
        "correct_answer": "B",
        "points": 5,
        "options": { "A": "6", "B": "8", "C": "9" }
      }
    ]
  }
  ```

### 2. Generate Test Draft with AI
Generates a test draft from a plain-language task. The employer's current test title (if provided) is appended to the prompt, and `pass_score` defaults to **10**. Question data (correct answers, options, rubrics/test cases) is **kept intact** — nothing is stripped.

- **Method/Path**: `POST /api/v1/employer/tests/ai-draft`
- **Request Body**:
  ```json
  {
    "task": "A basic Python quiz covering dictionaries and lists",
    "title": "Basic Python Quiz",
    "difficulty": "easy",
    "num_questions": 7,
    "duration_minutes": 30,
    "pass_score": 10
  }
  ```
- **Response**:
  ```json
  {
    "succeeded": true,
    "entity": {
      "test_title": "Basic Python Quiz",
      "pass_score": 10,
      "duration_minutes": 30,
      "generated_questions": [
        { "type": "MCQ", "content": "...", "options": { "A": "...", "B": "..." }, "correct_answer": "A", "points": 5, "test_cases": null },
        { "type": "CODING", "content": "...", "options": null, "correct_answer": "expected stdout", "points": 5, "test_cases": null },
        { "type": "ESSAY", "content": "...", "options": null, "correct_answer": "", "points": 5, "test_cases": { "rubric": "..." } }
      ]
    },
    "message": "Test draft generated successfully"
  }
  ```

### 3. Duplicate Test
Copies a test's metadata and all questions into a new test profile.

- **Method/Path**: `POST /api/v1/employer/tests/{test_id}/duplicate`

### 4. Update Test Metadata
- **Method/Path**: `PATCH /api/v1/employer/tests/{test_id}/metadata`
- **Request Body**:
  ```json
  { "title": "Advanced Python Quiz", "duration_minutes": 45, "pass_score": 60 }
  ```

### 5. Update Test Questions
Overwrites all questions on an existing test.

- **Method/Path**: `PATCH /api/v1/employer/tests/{test_id}/questions`
- **Request Body**:
  ```json
  {
    "questions": [
      {
        "type": "MCQ",
        "content": "What is the output of print(2**3)?",
        "correct_answer": "B",
        "points": 5,
        "options": { "A": "6", "B": "8", "C": "9" }
      }
    ]
  }
  ```

### 6. Delete Test
Soft-deletes a test and voids active/pending tokens.

- **Method/Path**: `DELETE /api/v1/employer/tests/{test_id}`

### 7. Assign Test to Candidate
Manually assigns a candidate by email and sends an invitation email in the background.

- **Method/Path**: `POST /api/v1/employer/tests/assign`
- **Request Body**:
  ```json
  {
    "test_id": 1,
    "candidate_email": "candidate@example.com",
    "expires_in_hours": 48
  }
  ```

### 8. Bulk Assign Candidates (CSV)
- **Method/Path**: `POST /api/v1/employer/tests/{test_id}/assign/bulk`
- **Request Payload**: Multipart form-data with a `file` field (CSV with an `email` column, up to 2MB).

### 9. Generate Shareable Link
Creates signed cryptographic parameters for stateless candidate self-registration links.

- **Method/Path**: `POST /api/v1/employer/tests/share-link`
- **Request Body**:
  ```json
  {
    "test_id": 1,
    "expires_at": "2026-08-09T12:00:00Z",
    "password": "optionalpassword"
  }
  ```
- **Response**:
  ```json
  {
    "succeeded": true,
    "entity": {
      "expires_at": "2026-08-09T12:00:00Z",
      "password_required": true,
      "pwd_hash": "$2b$12$...",
      "signature": "hexsignature"
    }
  }
  ```

### 10. Share Test with Employer
Shares an entire test (metadata and all questions) with another registered employer. A new independent test instance is created, owned by the recipient, and appears in their "My Tests" list.

- **Method/Path**: `POST /api/v1/employer/tests/share-with-employer`
- **Request Body**:
  ```json
  {
    "test_id": 1,
    "recipient_email": "another-employer@example.com"
  }
  ```
- **Errors**:
  - `404` "Test not found or you do not have permission to access it."
  - `404` "Recipient employer not found with this email."
  - `400` "Recipient must be a registered employer account."
  - `400` "You cannot share a test with yourself."

### 11. List Employer Tests
Paginated list of the employer's active tests.

- **Method/Path**: `GET /api/v1/employer/tests?start=0&limit=30`

### 12. Get Single Test
Full test details including structured questions (with answers and test cases).

- **Method/Path**: `GET /api/v1/employer/tests/{test_id}`

### 13. Get Test Submissions
Paginated submission records for a test, with sorting and pass/fail filtering.

- **Method/Path**: `GET /api/v1/employer/tests/{test_id}/submissions?start=0&limit=10&sort_by=time&sort_order=desc&is_passed=`

### 14. Get Single Submission
- **Method/Path**: `GET /api/v1/employer/submissions/{submission_id}`

### 15. Override Submission Scores
Batch-overrides awarded points for individual questions on a submission.

- **Method/Path**: `PATCH /api/v1/employer/submissions/{submission_id}/scores`
- **Request Body**:
  ```json
  { "scores": { "q_id_1": 5, "q_id_2": 0 } }
  ```

### 16. Export Submissions to CSV
- **Method/Path**: `GET /api/v1/employer/tests/{test_id}/submissions/export`
- **Response**: `text/csv` download.

---

## 🗂️ Question Bank Endpoints (`/api/v1/employer/templates*`)

Reusable question templates owned by the employer. Require the `EMPLOYER` role.

### 1. Create Template
- **Method/Path**: `POST /api/v1/employer/templates`
- **Request Body**:
  ```json
  {
    "type": "MCQ",
    "title": "Python 2**3",
    "category": "Python",
    "difficulty": "Easy",
    "content": "What is the output of print(2**3)?",
    "correct_answer": "B",
    "points": 5,
    "options": { "A": "6", "B": "8", "C": "9" },
    "test_cases": null
  }
  ```

### 2. List Templates
Paginated list with optional filters.

- **Method/Path**: `GET /api/v1/employer/templates?category=&difficulty=&search=&start=0&limit=30`

### 3. Get Template Filters
Distinct categories and difficulties used across the employer's templates.

- **Method/Path**: `GET /api/v1/employer/templates/filters`

### 4. Get Template
- **Method/Path**: `GET /api/v1/employer/templates/{template_id}`

### 5. Update Template
- **Method/Path**: `PATCH /api/v1/employer/templates/{template_id}`

### 6. Delete Template
- **Method/Path**: `DELETE /api/v1/employer/templates/{template_id}`

### 7. Delete Category
Deletes an entire category and all templates under it.

- **Method/Path**: `DELETE /api/v1/employer/templates/categories/{category}`

### 8. Rename Category
Renames a category across all of the employer's templates.

- **Method/Path**: `PATCH /api/v1/employer/templates/categories/{category}`
- **Request Body**:
  ```json
  { "new_category": "Data Structures" }
  ```

---

## 📝 Candidate Assessment Endpoints (`/api/v1/assessment`)

Candidate endpoints require **no Bearer token** — access is authenticated by a unique assignment token (or a signed share-link payload).

### 1. Claim Shareable Link
Registers a candidate via signed shareable-link metadata and optional password.

- **Method/Path**: `POST /api/v1/assessment/claim`
- **Request Body**:
  ```json
  {
    "test_id": 1,
    "email": "candidate@example.com",
    "password": "optionalpassword",
    "expires_at": "2026-08-09T12:00:00Z",
    "signature": "hexsignature",
    "pwd_hash": "$2b$12$..."
  }
  ```

### 2. Get Instructions
Verifies the assignment token and returns assessment metadata/instructions.

- **Method/Path**: `POST /api/v1/assessment/instructions`
- **Request Body**:
  ```json
  { "token": "assignment_token_here" }
  ```

### 3. Take Assessment
Starts the quiz timer in Redis, marks the assignment `STARTED`, and serves the questions (grading answers and test cases stripped).

- **Method/Path**: `POST /api/v1/assessment/take`
- **Request Body**:
  ```json
  { "token": "assignment_token_here" }
  ```

### 4. Save Progress Draft
Caches candidate answers in Redis.

- **Method/Path**: `POST /api/v1/assessment/save-draft`
- **Request Body**:
  ```json
  { "token": "assignment_token_here", "answers": { "q_id_1": "answer_text" } }
  ```

### 5. Submit Assessment
Scores answers, saves a permanent `Submission`, marks the assignment `SUBMITTED`, and emails a result link in the background.

- **Method/Path**: `POST /api/v1/assessment/submit`
- **Request Body**:
  ```json
  { "token": "assignment_token_here", "answers": { "q_id_1": "B" } }
  ```

### 6. View Assessment Result
- **Method/Path**: `GET /api/v1/assessment/result/{submission_id}`

---

## 👑 Admin Endpoints (`/api/v1/admin`)

Require a Bearer token and the `ADMIN` role.

### 1. List All Tests
- **Method/Path**: `GET /api/v1/admin/tests?start=0&limit=30`

### 2. List All Submissions
- **Method/Path**: `GET /api/v1/admin/submissions?start=0&limit=10`

---

## 🐍 Code Validation Endpoints (`/api/v1/validation`)

Power the in-browser Python editor. The `token` or `session_token` verifies the caller.

### 1. Lint Python
- **Method/Path**: `POST /api/v1/validation/python-lint`
- **Rate Limit**: 120 requests per minute
- **Request Body**:
  ```json
  { "code": "print(1)\n", "token": "assignment_or_session_token", "session_token": null }
  ```
- **Response**:
  ```json
  { "succeeded": true, "entity": { "diagnostics": [] }, "message": "Python lint complete" }
  ```

### 2. Run Code
Executes a candidate's Python snippet in a sandbox and returns stdout/stderr/return code.

- **Method/Path**: `POST /api/v1/validation/run-code`
- **Rate Limit**: 30 requests per minute
- **Request Body**:
  ```json
  { "code": "print('hello')\n", "token": "assignment_or_session_token", "session_token": null }
  ```

---

## ✅ Standard Response Format

All endpoints (except SSE streams and file downloads) return a consistent envelope:

```json
{
  "succeeded": true,
  "entity": { "...": "..." },
  "message": "Human-readable status"
}
```

On failure, `succeeded` is `false` and the `message` (plus optional details) explains the error.
