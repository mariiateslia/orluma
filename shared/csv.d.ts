export type CsvMapping = Record<
  'date' | 'description' | 'amount' | 'currency' | 'status' | 'reference' | 'account' | 'category',
  string
>;
export type CsvRow = {
  rowNumber: number;
  title: string;
  paidOn: string | null;
  signedAmountCents: number | null;
  amountCents: number;
  currency: string;
  category: string;
  sourceAccount: string;
  sourceReference: string;
  duplicateOccurrence: number;
  posted: boolean;
  direction: 'outflow' | 'inflow';
  eligible: boolean;
  reason: string;
  selected: boolean;
  projectId: string;
};
export function parseCsv(text: string): {
  headers: string[];
  rows: Record<string, string>[];
  errors: Array<{ row: number; message: string }>;
};
export function guessCsvMapping(headers: string[]): CsvMapping;
export function parseCsvDate(value: unknown): string | null;
export function parseCsvAmount(value: unknown): number | null;
export function mapCsvRows(
  rows: Record<string, string>[],
  mapping: CsvMapping,
  options?: {
    defaultCurrency?: string;
    defaultProjectId?: string;
    assumePosted?: boolean;
    positiveIsExpense?: boolean;
  },
): CsvRow[];
