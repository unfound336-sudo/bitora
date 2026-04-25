# Bitora MVP

Bitora is a full-stack engineering career simulation platform where users join virtual companies and execute sequential production task lifecycles:
PRD → Design → Implementation → Code Review → Production Incident → Evaluation.

## Stack
- Node.js + Express + EJS
- SQLite (better-sqlite3)
- Session auth via express-session + connect-sqlite3
- Rule-based simulation engine with pluggable AI-evaluator architecture

## Features
- Authentication: register, login, logout, protected routes, session persistence, password reset flow.
- Companies marketplace with seeded companies, open roles, role filtering.
- Company profiles with health metrics and incident history.
- One-company membership constraint with instant hire and role assignment (Junior).
- Engineer dashboard with metrics, active/past tasks, incidents, career progression.
- Sequential simulation engine with persisted submissions and revision loops.
- Role-specific task templates and adaptive incident generation based on historical mistakes/company health.
- Company health and consequence engine with persistent history.
- History and settings pages.

## Data Model
SQLite tables:
- users
- companies
- roles
- company_roles
- memberships
- task_templates
- incident_templates
- tasks
- task_phases
- submissions
- reviews
- incidents
- company_health_history
- user_performance_history
- career_progression

## Setup
```bash
npm install
cp .env.example .env
npm run setup
npm start
```

Open: http://localhost:3000

## Full User Flow
1. Register with name/email/password/country/timezone.
2. Redirect to marketplace.
3. Open company profile and apply to one role.
4. Go to dashboard and start task.
5. Complete phases in order; failed phases require revision.
6. Handle generated incident and run evaluation.
7. Review updated health metrics, history, and career progression.

## AI Integration Extension Point
Current evaluator is local rule-based (`src/services/simulation.js`) and already returns structured JSON shape:
```json
{
  "score": 82,
  "accepted": true,
  "feedback": "...",
  "issues": [],
  "healthImpact": {"reputation": 4, "reliability": 5, "velocity": 3, "securityRisk": -4, "techDebt": -5},
  "careerImpact": {"levelBefore": "Junior", "levelAfter": "Mid", "performanceDelta": 3}
}
```
To use an AI provider later, replace internals of evaluator methods while preserving this contract.

## Quality Checks
- Migrations and seeds run via scripts.
- App supports persistent sessions and persistent simulation state.
