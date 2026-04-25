const db = require('../db');

const LEVELS = ['Junior', 'Mid', 'Senior', 'Staff', 'Principal'];

function clamp(v) {
  return Math.max(0, Math.min(100, v));
}

function ensurePhases(taskId) {
  const phases = ['PRD', 'Design', 'Implementation', 'CodeReview', 'Incident', 'Evaluation'];
  for (const phase of phases) {
    db.prepare('INSERT OR IGNORE INTO task_phases (task_id, phase_name) VALUES (?, ?)').run(taskId, phase);
  }
}

function evaluateDesign(content, roleCategory) {
  const required = ['architecture', 'data', 'flow', 'trade-off'];
  const lowered = content.toLowerCase();
  const missing = required.filter((item) => !lowered.includes(item));
  let score = 80 - missing.length * 15;
  if (!lowered.includes(roleCategory.toLowerCase())) score -= 10;
  const accepted = missing.length === 0 && content.split(' ').length > 80;
  const feedback = accepted
    ? 'Design accepted. Strong structure and role-aligned reasoning.'
    : `Design revision required. Missing sections: ${missing.join(', ') || 'clarity/length'}. Include explicit role relevance.`;
  return { accepted, score: clamp(score), feedback, issues: missing };
}

function evaluateImplementation(content) {
  const lowered = content.toLowerCase();
  const checks = {
    performance: !lowered.includes('cache') && !lowered.includes('index') ? ['No caching or indexing strategy described.'] : [],
    security: !lowered.includes('auth') && !lowered.includes('permission') ? ['Missing authentication/authorization controls.'] : [],
    architecture: !lowered.includes('rollback') ? ['No rollback strategy for deployment failure.'] : [],
    readability: content.length < 250 ? ['Implementation detail is too brief for production handoff.'] : [],
    edge: !lowered.includes('edge') && !lowered.includes('failure') ? ['No edge case or failure handling specified.'] : []
  };
  const issueCount = Object.values(checks).reduce((acc, cur) => acc + cur.length, 0);
  const score = clamp(90 - issueCount * 14);
  const accepted = issueCount <= 1;
  return {
    accepted,
    score,
    issues: checks,
    requiredFixes: accepted ? [] : ['Address each critical issue before resubmission.', 'Document test cases for failure paths.'],
    optionalImprovements: ['Add synthetic monitoring hooks.', 'Add migration and canary release notes.'],
    feedback: accepted ? 'Implementation accepted with solid production posture.' : 'Implementation needs fixes before merge.'
  };
}

function getMistakeSignature(taskId) {
  const rows = db.prepare('SELECT phase_name, feedback FROM submissions WHERE task_id = ? ORDER BY id DESC LIMIT 10').all(taskId);
  const joined = rows.map((r) => `${r.phase_name}:${r.feedback}`).join(' ').toLowerCase();
  if (joined.includes('auth') || joined.includes('security')) return 'security';
  if (joined.includes('performance')) return 'performance';
  return 'reliability';
}

function generateIncident(taskId, roleId, company) {
  const signature = getMistakeSignature(taskId);
  const template = db.prepare('SELECT * FROM incident_templates WHERE role_id = ? ORDER BY RANDOM() LIMIT 1').get(roleId);
  let title = template.title;
  if (signature === 'security' || company.security_risk > 70) title = `${title} - Permission Escalation Leak`;
  if (company.tech_debt > 70) title = `${title} - Legacy Dependency Failure`;
  if (company.reliability < 50) title = `${title} - Cascading Outage`;

  const affectedUsers = Math.max(300, Math.round((100 - company.reliability) * 80));
  const revenueImpact = Math.max(2000, Math.round((100 - company.reputation) * 120));

  return {
    templateId: template.id,
    title,
    severity: template.severity,
    symptoms: template.symptoms,
    simulatedLogs: template.simulated_logs,
    businessImpact: template.business_impact,
    affectedUsers,
    revenueImpact
  };
}

function evaluateIncident(content) {
  const lower = content.toLowerCase();
  const required = ['root cause', 'fix plan', 'rollback', 'postmortem'];
  const missing = required.filter((k) => !lower.includes(k));
  const accepted = missing.length === 0 && content.length > 220;
  const score = clamp(88 - missing.length * 18);
  return {
    accepted,
    score,
    feedback: accepted ? 'Incident response accepted and actionable.' : `Incident response missing: ${missing.join(', ')}.`,
    issues: missing
  };
}

