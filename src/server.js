require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const path = require('path');
const bcrypt = require('bcryptjs');
const { nanoid } = require('nanoid');
const db = require('./db');
const {
  ensurePhases,
  evaluateDesign,
  evaluateImplementation,
  generateIncident,
  evaluateIncident,
  finalizeEvaluation
} = require('./services/simulation');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite' }),
  secret: process.env.SESSION_SECRET || 'bitora-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 24 * 14 }
}));

app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

function membershipForUser(userId) {
  return db.prepare(`SELECT m.*, c.name as company_name, c.reputation, c.reliability, c.velocity, c.security_risk, c.tech_debt, r.name as role_name, r.category
                     FROM memberships m JOIN companies c ON c.id = m.company_id JOIN roles r ON r.id = m.role_id WHERE m.user_id = ?`).get(userId);
}

app.get('/', (req, res) => res.redirect(req.session.user ? '/companies' : '/login'));

app.get('/register', (req, res) => res.render('auth/register', { error: null }));
app.post('/register', (req, res) => {
  const { name, email, password, country, timezone } = req.body;
  if (!name || !email || !password || !country || !timezone) return res.render('auth/register', { error: 'All fields are required.' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare('INSERT INTO users (name, email, password_hash, country, timezone) VALUES (?, ?, ?, ?, ?)').run(name, email, hash, country, timezone);
    req.session.user = { id: result.lastInsertRowid, name, email };
    return res.redirect('/companies');
  } catch {
    return res.render('auth/register', { error: 'Email already exists.' });
  }
});

app.get('/login', (req, res) => res.render('auth/login', { error: null }));
app.post('/login', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(req.body.email);
  if (!user || !bcrypt.compareSync(req.body.password, user.password_hash)) return res.render('auth/login', { error: 'Invalid credentials.' });
  req.session.user = { id: user.id, name: user.name, email: user.email };
  return res.redirect('/companies');
});

app.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

app.get('/forgot-password', (req, res) => res.render('auth/forgot', { token: null }));
app.post('/forgot-password', (req, res) => {
  const token = nanoid(24);
  db.prepare('UPDATE users SET reset_token = ?, reset_expires_at = datetime("now", "+1 hour") WHERE email = ?').run(token, req.body.email);
  res.render('auth/forgot', { token });
});

app.get('/reset-password/:token', (req, res) => res.render('auth/reset', { token: req.params.token, error: null }));
app.post('/reset-password/:token', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE reset_token = ? AND reset_expires_at > CURRENT_TIMESTAMP').get(req.params.token);
  if (!user) return res.render('auth/reset', { token: req.params.token, error: 'Token invalid or expired.' });
  db.prepare('UPDATE users SET password_hash=?, reset_token=NULL, reset_expires_at=NULL WHERE id=?').run(bcrypt.hashSync(req.body.password, 10), user.id);
  res.redirect('/login');
});

app.get('/companies', requireAuth, (req, res) => {
  const { role } = req.query;
  const roles = db.prepare('SELECT * FROM roles').all();
  let companies = db.prepare('SELECT * FROM companies').all();
  if (role) {
    companies = db.prepare(`SELECT DISTINCT c.* FROM companies c
      JOIN company_roles cr ON cr.company_id = c.id
      JOIN roles r ON r.id = cr.role_id
      WHERE r.name = ?`).all(role);
  }
  const companyRoles = db.prepare(`SELECT cr.company_id, r.name, cr.openings FROM company_roles cr JOIN roles r ON r.id = cr.role_id`).all();
  res.render('companies/marketplace', { companies, roles, selectedRole: role || '', companyRoles, membership: membershipForUser(req.session.user.id) });
});

app.get('/companies/:id', requireAuth, (req, res) => {
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.params.id);
  const roles = db.prepare('SELECT cr.*, r.name FROM company_roles cr JOIN roles r ON r.id = cr.role_id WHERE cr.company_id = ?').all(req.params.id);
  const incidents = db.prepare(`SELECT i.*, t.started_at FROM incidents i JOIN tasks t ON t.id = i.task_id JOIN memberships m ON m.id=t.membership_id WHERE m.company_id = ? ORDER BY i.id DESC LIMIT 8`).all(req.params.id);
  res.render('companies/profile', { company, roles, incidents, membership: membershipForUser(req.session.user.id) });
});

app.post('/apply', requireAuth, (req, res) => {
  const existing = membershipForUser(req.session.user.id);
  if (existing) return res.redirect('/dashboard');
  const { companyId, roleId } = req.body;
  db.prepare('INSERT INTO memberships (user_id, company_id, role_id, level, performance_score) VALUES (?, ?, ?, ?, ?)')
    .run(req.session.user.id, companyId, roleId, 'Junior', 50);
  db.prepare('INSERT INTO career_progression (membership_id, level, average_score, successful_tasks, incident_success, consistency, impact_score) VALUES ((SELECT id FROM memberships WHERE user_id = ?), ?, 50, 0, 0, 50, 50)')
    .run(req.session.user.id, 'Junior');
  res.redirect('/dashboard');
});

