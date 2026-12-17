import {useState} from 'react';
import {toast} from 'sonner';

import {errorText} from '../network';

import {useChangeTracking} from './useChangeTracking';

/**
 * Edits on top of a saved item. The form is the saved values with the user's changes over them, so
 * there is no copy to keep in step. Leaving the page with changes asks first.
 */
export function useEditForm<T extends object>({
  saved,
  save,
  failedText,
}: {
  saved: T;
  /** Stores the form and waits until `saved` has the new values. */
  save: (form: T) => Promise<unknown>;
  failedText: string;
}) {
  const [changes, setChanges] = useState<Partial<T>>({});
  const [isSaving, setIsSaving] = useState(false);

  const form: T = {...saved, ...changes};
  const isDirty = (Object.keys(changes) as (keyof T)[]).some(field => changes[field] !== saved[field]);
  useChangeTracking(isDirty);

  /** False when the form could not be stored. */
  const submit = async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      await save(form);
      // Keeps what was typed while saving.
      setChanges(
        current =>
          Object.fromEntries(
            Object.entries(current).filter(([field, value]) => value !== form[field as keyof T]),
          ) as Partial<T>,
      );
      return true;
    } catch (error) {
      toast.error(errorText(error, failedText));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  return {
    form,
    set: (patch: Partial<T>) => setChanges(current => ({...current, ...patch})),
    isDirty,
    isSaving,
    submit,
    saveStatus: isSaving ? 'saving' : isDirty ? 'dirty' : 'idle',
  } as const;
}
