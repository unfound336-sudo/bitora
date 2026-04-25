const db = require('../db');

const roles = [
  ['Frontend Engineer', 'Frontend'],
  ['Backend Engineer', 'Backend'],
  ['DevOps Engineer', 'DevOps'],
  ['Security Engineer', 'Security'],
  ['Data Engineer', 'Data'],
  ['Mobile Engineer', 'Mobile']
];

for (const [name, category] of roles) {
  db.prepare('INSERT OR IGNORE INTO roles (name, category) VALUES (?, ?)').run(name, category);
}

const companies = [
  ['Northstar Commerce', 'Global B2B procurement platform for industrial supply chains.', 'SaaS Marketplace', 'Scale-up (450 engineers)', 'React, Node.js, Postgres, Kafka', 74, 68, 71, 36, 42],
  ['Helix Health Cloud', 'Clinical operations backbone serving provider networks and labs.', 'Health Platform', 'Enterprise (900 engineers)', 'TypeScript, Go, Kubernetes, BigQuery', 81, 76, 64, 29, 48],
  ['OrbitPay', 'Real-time payments infrastructure for fintech apps.', 'Fintech API', 'Hyper-growth (320 engineers)', 'Java, Spring, Redis, AWS', 69, 62, 79, 44, 55],
  ['Atlas Mobility', 'Multi-modal transportation and delivery orchestration.', 'Logistics', 'Large (650 engineers)', 'Python, Django, MySQL, GCP', 77, 59, 66, 33, 58],
  ['SignalLoop Media', 'Audience analytics and campaign automation platform.', 'AdTech Analytics', 'Mid-size (260 engineers)', 'Next.js, Rust services, ClickHouse', 71, 73, 70, 38, 46]
];

for (const c of companies) {
  db.prepare(`INSERT OR IGNORE INTO companies
    (name, description, product_type, scale, tech_stack, reputation, reliability, velocity, security_risk, tech_debt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(...c);
}

const roleRows = db.prepare('SELECT id, name FROM roles').all();
const companyRows = db.prepare('SELECT id FROM companies').all();
for (const company of companyRows) {
  for (const role of roleRows) {
    db.prepare('INSERT OR IGNORE INTO company_roles (company_id, role_id, openings) VALUES (?, ?, ?)')
      .run(company.id, role.id, Math.floor(Math.random() * 3) + 1);
  }
}

const taskTypesByRole = {
  'Frontend Engineer': ['rendering performance', 'state management bugs', 'UI issues', 'browser behavior'],
  'Backend Engineer': ['APIs', 'databases', 'scaling', 'authentication'],
  'DevOps Engineer': ['deployment', 'infrastructure', 'monitoring', 'incident response'],
  'Security Engineer': ['vulnerabilities', 'auth issues', 'data leaks', 'threat modeling'],
  'Data Engineer': ['pipelines', 'data consistency', 'schema issues', 'reporting bugs'],
  'Mobile Engineer': ['offline sync', 'performance', 'device compatibility', 'API failures']
};

let idx = 1;
for (const role of roleRows) {
  const types = taskTypesByRole[role.name];
  for (let i = 0; i < 4; i++) {
    const type = types[i % types.length];
    db.prepare(`INSERT OR IGNORE INTO task_templates
      (id, title, role_id, task_type, business_context, problem_description, constraints, success_metrics, implementation_requirements, deadline_hours, expected_behavior)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      idx,
      `${role.name} Task ${i + 1}: ${type}`,
      role.id,
      type,
      `Quarterly initiative requires a durable solution for ${type} with active enterprise customers impacted.`,
      `Current delivery pipeline has recurring regressions around ${type}. Resolve root causes without service disruption.`,
      'Must preserve backward compatibility, auditability, and role-specific quality bars while shipping in sprint.',
      'Reduce regressions by 40%, improve reliability KPI, and prevent repeat incidents in the same domain.',
      `Implement production-ready improvements for ${type}, include observability hooks and safe rollout strategy.`,
      48,
      'Feature works under peak load, has monitoring, and failure modes are controlled with rollback options.'
    );
    idx++;
  }
}

let incidentId = 1;
for (const role of roleRows) {
  for (let i = 0; i < 2; i++) {
    db.prepare(`INSERT OR IGNORE INTO incident_templates
      (id, role_id, title, severity, symptoms, simulated_logs, business_impact)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      incidentId,
      role.id,
      `${role.name} Incident ${i + 1}`,
      i % 2 === 0 ? 'SEV-2' : 'SEV-1',
      'Customer requests timing out and elevated error rates observed in dashboards.',
      '[ERROR] request timeout; [WARN] retry storm detected; [INFO] fallback path saturated',
      'Revenue transactions delayed and enterprise trust at risk during regional peak usage.'
    );
    incidentId++;
  }
}

console.log('Seed completed');
