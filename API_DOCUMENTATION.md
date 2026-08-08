# SeeVees API Documentation

This document provides a comprehensive specification of all endpoints available in the SeeVees assessment platform backend.

---

## 🌐 Base URL
All API paths listed below are relative to:
```text
http://seevees.onrender.com
```

---

## 🔒 Authentication (`/api/v1/auth`)

Most employer and admin endpoints require a JWT Bearer token passed in the `Authorization: Bearer <token>` header. Session tokens are managed securely on HTTPOnly cookies via `/refresh`.

### 1. Register User
Registers a new platform user with administrative or employer privileges. Candidates do not have accounts on the platform.

* **Method/Path**: `POST /api/v1/auth/register`
* **Rate Limit**: 5 requests per minute
* **Request Body**:
  ```json
  {
    "email": "employer@example.com",
    "password": "strongpassword",
    "first_name": "Jane",
    "last_name": "Doe",
    "role": "EMPLOYER"
  }
  ```
* **Response**: Sets the `refresh_token` HTTPOnly cookie and returns the `access_token`.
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
Authenticates an existing user and sets session cookies.

* **Method/Path**: `POST /api/v1/auth/login`
* **Request Body**:
  ```json
  {
    "email": "employer@example.com",
    "password": "strongpassword"
  }
  ```
* **Response**: Sets `refresh_token` HTTPOnly cookie and returns `access_token`.
  ```json
  {
    "succeeded": true,
    "entity": {
      "access_token": "eyJhbGciOiJIUzI1...",
      "token_type": "bearer"
    },
    "message": "User authenticated successfully"
  }
  ```

### 3. Refresh Session
Restores active user sessions using the stored HTTPOnly cookie.

* **Method/Path**: `POST /api/v1/auth/refresh`
* **Request Headers/Cookies**: Requires the `refresh_token` cookie.
* **Response**: Rotates refresh tokens and returns a fresh access token.

### 4. Logout User
Clears the active session token inside Redis and deletes cookies.

* **Method/Path**: `POST /api/v1/auth/logout`
* **Response**: Clears session credentials.

### 5. Forgot Password Request
Triggers an automated password reset process. Generates a temporary access password and emails the reset link.

* **Method/Path**: `POST /api/v1/auth/forgot-password`
* **Request Body**:
  ```json
  {
    "email": "employer@example.com"
  }
  ```

### 6. Process Password Reset
Land page endpoint for password resets. Hashes the temporary password, logs the user in, and redirects to the dashboard.

* **Method/Path**: `GET /api/v1/auth/reset-password`
* **Query Parameters**: `token` (string)
* **Response**: Redirects to dashboard (`/`) or to login page with query string error parameters.

---

## 👤 User Profile Endpoints (`/api/v1/users`)

### 1. Retrieve Profile Details
Fetches active user details.

* **Method/Path**: `GET /api/v1/users/profile`
* **Authentication**: Bearer Token required.

### 2. Update Profile Details
Partially updates user details or modifies their password.

* **Method/Path**: `PATCH /api/v1/users/profile`
* **Authentication**: Bearer Token required.
* **Request Body**:
  ```json
  {
    "first_name": "Jane",
    "last_name": "Smith",
    "username": "janesmith",
    "password": "newsecurepassword",
    "old_password": "oldpassword"
  }
  ```

---

## 🏢 Employer Endpoints (`/api/v1/employer`)

All employer routes require Bearer Token authorization and require the user to have the `EMPLOYER` role.

### 1. Create Test Profile
Creates a new test container specifying duration constraints and passing parameters.

* **Method/Path**: `POST /api/v1/employer/tests/create`
* **Request Body**:
  ```json
  {
    "title": "Backend Engineering Assessment",
    "duration_minutes": 60,
    "pass_score": 75
  }
  ```

### 2. Update Test Questions
Overwrites or populates questions (MCQ or Coding) inside an active test profile.

* **Method/Path**: `PATCH /api/v1/employer/tests/{test_id}/questions`
* **Request Body**:
  ```json
  {
    "questions": [
      {
        "type": "MCQ",
        "content": "What is the output of print(2**3)?",
        "correct_answer": "B",
        "points": 5,
        "options": {
          "A": "6",
          "B": "8",
          "C": "9"
        }
      }
    ]
  }
  ```

### 3. Update Test Metadata
Updates the test title.

* **Method/Path**: `PATCH /api/v1/employer/tests/{test_id}/metadata`
* **Request Body**:
  ```json
  {
    "title": "Advanced Python Quiz"
  }
  ```

