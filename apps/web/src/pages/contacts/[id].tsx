import type {Contact} from '@plunk/db';
import type {ContactSchemas} from '@plunk/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  LoadingState,
  Switch,
} from '@plunk/ui';
import {Check, Copy, Database, Save, Trash2, Users} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type FormEvent, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {ActivityFeed} from '../../components/activity/ActivityFeed';
import {CopiedSwap} from '../../components/CopiedSwap';
import {DashboardLayout} from '../../components/DashboardLayout';
import {DateTooltip} from '../../components/DateTooltip';
import {DeleteDialog} from '../../components/DeleteDialogs';
import {KeyValueEditor} from '../../components/KeyValueEditor';
import {PageHeader} from '../../components/PageHeader';
import {PublicLinks} from '../../components/contacts/PublicLinks';
import {contactStatus, ContactStatusBadge} from '../../lib/contactStatus';
import {type CustomData, customDataChanges} from '../../lib/customData';
import {formatDate} from '../../lib/format';
import {useCopy} from '../../lib/hooks/useCopy';
import {useEditForm} from '../../lib/hooks/useEditForm';
import {network} from '../../lib/network';

export default function ContactDetailPage() {
  const router = useRouter();
  const {id} = router.query;
  const {data: contact, mutate, isLoading} = useSWR<Contact>(id ? `/contacts/${id}` : null);

  if (!id || isLoading) {
    return (
      <DashboardLayout>
        <LoadingState />
      </DashboardLayout>
    );
  }

  if (!contact) {
    return (
      <DashboardLayout>
        <EmptyState
          icon={Users}
          title="Contact not found"
          description="The contact you're looking for doesn't exist or has been deleted."
          action={
            <Button asChild>
              <Link href="/contacts">Back to contacts</Link>
            </Button>
          }
        />
      </DashboardLayout>
    );
  }

  return <ContactDetails key={contact.id} contact={contact} refresh={() => mutate()} />;
}

function ContactDetails({contact, refresh}: {contact: Contact; refresh: () => Promise<unknown>}) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const {copied, copy} = useCopy();

  const savedData = (contact.data ?? {}) as CustomData;
  const {form, set, isDirty, isSaving, submit} = useEditForm({
    saved: {email: contact.email, subscribed: contact.subscribed, data: contact.data as CustomData | null},
    // Only what changed: writing `subscribed` at all, even unchanged, ends a snooze
    save: async ({email, subscribed, data}) => {
      await network.fetch<Contact, typeof ContactSchemas.update>('PATCH', `/contacts/${contact.id}`, {
        ...(email !== contact.email && {email}),
        ...(subscribed !== contact.subscribed && {subscribed}),
        data: customDataChanges(savedData, data ?? {}),
      });
      await refresh();
      toast.success('Contact updated');
    },
    failedText: 'Couldn’t save the contact. Try again.',
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const status = contactStatus(contact);

  return (
    <>
      <NextSeo title={contact.email} />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title={contact.email}
            badge={<ContactStatusBadge contact={contact} showSnoozeEnd />}
            backHref="/contacts"
          >
            <Button variant="destructive" onClick={() => setIsDeleting(true)}>
              <Trash2 />
              Delete contact
            </Button>
          </PageHeader>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Contact information</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <Label htmlFor="email">Email address</Label>
                      <Input
                        id="email"
                        type="email"
                        value={form.email}
                        onChange={e => set({email: e.target.value})}
                        required
                        placeholder="contact@example.com"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <Label htmlFor="subscribed" className="font-medium cursor-pointer">
                          Subscribed to emails
                        </Label>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {form.subscribed
                            ? 'Receives emails from campaigns and workflows'
                            : status === 'snoozed'
                              ? // Saying only "will not receive emails" would hide the fact that
                                // this reverses itself, and that turning the switch on here is
                                // what ends it early.
                                `Snoozed — resumes automatically on ${formatDate(contact.snoozedUntil!)}`
                              : 'Will not receive emails'}
                        </p>
                      </div>
                      <Switch
                        id="subscribed"
                        checked={form.subscribed}
                        onCheckedChange={subscribed => set({subscribed})}
                      />
                    </div>

                    <KeyValueEditor
                      key={JSON.stringify(contact.data)}
                      initialData={form.data ?? {}}
                      onChange={data => set({data})}
                    />

                    <Button type="submit" disabled={isSaving || !isDirty}>
                      <Save />
                      {isSaving ? 'Saving…' : 'Save changes'}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Activity</CardTitle>
                </CardHeader>
                {/* The feed brings its own row padding and day headings */}
                <CardContent className="border-t border-neutral-100 p-0">
                  <ActivityFeed contactId={contact.id} />
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-start gap-3">
                    <Database className="h-5 w-5 text-neutral-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-neutral-900">Contact ID</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <p className="text-xs text-neutral-500 font-mono break-all flex-1">{contact.id}</p>
                        <button
                          type="button"
                          onClick={() =>
                            void copy(contact.id).then(ok => ok && toast.success('Contact ID copied to clipboard'))
                          }
                          className="flex-shrink-0 text-neutral-400 hover:text-neutral-700 transition-colors"
                          aria-label="Copy contact ID"
                        >
                          <CopiedSwap
                            copied={copied}
                            idle={<Copy className="h-3 w-3" />}
                            done={<Check className="h-3 w-3 text-green-600" />}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-neutral-900">Created</p>
                    <DateTooltip date={contact.createdAt} className="text-sm text-neutral-500" />
                  </div>

                  <div>
                    <p className="text-sm font-medium text-neutral-900">Last updated</p>
                    <DateTooltip date={contact.updatedAt} className="text-sm text-neutral-500" />
                  </div>
                </CardContent>
              </Card>

              <PublicLinks contactId={contact.id} />
            </div>
          </div>
        </div>

        <DeleteDialog
          kind="contact"
          item={isDeleting ? {id: contact.id, label: contact.email} : null}
          onClose={() => setIsDeleting(false)}
          onDeleted={() => void router.push('/contacts')}
        />
      </DashboardLayout>
    </>
  );
}
