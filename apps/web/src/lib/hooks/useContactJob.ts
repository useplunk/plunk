import {useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {errorText} from '../network';

interface JobResponse<R> {
  state: string;
  progress: number;
  result: R | null;
  failedReason?: string;
}

type Run = {status: 'idle' | 'starting'} | {status: 'started'; jobId: string} | {status: 'failed'; error: string};

/**
 * Starts a background job on contacts and follows it for as long as its dialog is open. Every
 * opening of the dialog starts at `idle`; closing it stops the following, not the job.
 */
export function useContactJob<R>({
  open,
  endpoint,
  failedText,
  lostText,
  onCompleted,
}: {
  open: boolean;
  /** Where the job's state is read: `${endpoint}/${jobId}`. */
  endpoint: string;
  /** For a job that failed without a reason. */
  failedText: string;
  /** For when its state can't be read anymore. */
  lostText: string;
  onCompleted: (result: R | null) => void;
}) {
  const [run, setRun] = useState<Run>({status: 'idle'});
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRun({status: 'idle'});
  }

  const {data: job} = useSWR<JobResponse<R>, Error>(
    open && run.status === 'started' ? `${endpoint}/${run.jobId}` : null,
    {
      refreshInterval: latest => (latest?.state === 'completed' ? 0 : 1000),
      refreshWhenHidden: true,
      dedupingInterval: 0,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
      onSuccess: ({state, result, failedReason}) => {
        if (state === 'completed') onCompleted(result);
        if (state === 'failed') fail(failedReason || failedText);
      },
      onError: () => fail(lostText),
    },
  );

  function fail(error: string) {
    setRun({status: 'failed', error});
    toast.error(error);
  }

  const start = async (request: () => Promise<{jobId: string}>) => {
    setRun({status: 'starting'});
    try {
      const {jobId} = await request();
      setRun({status: 'started', jobId});
    } catch (error) {
      fail(errorText(error, 'Couldn’t start the job. Try again.'));
    }
  };

  const completed = run.status === 'started' && job?.state === 'completed';
  return {
    status: run.status === 'started' ? (completed ? 'completed' : 'processing') : run.status,
    progress: run.status === 'started' ? (job?.progress ?? 0) : 0,
    result: completed ? job.result : null,
    error: run.status === 'failed' ? run.error : null,
    start,
  } as const;
}
