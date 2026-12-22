import { services } from '../site';
import { projects } from '../portfolio';
import { randomUUID } from 'node:crypto';

export type MigrationValue = string | number | Buffer | null;
export interface MigrationConnection {
  dialect: 'mysql' | 'sqlite';
  run(sql: string, values?: MigrationValue[]): Promise<void>;
  rows<T>(sql: string, values?: MigrationValue[]): Promise<T[]>;
}

type Migration = { version: number; name: string; apply(connection: MigrationConnection): Promise<void> };

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'staff-roles-and-audit',
    async apply(db) {
      const columns = db.dialect === 'mysql'
        ? await db.rows<{ COLUMN_NAME: string }>("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins'")
        : await db.rows<{ name: string }>('PRAGMA table_info(admins)');
      const names = new Set(columns.map(row => 'COLUMN_NAME' in row ? row.COLUMN_NAME : row.name));
      if (!names.has('role')) await db.run("ALTER TABLE admins ADD COLUMN role VARCHAR(32) NOT NULL DEFAULT 'super_admin'");
      if (!names.has('active')) await db.run('ALTER TABLE admins ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
      await db.run('CREATE TABLE IF NOT EXISTS audit_logs (id VARCHAR(36) PRIMARY KEY, actor_id VARCHAR(36) NOT NULL, action VARCHAR(80) NOT NULL, target_type VARCHAR(60) NOT NULL, target_id VARCHAR(150) NOT NULL, summary VARCHAR(500) NOT NULL, created_at VARCHAR(30) NOT NULL)');
      const index = db.dialect === 'mysql'
        ? await db.rows<{ INDEX_NAME: string }>("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'audit_logs'")
        : await db.rows<{ name: string }>('PRAGMA index_list(audit_logs)');
      if (!index.some(row => ('INDEX_NAME' in row ? row.INDEX_NAME : row.name) === 'audit_logs_created')) await db.run('CREATE INDEX audit_logs_created ON audit_logs (created_at)');
    },
  },
  {
    version: 2,
    name: 'editable-services-and-portfolio',
    async apply(db) {
      await db.run('CREATE TABLE IF NOT EXISTS services (id VARCHAR(60) PRIMARY KEY, title VARCHAR(180) NOT NULL, slug VARCHAR(150) UNIQUE NOT NULL, description VARCHAR(1000) NOT NULL, detail TEXT NOT NULL, icon VARCHAR(40) NOT NULL, image VARCHAR(60) NOT NULL, alt VARCHAR(300) NOT NULL, deliverables TEXT NOT NULL, example VARCHAR(150) NOT NULL, featured INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1, display_order INTEGER NOT NULL, seo_title VARCHAR(180) NOT NULL DEFAULT \'\', seo_description VARCHAR(500) NOT NULL DEFAULT \'\', updated_at VARCHAR(30) NOT NULL)');
      await db.run('CREATE TABLE IF NOT EXISTS portfolio_projects (slug VARCHAR(150) PRIMARY KEY, data_json MEDIUMTEXT NOT NULL, status VARCHAR(20) NOT NULL, display_order INTEGER NOT NULL, updated_at VARCHAR(30) NOT NULL)');
      const indexes = db.dialect === 'mysql'
        ? await db.rows<{ TABLE_NAME: string; INDEX_NAME: string }>("SELECT TABLE_NAME, INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('services', 'portfolio_projects')")
        : [...(await db.rows<{ name: string }>('PRAGMA index_list(services)')).map(row => ({ TABLE_NAME: 'services', INDEX_NAME: row.name })), ...(await db.rows<{ name: string }>('PRAGMA index_list(portfolio_projects)')).map(row => ({ TABLE_NAME: 'portfolio_projects', INDEX_NAME: row.name }))];
      if (!indexes.some(row => row.TABLE_NAME === 'services' && row.INDEX_NAME === 'services_order')) await db.run('CREATE INDEX services_order ON services (active, display_order)');
      if (!indexes.some(row => row.TABLE_NAME === 'portfolio_projects' && row.INDEX_NAME === 'portfolio_order')) await db.run('CREATE INDEX portfolio_order ON portfolio_projects (status, display_order)');
      const now = new Date().toISOString();
      const insert = db.dialect === 'mysql' ? 'INSERT IGNORE INTO' : 'INSERT OR IGNORE INTO';
      for (const [index, service] of services.entries()) {
        await db.run(`${insert} services (id, title, slug, description, detail, icon, image, alt, deliverables, example, featured, active, display_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`, [service.id, service.title, service.id, service.description, service.detail, service.icon, service.image, service.alt, JSON.stringify(service.deliverables), service.example, index, now]);
      }
      for (const [index, project] of projects.entries()) {
        await db.run(`${insert} portfolio_projects (slug, data_json, status, display_order, updated_at) VALUES (?, ?, ?, ?, ?)`, [project.slug, JSON.stringify(project), 'published', index, now]);
      }
    },
  },
  {
    version: 3,
    name: 'portfolio-publication-controls',
    async apply(db) {
      const columns = db.dialect === 'mysql'
        ? await db.rows<{ COLUMN_NAME: string }>("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'portfolio_projects'")
        : await db.rows<{ name: string }>('PRAGMA table_info(portfolio_projects)');
      const names = new Set(columns.map(row => 'COLUMN_NAME' in row ? row.COLUMN_NAME : row.name));
      if (!names.has('client_approved')) await db.run('ALTER TABLE portfolio_projects ADD COLUMN client_approved INTEGER NOT NULL DEFAULT 0');
      if (!names.has('featured')) await db.run('ALTER TABLE portfolio_projects ADD COLUMN featured INTEGER NOT NULL DEFAULT 1');
      if (!names.has('seo_title')) await db.run("ALTER TABLE portfolio_projects ADD COLUMN seo_title VARCHAR(180) NOT NULL DEFAULT ''");
      if (!names.has('seo_description')) await db.run("ALTER TABLE portfolio_projects ADD COLUMN seo_description VARCHAR(500) NOT NULL DEFAULT ''");
    },
  },
  {
    version: 4,
    name: 'prospects-and-inquiry-links',
    async apply(db) {
      await db.run("CREATE TABLE IF NOT EXISTS leads (id VARCHAR(36) PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(254) NOT NULL, company VARCHAR(150) NOT NULL DEFAULT '', phone VARCHAR(50) NOT NULL DEFAULT '', website VARCHAR(300) NOT NULL DEFAULT '', services TEXT NOT NULL, budget VARCHAR(100) NOT NULL DEFAULT '', description TEXT NOT NULL, deadline VARCHAR(100) NOT NULL DEFAULT '', source VARCHAR(120) NOT NULL DEFAULT 'site-web', stage VARCHAR(30) NOT NULL DEFAULT 'new', priority VARCHAR(20) NOT NULL DEFAULT 'normal', value_minor BIGINT NOT NULL DEFAULT 0, follow_up_at VARCHAR(30), notes TEXT NOT NULL, lost_reason VARCHAR(500) NOT NULL DEFAULT '', client_id VARCHAR(36), created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)");
      const columns = db.dialect === 'mysql'
        ? await db.rows<{ COLUMN_NAME: string }>("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inquiries'")
        : await db.rows<{ name: string }>('PRAGMA table_info(inquiries)');
      if (!columns.some(row => ('COLUMN_NAME' in row ? row.COLUMN_NAME : row.name) === 'lead_id')) await db.run('ALTER TABLE inquiries ADD COLUMN lead_id VARCHAR(36)');
      await db.run('CREATE TABLE IF NOT EXISTS lead_activities (id VARCHAR(36) PRIMARY KEY, lead_id VARCHAR(36) NOT NULL, actor_id VARCHAR(36), kind VARCHAR(40) NOT NULL, summary VARCHAR(500) NOT NULL, created_at VARCHAR(30) NOT NULL)');
      const indexes = db.dialect === 'mysql'
        ? await db.rows<{ TABLE_NAME: string; INDEX_NAME: string }>("SELECT TABLE_NAME, INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('leads', 'inquiries', 'lead_activities')")
        : (await Promise.all(['leads', 'inquiries', 'lead_activities'].map(async name => (await db.rows<{ name: string }>(`PRAGMA index_list(${name})`)).map(row => ({ TABLE_NAME: name, INDEX_NAME: row.name }))))).flat();
      for (const [table, name, columns] of [['leads', 'leads_email_name', 'email, name'], ['leads', 'leads_stage', 'stage, follow_up_at'], ['inquiries', 'inquiries_lead', 'lead_id'], ['lead_activities', 'lead_activities_lead', 'lead_id, created_at']]) {
        if (!indexes.some(row => row.TABLE_NAME === table && row.INDEX_NAME === name)) await db.run(`CREATE INDEX ${name} ON ${table} (${columns})`);
      }
      const historical = await db.rows<{ id: string; name: string; email: string; organization: string; phone: string; services: string; budget: string; message: string; timeline: string; created_at: string }>('SELECT id, name, email, organization, phone, services, budget, message, timeline, created_at FROM inquiries WHERE lead_id IS NULL ORDER BY created_at, id');
      for (const inquiry of historical) {
        const [existing] = await db.rows<{ id: string }>('SELECT id FROM leads WHERE email = ? AND name = ? AND company = ? LIMIT 1', [inquiry.email, inquiry.name, inquiry.organization]);
        const id = existing?.id || randomUUID();
        if (!existing) await db.run('INSERT INTO leads (id, name, email, company, phone, services, budget, description, deadline, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, inquiry.name, inquiry.email, inquiry.organization, inquiry.phone, inquiry.services, inquiry.budget, inquiry.message, inquiry.timeline, '', inquiry.created_at, inquiry.created_at]);
        await db.run('UPDATE inquiries SET lead_id = ? WHERE id = ?', [id, inquiry.id]);
        await db.run('INSERT INTO lead_activities (id, lead_id, actor_id, kind, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)', [randomUUID(), id, null, 'inquiry', `Demande reçue ${inquiry.id}`, inquiry.created_at]);
      }
    },
  },
  {
    version: 5,
    name: 'staff-invitations',
    async apply(db) {
      await db.run('CREATE TABLE IF NOT EXISTS staff_invitations (id VARCHAR(36) PRIMARY KEY, email VARCHAR(254) NOT NULL, role VARCHAR(32) NOT NULL, token_hash VARCHAR(64) UNIQUE NOT NULL, invited_by VARCHAR(36) NOT NULL, expires_at VARCHAR(30) NOT NULL, accepted_at VARCHAR(30), created_at VARCHAR(30) NOT NULL)');
      const indexes = db.dialect === 'mysql'
        ? await db.rows<{ INDEX_NAME: string }>("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff_invitations'")
        : await db.rows<{ name: string }>('PRAGMA index_list(staff_invitations)');
      if (!indexes.some(row => ('INDEX_NAME' in row ? row.INDEX_NAME : row.name) === 'staff_invitations_email')) await db.run('CREATE INDEX staff_invitations_email ON staff_invitations (email, expires_at)');
    },
  },
  {
    version: 6,
    name: 'clients',
    async apply(db) {
      await db.run("CREATE TABLE IF NOT EXISTS clients (id VARCHAR(36) PRIMARY KEY, company VARCHAR(150) NOT NULL, contact_name VARCHAR(120) NOT NULL, email VARCHAR(254) NOT NULL, phone VARCHAR(50) NOT NULL DEFAULT '', address VARCHAR(500) NOT NULL DEFAULT '', ice VARCHAR(30) NOT NULL DEFAULT '', rc VARCHAR(30) NOT NULL DEFAULT '', website VARCHAR(300) NOT NULL DEFAULT '', services TEXT NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'active', account_manager_id VARCHAR(36), notes TEXT NOT NULL, created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)");
      const indexes = db.dialect === 'mysql'
        ? await db.rows<{ INDEX_NAME: string }>("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clients'")
        : await db.rows<{ name: string }>('PRAGMA index_list(clients)');
      if (!indexes.some(row => ('INDEX_NAME' in row ? row.INDEX_NAME : row.name) === 'clients_company')) await db.run('CREATE INDEX clients_company ON clients (company)');
    },
  },
  {
    version: 7,
    name: 'projects-and-tasks',
    async apply(db) {
      await db.run("CREATE TABLE IF NOT EXISTS agency_projects (id VARCHAR(36) PRIMARY KEY, client_id VARCHAR(36) NOT NULL, service_id VARCHAR(60), title VARCHAR(180) NOT NULL, description TEXT NOT NULL, manager_id VARCHAR(36), start_date VARCHAR(10), deadline VARCHAR(10), value_minor BIGINT NOT NULL DEFAULT 0, progress INTEGER NOT NULL DEFAULT 0, priority VARCHAR(20) NOT NULL DEFAULT 'normal', status VARCHAR(30) NOT NULL DEFAULT 'planned', notes TEXT NOT NULL, created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)");
      await db.run("CREATE TABLE IF NOT EXISTS agency_tasks (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36) NOT NULL, assignee_id VARCHAR(36), title VARCHAR(180) NOT NULL, description TEXT NOT NULL, priority VARCHAR(20) NOT NULL DEFAULT 'normal', due_date VARCHAR(10), status VARCHAR(30) NOT NULL DEFAULT 'todo', created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)");
      const indexes = db.dialect === 'mysql'
        ? await db.rows<{ TABLE_NAME: string; INDEX_NAME: string }>("SELECT TABLE_NAME, INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('agency_projects', 'agency_tasks')")
        : [...(await db.rows<{ name: string }>('PRAGMA index_list(agency_projects)')).map(row => ({ TABLE_NAME: 'agency_projects', INDEX_NAME: row.name })), ...(await db.rows<{ name: string }>('PRAGMA index_list(agency_tasks)')).map(row => ({ TABLE_NAME: 'agency_tasks', INDEX_NAME: row.name }))];
      for (const [table, name, columns] of [['agency_projects', 'agency_projects_client', 'client_id, status'], ['agency_tasks', 'agency_tasks_project', 'project_id, status'], ['agency_tasks', 'agency_tasks_assignee', 'assignee_id, due_date']]) {
        if (!indexes.some(row => row.TABLE_NAME === table && row.INDEX_NAME === name)) await db.run(`CREATE INDEX ${name} ON ${table} (${columns})`);
      }
    },
  },
  {
    version: 8,
    name: 'commercial-quotations',
    async apply(db) {
      await db.run('CREATE TABLE IF NOT EXISTS quote_counters (year INTEGER PRIMARY KEY, next_number INTEGER NOT NULL)');
      await db.run("CREATE TABLE IF NOT EXISTS agency_quotes (id VARCHAR(36) PRIMARY KEY, quote_number VARCHAR(30) UNIQUE NOT NULL, client_id VARCHAR(36), lead_id VARCHAR(36), title VARCHAR(180) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'draft', issued_at VARCHAR(10) NOT NULL, expires_at VARCHAR(10) NOT NULL, subtotal_minor BIGINT NOT NULL, discount_bps INTEGER NOT NULL DEFAULT 0, discount_minor BIGINT NOT NULL, tax_bps INTEGER NOT NULL DEFAULT 0, tax_minor BIGINT NOT NULL, total_minor BIGINT NOT NULL, payment_terms VARCHAR(500) NOT NULL DEFAULT '', notes TEXT NOT NULL, terms TEXT NOT NULL, acceptance_reference VARCHAR(500) NOT NULL DEFAULT '', accepted_at VARCHAR(30), created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)");
      await db.run('CREATE TABLE IF NOT EXISTS quote_lines (id VARCHAR(36) PRIMARY KEY, quote_id VARCHAR(36) NOT NULL, position INTEGER NOT NULL, description VARCHAR(500) NOT NULL, quantity_milli BIGINT NOT NULL, unit_price_minor BIGINT NOT NULL, line_total_minor BIGINT NOT NULL)');
      const indexes = db.dialect === 'mysql'
        ? await db.rows<{ TABLE_NAME: string; INDEX_NAME: string }>("SELECT TABLE_NAME, INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('agency_quotes', 'quote_lines')")
        : [...(await db.rows<{ name: string }>('PRAGMA index_list(agency_quotes)')).map(row => ({ TABLE_NAME: 'agency_quotes', INDEX_NAME: row.name })), ...(await db.rows<{ name: string }>('PRAGMA index_list(quote_lines)')).map(row => ({ TABLE_NAME: 'quote_lines', INDEX_NAME: row.name }))];
      for (const [table, name, columns] of [['agency_quotes', 'agency_quotes_client', 'client_id, created_at'], ['agency_quotes', 'agency_quotes_lead', 'lead_id, created_at'], ['agency_quotes', 'agency_quotes_status', 'status, created_at'], ['quote_lines', 'quote_lines_quote', 'quote_id, position']]) {
        if (!indexes.some(row => row.TABLE_NAME === table && row.INDEX_NAME === name)) await db.run(`CREATE INDEX ${name} ON ${table} (${columns})`);
      }
    },
  },
];