app.get('/dashboard', requireAuth, (req, res) => {
  const membership = membershipForUser(req.session.user.id);
  if (!membership) return res.redirect('/companies');
  const activeTasks = db.prepare('SELECT t.*, tt.title, tt.task_type FROM tasks t JOIN task_templates tt ON tt.id=t.template_id WHERE membership_id=? AND t.status="active"').all(membership.id);
  const pastTasks = db.prepare('SELECT t.*, tt.title, tt.task_type FROM tasks t JOIN task_templates tt ON tt.id=t.template_id WHERE membership_id=? AND t.status="completed" ORDER BY t.id DESC LIMIT 10').all(membership.id);
  const pastIncidents = db.prepare('SELECT i.* FROM incidents i JOIN tasks t ON t.id=i.task_id WHERE t.membership_id=? ORDER BY i.id DESC LIMIT 10').all(membership.id);
  const progression = db.prepare('SELECT * FROM career_progression WHERE membership_id=? ORDER BY id DESC LIMIT 12').all(membership.id);
  res.render('dashboard/index', { membership, activeTasks, pastTasks, pastIncidents, progression });
});

app.post('/tasks/start', requireAuth, (req, res) => {
  const membership = membershipForUser(req.session.user.id);
  const template = db.prepare('SELECT * FROM task_templates WHERE role_id = ? ORDER BY RANDOM() LIMIT 1').get(membership.role_id);
  const taskInsert = db.prepare('INSERT INTO tasks (membership_id, template_id, current_phase) VALUES (?, ?, ?)').run(membership.id, template.id, 'PRD');
  ensurePhases(taskInsert.lastInsertRowid);
  db.prepare('UPDATE task_phases SET status="completed" WHERE task_id=? AND phase_name="PRD"').run(taskInsert.lastInsertRowid);
  db.prepare('UPDATE task_phases SET status="active" WHERE task_id=? AND phase_name="Design"').run(taskInsert.lastInsertRowid);
  db.prepare('UPDATE tasks SET current_phase="Design" WHERE id=?').run(taskInsert.lastInsertRowid);
  res.redirect(`/tasks/${taskInsert.lastInsertRowid}`);
});

app.get('/tasks/:id', requireAuth, (req, res) => {
  const membership = membershipForUser(req.session.user.id);
  const task = db.prepare(`SELECT t.*, tt.* FROM tasks t JOIN task_templates tt ON tt.id=t.template_id WHERE t.id=? AND t.membership_id=?`).get(req.params.id, membership.id);
  if (!task) return res.status(404).send('Task not found');
  const phases = db.prepare('SELECT * FROM task_phases WHERE task_id=? ORDER BY id').all(task.id);
  const submissions = db.prepare('SELECT * FROM submissions WHERE task_id=? ORDER BY id DESC').all(task.id);
  const review = db.prepare('SELECT * FROM reviews WHERE task_id=? ORDER BY id DESC LIMIT 1').get(task.id);
  const incident = db.prepare('SELECT * FROM incidents WHERE task_id=? ORDER BY id DESC LIMIT 1').get(task.id);
  res.render('tasks/workspace', { membership, task, phases, submissions, review, incident });
});

