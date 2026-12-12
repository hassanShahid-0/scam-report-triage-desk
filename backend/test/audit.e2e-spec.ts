import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AuditLog } from '../src/audit/audit-log.entity';
import { Case } from '../src/cases/entities/case.entity';
import { Role } from '../src/common/enums';
import { User } from '../src/users/user.entity';

/**
 * Proves the three required audit tests (Section 11.3) against a real database:
 *  1. authorized change  -> 201 and an audit entry
 *  2. unauthorized change -> 403, no data change and no audit entry
 *  3. audit review        -> officer 200, reporter 403
 * plus: no audit row contains password / token / Authorization.
 */
describe('Audit trail (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let reporterToken: string;
  let officerToken: string;
  const stamp = Date.now();
  const startedAt = new Date();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);

    // Officers cannot self-register, so the test creates one directly (like the seed script).
    const officerEmail = `e2e-officer-${stamp}@srtd.test`;
    await ds.getRepository(User).save(
      ds.getRepository(User).create({
        fullName: 'E2E Officer',
        email: officerEmail,
        passwordHash: await bcrypt.hash('Officer123', 10),
        role: Role.OFFICER,
      }),
    );

    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'E2E Reporter',
        email: `e2e-reporter-${stamp}@srtd.test`,
        password: 'Reporter123',
      })
      .expect(201);
    reporterToken = reg.body.accessToken;

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: officerEmail, password: 'Officer123' })
      .expect(200);
    officerToken = login.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health is public', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects requests without a token using the standard error body', async () => {
    const res = await request(app.getHttpServer()).get('/api/reports').expect(401);
    expect(res.body).toEqual(
      expect.objectContaining({
        statusCode: 401,
        error: 'Unauthorized',
        path: '/api/reports',
        timestamp: expect.any(String),
      }),
    );
  });

  it('unauthorized change: reporter POST /cases -> 403, case and audit counts unchanged', async () => {
    const auditBefore = await ds.getRepository(AuditLog).count();
    const casesBefore = await ds.getRepository(Case).count();

    await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${reporterToken}`)
      .send({ title: 'Reporter should not create this', severity: 'LOW' })
      .expect(403);

    expect(await ds.getRepository(Case).count()).toBe(casesBefore);
    expect(await ds.getRepository(AuditLog).count()).toBe(auditBefore);
  });

  it('rejects mass assignment of role on register (400, nothing created)', async () => {
    const usersBefore = await ds.getRepository(User).count();
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Sneaky',
        email: `sneaky-${stamp}@srtd.test`,
        password: 'Sneaky123',
        role: 'OFFICER',
      })
      .expect(400);
    expect(await ds.getRepository(User).count()).toBe(usersBefore);
  });

  it('authorized change: officer POST /cases -> 201 and a CREATE/Case audit entry', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/cases')
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ title: `E2E case ${stamp}`, severity: 'MEDIUM' })
      .expect(201);

    const entry = await ds
      .getRepository(AuditLog)
      .findOne({ where: { entityType: 'Case', entityId: res.body.id, action: 'CREATE' as never } });
    expect(entry).not.toBeNull();
    expect(entry?.actorRole).toBe('OFFICER');
    expect(entry?.createdAt).toBeInstanceOf(Date);

    await request(app.getHttpServer())
      .delete(`/api/cases/${res.body.id}`)
      .set('Authorization', `Bearer ${officerToken}`)
      .expect(204);
  });

  it('audit review: officer can read the log, reporter cannot', async () => {
    const ok = await request(app.getHttpServer())
      .get('/api/audit-logs?entityType=Case&limit=5')
      .set('Authorization', `Bearer ${officerToken}`)
      .expect(200);
    expect(ok.body.meta.total).toBeGreaterThan(0);
    expect(ok.body.data[0]).toEqual(
      expect.objectContaining({
        action: expect.any(String),
        entityType: 'Case',
        createdAt: expect.any(String),
      }),
    );

    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${reporterToken}`)
      .expect(403);
  });

  it('no audit entry written by this run contains password, token or Authorization', async () => {
    const rows: { n: number }[] = await ds.query(
      `SELECT COUNT(*)::int AS n FROM audit_logs
        WHERE "createdAt" >= $1
          AND (COALESCE(changes::text, '') ~* '(password|token|authorization)' OR summary ~* '(bearer|authorization)')`,
      [startedAt],
    );
    expect(rows[0].n).toBe(0);
  });

  it('logout revokes the old token', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${reporterToken}`)
      .expect(204);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reporterToken}`)
      .expect(401);
  });
});
