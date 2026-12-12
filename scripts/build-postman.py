"""Generates postman/SRTD.postman_collection.json (run: python scripts/build-postman.py)."""
import json, os, uuid

def req(name, method, path, token=None, body=None, tests='', prerequest='', headers=None, desc=''):
    hdrs = [{"key": "Content-Type", "value": "application/json"}] if body is not None else []
    if token:
        hdrs.append({"key": "Authorization", "value": f"Bearer {{{{{token}}}}}"})
    for k, v in (headers or {}).items():
        hdrs.append({"key": k, "value": v})
    raw_url = "{{baseUrl}}" + path
    path_part, _, query = path.partition('?')
    url = {"raw": raw_url, "host": ["{{baseUrl}}"], "path": [p for p in path_part.strip('/').split('/') if p]}
    if query:
        url["query"] = [{"key": kv.split('=')[0], "value": kv.split('=')[1] if '=' in kv else ''} for kv in query.split('&')]
    item = {"name": name, "request": {"method": method, "header": hdrs, "url": url, "description": desc}, "event": []}
    if body is not None:
        item["request"]["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2), "options": {"raw": {"language": "json"}}}
    if prerequest:
        item["event"].append({"listen": "prerequest", "script": {"type": "text/javascript", "exec": prerequest.strip().split('\n')}})
    if tests:
        item["event"].append({"listen": "test", "script": {"type": "text/javascript", "exec": tests.strip().split('\n')}})
    return item

def folder(name, items, desc=''):
    return {"name": name, "description": desc, "item": items}

ERR_SHAPE = """
pm.test('Error body has the standard shape', () => {
  const b = pm.response.json();
  pm.expect(b).to.include.keys('statusCode', 'error', 'message', 'path', 'timestamp');
});"""

health = folder("0. Setup", [
    req("API health check", "GET", "/health", tests="""
pm.test('API is up (200)', () => pm.response.to.have.status(200));
pm.test('Database is up', () => pm.expect(pm.response.json().database).to.eql('up'));"""),
])

auth = folder("1. Auth", [
    req("T01 Register reporter with valid data", "POST", "/auth/register",
        body={"fullName": "Postman Reporter", "email": "postman+{{$timestamp}}@srtd.test", "password": "Postman123"},
        tests="""
pm.test('T01: 201 Created', () => pm.response.to.have.status(201));
const b = pm.response.json();
pm.test('Returns a token and a REPORTER user', () => {
  pm.expect(b.accessToken).to.be.a('string');
  pm.expect(b.user.role).to.eql('REPORTER');
});
pm.test('Password hash is never returned', () => pm.expect(JSON.stringify(b)).to.not.include('passwordHash'));"""),
    req("T02 Register with invalid email and short password", "POST", "/auth/register",
        body={"fullName": "X", "email": "not-an-email", "password": "short"},
        tests="""
pm.test('T02: 400 Bad Request', () => pm.response.to.have.status(400));
const msg = pm.response.json().message;
pm.test('Field messages are returned as an array', () => {
  pm.expect(msg).to.be.an('array');
  pm.expect(msg.join(' ')).to.include('email');
  pm.expect(msg.join(' ')).to.include('password');
});""" + ERR_SHAPE),
    req("T03 Login as reporter", "POST", "/auth/login",
        body={"email": "{{reporterEmail}}", "password": "{{demoPassword}}"},
        tests="""
pm.test('T03: 200 OK', () => pm.response.to.have.status(200));
const b = pm.response.json();
pm.test('Token stored in reporterToken', () => {
  pm.expect(b.accessToken).to.be.a('string');
  pm.environment.set('reporterToken', b.accessToken);
  pm.environment.set('reporterId', b.user.id);
});
pm.test('Role is REPORTER', () => pm.expect(b.user.role).to.eql('REPORTER'));"""),
    req("T03b Login as officer (setup)", "POST", "/auth/login",
        body={"email": "{{officerEmail}}", "password": "{{demoPassword}}"},
        tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
const b = pm.response.json();
pm.test('Token stored in officerToken; role is OFFICER', () => {
  pm.expect(b.user.role).to.eql('OFFICER');
  pm.environment.set('officerToken', b.accessToken);
});"""),
    req("T04 Login with wrong password", "POST", "/auth/login",
        body={"email": "{{reporterEmail}}", "password": "WrongPass999"},
        tests="""
pm.test('T04: 401 Unauthorized', () => pm.response.to.have.status(401));
pm.test('Generic message (no user enumeration)', () => pm.expect(pm.response.json().message).to.eql('Invalid email or password'));""" + ERR_SHAPE),
])

reports = folder("2. Reports", [
    req("Get scam types (setup)", "GET", "/scam-types", token="reporterToken", tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
const types = pm.response.json();
const vc = types.find(t => t.name === 'Voice-clone call') || types[0];
pm.environment.set('scamTypeId', vc.id);
pm.test('Reporter sees active types only, without report counts', () => pm.expect(types[0]).to.not.have.property('reportCount'));"""),
    req("T05a Create report reusing a seeded phone number", "POST", "/reports", token="reporterToken",
        body={"title": "Postman: voice clone call asking for money", "scamTypeId": "{{scamTypeId}}",
              "description": "A caller using my brother's voice asked me to send money urgently to a bank account.",
              "incidentDate": "{{today}}", "contactMethod": "CALL", "amountLost": 5000,
              "indicators": [{"type": "PHONE", "value": "0333 555 0404"}]},
        prerequest="pm.environment.set('today', new Date().toISOString().slice(0, 10));",
        tests="""
pm.test('T05 create: 201 Created', () => pm.response.to.have.status(201));
const b = pm.response.json();
pm.environment.set('t5ReportId', b.id);
pm.test('Reference number generated (SRD-YYYY-NNNNNN)', () => pm.expect(b.referenceNo).to.match(/^SRD-\\d{4}-\\d{6}$/));
pm.test('Phone was normalised and masked', () => pm.expect(b.indicators[0].maskedValue).to.match(/^03/));
pm.test('Reporter response hides officer-only match fields', () => {
  pm.expect(b).to.not.have.property('flagged');
  pm.expect(b).to.not.have.property('officerNotes');
});"""),
    req("T05b Officer sees the report flagged (matchScore >= 50)", "GET", "/reports/{{t5ReportId}}", token="officerToken", tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
const b = pm.response.json();
pm.test('T05: flagged true, matchScore 50 or more', () => {
  pm.expect(b.flagged).to.eql(true);
  pm.expect(b.matchScore).to.be.at.least(50);
});"""),
    req("T05c Reporter reads own report", "GET", "/reports/{{t5ReportId}}", token="reporterToken", tests="""
pm.test('T05 read: 200 OK', () => pm.response.to.have.status(200));
pm.test('Status is SUBMITTED and editable', () => {
  const b = pm.response.json();
  pm.expect(b.status).to.eql('SUBMITTED');
  pm.expect(b.canEdit).to.eql(true);
});"""),
    req("T05d Reporter edits the title", "PATCH", "/reports/{{t5ReportId}}", token="reporterToken",
        body={"title": "Postman: voice clone call (edited)"}, tests="""
pm.test('T05 edit: 200 OK', () => pm.response.to.have.status(200));
pm.test('Title updated', () => pm.expect(pm.response.json().title).to.eql('Postman: voice clone call (edited)'));"""),
    req("T05e Reporter tries to set status (mass assignment) -> 400", "PATCH", "/reports/{{t5ReportId}}", token="reporterToken",
        body={"status": "CLOSED"}, tests="""
pm.test('Unknown/forbidden field rejected with 400', () => pm.response.to.have.status(400));
pm.test('Message names the property', () => pm.expect(pm.response.json().message.join(' ')).to.include('status should not exist'));"""),
    req("T05f Reporter withdraws the report", "DELETE", "/reports/{{t5ReportId}}", token="reporterToken", tests="""
pm.test('T05 withdraw: 204 No Content', () => pm.response.to.have.status(204));"""),
    req("T06 Create report with future date and negative amount", "POST", "/reports", token="reporterToken",
        body={"title": "Invalid report", "scamTypeId": "{{scamTypeId}}", "description": "This report has invalid fields on purpose.",
              "incidentDate": "2999-01-01", "contactMethod": "CALL", "amountLost": -10},
        tests="""
pm.test('T06: 400 Bad Request', () => pm.response.to.have.status(400));
const msg = pm.response.json().message.join(' ');
pm.test('Explains both problems', () => {
  pm.expect(msg).to.include('incidentDate');
  pm.expect(msg).to.include('amountLost');
});""" + ERR_SHAPE),
])

security = folder("3. Security", [
    req("T07 GET /reports with no token", "GET", "/reports", tests="""
pm.test('T07: 401 Unauthorized', () => pm.response.to.have.status(401));""" + ERR_SHAPE),
    req("T08a GET /reports with a tampered token", "GET", "/reports",
        headers={"Authorization": "Bearer {{tamperedToken}}"},
        prerequest="""
const atob = require('atob');
const btoa = require('btoa');
const t = pm.environment.get('reporterToken') || 'a.b.c';
const parts = t.split('.');
const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
payload.role = 'OFFICER'; // try to promote ourselves without re-signing
const forged = btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\\+/g, '-').replace(/\\//g, '_');
pm.variables.set('tamperedToken', [parts[0], forged, parts[2]].join('.'));""",
        tests="""
pm.test('T08: 401 for a tampered token', () => pm.response.to.have.status(401));
pm.test('Message says the token is invalid', () => pm.expect(pm.response.json().message).to.match(/invalid/i));"""),
    req("T08b GET /reports with an expired token", "GET", "/reports",
        headers={"Authorization": "Bearer {{expiredToken}}"},
        prerequest="""
// Builds an HS256 JWT that expired an hour ago, signed with ciJwtSecret (the throwaway CI secret).
const CryptoJS = require('crypto-js');
const b64url = (wa) => CryptoJS.enc.Base64.stringify(wa).replace(/=+$/, '').replace(/\\+/g, '-').replace(/\\//g, '_');
const enc = (obj) => b64url(CryptoJS.enc.Utf8.parse(JSON.stringify(obj)));
const now = Math.floor(Date.now() / 1000);
const header = enc({ alg: 'HS256', typ: 'JWT' });
const body = enc({ sub: pm.environment.get('reporterId'), role: 'REPORTER', tv: 0, iat: now - 7200, exp: now - 3600 });
const sig = b64url(CryptoJS.HmacSHA256(header + '.' + body, pm.environment.get('ciJwtSecret') || 'unknown'));
pm.variables.set('expiredToken', header + '.' + body + '.' + sig);""",
        tests="""
pm.test('T08: 401 for an expired token', () => pm.response.to.have.status(401));
pm.test('Message mentions expiry (or an invalid signature if ciJwtSecret differs)', () => pm.expect(pm.response.json().message).to.match(/expired|invalid/i));"""),
    req("Find another reporter's report (setup)", "GET", "/reports?limit=50&sort=referenceNo", token="officerToken", tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
const me = pm.environment.get('reporterId');
const other = pm.response.json().data.find(r => r.reporter && r.reporter.id !== me);
pm.test('Found a report owned by someone else', () => pm.expect(other).to.be.an('object'));
pm.environment.set('otherReportId', other.id);"""),
    req("T09 Reporter requests another reporter's report", "GET", "/reports/{{otherReportId}}", token="reporterToken", tests="""
pm.test('T09: 403 Forbidden', () => pm.response.to.have.status(403));""" + ERR_SHAPE),
    req("T10 Reporter requests GET /audit-logs", "GET", "/audit-logs", token="reporterToken", tests="""
pm.test('T10: 403 Forbidden', () => pm.response.to.have.status(403));""" + ERR_SHAPE),
    req("T11a Officer reads audit count (before)", "GET", "/audit-logs?limit=1", token="officerToken", tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
pm.environment.set('auditCountBefore', pm.response.json().meta.total);"""),
    req("T11b Officer reads case count (before)", "GET", "/cases?limit=1", token="officerToken", tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
pm.environment.set('caseCountBefore', pm.response.json().meta.total);"""),
    req("T11c Reporter POSTs /cases", "POST", "/cases", token="reporterToken",
        body={"title": "A reporter should not create this case", "severity": "LOW"}, tests="""
pm.test('T11: 403 Forbidden', () => pm.response.to.have.status(403));""" + ERR_SHAPE),
    req("T11d Audit count unchanged (after)", "GET", "/audit-logs?limit=1", token="officerToken", tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('T11: no audit entry was written for the rejected request', () =>
  pm.expect(pm.response.json().meta.total).to.eql(Number(pm.environment.get('auditCountBefore'))));"""),
    req("T11e Case count unchanged (after)", "GET", "/cases?limit=1", token="officerToken", tests="""
pm.test('T11: no case was created', () =>
  pm.expect(pm.response.json().meta.total).to.eql(Number(pm.environment.get('caseCountBefore'))));"""),
])

workflow = folder("4. Cases and workflow", [
    req("Reporter submits the workflow report (setup)", "POST", "/reports", token="reporterToken",
        body={"title": "Postman workflow: cloned voice asked for a transfer", "scamTypeId": "{{scamTypeId}}",
              "description": "A cloned voice of my uncle asked for a hospital payment to a bank account.",
              "incidentDate": "{{today}}", "contactMethod": "CALL", "amountLost": 20000,
              "indicators": [{"type": "PHONE", "value": "+92 333 5550404"}, {"type": "BANK_ACCOUNT", "value": "PK00 SYNT 0000 0000 0000 0404"}]},
        prerequest="pm.environment.set('today', new Date().toISOString().slice(0, 10));",
        tests="""
pm.test('201 Created', () => pm.response.to.have.status(201));
pm.environment.set('workflowReportId', pm.response.json().id);
pm.environment.set('workflowRef', pm.response.json().referenceNo);"""),
    req("T12 Officer GET /reports/:id/matches", "GET", "/reports/{{workflowReportId}}/matches", token="officerToken", tests="""
pm.test('T12: 200 OK', () => pm.response.to.have.status(200));
const b = pm.response.json();
pm.test('Lists overlapping reports with shared indicators', () => {
  pm.expect(b.matches.length).to.be.at.least(1);
  pm.expect(b.matches[0].sharedIndicators.length).to.be.at.least(1);
  pm.expect(b.liveScore).to.be.at.least(50);
  pm.expect(b.level).to.eql('HIGH');
});"""),
    req("T12b Reporter cannot see matches", "GET", "/reports/{{workflowReportId}}/matches", token="reporterToken", tests="""
pm.test('403 Forbidden', () => pm.response.to.have.status(403));"""),
    req("T13a Officer creates a case", "POST", "/cases", token="officerToken",
        body={"title": "Postman CRUD case (will be deleted)", "severity": "MEDIUM", "summary": "Created by the Postman collection."}, tests="""
pm.test('T13 create: 201 Created', () => pm.response.to.have.status(201));
const b = pm.response.json();
pm.environment.set('crudCaseId', b.id);
pm.test('Case number generated and status OPEN', () => {
  pm.expect(b.caseNumber).to.match(/^CASE-\\d{4}-\\d{4}$/);
  pm.expect(b.status).to.eql('OPEN');
});"""),
    req("T13b Officer reads the case", "GET", "/cases/{{crudCaseId}}", token="officerToken", tests="""
pm.test('T13 read: 200 OK', () => pm.response.to.have.status(200));
pm.test('Allowed transitions are listed', () => pm.expect(pm.response.json().allowedTransitions).to.eql(['INVESTIGATING']));"""),
    req("T13c Officer updates status OPEN -> INVESTIGATING", "PATCH", "/cases/{{crudCaseId}}", token="officerToken",
        body={"status": "INVESTIGATING"}, tests="""
pm.test('T13 update: 200 OK', () => pm.response.to.have.status(200));
pm.test('Status changed', () => pm.expect(pm.response.json().status).to.eql('INVESTIGATING'));"""),
    req("T13d Invalid transition INVESTIGATING -> CLOSED", "PATCH", "/cases/{{crudCaseId}}", token="officerToken",
        body={"status": "CLOSED"}, tests="""
pm.test('409 Conflict for an invalid transition', () => pm.response.to.have.status(409));""" + ERR_SHAPE),
    req("T13e Officer deletes the empty case", "DELETE", "/cases/{{crudCaseId}}", token="officerToken", tests="""
pm.test('T13 delete: 204 No Content', () => pm.response.to.have.status(204));"""),
    req("T13f Deleted case is gone", "GET", "/cases/{{crudCaseId}}", token="officerToken", tests="""
pm.test('404 Not Found', () => pm.response.to.have.status(404));"""),
    req("T14a Officer opens the workflow case", "POST", "/cases", token="officerToken",
        body={"title": "Postman workflow: voice-clone ring", "severity": "HIGH"}, tests="""
pm.test('201 Created', () => pm.response.to.have.status(201));
pm.environment.set('workflowCaseId', pm.response.json().id);"""),
    req("T14b Officer links the report to the case", "POST", "/cases/{{workflowCaseId}}/reports", token="officerToken",
        body={"reportId": "{{workflowReportId}}"}, tests="""
pm.test('T14 link: 200 OK', () => pm.response.to.have.status(200));
const b = pm.response.json();
pm.test('Case now has the report and its loss', () => {
  pm.expect(b.stats.reportCount).to.eql(1);
  pm.expect(b.reports[0].status).to.eql('LINKED');
});"""),
    req("T14c Linking the same report again -> 409", "POST", "/cases/{{workflowCaseId}}/reports", token="officerToken",
        body={"reportId": "{{workflowReportId}}"}, tests="""
pm.test('409 Conflict: already linked', () => pm.response.to.have.status(409));"""),
    req("T14d Officer adds ACCOUNT_FREEZE_REQUESTED", "POST", "/cases/{{workflowCaseId}}/actions", token="officerToken",
        body={"type": "ACCOUNT_FREEZE_REQUESTED", "note": "Freeze requested for the receiving IBAN (simulation).", "visibleToReporter": True}, tests="""
pm.test('T14 action: 201 Created', () => pm.response.to.have.status(201));
pm.environment.set('actionId', pm.response.json().id);
pm.test('Action is PENDING and public', () => {
  pm.expect(pm.response.json().status).to.eql('PENDING');
  pm.expect(pm.response.json().visibleToReporter).to.eql(true);
});"""),
    req("T14e Case OPEN -> INVESTIGATING", "PATCH", "/cases/{{workflowCaseId}}", token="officerToken",
        body={"status": "INVESTIGATING"}, tests="pm.test('200 OK', () => pm.response.to.have.status(200));"),
    req("T14f Case INVESTIGATING -> ESCALATED", "PATCH", "/cases/{{workflowCaseId}}", token="officerToken",
        body={"status": "ESCALATED"}, tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('Case is ESCALATED', () => pm.expect(pm.response.json().status).to.eql('ESCALATED'));"""),
    req("T14g Officer marks the action DONE", "PATCH", "/actions/{{actionId}}", token="officerToken",
        body={"status": "DONE"}, tests="""
pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('completedAt is set', () => pm.expect(pm.response.json().completedAt).to.be.a('string'));"""),
    req("T14h Reporter reads the updated timeline", "GET", "/reports/{{workflowReportId}}", token="reporterToken", tests="""
pm.test('T14 reporter read: 200 OK', () => pm.response.to.have.status(200));
const b = pm.response.json();
pm.test('Report is LINKED and its case is ESCALATED', () => {
  pm.expect(b.status).to.eql('LINKED');
  pm.expect(b.case.status).to.eql('ESCALATED');
});
pm.test('Public action is visible on the timeline', () =>
  pm.expect(b.timeline.some(e => e.kind === 'ACTION' && e.title === 'Account freeze requested')).to.eql(true));
pm.test('Officer-only fields stay hidden', () => {
  pm.expect(b).to.not.have.property('officerNotes');
  pm.expect(b).to.not.have.property('matchScore');
});"""),
    req("T14i Case with actions cannot be deleted", "DELETE", "/cases/{{workflowCaseId}}", token="officerToken", tests="""
pm.test('409 Conflict', () => pm.response.to.have.status(409));"""),
])

audit = folder("5. Audit", [
    req("T15 Officer GET /audit-logs", "GET", "/audit-logs?limit=50", token="officerToken", tests="""
pm.test('T15: 200 OK', () => pm.response.to.have.status(200));
const rows = pm.response.json().data;
pm.test('Contains the case CRUD entries from T13 (CREATE and DELETE)', () => {
  const crud = rows.filter(r => r.entityId === pm.environment.get('crudCaseId'));
  pm.expect(crud.map(r => r.action)).to.include.members(['CREATE', 'DELETE']);
});
pm.test('Contains the link from T14', () =>
  pm.expect(rows.some(r => r.entityId === pm.environment.get('workflowReportId') && /linked/.test(r.summary))).to.eql(true));
pm.test('Every entry has actor, action, record and timestamp', () => rows.forEach(r => {
  pm.expect(r).to.include.keys('actor', 'action', 'entityType', 'entityId', 'createdAt');
}));
pm.test('No password, token or Authorization in any entry', () =>
  pm.expect(JSON.stringify(rows)).to.not.match(/password|token|authorization/i));"""),
])

logout = folder("6. Logout", [
    req("T16a Reporter logs out", "POST", "/auth/logout", token="reporterToken", tests="""
pm.test('T16 logout: 204 No Content', () => pm.response.to.have.status(204));"""),
    req("T16b Reusing the old token is rejected", "GET", "/auth/me", token="reporterToken", tests="""
pm.test('T16: 401 after logout', () => pm.response.to.have.status(401));
pm.test('Token reported as revoked', () => pm.expect(pm.response.json().message).to.match(/revoked/i));"""),
])

collection = {
    "info": {
        "_postman_id": str(uuid.uuid5(uuid.NAMESPACE_URL, 'srtd-collection')),
        "name": "SRTD - Scam-Report Triage Desk API",
        "description": "CS-301L project API tests: 16 planned test cases (T01-T16) plus setup and extra checks. "
                       "Run in order with the Collection Runner or Newman against a seeded database.",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    "item": [health, auth, reports, security, workflow, audit, logout],
    "variable": [],
}

root = os.path.join(os.path.dirname(__file__), '..', 'postman')
os.makedirs(root, exist_ok=True)
with open(os.path.join(root, 'SRTD.postman_collection.json'), 'w') as f:
    json.dump(collection, f, indent=2)

def env(name, values):
    return {"id": str(uuid.uuid5(uuid.NAMESPACE_URL, name)), "name": name,
            "values": [{"key": k, "value": v, "type": "default", "enabled": True} for k, v in values.items()],
            "_postman_variable_scope": "environment"}

common = {"reporterEmail": "reporter1@srtd.test", "officerEmail": "officer1@srtd.test", "demoPassword": "Demo@1234",
          "reporterToken": "", "officerToken": "", "reporterId": ""}
with open(os.path.join(root, 'SRTD.local.postman_environment.json'), 'w') as f:
    json.dump(env("SRTD local", {"baseUrl": "http://localhost:3000/api", **common,
                                 "ciJwtSecret": "set-this-to-your-local-JWT_SECRET-to-test-expiry"}), f, indent=2)
with open(os.path.join(root, 'ci.postman_environment.json'), 'w') as f:
    json.dump(env("SRTD CI", {"baseUrl": "http://localhost:3000/api", **common, "ciJwtSecret": "ci-only-secret"}), f, indent=2)
count = sum(len(fo['item']) for fo in collection['item'])
print(f"wrote collection with {count} requests")