function applyHealthImpact(companyId, deltas, reason) {
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId);
  const next = {
    reputation: clamp(company.reputation + (deltas.reputation || 0)),
    reliability: clamp(company.reliability + (deltas.reliability || 0)),
    velocity: clamp(company.velocity + (deltas.velocity || 0)),
    security_risk: clamp(company.security_risk + (deltas.securityRisk || 0)),
    tech_debt: clamp(company.tech_debt + (deltas.techDebt || 0))
  };
  db.prepare('UPDATE companies SET reputation=?, reliability=?, velocity=?, security_risk=?, tech_debt=? WHERE id=?')
    .run(next.reputation, next.reliability, next.velocity, next.security_risk, next.tech_debt, companyId);
  db.prepare('INSERT INTO company_health_history (company_id, reason, delta_reputation, delta_reliability, delta_velocity, delta_security_risk, delta_tech_debt) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(companyId, reason, deltas.reputation || 0, deltas.reliability || 0, deltas.velocity || 0, deltas.securityRisk || 0, deltas.techDebt || 0);
}

function finalizeEvaluation(taskId, membershipId, companyId) {
  const scores = db.prepare('SELECT phase_name, score FROM submissions WHERE task_id = ?').all(taskId);
  const avg = Math.round(scores.reduce((a, s) => a + s.score, 0) / Math.max(scores.length, 1));
  const acceptedCount = db.prepare('SELECT COUNT(*) as c FROM submissions WHERE task_id = ? AND accepted = 1').get(taskId).c;

  const healthImpact = {
    reputation: avg > 80 ? 4 : -3,
    reliability: avg > 75 ? 5 : -6,
    velocity: avg > 70 ? 3 : -4,
    securityRisk: avg > 82 ? -4 : 6,
    techDebt: avg > 78 ? -5 : 7
  };

  applyHealthImpact(companyId, healthImpact, `Task ${taskId} evaluation`);

  const perfDelta = Math.round((avg - 70) / 4);
  db.prepare('UPDATE memberships SET performance_score = MAX(0, MIN(100, performance_score + ?)) WHERE id = ?').run(perfDelta, membershipId);
  db.prepare('INSERT INTO user_performance_history (membership_id, task_id, score_delta, reason) VALUES (?, ?, ?, ?)')
    .run(membershipId, taskId, perfDelta, 'Task evaluation');

  const membership = db.prepare('SELECT * FROM memberships WHERE id = ?').get(membershipId);
  const previous = db.prepare('SELECT * FROM career_progression WHERE membership_id = ? ORDER BY id DESC LIMIT 1').get(membershipId);
  const successfulTasks = (previous?.successful_tasks || 0) + (avg >= 70 ? 1 : 0);
  const incidentSuccess = (previous?.incident_success || 0) + (acceptedCount >= 5 ? 1 : 0);
  const consistency = Math.min(100, (previous?.consistency || 50) * 0.7 + avg * 0.3);
  const impact = Math.min(100, (avg + successfulTasks * 2 + incidentSuccess * 2) / 1.2);

  const nextLevelIndex = Math.min(LEVELS.length - 1, Math.floor((successfulTasks + incidentSuccess) / 4));
  const newLevel = LEVELS[nextLevelIndex];

  db.prepare('UPDATE memberships SET level = ? WHERE id = ?').run(newLevel, membershipId);
  db.prepare('INSERT INTO career_progression (membership_id, level, average_score, successful_tasks, incident_success, consistency, impact_score) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(membershipId, newLevel, avg, successfulTasks, incidentSuccess, consistency, impact);

  db.prepare('UPDATE tasks SET status = ?, current_phase = ?, completed_at = CURRENT_TIMESTAMP, evaluation_score = ? WHERE id = ?')
    .run('completed', 'Evaluation', avg, taskId);

  return {
    score: avg,
    accepted: avg >= 70,
    feedback: avg >= 70 ? 'Strong execution across phases with measurable company impact.' : 'Mixed execution. Improvement needed before promotion readiness.',
    issues: avg >= 70 ? [] : ['Consistency issues across phases', 'Insufficient risk mitigation depth'],
    healthImpact,
    careerImpact: {
      levelBefore: membership.level,
      levelAfter: newLevel,
      performanceDelta: perfDelta
    }
  };
}

module.exports = {
  ensurePhases,
  evaluateDesign,
  evaluateImplementation,
  generateIncident,
  evaluateIncident,
  finalizeEvaluation
};
