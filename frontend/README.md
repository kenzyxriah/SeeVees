# SeeVees Frontend

React 19 + Vite single-page application for the SeeVees assessment platform. Serves role-based dashboards for **Admins**, **Employers**, and **Users**, plus token-based candidate and share-link views.

## Stack

- **React 19** + **Vite 8**
- **React Router** (hash-based routing for role views, candidate take/results, and share-link registration)
- **Oxlint** for linting
- **CodeMirror** (`@uiw/react-codemirror`) for the in-browser Python editor
- **react-markdown** + `remark-gfm`/`remark-breaks` for AI chat rendering (with GFM table normalization)
- **Axios** with automatic JWT refresh and Bearer-token injection

## Scripts

```bash
npm run dev      # start the Vite dev server (HMR)
npm run build    # production build to dist/
npm run lint     # Oxlint over src/
npm run preview  # preview the production build
```

## Structure

```text
src/
  App.jsx                       # routing + role-based view switching
  components/
    LandingView.jsx             # public landing / role selection
    LoginView.jsx               # sign in
    RegisterView.jsx            # sign up (EMPLOYER / USER / ADMIN)
    Navbar.jsx                  # top navigation + profile drawer
    ProfileView.jsx             # profile sidebar
    AdminDashboard.jsx          # admin analytics
    employer/                   # employer dashboard, test CRUD, question bank
    user/                       # user dashboard, AI chat, quiz taking, submissions
    CandidateQuizView.jsx       # token-based candidate quiz
    ResultsView.jsx             # public submission result
    ShareTestRegistrationView.jsx  # shareable-link self-registration
    MarkdownContent.jsx         # GFM-rendering markdown (tables normalized)
    MarkdownEditor.jsx          # markdown question editor
    PythonCodeEditor.jsx        # CodeMirror Python editor (lint + run)
  context/AuthContext.jsx       # auth state + token handling
  utils/api.js                  # Axios instance with refresh interceptor
```
