import { ImportHistoryRecord } from '@shared/types';
import { apiFetch } from './apiClient';

export async function getImportHistory(): Promise<ImportHistoryRecord[]> {
  return apiFetch<ImportHistoryRecord[]>('/api/import-history');
}

export async function addImportHistory(
  record: ImportHistoryRecord
): Promise<ImportHistoryRecord[]> {
  await apiFetch<ImportHistoryRecord>('/api/import-history', {
    method: 'POST',
    body: JSON.stringify({
      fileName: record.fileName,
      fileHash: record.fileHash,
      importedCount: record.importedCount,
      skippedCount: record.skippedCount,
      errorCount: record.errorCount,
    }),
  });
  return getImportHistory();
}

export async function resetImportHistory(): Promise<ImportHistoryRecord[]> {
  return getImportHistory();
}
