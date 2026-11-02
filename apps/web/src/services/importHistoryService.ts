import { ImportHistoryRecord } from '@shared/types';
import { getItemAsync, setItemAsync } from './storageHelper';

const IMPORT_HISTORY_KEY = 'ssa_import_history_v1';

export async function getImportHistory(): Promise<ImportHistoryRecord[]> {
  return getItemAsync<ImportHistoryRecord[]>(IMPORT_HISTORY_KEY, []);
}

export async function addImportHistory(record: ImportHistoryRecord): Promise<ImportHistoryRecord[]> {
  const history = await getImportHistory();
  const updated = [record, ...history];
  await setItemAsync(IMPORT_HISTORY_KEY, updated);
  return updated;
}

export async function resetImportHistory(): Promise<ImportHistoryRecord[]> {
  await setItemAsync<ImportHistoryRecord[]>(IMPORT_HISTORY_KEY, []);
  return [];
}
