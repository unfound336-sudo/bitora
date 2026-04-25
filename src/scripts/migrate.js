const db = require('../db');

const schema = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  country TEXT NOT NULL,
  timezone TEXT NOT NULL,
  reset_token TEXT,
  reset_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  product_type TEXT NOT NULL,
  scale TEXT NOT NULL,
  tech_stack TEXT,
  reputation INTEGER NOT NULL,
  reliability INTEGER NOT NULL,
  velocity INTEGER NOT NULL,
  security_risk INTEGER NOT NULL,
  tech_debt INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  role_id INTEGER NOT NULL,
  openings INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY(company_id) REFERENCES companies(id),
  FOREIGN KEY(role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE NOT NULL,
  company_id INTEGER NOT NULL,
  role_id INTEGER NOT NULL,
  level TEXT NOT NULL DEFAULT 'Junior',
  performance_score INTEGER NOT NULL DEFAULT 50,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(company_id) REFERENCES companies(id),
  FOREIGN KEY(role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS career_progression (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  membership_id INTEGER NOT NULL,
  level TEXT NOT NULL,
  average_score REAL NOT NULL,
  successful_tasks INTEGER NOT NULL,
  incident_success INTEGER NOT NULL,
  consistency REAL NOT NULL,
  impact_score REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(membership_id) REFERENCES memberships(id)
);

CREATE TABLE IF NOT EXISTS task_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  role_id INTEGER NOT NULL,
  task_type TEXT NOT NULL,
  business_context TEXT NOT NULL,
  problem_description TEXT NOT NULL,
  constraints TEXT NOT NULL,
  success_metrics TEXT NOT NULL,
  implementation_requirements TEXT NOT NULL,
  deadline_hours INTEGER NOT NULL,
  expected_behavior TEXT NOT NULL,
  FOREIGN KEY(role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS incident_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  severity TEXT NOT NULL,
  symptoms TEXT NOT NULL,
  simulated_logs TEXT NOT NULL,
  business_impact TEXT NOT NULL,
  FOREIGN KEY(role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  membership_id INTEGER NOT NULL,
  template_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  current_phase TEXT NOT NULL DEFAULT 'PRD',
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT,
  evaluation_score INTEGER,
  FOREIGN KEY(membership_id) REFERENCES memberships(id),
  FOREIGN KEY(template_id) REFERENCES task_templates(id)
);

CREATE TABLE IF NOT EXISTS task_phases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  phase_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_feedback TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(task_id, phase_name),
  FOREIGN KEY(task_id) REFERENCES tasks(id)
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  phase_name TEXT NOT NULL,
  content TEXT NOT NULL,
  accepted INTEGER NOT NULL,
  score INTEGER NOT NULL,
  feedback TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(task_id) REFERENCES tasks(id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  accepted INTEGER NOT NULL,
  score INTEGER NOT NULL,
  performance_issues TEXT NOT NULL,
  security_issues TEXT NOT NULL,
  architecture_issues TEXT NOT NULL,
  readability_issues TEXT NOT NULL,
  edge_cases TEXT NOT NULL,
  required_fixes TEXT NOT NULL,
  optional_improvements TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(task_id) REFERENCES tasks(id)
);

CREATE TABLE IF NOT EXISTS incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  template_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  severity TEXT NOT NULL,
  affected_users INTEGER NOT NULL,
  revenue_impact INTEGER NOT NULL,
  symptoms TEXT NOT NULL,
  simulated_logs TEXT NOT NULL,
  business_impact TEXT NOT NULL,
  response TEXT,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(task_id) REFERENCES tasks(id),
  FOREIGN KEY(template_id) REFERENCES incident_templates(id)
);

CREATE TABLE IF NOT EXISTS company_health_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  delta_reputation INTEGER NOT NULL,
  delta_reliability INTEGER NOT NULL,
  delta_velocity INTEGER NOT NULL,
  delta_security_risk INTEGER NOT NULL,
  delta_tech_debt INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(company_id) REFERENCES companies(id)
);

CREATE TABLE IF NOT EXISTS user_performance_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  membership_id INTEGER NOT NULL,
  task_id INTEGER,
  score_delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(membership_id) REFERENCES memberships(id),
  FOREIGN KEY(task_id) REFERENCES tasks(id)
);
`;

db.exec(schema);
console.log('Migration completed');
