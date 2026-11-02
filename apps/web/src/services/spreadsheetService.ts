import * as XLSX from 'xlsx';
import {
  IMPORT_COLUMNS,
  cellsFromSheetRow,
  instructionLines,
  matchImportHeaders,
  type ImportCellRow,
} from '@shared/domain';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 1000;

export function fileTooLarge(size: number): string | null {
  if (size > MAX_BYTES) return 'File is larger than 5 MB.';
  return null;
}

export function readImportMatrix(fileName: string, data: ArrayBuffer | string): {
  rows: ImportCellRow[];
  error?: string;
} {
  const lower = fileName.toLowerCase();
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
    return { rows: [], error: 'Upload an .xlsx or .csv file.' };
  }

  const book = lower.endsWith('.csv')
    ? XLSX.read(typeof data === 'string' ? data : new TextDecoder().decode(data), { type: 'string' })
    : XLSX.read(data, { type: 'array' });

  const sheet = book.Sheets[book.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  }) as (string | number)[][];

  const asText = matrix.map((row) => (row || []).map((cell) => String(cell ?? '').trim()));
  const header = asText[0] || [];
  const matched = matchImportHeaders(header);
  if (!matched.ok) return { rows: [], error: matched.error };

  const body = asText.slice(1).filter((row) => row.some((cell) => cell.trim() !== ''));
  if (body.length > MAX_ROWS) {
    return { rows: [], error: `This file has ${body.length} rows. The limit is ${MAX_ROWS}.` };
  }

  return { rows: body.map((row) => cellsFromSheetRow(row, matched.indexes)) };
}

export function downloadSheets(fileName: string, sheets: { name: string; rows: (string | number)[][] }[]): void {
  const book = XLSX.utils.book_new();
  sheets.forEach((sheet) => {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name.slice(0, 31));
  });
  XLSX.writeFile(book, fileName);
}

export function downloadImportTemplate(sources: string[], services: string[]): void {
  const example = [
    'Example Traders Pvt Ltd',
    'R. Mehta',
    '9876543210',
    'mehta@example.com',
    'ABCDE1234F',
    'Mumbai',
    sources[0] || 'Referral',
    'CA Sharma',
    services[0] || '',
    'Warm',
    '',
    '31/12/2026',
  ];
  downloadSheets('lead-import-template.xlsx', [
    { name: 'Leads', rows: [IMPORT_COLUMNS.map((column) => column.header), example] },
    { name: 'Instructions', rows: instructionLines(sources, services) },
  ]);
}

export function downloadErrorFile(rows: { cells: ImportCellRow; reasons: string[] }[]): void {
  const header = [...IMPORT_COLUMNS.map((column) => column.header), 'Error'];
  const body = rows.map((row) => [
    ...IMPORT_COLUMNS.map((column) => row.cells[column.key]),
    row.reasons.join('; '),
  ]);
  downloadSheets('lead-import-errors.xlsx', [{ name: 'Errors', rows: [header, ...body] }]);
}

export function downloadTable(fileName: string, sheetName: string, rows: string[][]): void {
  downloadSheets(fileName, [{ name: sheetName, rows }]);
}
