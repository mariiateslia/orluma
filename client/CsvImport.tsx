import { useMemo, useState } from 'react';
import { Upload, ArrowLeft, Check, AlertCircle } from 'lucide-react';
import { api, money } from './api';
import { useApp } from './context';
import { Dialog, Field } from './ui';
import { guessCsvMapping, mapCsvRows, parseCsv } from '../shared/csv.js';
import type { CsvMapping, CsvRow } from '../shared/csv.js';

const keys: Array<[keyof CsvMapping, string, boolean]> = [
  ['date', 'Transaction date', true],
  ['description', 'Description or merchant', true],
  ['amount', 'Amount', true],
  ['currency', 'Currency', false],
  ['status', 'Status', false],
  ['reference', 'Transaction ID', false],
  ['account', 'Account label', false],
  ['category', 'Bank category', false],
];

export function CsvImport({ onClose }: { onClose: () => void }) {
  const { data, refresh, notify } = useApp();
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [parseWarning, setParseWarning] = useState('');
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [phase, setPhase] = useState<'choose' | 'review' | 'done'>('choose');
  const [positiveIsExpense, setPositiveIsExpense] = useState(false);
  const [assumePosted, setAssumePosted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({ imported: 0, duplicates: 0 });
  const projects = data.projects.filter((project) => !project.archived);
  const chosen = useMemo(() => rows.filter((row) => row.selected && row.eligible), [rows]);

  async function readFile(file?: File) {
    if (!file) return;
    setError('');
    setFileName(file.name);
    if (file.size > 5 * 1024 * 1024) {
      setError('Choose a CSV smaller than 5 MB.');
      return;
    }
    try {
      const parsed = parseCsv(await file.text());
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(guessCsvMapping(parsed.headers));
      setParseWarning(
        parsed.errors.length
          ? `${parsed.errors.length} CSV formatting issue(s) will be checked in the preview.`
          : '',
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read this CSV.');
    }
  }

  function preview() {
    if (!mapping) return;
    const mapped = mapCsvRows(rawRows, mapping, {
      defaultCurrency: projects[0]?.currency || 'USD',
      defaultProjectId: projects[0]?.id,
      assumePosted,
      positiveIsExpense,
    }).map((row) => ({
      ...row,
      reason:
        row.eligible &&
        projects.find((project) => project.id === row.projectId)?.currency !== row.currency
          ? 'Choose a project in the same currency'
          : row.reason,
      eligible:
        row.eligible &&
        projects.find((project) => project.id === row.projectId)?.currency === row.currency,
      selected:
        row.eligible &&
        projects.find((project) => project.id === row.projectId)?.currency === row.currency,
    }));
    setRows(mapped);
    setPhase('review');
  }

  function changeRow(
    index: number,
    field: 'projectId' | 'category' | 'selected',
    value: string | boolean,
  ) {
    setRows((current) =>
      current.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: value };
        if (field === 'projectId') {
          const project = projects.find((item) => item.id === value);
          updated.reason =
            project && project.currency === row.currency
              ? ''
              : `Currency must match ${project?.currency || 'the selected project'}`;
          updated.eligible = Boolean(project && project.currency === row.currency);
          updated.selected = updated.eligible;
        }
        if (field === 'selected' && !row.eligible) updated.selected = false;
        return updated;
      }),
    );
  }

  async function importRows() {
    setBusy(true);
    setError('');
    try {
      const response = await api<{ imported: number; duplicates: number }>(
        '/expenses/import',
        'POST',
        {
          rows: chosen.map((row) => ({
            projectId: row.projectId,
            title: row.title,
            amountCents: row.amountCents,
            category: row.category.trim() || 'Other',
            paidOn: row.paidOn,
            currency: row.currency,
            sourceAccount: row.sourceAccount,
            sourceReference: row.sourceReference,
            duplicateOccurrence: row.duplicateOccurrence,
            posted: true,
            direction: 'outflow',
          })),
        },
      );
      setSummary({ imported: response.imported, duplicates: response.duplicates });
      setPhase('done');
      await refresh();
      notify(
        `${response.imported} expense${response.imported === 1 ? '' : 's'} imported${response.duplicates ? ` · ${response.duplicates} duplicate${response.duplicates === 1 ? '' : 's'} skipped` : ''}.`,
      );
    } catch (cause) {
      const details =
        cause && typeof cause === 'object' && 'details' in cause
          ? (cause as { details: { row?: number } }).details
          : {};
      setError(
        details.row
          ? `Row ${details.row}: ${cause instanceof Error ? cause.message : 'Check the row and try again.'}`
          : cause instanceof Error
            ? cause.message
            : 'Import failed. Nothing was saved.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={phase === 'done' ? 'Import complete' : 'Import bank CSV'} onClose={onClose} wide>
      {phase === 'done' ? (
        <div className="csv-complete">
          <span className="emboss-icon">
            <Check />
          </span>
          <h3>{summary.imported} expenses added</h3>
          <p>
            {summary.duplicates
              ? `${summary.duplicates} previously imported row(s) were skipped.`
              : 'Your project budgets now include these expenses.'}
          </p>
          <p className="metadata">
            Only normalized expense details and duplicate fingerprints are stored. The CSV file is
            discarded when this dialog closes.
          </p>
          <button className="button primary" onClick={onClose}>
            Done
          </button>
        </div>
      ) : phase === 'choose' ? (
        <div className="csv-import-body">
          <p className="muted">
            Import a bank-exported CSV. The file is read in this browser; Orluma does not connect to
            your bank.
          </p>
          <Field label="CSV file" hint="Up to 5 MB. The original file is not uploaded or retained.">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => void readFile(event.currentTarget.files?.[0])}
            />
          </Field>
          {fileName && (
            <p className="metadata">
              Selected: {fileName} · {rawRows.length} rows
            </p>
          )}
          {headers.length > 0 && mapping && (
            <>
              <div className="csv-mapping-grid">
                {keys.map(([key, label, required]) => (
                  <Field key={key} label={`${label}${required ? ' *' : ''}`}>
                    <select
                      value={mapping[key]}
                      onChange={(event) => setMapping({ ...mapping, [key]: event.target.value })}
                    >
                      <option value="">Not mapped</option>
                      {headers.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
              </div>
              <Field label="Amount sign">
                <select
                  value={positiveIsExpense ? 'positive' : 'negative'}
                  onChange={(event) => setPositiveIsExpense(event.target.value === 'positive')}
                >
                  <option value="negative">
                    Negative amounts are expenses (usual bank format)
                  </option>
                  <option value="positive">Positive amounts are expenses</option>
                </select>
              </Field>
              {!mapping.status && (
                <label className="csv-check">
                  <input
                    type="checkbox"
                    checked={assumePosted}
                    onChange={(event) => setAssumePosted(event.target.checked)}
                  />{' '}
                  I confirm every row in this file is completed, not pending.
                </label>
              )}
              {mapping.status && (
                <p className="field-hint">
                  Only rows marked posted, complete, settled, cleared or processed will be imported.
                </p>
              )}
              {parseWarning && (
                <p className="notice warning">
                  <AlertCircle />
                  {parseWarning}
                </p>
              )}
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button className="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className="button primary"
              disabled={
                !headers.length ||
                !mapping ||
                !mapping.date ||
                !mapping.description ||
                !mapping.amount ||
                (!mapping.status && !assumePosted)
              }
              onClick={preview}
            >
              Preview rows
            </button>
          </div>
        </div>
      ) : (
        <div className="csv-import-body">
          <div className="csv-preview-summary">
            <button className="text-button" onClick={() => setPhase('choose')}>
              <ArrowLeft /> Change mapping
            </button>
            <span>
              {chosen.length} of {rows.length} rows selected
            </span>
          </div>
          <p className="muted">
            Assign a project and category to each completed expense. Income, pending rows and
            currency mismatches are excluded.
          </p>
          <div className="csv-preview-table" role="table" aria-label="CSV expense preview">
            <div className="csv-preview-head" role="row">
              <span>Import</span>
              <span>Transaction</span>
              <span>Project & category</span>
            </div>
            {rows.map((row, index) => (
              <div
                className={'csv-preview-row' + (!row.eligible ? ' is-skipped' : '')}
                role="row"
                key={row.rowNumber}
              >
                <label className="csv-select">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    disabled={!row.eligible}
                    onChange={(event) => changeRow(index, 'selected', event.target.checked)}
                  />
                  <span className="sr-only">Import row {row.rowNumber}</span>
                </label>
                <div className="csv-transaction">
                  <strong>{row.title || 'Untitled transaction'}</strong>
                  <span>
                    {row.paidOn || 'Invalid date'} ·{' '}
                    {row.signedAmountCents === null
                      ? 'Invalid amount'
                      : money(row.amountCents, row.currency)}
                  </span>
                  {row.reason && <small>{row.reason}</small>}
                </div>
                <div className="csv-row-settings">
                  <select
                    aria-label={`Project for row ${row.rowNumber}`}
                    value={row.projectId}
                    onChange={(event) => changeRow(index, 'projectId', event.target.value)}
                  >
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name} · {project.currency}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`Category for row ${row.rowNumber}`}
                    value={row.category}
                    maxLength={60}
                    onChange={(event) => changeRow(index, 'category', event.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <p className="field-hint">
            Import stores transaction date, merchant, amount, category, project and a one-way
            duplicate fingerprint. No bank account credentials or original CSV are stored.
          </p>
          <div className="form-actions">
            <button className="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className="button primary"
              disabled={!chosen.length || busy}
              onClick={() => void importRows()}
            >
              <Upload />
              {busy ? 'Importing…' : `Import ${chosen.length} expenses`}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
