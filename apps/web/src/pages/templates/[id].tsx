import type {Template} from '@plunk/db';
import type {TemplateSchemas} from '@plunk/shared';
import {Button, LoadingState, StickySaveBar} from '@plunk/ui';
import {Save, Trash2} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import {useRouter} from 'next/router';
import {useState} from 'react';
import useSWR from 'swr';

import {DashboardLayout} from '../../components/DashboardLayout';
import {DeleteDialog} from '../../components/DeleteDialogs';
import {EmailFormFields} from '../../components/EmailFormFields';
import {PageHeader} from '../../components/PageHeader';
import {emailFormOf, emailPayload} from '../../lib/emailForm';
import {useEditForm} from '../../lib/hooks/useEditForm';
import {network} from '../../lib/network';

export default function TemplateEditorPage() {
  const {id} = useRouter().query;
  const {data: template, mutate} = useSWR<Template>(id ? `/templates/${id}` : null, {revalidateOnFocus: false});

  return (
    <DashboardLayout>
      {template ? (
        <>
          <NextSeo title={template.name} />
          <TemplateEditor key={template.id} template={template} refresh={() => mutate()} />
        </>
      ) : (
        <LoadingState className="min-h-[400px]" />
      )}
    </DashboardLayout>
  );
}

function TemplateEditor({template, refresh}: {template: Template; refresh: () => Promise<unknown>}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const {form, set, isDirty, isSaving, submit, saveStatus} = useEditForm({
    saved: emailFormOf(template),
    save: async next => {
      await network.fetch<Template, typeof TemplateSchemas.update>(
        'PATCH',
        `/templates/${template.id}`,
        emailPayload(next),
      );
      await refresh();
    },
    failedText: 'Couldn’t save the template. Try again.',
  });

  return (
    <>
      <div className={`space-y-6 ${isDirty ? 'pb-32' : ''}`}>
        <PageHeader
          backHref="/templates"
          title="Edit template"
          description={
            isSaving ? (
              'Saving…'
            ) : isDirty ? (
              <span className="text-amber-600">Unsaved changes</span>
            ) : (
              'All changes saved'
            )
          }
        />

        <form
          onSubmit={e => {
            e.preventDefault();
            void submit();
          }}
          className="space-y-6"
        >
          <EmailFormFields kind="template" form={form} set={set} />
          <div className="flex justify-between gap-3">
            <Button type="button" variant="destructive" onClick={() => setDeleting(true)}>
              <Trash2 />
              Delete template
            </Button>
            <Button type="submit" disabled={!isDirty || isSaving}>
              <Save />
              {isSaving ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </div>

      <StickySaveBar status={saveStatus} onSave={() => void submit()} />
      <DeleteDialog
        kind="template"
        item={deleting ? {id: template.id, label: template.name} : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => void router.push('/templates')}
      />
    </>
  );
}
