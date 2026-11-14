import React, { useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SERVICE_OPTIONS } from '../data/seedData';
import {
  applyDefaultFollowUpDate,
  classifyImportRows,
  hashImportContent,
  moveWarningDatesToNextWorkingDay,
  priorImportMessage,
  visibleImportHistory,
  type ClassifiedImportRow,
  type ImportCellRow,
  type ImportRowStatus,
} from '@shared/domain';
import {
  downloadErrorFile,
  downloadImportTemplate,
  fileTooLarge,
  readImportMatrix,
} from '../services/spreadsheetService';
import { Button } from '@/components/ui/button';

interface ImportLeadsModalProps {
  onClose: () => void;
}

const FILTERS: Array<ImportRowStatus | 'all'> = ['all', 'valid', 'warning', 'duplicate', 'error'];
const ACCEPT = '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv';

function pickImportFile(fileList: FileList | null | undefined): File | undefined {
  const file = fileList?.[0];
  if (!file) return undefined;
  const name = file.name.toLowerCase();
  if (!name.endsWith('.xlsx') && !name.endsWith('.csv')) {
    return undefined;
  }
  return file;
}

export const ImportLeadsModal: React.FC<ImportLeadsModalProps> = ({ onClose }) => {
  const { currentUser, users, leads, settings, simulatedDate, importHistory, commitLeadImport } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [fileHash, setFileHash] = useState('');
  const [cells, setCells] = useState<ImportCellRow[]>([]);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<ImportRowStatus | 'all'>('all');
  const [defaultDate, setDefaultDate] = useState('');
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [duplicateReason, setDuplicateReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const sources = settings.leadSources.filter((item) => item.active).map((item) => item.name);
  const history = visibleImportHistory(importHistory, currentUser);

  const preview = useMemo(() => {
    if (cells.length === 0) return null;
    return classifyImportRows({
      rows: cells,
      actor: currentUser,
      users,
      existingLeads: leads,
      settings,
      allowedSources: sources,
      allowedServices: SERVICE_OPTIONS,
      today: simulatedDate,
      fileHash,
      history: importHistory,
    });
  }, [cells, currentUser, users, leads, settings, sources, simulatedDate, fileHash, importHistory]);

  const shown = preview?.rows.filter((row) => filter === 'all' || row.status === filter) || [];

  const onFile = async (file: File | undefined) => {
    setFileError('');
    setFormError('');
    setMessage('');
    setDragging(false);
    if (!file) return;
    const sizeError = fileTooLarge(file.size);
    if (sizeError) {
      setFileError(sizeError);
      setCells([]);
      return;
    }
    const payload = file.name.toLowerCase().endsWith('.csv') ? await file.text() : await file.arrayBuffer();
    const parsed = readImportMatrix(file.name, payload);
    if (parsed.error) {
      setFileError(parsed.error);
      setCells([]);
      return;
    }
    setFileName(file.name);
    setFileHash(hashImportContent(JSON.stringify(parsed.rows)));
    setCells(parsed.rows);
    setFilter('all');
  };

  const onDropZoneDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!dragging) setDragging(true);
  };

  const onDropZoneDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setDragging(false);
  };

  const onDropZoneDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = pickImportFile(event.dataTransfer.files);
    if (!file) {
      setFileError('Drop an .xlsx or .csv file.');
      return;
    }
    void onFile(file);
  };

  const reclassifyFrom = (nextCells: ImportCellRow[]) => setCells(nextCells);

  const confirm = async () => {
    if (!preview) return;
    setBusy(true);
    setFormError('');
    const skipped = includeDuplicates ? 0 : preview.counts.duplicate;
    const result = await commitLeadImport({
      rows: preview.rows,
      fileName,
      fileHash,
      includeDuplicates,
      duplicateReason,
      skippedCount: skipped,
      errorCount: preview.counts.error,
    });
    setBusy(false);
    if (!result.success) {
      setFormError(result.error || 'Import failed.');
      return;
    }
    setMessage(`Imported ${result.imported} lead${result.imported === 1 ? '' : 's'}.`);
    setCells([]);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 flex items-start justify-center p-4 overflow-y-auto"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()}
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl my-6 border border-slate-200">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Import leads</h2>
            <p className="text-xs text-slate-500">.xlsx or .csv, up to 5 MB and 1,000 rows</p>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadImportTemplate(sources, SERVICE_OPTIONS)}
            >
              Download template
            </Button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(event) => {
              void onFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragEnter={onDropZoneDragOver}
            onDragOver={onDropZoneDragOver}
            onDragLeave={onDropZoneDragLeave}
            onDrop={onDropZoneDrop}
            className={[
              'w-full rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors',
              dragging
                ? 'border-slate-900 bg-slate-100'
                : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100',
            ].join(' ')}
          >
            <Upload className="mx-auto mb-2 h-7 w-7 text-slate-500" aria-hidden />
            <p className="text-sm font-semibold text-slate-800">
              {dragging ? 'Drop file to attach' : 'Drag & drop spreadsheet here'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              or click to browse · .xlsx / .csv · max 5 MB
            </p>
            {fileName ? (
              <p className="mt-3 inline-flex rounded-md bg-white px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200">
                Selected: {fileName}
              </p>
            ) : null}
          </button>

          {fileError && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">{fileError}</p>}
          {preview?.priorImport && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              {priorImportMessage(preview.priorImport)}
            </p>
          )}
          {formError && <p className="text-xs text-rose-700">{formError}</p>}
          {message && <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">{message}</p>}

          {preview && (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                {FILTERS.map((item) => (
                  <button
                    key={item}
                    onClick={() => setFilter(item)}
                    className={`px-2.5 py-1 rounded-full border ${filter === item ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'}`}
                  >
                    {item === 'all' ? `All ${preview.rows.length}` : `${item} ${preview.counts[item]}`}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-slate-600">
                  Apply to rows without a date
                  <input
                    type="date"
                    value={defaultDate}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDefaultDate(value);
                      if (value) reclassifyFrom(applyDefaultFollowUpDate(cells, value));
                    }}
                    className="mt-1 block border border-slate-200 rounded-md px-2 py-1 text-xs"
                  />
                </label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => reclassifyFrom(moveWarningDatesToNextWorkingDay(preview.rows, settings))}
                >
                  Move to next working day
                </Button>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={includeDuplicates}
                  onChange={(event) => setIncludeDuplicates(event.target.checked)}
                />
                Import duplicates anyway
              </label>
              {includeDuplicates && (
                <input
                  value={duplicateReason}
                  onChange={(event) => setDuplicateReason(event.target.value)}
                  placeholder="Reason for importing duplicates"
                  className="w-full border border-slate-200 rounded-md px-2 py-1.5 text-xs"
                />
              )}

              <div className="overflow-auto max-h-80 border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left">
                    <tr>
                      <th className="px-2 py-1.5">Row</th>
                      <th className="px-2 py-1.5">Company / contact</th>
                      <th className="px-2 py-1.5">Mobile</th>
                      <th className="px-2 py-1.5">Status</th>
                      <th className="px-2 py-1.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row: ClassifiedImportRow) => (
                      <tr key={row.rowNumber} className="border-t border-slate-100">
                        <td className="px-2 py-1.5">{row.rowNumber}</td>
                        <td className="px-2 py-1.5">{row.companyName || row.contactPerson}</td>
                        <td className="px-2 py-1.5">{row.cells.mobile}</td>
                        <td className="px-2 py-1.5 capitalize">{row.status}</td>
                        <td className="px-2 py-1.5">{row.reasons.join('; ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={confirm}>Confirm import</Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadErrorFile(preview.rows.filter((row) => row.status === 'error'))}
                >
                  Download error file
                </Button>
              </div>
            </>
          )}

          <div>
            <h3 className="text-xs font-bold text-slate-800 mb-1">Import history</h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No imports yet.</p>
            ) : (
              <ul className="text-xs text-slate-600 space-y-1">
                {history.map((record) => (
                  <li key={record.id}>
                    {record.fileName} ? {record.userName} ? {record.importedAt.slice(0, 10)} ? imported {record.importedCount}, skipped {record.skippedCount}, errors {record.errorCount}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
