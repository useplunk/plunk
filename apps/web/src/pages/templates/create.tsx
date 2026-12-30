import type {TemplateSchemas} from '@plunk/shared';
import {Button} from '@plunk/ui';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type FormEvent, useState} from 'react';
import {toast} from 'sonner';

import {DashboardLayout} from '../../components/DashboardLayout';
import {EmailFormFields} from '../../components/EmailFormFields';
import {PageHeader} from '../../components/PageHeader';
import {EMPTY_EMAIL, emailPayload, missingEmailField} from '../../lib/emailForm';
import {errorText, network} from '../../lib/network';

export default function CreateTemplatePage() {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY_EMAIL);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const missing = missingEmailField(form);
    if (missing) {
      toast.error(missing);
      return;
    }

    setIsSaving(true);
    try {
      const template = await network.fetch<{id: string}, typeof TemplateSchemas.create>(
        'POST',
        '/templates',
        {...emailPayload(form), description: form.description || undefined},
      );
      toast.success('Template created');
      void router.push(`/templates/${template.id}`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t create the template. Try again.'));
      setIsSaving(false);
    }
  };

  return (
    <>
      <NextSeo title="Create template" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            backHref="/templates"
            title="Create template"
            description="A reusable email for campaigns and workflows."
          />
          <form onSubmit={handleSubmit} className="space-y-6">
            <EmailFormFields kind="template" form={form} set={patch => setForm(current => ({...current, ...patch}))} />
            <div className="flex justify-end gap-3">
              <Button asChild variant="outline">
                <Link href="/templates">Cancel</Link>
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Creating…' : 'Create template'}
              </Button>
            </div>
          </form>
        </div>
      </DashboardLayout>
    </>
  );
}
