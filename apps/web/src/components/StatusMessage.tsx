import {transitionBase} from '@plunk/ui';
import {AnimatePresence, motion} from 'framer-motion';

interface StatusMessageProps {
  success?: string | null;
  error?: string | null;
}

/**
 * Inline success/error banner for settings forms. The wrapper eases its height so the form
 * below slides down instead of jumping; the coloured box lives inside it because padding and
 * border would otherwise stay visible at height 0.
 */
export function StatusMessage({success, error}: StatusMessageProps) {
  const message = success || error;
  const tone = success
    ? 'bg-green-50 border-green-200 text-green-800'
    : 'bg-red-50 border-red-200 text-red-800';

  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          key={success ? 'success' : 'error'}
          initial={{opacity: 0, height: 0}}
          animate={{opacity: 1, height: 'auto'}}
          exit={{opacity: 0, height: 0, transition: {...transitionBase, duration: 0.15}}}
          transition={transitionBase}
          className="overflow-hidden"
        >
          <div role={success ? 'status' : 'alert'} className={`p-3 border rounded-lg text-sm ${tone}`}>
            {message}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
