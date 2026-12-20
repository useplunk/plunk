import {MAX_IMPORT_FILE_MB} from '@plunk/shared';
import type {ContactImportResult} from '@plunk/types';
import {Button, DialogFooter, DialogHeader, DialogTitle, Label} from '@plunk/ui';
import {CircleAlert, CircleCheck, FileUp} from 'lucide-react';
import {type ChangeEvent, useRef, useState} from 'react';
import {toast} from 'sonner';

import {useContactJob} from '../../lib/hooks/useContactJob';
import {network} from '../../lib/network';

import {JobDialog} from './JobDialog';

const MAX_FILE_BYTES = MAX_IMPORT_FILE_MB * 1024 * 1024;
const SHOWN_ERRORS = 10;

/** Shortens a long file name in the middle, so its start and extension stay readable. */
function truncateFileName(fileName: string, maxLength = 30) {
  if (fileName.length <= maxLength) return fileName;
  const kept = maxLength - 3;
  return `${fileName.slice(0, Math.ceil(kept / 2))}...${fileName.slice(-Math.floor(kept / 2))}`;
}

function reportImport(result: ContactImportResult | null) {
  if (!result) return;
  const counts = [
    [result.createdCount, 'created'],
    [result.updatedCount, 'updated'],
    [result.failureCount, 'failed'],
  ] as const;
  const parts = counts.filter(([count]) => count > 0).map(([count, what]) => `${count} ${what}`);
  toast.success(`Import completed: ${parts.join(', ')}`);
}

interface ImportContactsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ImportContactsDialog({open, onOpenChange, onSuccess}: ImportContactsDialogProps) {
  const job = useContactJob<ContactImportResult>({
    open,
    endpoint: '/contacts/import',
    failedText: 'Import failed. Please check your CSV file and try again.',
    lostText: 'Lost track of the import. It may still be running.',
    onCompleted: result => {
      reportImport(result);
      onSuccess();
    },
  });

  return (
    <JobDialog
      open={open}
      onOpenChange={onOpenChange}
      isRunning={job.status === 'processing'}
      closeWarning={{
        title: 'Close while the import is running?',
        description: "The import keeps running in the background. You just won't see the result here.",
        confirmText: 'Close anyway',
      }}
      className="sm:max-w-2xl"
    >
      {close => <ImportSteps job={job} onClose={close} />}
    </JobDialog>
  );
}

function ImportSteps({
  job: {status, progress, result, error, start},
  onClose,
}: {
  job: ReturnType<typeof useContactJob<ContactImportResult>>;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canPickFile = status === 'idle' || status === 'failed';

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (!selected.name.endsWith('.csv')) {
      toast.error('Please select a CSV file');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      toast.error(`File size must be less than ${MAX_IMPORT_FILE_MB}MB`);
      return;
    }
    setFile(selected);
  };

  const handleUpload = () => {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    void start(() => network.upload<{jobId: string}>('POST', '/contacts/import', formData));
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Import contacts from CSV</DialogTitle>
      </DialogHeader>

      <div className="space-y-4">
        <div className="text-sm text-neutral-500 space-y-1">
          <p>
            Required column: <code className="text-neutral-700 bg-neutral-100 px-1 py-0.5 rounded text-xs">email</code>.
            Optional: <code className="text-neutral-700 bg-neutral-100 px-1 py-0.5 rounded text-xs">subscribed</code>{' '}
            (true/false) and any custom fields. Max {MAX_IMPORT_FILE_MB}MB.
          </p>
        </div>

        {canPickFile ? (
          <div>
            <Label htmlFor="csv-file">Select CSV file</Label>
            <div className="mt-2">
              <input
                ref={fileInputRef}
                id="csv-file"
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()} type="button">
                <FileUp />
                {file ? truncateFileName(file.name) : 'Choose CSV File'}
              </Button>
            </div>
          </div>
        ) : null}

        {(status === 'starting' || status === 'processing') && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-600">
                {status === 'starting' ? 'Uploading file…' : 'Processing contacts…'}
              </span>
              <span className="text-neutral-900 font-medium">{progress}%</span>
            </div>
            <div className="w-full bg-neutral-200 rounded-full h-1.5">
              <div
                className="bg-neutral-900 h-1.5 rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                style={{width: `${progress}%`}}
              />
            </div>
          </div>
        )}

        {status === 'completed' && result && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-sm text-neutral-600">
              <CircleCheck className="h-4 w-4 text-green-600 flex-shrink-0" />
              <span>
                <span className="font-medium text-neutral-900">{result.totalRows}</span> processed —{' '}
                <span className="text-neutral-900">{result.createdCount}</span> created,{' '}
                <span className="text-neutral-900">{result.updatedCount}</span> updated
                {result.failureCount > 0 && (
                  <>
                    , <span className="text-red-600">{result.failureCount}</span> failed
                  </>
                )}
              </span>
            </div>

            {result.errors && result.errors.length > 0 && (
              <div className="max-h-40 overflow-y-auto border border-neutral-200 rounded-md">
                <div className="space-y-0 text-xs text-neutral-600">
                  {result.errors.slice(0, SHOWN_ERRORS).map((error, idx) => (
                    <div key={idx} className="flex gap-3 px-3 py-2 border-b border-neutral-100 last:border-0">
                      <span className="font-mono text-neutral-400 flex-shrink-0">Row {error.row}</span>
                      <span className="text-red-600">
                        {error.email || 'N/A'} — {error.error}
                      </span>
                    </div>
                  ))}
                  {result.errors.length > SHOWN_ERRORS && (
                    <div className="px-3 py-2 text-neutral-500">+{result.errors.length - SHOWN_ERRORS} more errors</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {status === 'failed' && (
          <div className="flex items-start gap-2 text-sm">
            <CircleAlert className="h-4 w-4 text-red-500 mt-0.5 flex-shrink-0" />
            <p className="text-red-600">{error}</p>
          </div>
        )}
      </div>

      <DialogFooter>
        {canPickFile ? (
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={handleUpload} disabled={!file}>
              Import contacts
            </Button>
          </>
        ) : status === 'completed' ? (
          <Button type="button" onClick={onClose}>
            Close
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