app.post('/tasks/:id/submit/:phase', requireAuth, (req, res) => {
  const membership = membershipForUser(req.session.user.id);
  const task = db.prepare('SELECT t.*, tt.role_id FROM tasks t JOIN task_templates tt ON tt.id=t.template_id WHERE t.id=? AND t.membership_id=?').get(req.params.id, membership.id);
  if (!task) return res.status(404).send('Task not found');
  const phase = req.params.phase;

  const phaseOrder = ['Design', 'Implementation', 'CodeReview', 'Incident', 'Evaluation'];
  if (task.current_phase !== phase) return res.status(400).send('Invalid phase sequence');

  let result;
  const content = req.body.content || '';
  if (phase === 'Design') result = evaluateDesign(content, membership.category);
  if (phase === 'Implementation' || phase === 'CodeReview') result = evaluateImplementation(content);
  if (phase === 'Incident') result = evaluateIncident(content);

  db.prepare('INSERT INTO submissions (task_id, phase_name, content, accepted, score, feedback) VALUES (?, ?, ?, ?, ?, ?)')
    .run(task.id, phase, content, result.accepted ? 1 : 0, result.score, result.feedback);

  db.prepare('UPDATE task_phases SET attempts = attempts + 1, last_feedback=?, updated_at=CURRENT_TIMESTAMP WHERE task_id=? AND phase_name=?')
    .run(result.feedback, task.id, phase);

  if (phase === 'CodeReview') {
    db.prepare('INSERT INTO reviews (task_id, accepted, score, performance_issues, security_issues, architecture_issues, readability_issues, edge_cases, required_fixes, optional_improvements) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(
        task.id,
        result.accepted ? 1 : 0,
        result.score,
        JSON.stringify(result.issues.performance),
        JSON.stringify(result.issues.security),
        JSON.stringify(result.issues.architecture),
        JSON.stringify(result.issues.readability),
        JSON.stringify(result.issues.edge),
        JSON.stringify(result.requiredFixes),
        JSON.stringify(result.optionalImprovements)
      );
  }

  if (!result.accepted) return res.redirect(`/tasks/${task.id}`);

  const currentIndex = phaseOrder.indexOf(phase);
  db.prepare('UPDATE task_phases SET status="completed" WHERE task_id=? AND phase_name=?').run(task.id, phase);
  const nextPhase = phaseOrder[currentIndex + 1];

  if (nextPhase) {
    db.prepare('UPDATE tasks SET current_phase = ? WHERE id = ?').run(nextPhase, task.id);
    db.prepare('UPDATE task_phases SET status="active" WHERE task_id=? AND phase_name=?').run(task.id, nextPhase);
  }

  if (phase === 'Implementation') {
    db.prepare('UPDATE tasks SET current_phase = "CodeReview" WHERE id=?').run(task.id);
    db.prepare('UPDATE task_phases SET status="active" WHERE task_id=? AND phase_name="CodeReview"').run(task.id);
  }

  if (phase === 'CodeReview') {
    const incidentPayload = generateIncident(task.id, task.role_id, membership);
    db.prepare('INSERT INTO incidents (task_id, template_id, title, severity, affected_users, revenue_impact, symptoms, simulated_logs, business_impact) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(task.id, incidentPayload.templateId, incidentPayload.title, incidentPayload.severity, incidentPayload.affectedUsers, incidentPayload.revenueImpact, incidentPayload.symptoms, incidentPayload.simulatedLogs, incidentPayload.businessImpact);
  }

  if (phase === 'Incident') {
    db.prepare('UPDATE incidents SET response=?, resolved=1 WHERE task_id=?').run(content, task.id);
    db.prepare('UPDATE tasks SET current_phase="Evaluation" WHERE id=?').run(task.id);
  }

  if (phase === 'Evaluation') {
    const evaluation = finalizeEvaluation(task.id, membership.id, membership.company_id);
    db.prepare('INSERT INTO submissions (task_id, phase_name, content, accepted, score, feedback) VALUES (?, "Evaluation", ?, ?, ?, ?)')
      .run(task.id, JSON.stringify(evaluation), evaluation.accepted ? 1 : 0, evaluation.score, evaluation.feedback);
  }

  res.redirect(`/tasks/${task.id}`);
});

app.post('/tasks/:id/evaluate', requireAuth, (req, res) => {
  const membership = membershipForUser(req.session.user.id);
  const task = db.prepare('SELECT * FROM tasks WHERE id=? AND membership_id=?').get(req.params.id, membership.id);
  if (!task || task.current_phase !== 'Evaluation') return res.redirect(`/tasks/${req.params.id}`);
  const evaluation = finalizeEvaluation(task.id, membership.id, membership.company_id);
  db.prepare('INSERT INTO submissions (task_id, phase_name, content, accepted, score, feedback) VALUES (?, ?, ?, ?, ?, ?)')
    .run(task.id, 'Evaluation', JSON.stringify(evaluation), evaluation.accepted ? 1 : 0, evaluation.score, evaluation.feedback);
  db.prepare('UPDATE task_phases SET status="completed" WHERE task_id=? AND phase_name="Evaluation"').run(task.id);
  res.redirect(`/tasks/${task.id}`);
});

app.get('/history', requireAuth, (req, res) => {
  const membership = membershipForUser(req.session.user.id);
  const tasks = db.prepare('SELECT t.*, tt.title FROM tasks t JOIN task_templates tt ON t.template_id=tt.id WHERE t.membership_id=? ORDER BY t.id DESC').all(membership.id);
  const health = db.prepare('SELECT * FROM company_health_history WHERE company_id=? ORDER BY id DESC LIMIT 30').all(membership.company_id);
  const perf = db.prepare('SELECT * FROM user_performance_history WHERE membership_id=? ORDER BY id DESC LIMIT 30').all(membership.id);
  res.render('history/index', { membership, tasks, health, perf });
});

app.get('/settings', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, country, timezone FROM users WHERE id=?').get(req.session.user.id);
  res.render('settings/index', { profile: user, saved: req.query.saved });
});
app.post('/settings', requireAuth, (req, res) => {
  db.prepare('UPDATE users SET name=?, country=?, timezone=? WHERE id=?').run(req.body.name, req.body.country, req.body.timezone, req.session.user.id);
  res.redirect('/settings?saved=1');
});

app.listen(PORT, () => console.log(`Bitora running on http://localhost:${PORT}`));