### 4. Duplicate Test
Duplicates an existing test (including all questions) to a new test profile.

* **Method/Path**: `POST /api/v1/employer/tests/{test_id}/duplicate`

### 5. Delete Test
Soft-deletes a test and voids any active/pending tokens.

* **Method/Path**: `DELETE /api/v1/employer/tests/{test_id}`

### 6. Assign Test to Candidate
Manually assigns a candidate by email and sends an invitation.

* **Method/Path**: `POST /api/v1/employer/tests/assign`
* **Request Body**:
  ```json
  {
    "test_id": 1,
    "candidate_email": "candidate@example.com",
    "expires_in_hours": 48
  }
  ```

### 7. Bulk Assign Candidates (CSV File)
Processes a CSV file containing an `email` column to batch assign candidates.

* **Method/Path**: `POST /api/v1/employer/tests/{test_id}/assign/bulk`
* **Request Payload**: Multipart Form-data (`file`: CSV file up to 2MB).

### 8. Generate Shareable Link
Generates signed cryptographic parameters for stateless candidate self-registration links.

* **Method/Path**: `POST /api/v1/employer/tests/share-link`
* **Request Body**:
  ```json
  {
    "test_id": 1,
    "expires_at": "2026-08-09T12:00:00Z",
    "password": "optionalpassword"
  }
  ```
* **Response**:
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

### 9. List Employer Tests
Fetches a paginated list of all active tests owned by the employer.

* **Method/Path**: `GET /api/v1/employer/tests`

### 10. Get Single Test Profile
Retrieves detailed information (including structured questions) for a single test.

* **Method/Path**: `GET /api/v1/employer/tests/{test_id}`

### 11. Get Test Submissions
Fetches all candidate submissions and scoring records for a specific test.

* **Method/Path**: `GET /api/v1/employer/tests/{test_id}/submissions`

### 12. Export Submissions to CSV
Downloads all candidate results for a specific test in CSV format.

* **Method/Path**: `GET /api/v1/employer/tests/{test_id}/submissions/export`
* **Response**: Returns a downloadable file with media type `text/csv`.

---

## 📝 Candidate Assessment Endpoints (`/api/v1/assessment`)

Candidate endpoints do not require Bearer token authentication headers. Access authentication is fully authenticated via unique query tokens.

### 1. Claim Shareable Link
Registers a candidate via signed shareable link metadata.

* **Method/Path**: `POST /api/v1/assessment/claim`
* **Request Body**:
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
Verifies assignment token eligibility and loads basic instructions.

* **Method/Path**: `POST /api/v1/assessment/instructions`
* **Request Body**:
  ```json
  {
    "token": "assignment_token_here"
  }
  ```

### 3. Take Assessment
Starts the quiz timer in Redis, updates status to `STARTED`, and serves test questions (stripping out grading cases and answers).

* **Method/Path**: `POST /api/v1/assessment/take`
* **Request Body**:
  ```json
  {
    "token": "assignment_token_here"
  }
  ```

### 4. Save Progress Draft
Caches candidate answers in Redis. Rate limited to 1 request per 10 seconds.

* **Method/Path**: `POST /api/v1/assessment/save-draft`
* **Request Body**:
  ```json
  {
    "token": "assignment_token_here",
    "answers": {
      "q_id_1": "answer_text"
    }
  }
  ```

### 5. Submit Assessment
Scores answers, saves a permanent `Submission` record, and marks the assignment status as `SUBMITTED`.

* **Method/Path**: `POST /api/v1/assessment/submit`
* **Request Body**:
  ```json
  {
    "token": "assignment_token_here",
    "answers": {
      "q_id_1": "B"
    }
  }
  ```

### 6. View Assessment Result
Retrieves final scoring details and breakdown of answers. Accessible by anyone holding the submission ID (e.g. from invitation email link).

* **Method/Path**: `GET /api/v1/assessment/result/{submission_id}`

---

## 👑 Admin Endpoints (`/api/v1/admin`)

All admin routes require Bearer Token authorization and require the user to have the `ADMIN` role.

### 1. List All Tests
Lists every test created across all employers on the platform.

* **Method/Path**: `GET /api/v1/admin/tests`

### 2. List All Submissions
Lists every candidate submission recorded across the entire platform.

* **Method/Path**: `GET /api/v1/admin/submissions`

### 3. Promote User to Admin
Promotes an existing user account to an admin profile.

* **Method/Path**: `POST /api/v1/admin/users/promote-admin`
* **Request Body**:
  ```json
  {
    "email": "user@example.com"
  }
  ```
