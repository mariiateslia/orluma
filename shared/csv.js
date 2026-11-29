import Papa from 'papaparse';

const normalizeHeader = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export function parseCsv(text) {
  const result = Papa.parse(text, { header: true, skipEmptyLines: 'greedy', dynamicTyping: false });
  if (!result.meta.fields?.length) throw new Error('This CSV has no header row.');
  if (result.data.length > 5000)
    throw new Error('This file has over 5,000 rows. Split it into smaller files.');
  return { headers: result.meta.fields, rows: result.data, errors: result.errors };
}

export function guessCsvMapping(headers) {
  const candidates = {
    date: ['date', 'transactiondate', 'posteddate', 'purchasedate'],
    description: ['description', 'merchant', 'name', 'payee', 'details', 'memo'],
    amount: ['amount', 'transactionamount', 'debit', 'withdrawal', 'charge'],
    currency: ['currency', 'currencycode'],
    status: ['status', 'transactionstatus'],
    reference: ['transactionid', 'transactionreference', 'reference', 'id'],
    account: ['account', 'accountname', 'accounttype'],
    category: ['category', 'type'],
  };
  const normalized = headers.map(normalizeHeader);
  return Object.fromEntries(
    Object.entries(candidates).map(([key, names]) => [
      key,
      headers[normalized.findIndex((header) => names.includes(header))] || '',
    ]),
  );
}

export function parseCsvDate(value) {
  const text = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/.test(text)) {
    const date = text.slice(0, 10);
    return Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date
      ? null
      : date;
  }
  const us = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (!us) return null;
  const month = Number(us[1]);
  const day = Number(us[2]);
  const year = Number(us[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

export function parseCsvAmount(value) {
  let text = String(value ?? '').trim();
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  text = text.replace(/[,$\s]/g, '');
  if (text.startsWith('-')) negative = true;
  text = text.replace(/^[+-]/, '');
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents <= 0n || cents > 100000000000n) return null;
  return Number(negative ? -cents : cents);
}

export function mapCsvRows(rows, mapping, options = {}) {
  const posted = new Set(['posted', 'complete', 'completed', 'settled', 'cleared', 'processed']);
  const counts = new Map();
  return rows.map((raw, index) => {
    const get = (key) => (mapping[key] ? String(raw[mapping[key]] ?? '').trim() : '');
    const date = parseCsvDate(get('date'));
    const title = get('description').slice(0, 200);
    const signedAmountCents = parseCsvAmount(get('amount'));
    const currency = (get('currency') || options.defaultCurrency || 'USD').toUpperCase();
    const validCurrency = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'].includes(currency);
    const status = get('status').toLowerCase();
    const isPosted = mapping.status ? posted.has(status) : Boolean(options.assumePosted);
    const signedOutflow =
      signedAmountCents !== null &&
      (options.positiveIsExpense ? signedAmountCents > 0 : signedAmountCents < 0);
    const canonical = [
      date || get('date'),
      title.toLowerCase(),
      signedAmountCents,
      currency,
      get('account').toLowerCase(),
      get('reference'),
    ].join('\0');
    const occurrence = counts.get(canonical) || 0;
    counts.set(canonical, occurrence + 1);
    const reason = !date
      ? 'Invalid date'
      : !title
        ? 'Missing description'
        : signedAmountCents === null
          ? 'Invalid amount'
          : !validCurrency
            ? 'Unsupported currency'
            : !isPosted
              ? mapping.status
                ? 'Not completed'
                : 'Confirm completed rows'
              : !signedOutflow
                ? 'Income skipped'
                : '';
    return {
      rowNumber: index + 2,
      title,
      paidOn: date,
      signedAmountCents,
      amountCents: signedAmountCents === null ? 0 : Math.abs(signedAmountCents),
      currency,
      category: get('category').slice(0, 60) || 'Other',
      sourceAccount: get('account').slice(0, 160),
      sourceReference: get('reference').slice(0, 200),
      duplicateOccurrence: occurrence,
      posted: isPosted,
      direction: signedOutflow ? 'outflow' : 'inflow',
      eligible: !reason,
      reason,
      selected: !reason,
      projectId: options.defaultProjectId || '',
    };
  });
}
