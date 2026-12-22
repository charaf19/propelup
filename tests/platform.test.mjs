import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

async function freePort() {
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

test('migrations, access control, content publishing and inquiry association', async context => {
  const dataDir = mkdtempSync(join(tmpdir(), 'propelup-platform-'));
  const historicalId = randomUUID();
  const mediaId = randomUUID();
  const previous = new DatabaseSync(join(dataDir, 'propelup.sqlite'));
  previous.exec('CREATE TABLE inquiries (id VARCHAR(36) PRIMARY KEY, kind VARCHAR(20) NOT NULL, name VARCHAR(120) NOT NULL, email VARCHAR(254) NOT NULL, organization VARCHAR(150) NOT NULL, phone VARCHAR(50) NOT NULL, subject VARCHAR(150) NOT NULL, message TEXT NOT NULL, services TEXT NOT NULL, budget VARCHAR(100) NOT NULL, timeline VARCHAR(100) NOT NULL, status VARCHAR(20) NOT NULL, notes TEXT NOT NULL, created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL)');
  previous.exec('CREATE TABLE media (id VARCHAR(36) PRIMARY KEY, name VARCHAR(180) NOT NULL, alt VARCHAR(300) NOT NULL, small LONGBLOB NOT NULL, medium LONGBLOB NOT NULL, large LONGBLOB NOT NULL, created_at VARCHAR(30) NOT NULL)');
  const oldDate = '2025-04-05T10:00:00.000Z';
  previous.prepare('INSERT INTO inquiries (id, kind, name, email, organization, phone, subject, message, services, budget, timeline, status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(historicalId, 'contact', 'Prospect Historique', 'old@example.test', 'Ancien Atelier', '', 'Partenariat', 'Ancien message conservé', '', '', '', 'progress', 'Rappeler la personne', oldDate, oldDate);
  const imageBytes = readFileSync(join('public', 'assets', 'images', 'print-520.webp'));
  previous.prepare('INSERT INTO media (id, name, alt, small, medium, large, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(mediaId, 'Original', 'Nuancier original', imageBytes, imageBytes, imageBytes, oldDate);
  previous.close();
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const email = 'owner@example.test';
  const password = 'long-test-password-for-local-verification';
  const server = spawn(process.execPath, ['dist/server/entry.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: '', DATA_DIR: dataDir, SITE_URL: origin, HOST: '127.0.0.1', PORT: String(port), ADMIN_EMAIL: email, ADMIN_PASSWORD: password, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let database;
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });
  context.after(async () => {
    server.kill();
    await Promise.race([new Promise(resolve => server.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 2000))]);
    database?.close();
    rmSync(dataDir, { recursive: true, force: true });
  });
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { ready = (await fetch(`${origin}/admin/login/`)).ok; if (ready) break; } catch { /* Server is starting. */ }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  assert.ok(ready, output);
  database = new DatabaseSync(join(dataDir, 'propelup.sqlite'));
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM schema_migrations').get().total, 8);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM services').get().total, 8);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM portfolio_projects').get().total, 5);
  const preserved = database.prepare('SELECT lead_id, status, notes FROM inquiries WHERE id = ?').get(historicalId);
  assert.ok(preserved.lead_id);
  assert.equal(preserved.status, 'progress');
  assert.equal(preserved.notes, 'Rappeler la personne');
  assert.equal(database.prepare('SELECT name FROM leads WHERE id = ?').get(preserved.lead_id).name, 'Prospect Historique');
  assert.deepEqual(Buffer.from(database.prepare('SELECT small FROM media WHERE id = ?').get(mediaId).small), imageBytes);

  const privatePage = await fetch(`${origin}/admin/prospects/`, { redirect: 'manual' });
  assert.equal(privatePage.status, 303);
  const invalidOrigin = await fetch(`${origin}/api/inquiries`, { method: 'POST', headers: { Origin: 'https://invalid.example' }, body: new URLSearchParams() });
  assert.equal(invalidOrigin.status, 403);
  const login = await fetch(`${origin}/admin/login/`, { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ email, password }), redirect: 'manual' });
  assert.equal(login.status, 303, await login.text());
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie?.startsWith('propelup_session='));
  const page = await fetch(`${origin}/admin/expertises/marketing-digital/`, { headers: { Cookie: cookie } });
  assert.equal(page.status, 200);
  const html = await page.text();
  const csrf = html.match(/name="csrf" value="([a-f0-9]+)"/)?.[1];
  assert.ok(csrf);
  const postAction = (form, token = csrf) => fetch(`${origin}/admin/action`, { method: 'POST', headers: { Origin: origin, Cookie: cookie, Accept: 'application/json' }, body: new URLSearchParams({ ...form, csrf: token }) });
  assert.equal((await postAction({ intent: 'service' }, 'wrong')).status, 403);

  const row = database.prepare("SELECT * FROM services WHERE id = 'marketing-digital'").get();
  const service = await postAction({ intent: 'service', id: row.id, version: row.updated_at, title: 'Marketing éditorial & réseaux sociaux', description: row.description, detail: row.detail, icon: row.icon, image: row.image, alt: row.alt, deliverables: JSON.parse(row.deliverables).join('\n'), display_order: String(row.display_order), featured: '1', active: '1', seo_title: 'Marketing PropelUp', seo_description: row.description });
  assert.equal(service.status, 200, await service.text());
  assert.match(await (await fetch(`${origin}/nos-expertises/`)).text(), /Marketing éditorial &amp; réseaux sociaux/);
  assert.match(await (await fetch(`${origin}/demander-un-devis/`)).text(), /Marketing éditorial &amp; réseaux sociaux/);
  assert.equal((await postAction({ intent: 'service', id: row.id, version: row.updated_at, title: 'Ancienne version', description: row.description, detail: row.detail, icon: row.icon, image: row.image, alt: row.alt, deliverables: 'Test', display_order: '0' })).status, 409);

  const inquiryId = randomUUID();
  const inquiry = await fetch(`${origin}/api/inquiries`, { method: 'POST', headers: { Origin: origin, Accept: 'application/json' }, body: new URLSearchParams({ request_id: inquiryId, kind: 'contact', nom: 'Cliente Exemple', email: 'cliente@example.test', organisation: 'Atelier Exemple', message: 'Nous souhaitons discuter du projet.', sujet: 'Partenariat' }) });
  assert.equal(inquiry.status, 200, await inquiry.text());
  const saved = database.prepare('SELECT lead_id FROM inquiries WHERE id = ?').get(inquiryId);
  assert.ok(saved?.lead_id);
  assert.equal(database.prepare('SELECT name FROM leads WHERE id = ?').get(saved.lead_id).name, 'Cliente Exemple');
  const duplicate = await fetch(`${origin}/api/inquiries`, { method: 'POST', headers: { Origin: origin, Accept: 'application/json' }, body: new URLSearchParams({ request_id: inquiryId, kind: 'contact', nom: 'Cliente Exemple', email: 'cliente@example.test', organisation: 'Atelier Exemple', message: 'Nous souhaitons discuter du projet.', sujet: 'Partenariat' }) });
  assert.equal(duplicate.status, 200);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM inquiries WHERE id = ?').get(inquiryId).total, 1);
  const converted = await postAction({ intent: 'lead-convert', id: saved.lead_id });
  assert.equal(converted.status, 200, await converted.text());
  const clientId = database.prepare('SELECT client_id FROM leads WHERE id = ?').get(saved.lead_id).client_id;
  assert.ok(clientId);
  assert.equal(database.prepare('SELECT company FROM clients WHERE id = ?').get(clientId).company, 'Atelier Exemple');
  assert.equal((await fetch(`${origin}/admin/clients/${clientId}/`, { headers: { Cookie: cookie } })).status, 200);
  assert.equal((await postAction({ intent: 'lead-convert', id: saved.lead_id })).status, 200);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM clients').get().total, 1);
  const searchPage = await fetch(`${origin}/admin/recherche/?q=Atelier`, { headers: { Cookie: cookie } });
  assert.equal(searchPage.status, 200);
  assert.match(await searchPage.text(), /Atelier Exemple/);
  const notificationPage = await fetch(`${origin}/admin/notifications/`, { headers: { Cookie: cookie } });
  assert.equal(notificationPage.status, 200);
  assert.match(await notificationPage.text(), /Nouveau message/);
  const createdProject = await postAction({ intent: 'project-create', client_id: clientId, service_id: 'creation-web', title: 'Site Atelier Exemple', description: 'Création du site vitrine.', manager_id: '', start_date: '2026-04-01', deadline: '2026-05-01', value_mad: '12000.50', template: '1' });
  assert.equal(createdProject.status, 200, `${await createdProject.text()} ${output}`);
  const agencyProject = database.prepare("SELECT * FROM agency_projects WHERE title = 'Site Atelier Exemple'").get();
  assert.equal(agencyProject.value_minor, 1200050);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM agency_tasks WHERE project_id = ?').get(agencyProject.id).total, 5);
  assert.equal((await fetch(`${origin}/admin/projets/${agencyProject.id}/`, { headers: { Cookie: cookie } })).status, 200);
  const dashboard = await fetch(`${origin}/admin/`, { headers: { Cookie: cookie } });
  assert.equal(dashboard.status, 200);
  const dashboardHTML = await dashboard.text();
  assert.match(dashboardHTML, /Clients actifs/);
  assert.match(dashboardHTML, /Pipeline commercial/);
  const newQuote = await postAction({ intent: 'quote-create', client_id: clientId, lead_id: '', title: 'Site Atelier Exemple', issued_at: '2026-04-01', expires_at: '2026-05-01', discount: '10', tax: '20', line_description: 'Conception du site', line_quantity: '1.5', line_price: '100.10', payment_terms: 'À la livraison', notes: '', terms: '' });
  assert.equal(newQuote.status, 200, `${await newQuote.text()} ${output}`);
  const commercialQuote = database.prepare("SELECT * FROM agency_quotes WHERE title = 'Site Atelier Exemple'").get();
  assert.equal(commercialQuote.quote_number, 'PU-2026-00001');
  assert.equal(commercialQuote.subtotal_minor, 15015);
  assert.equal(commercialQuote.total_minor, 16216);
  assert.equal((await fetch(`${origin}/admin/devis/${commercialQuote.id}/`, { headers: { Cookie: cookie } })).status, 200);
  const sent = await postAction({ intent: 'quote-status', id: commercialQuote.id, version: commercialQuote.updated_at, status: 'sent' });
  assert.equal(sent.status, 200, await sent.text());
  const sentVersion = database.prepare('SELECT updated_at FROM agency_quotes WHERE id = ?').get(commercialQuote.id).updated_at;
  assert.equal((await postAction({ intent: 'quote-status', id: commercialQuote.id, version: sentVersion, status: 'accepted' })).status, 400);
  const accepted = await postAction({ intent: 'quote-status', id: commercialQuote.id, version: sentVersion, status: 'accepted', acceptance_reference: 'Accord écrit du client' });
  assert.equal(accepted.status, 200, await accepted.text());
  assert.ok(database.prepare('SELECT accepted_at FROM agency_quotes WHERE id = ?').get(commercialQuote.id).accepted_at);

  const project = database.prepare("SELECT * FROM portfolio_projects WHERE slug = 'ligne-claire'").get();
  const projectData = JSON.parse(project.data_json);
  const portfolio = await postAction({ intent: 'portfolio', slug: project.slug, version: project.updated_at, title: projectData.title, category: projectData.category, disciplines: projectData.disciplines, summary: 'Un concept révisé pour la vérification.', brief: projectData.brief, direction: projectData.direction, execution: projectData.execution, image: projectData.image, alt: projectData.alt, deliverables: projectData.deliverables.join('\n'), gallery_image_1: projectData.gallery[0].image, gallery_alt_1: projectData.gallery[0].alt, gallery_image_2: projectData.gallery[1].image, gallery_alt_2: projectData.gallery[1].alt, status: 'published', display_order: String(project.display_order), featured: '1', client_approved: '0' });
  assert.equal(portfolio.status, 200, await portfolio.text());
  assert.match(await (await fetch(`${origin}/nos-realisations/ligne-claire/`)).text(), /Un concept révisé/);
  const realWithoutApproval = await postAction({ intent: 'portfolio', slug: project.slug, version: database.prepare("SELECT updated_at FROM portfolio_projects WHERE slug = 'ligne-claire'").get().updated_at, title: projectData.title, category: projectData.category, disciplines: projectData.disciplines, summary: projectData.summary, brief: projectData.brief, direction: projectData.direction, execution: projectData.execution, image: projectData.image, alt: projectData.alt, deliverables: projectData.deliverables.join('\n'), status: 'published', display_order: '0', client: 'Vrai client', client_approved: '0' });
  assert.equal(realWithoutApproval.status, 400);
  const usersPage = await fetch(`${origin}/admin/utilisateurs/`, { headers: { Cookie: cookie } });
  assert.equal(usersPage.status, 200);
  const usersCSRF = (await usersPage.text()).match(/name="csrf" value="([a-f0-9]+)"/)?.[1];
  const invitation = await fetch(`${origin}/admin/utilisateurs/`, { method: 'POST', headers: { Origin: origin, Cookie: cookie }, body: new URLSearchParams({ csrf: usersCSRF, email: 'colleague@example.test', role: 'commercial' }) });
  const invitationHTML = await invitation.text();
  assert.equal(invitation.status, 200, invitationHTML);
  const invitePath = invitationHTML.match(/\/admin\/activation\/[a-f0-9]{64}\//)?.[0];
  assert.ok(invitePath);
  assert.equal((await fetch(`${origin}${invitePath}`)).status, 200);
  const activation = await fetch(`${origin}${invitePath}`, { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ password: 'safe-commercial-password-for-testing', confirm_password: 'safe-commercial-password-for-testing' }), redirect: 'manual' });
  assert.equal(activation.status, 303, await activation.text());
  const colleagueCookie = activation.headers.get('set-cookie')?.split(';')[0];
  assert.ok(colleagueCookie?.startsWith('propelup_session='));
  assert.equal((await fetch(`${origin}/admin/prospects/`, { headers: { Cookie: colleagueCookie } })).status, 200);
  assert.equal((await fetch(`${origin}/admin/expertises/`, { headers: { Cookie: colleagueCookie } })).status, 403);
  assert.equal((await fetch(`${origin}/admin/journal-activite/`, { headers: { Cookie: colleagueCookie } })).status, 403);
  assert.equal((await fetch(`${origin}/admin/projets/`, { headers: { Cookie: colleagueCookie } })).status, 200);
  assert.equal((await fetch(`${origin}/admin/taches/`, { headers: { Cookie: colleagueCookie } })).status, 403);
  const colleagueCSRF = (await (await fetch(`${origin}/admin/prospects/`, { headers: { Cookie: colleagueCookie } })).text()).match(/name="csrf" value="([a-f0-9]+)"/)?.[1];
  assert.equal((await fetch(`${origin}/admin/action`, { method: 'POST', headers: { Origin: origin, Cookie: colleagueCookie, Accept: 'application/json' }, body: new URLSearchParams({ csrf: colleagueCSRF, intent: 'project-create' }) })).status, 403);
  assert.equal((await fetch(`${origin}${invitePath}`, { redirect: 'manual' })).status, 200);
  const staffId = database.prepare("SELECT id FROM admins WHERE email = 'colleague@example.test'").get().id;
  const disabled = await postAction({ intent: 'user-status', id: staffId, role: 'commercial', active: '0' });
  assert.equal(disabled.status, 200, await disabled.text());
  assert.equal((await fetch(`${origin}/admin/prospects/`, { headers: { Cookie: colleagueCookie }, redirect: 'manual' })).status, 303);
  assert.ok(database.prepare('SELECT COUNT(*) AS total FROM audit_logs').get().total >= 2);
});
