import test from 'node:test';
import assert from 'node:assert/strict';
import { applicationFixture, PASSWORD } from './support.js';
import {
  guessCsvMapping,
  mapCsvRows,
  parseCsv,
  parseCsvAmount,
  parseCsvDate,
} from '../shared/csv.js';

test('CSV parser maps common bank headings and preserves exact signed cents', () => {
  const parsed = parseCsv(
    'Posted Date,Merchant,Transaction Amount,Status,Currency\n11/03/2026,Coffee Shop,-12.34,Posted,USD\n2026-11-04,Payroll,2100.00,Completed,USD',
  );
  const mapping = guessCsvMapping(parsed.headers);
  assert.equal(mapping.date, 'Posted Date');
  assert.equal(mapping.description, 'Merchant');
  assert.equal(mapping.amount, 'Transaction Amount');
  const rows = mapCsvRows(parsed.rows, mapping, { assumePosted: true });
  assert.equal(rows[0].paidOn, '2026-11-03');
  assert.equal(rows[0].amountCents, 1234);
  assert.equal(rows[0].eligible, true);
  assert.equal(rows[1].eligible, false);
  assert.equal(rows[1].reason, 'Income skipped');
});

test('CSV parser rejects malformed amounts and dates, and skips pending or duplicate source rows', () => {
  assert.equal(parseCsvAmount('($1,234.56)'), -123456);
  assert.equal(parseCsvAmount('1,234.5'), 123450);
  assert.equal(parseCsvAmount('12.345'), null);
  assert.equal(parseCsvDate('02/30/2026'), null);
  const parsed = parseCsv(
    'Date,Description,Amount,Status,Transaction ID\n2026-11-01,Shop,-3.20,Pending,abc\n2026-11-02,Shop,-3.20,Posted,xyz\n2026-11-02,Shop,-3.20,Posted,xyz\nnot-a-date,Shop,-3.20,Posted,bad',
  );
  const rows = mapCsvRows(parsed.rows, guessCsvMapping(parsed.headers));
  assert.equal(rows[0].reason, 'Not completed');
  assert.equal(rows[1].eligible, true);
  assert.equal(rows[2].duplicateOccurrence, 1);
  assert.equal(rows[3].reason, 'Invalid date');
});

async function apiFixture(t) {
  const f = await applicationFixture(t);
  const owner = f.client();
  const registered = await f.register(owner, {
    name: 'Maya',
    email: 'maya-csv@example.test',
    password: PASSWORD,
  });
  assert.equal(registered.status, 201);
  const workspace = await owner.request('/api/workspaces', 'POST', {
    name: 'CSV team',
    sample: true,
  });
  const data = (await owner.request(`/api/workspaces/${workspace.data.workspace.id}/data`)).data;
  async function invite(email, role) {
    const invite = await owner.request(`/api/workspaces/${data.workspace.id}/invitations`, 'POST', {
      email,
      role,
    });
    const token = invite.data.inviteUrl.split('/invite/')[1];
    const client = f.client();
    assert.equal(
      (await f.register(client, { name: email, email, password: PASSWORD, inviteToken: token }))
        .status,
      201,
    );
    return client;
  }
  return { f, owner, data, invite };
}

test('CSV expense import is admin-only, currency-safe, atomic, deduplicated and persistent', async (t) => {
  const f = await apiFixture(t);
  const member = await f.invite('member-csv@example.test', 'member');
  const admin = await f.invite('admin-csv@example.test', 'admin');
  const row = (overrides = {}) => ({
    projectId: f.data.projects[0].id,
    title: 'Studio supplies',
    amountCents: 1249,
    category: 'Materials',
    paidOn: '2026-11-27',
    currency: f.data.projects[0].currency,
    sourceAccount: 'Business checking',
    sourceReference: 'bank-row-001',
    duplicateOccurrence: 0,
    posted: true,
    direction: 'outflow',
    ...overrides,
  });
  assert.equal(
    (await member.request('/api/expenses/import', 'POST', { rows: [row()] })).status,
    403,
  );
  const mismatch = await f.owner.request('/api/expenses/import', 'POST', {
    rows: [row(), row({ sourceReference: 'bank-row-002', currency: 'EUR' })],
  });
  assert.equal(mismatch.status, 422);
  assert.equal(
    (await f.owner.request(`/api/workspaces/${f.data.workspace.id}/data`)).data.expenses.some(
      (item) => item.title === 'Studio supplies',
    ),
    false,
  );

  const secondWorkspace = await f.owner.request('/api/workspaces', 'POST', {
    name: 'Another CSV team',
    sample: true,
  });
  const secondData = (
    await f.owner.request(`/api/workspaces/${secondWorkspace.data.workspace.id}/data`)
  ).data;
  const crossWorkspace = await f.owner.request('/api/expenses/import', 'POST', {
    rows: [row({ sourceReference: 'bank-row-003' }), row({ projectId: secondData.projects[0].id })],
  });
  assert.equal(crossWorkspace.status, 400);
  assert.equal(crossWorkspace.data.code, 'mixed_workspaces');
  assert.equal(
    (await f.owner.request(`/api/workspaces/${f.data.workspace.id}/data`)).data.expenses.some(
      (item) => item.title === 'Studio supplies',
    ),
    false,
  );

  const first = await admin.request('/api/expenses/import', 'POST', { rows: [row()] });
  assert.equal(first.status, 201);
  assert.equal(first.data.imported, 1);
  assert.equal(first.data.expenses[0].source, 'csv');
  const again = await f.owner.request('/api/expenses/import', 'POST', { rows: [row()] });
  assert.equal(again.data.imported, 0);
  assert.equal(again.data.duplicates, 1);

  await f.f.restart();
  const data = (await f.owner.request(`/api/workspaces/${f.data.workspace.id}/data`)).data;
  assert.equal(data.expenses.filter((item) => item.title === 'Studio supplies').length, 1);
  assert.equal(data.projects[0].budget.spent, f.data.projects[0].budget.spent + 1249);
});
