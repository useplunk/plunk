import {useEffect, useState} from 'react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {ProjectSchemas, SUPPORTED_LANGUAGES} from '@plunk/shared';
import {TrackingMode} from '@plunk/db';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectItemWithDescription,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@plunk/ui';
import {NextSeo} from 'next-seo';
import {
  CreditCard,
  Database,
  Globe,
  Mail,
  RotateCcw,
  Settings as SettingsIcon,
  Shield,
  Users,
} from 'lucide-react';
import type {z} from 'zod';
import {useRouter} from 'next/router';
import {DashboardLayout} from '../../components/DashboardLayout';
import {DomainsSettings} from '../../components/DomainsSettings';
import {ApiKeysSection} from '../../components/ApiKeysSection';
import {SmtpSettings} from '../../components/SmtpSettings';
import {DataManagementSettings} from '../../components/DataManagementSettings';
import {TeamSettings} from '../../components/TeamSettings';
import {BillingSettings} from '../../components/BillingSettings';
import {SecuritySettings} from '../../components/SecuritySettings';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {network} from '../../lib/network';
import {useProjects} from '../../lib/hooks/useProject';
import {useConfig} from '../../lib/hooks/useConfig';
import {useUser} from '../../lib/hooks/useUser';
import {useProjectSecurity} from '../../lib/hooks/useProjectSecurity';
import useSWR from 'swr';
import {StatusMessage} from '../../components/StatusMessage';

type TabId = 'general' | 'billing' | 'domains' | 'smtp' | 'data' | 'team' | 'security';

interface Tab {
  id: TabId;
  label: string;
  icon: typeof SettingsIcon;
  condition?: boolean;
}

/** Why sending is paused, for the pauses the customer clears by updating their card. */
const BILLING_PAUSE_COPY: Record<string, string> = {
  PAYMENT_FAILED:
    'Your last payment didn’t go through. Add a working card and we’ll retry the payment straight away. Sending resumes once it’s paid.',
  CARD_VERIFICATION_FAILED:
    'Your card declined the charge we use to confirm it supports monthly billing. Add a standard credit or debit card (prepaid cards aren’t supported) and we’ll verify it straight away.',
  CARD_VERIFICATION_REQUIRED:
    'Your bank didn’t approve the charge we use to confirm your card supports monthly billing. Add your card again, or a different one, and we’ll verify it straight away.',
};

const buildTabs = (options: {billingEnabled: boolean; smtpEnabled: boolean}): Tab[] => {
  const {billingEnabled, smtpEnabled} = options;
  const allTabs: Tab[] = [
    {id: 'general', label: 'General', icon: SettingsIcon},
    {id: 'team', label: 'Team', icon: Users},
    {id: 'security', label: 'Security', icon: Shield},
    {id: 'billing', label: 'Billing', icon: CreditCard, condition: billingEnabled},
    {id: 'domains', label: 'Domains', icon: Globe},
    {id: 'smtp', label: 'SMTP', icon: Mail, condition: smtpEnabled},
    {id: 'data', label: 'Data', icon: Database},
  ];
  return allTabs.filter(tab => tab.condition !== false);
};

export default function Settings() {
  const router = useRouter();
  const {activeProject, updateActiveProject} = useActiveProject();
  const {mutate: projectsMutate} = useProjects();
  const {data: config} = useConfig();
  const {data: user} = useUser();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  type SettingsDialog = {type: 'none'} | {type: 'delete'} | {type: 'reset'};
  const [dialog, setDialog] = useState<SettingsDialog>({type: 'none'});
  const [isLoadingBilling, setIsLoadingBilling] = useState(false);

  const {data: membershipData} = useSWR<{
    success: boolean;
    data: Array<{userId: string; email: string; role: 'OWNER' | 'ADMIN' | 'MEMBER'}>;
  }>(activeProject?.id ? `/projects/${activeProject.id}/members` : null, {revalidateOnFocus: false});

  const currentUserMembership = membershipData?.data.find(m => m.userId === user?.id);
  const currentUserRole = currentUserMembership?.role || 'MEMBER';

  const {securityMetrics, isLoading: isLoadingSecurityMetrics} = useProjectSecurity(activeProject?.id);

  const billingEnabled = config?.features.billing.enabled ?? false;
  const billingPause = activeProject?.disabled ? BILLING_PAUSE_COPY[activeProject.disabledReason ?? ''] : undefined;
  // A subscription on an outdated price; starting checkout again replaces it.
  const {data: billingUpdate} = useSWR<{required: boolean}>(
    billingEnabled && activeProject?.subscription ? `/users/@me/projects/${activeProject.id}/billing-update` : null,
    {revalidateOnFocus: false},
  );
  const smtpEnabled = config?.features.smtp.enabled ?? false;
  const trackingToggleEnabled = config?.features.email.trackingToggleEnabled ?? false;
  const smtpConfig = smtpEnabled
    ? {
        enabled: true as const,
        domain: config?.features.smtp.domain ?? undefined,
        portSecure: config?.features.smtp.ports?.secure,
        portSubmission: config?.features.smtp.ports?.submission,
      }
    : {enabled: false as const};

  const currentTab = (router.query.tab as TabId) || 'general';

  useEffect(() => {
    if (!router.query.tab && router.isReady) {
      router.replace('/settings?tab=general', undefined, {shallow: true});
    }
  }, [router]);

  const handleTabChange = (newTab: string) => {
    router.push(`/settings?tab=${newTab}`, undefined, {shallow: true});
  };

  // Handle Stripe redirect success/cancel messages
  useEffect(() => {
    if (!router.isReady) return;

    if (router.query.success === 'true') {
      // Use setTimeout to defer state update, avoiding synchronous setState in effect
      const timer = setTimeout(() => {
        setSuccessMessage('Subscription active. Billing details may take a minute to appear.');
        setTimeout(() => {
          setSuccessMessage(null);
          router.replace('/settings?tab=billing', undefined, {shallow: true});
        }, 5000);
      }, 0);
      return () => clearTimeout(timer);
    } else if (router.query.canceled === 'true') {
      // Use setTimeout to defer state update, avoiding synchronous setState in effect
      const timer = setTimeout(() => {
        setErrorMessage('Checkout was canceled. You can try again anytime.');
        setTimeout(() => {
          setErrorMessage(null);
          router.replace('/settings?tab=billing', undefined, {shallow: true});
        }, 5000);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [router]);

  const form = useForm<z.infer<typeof ProjectSchemas.update>>({
    resolver: zodResolver(ProjectSchemas.update),
    defaultValues: {
      name: activeProject?.name || '',
      tracking: activeProject?.tracking ?? TrackingMode.ENABLED,
      language: activeProject?.language || 'en',
    },
  });

  useEffect(() => {
    if (activeProject) {
      form.reset({
        name: activeProject.name,
        tracking: activeProject.tracking ?? TrackingMode.ENABLED,
        language: activeProject.language || 'en',
      });
    }
  }, [activeProject, form]);

  const onSubmit = async (values: z.infer<typeof ProjectSchemas.update>) => {
    if (!activeProject) return;

    try {
      setErrorMessage(null);
      setSuccessMessage(null);

      const updatedProject = await network.fetch<typeof activeProject, typeof ProjectSchemas.update>(
        'PATCH',
        `/users/@me/projects/${activeProject.id}`,
        values,
      );

      // Update the active project in context without invalidating the full SWR cache
      updateActiveProject(updatedProject);

      await projectsMutate();

      setSuccessMessage('Project settings updated');

      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Couldn’t save your project settings. Try again.');
    }
  };

  const handleStartSubscription = async () => {
    if (!activeProject) return;
    if (!billingEnabled) {
      setErrorMessage('Billing is disabled on this instance.');
      return;
    }

    try {
      setIsLoadingBilling(true);
      setErrorMessage(null);

      const response = await network.fetch<{url: string}>(
        'POST',
        `/users/@me/projects/${activeProject.id}/checkout`,
      );

      if (response.url) {
        window.location.href = response.url;
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Couldn’t open checkout. Try again in a moment.');
      setIsLoadingBilling(false);
    }
  };

  const handleManageBilling = async () => {
    if (!activeProject) return;
    if (!billingEnabled) {
      setErrorMessage('Billing is disabled on this instance.');
      return;
    }

    try {
      setIsLoadingBilling(true);
      setErrorMessage(null);

      const response = await network.fetch<{url: string}>(
        'POST',
        `/users/@me/projects/${activeProject.id}/billing-portal`,
      );

      if (response.url) {
        window.location.href = response.url;
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Couldn’t open the billing portal. Try again in a moment.');
      setIsLoadingBilling(false);
    }
  };

  const handleResetProject = async () => {
    if (!activeProject) return;

    try {
      setErrorMessage(null);
      setSuccessMessage(null);

      await network.fetch('POST', `/users/@me/projects/${activeProject.id}/reset`);

      setSuccessMessage('Project reset. All campaigns, contacts, workflows, templates, and events are gone.');
      setDialog({type: 'none'});

      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Couldn’t reset the project. Try again.');
      setDialog({type: 'none'});
    }
  };

  const handleDeleteProject = async () => {
    if (!activeProject) return;

    try {
      setErrorMessage(null);
      setSuccessMessage(null);

      await network.fetch('DELETE', `/users/@me/projects/${activeProject.id}`);

      setSuccessMessage('Project deleted. Redirecting…');
      setDialog({type: 'none'});

      await projectsMutate();

      setTimeout(() => {
        window.location.href = '/';
      }, 1500);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Couldn’t delete the project. Try again.');
      setDialog({type: 'none'});
    }
  };

  if (!activeProject) {
    return (
      <>
        <NextSeo title="Settings" />
        <DashboardLayout>
          <div className="flex items-center justify-center h-96">
            <p className="text-neutral-500">No project selected</p>
          </div>
        </DashboardLayout>
      </>
    );
  }

  return (
    <>
      <NextSeo title="Settings" />
      <DashboardLayout>
        <div className="space-y-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900">Settings</h1>
            <p className="text-neutral-500 mt-2">Settings for this project.</p>
          </div>

          <Tabs value={currentTab} onValueChange={handleTabChange} className="max-w-4xl">
            <TabsList>
              {buildTabs({billingEnabled, smtpEnabled}).map(tab => {
                const Icon = tab.icon;
                return (
                  <TabsTrigger key={tab.id} value={tab.id} className="flex items-center gap-2" title={tab.label}>
                    <Icon className="h-4 w-4" />
                    <span className="hidden md:inline">{tab.label}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>

            <TabsContent value="general">
              <div className="space-y-6">
              <section className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
                <header className="px-6 pt-5 pb-1">
                  <h2 className="text-base font-semibold tracking-tight text-neutral-900">Project</h2>
                </header>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)}>
                    <div className="divide-y divide-neutral-100 px-6">
                      <FormField
                        control={form.control}
                        name="name"
                        render={({field}) => (
                          <FormItem className="grid gap-x-8 gap-y-1.5 space-y-0 py-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center">
                            <FormLabel className="text-sm font-medium text-neutral-900">Name</FormLabel>
                            <div className="space-y-1.5">
                              <FormControl>
                                <Input placeholder="e.g., Acme" {...field} />
                              </FormControl>
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />

                      {trackingToggleEnabled && (
                        <FormField
                          control={form.control}
                          name="tracking"
                          render={({field}) => (
                            <FormItem className="grid gap-x-8 gap-y-1.5 space-y-0 py-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center">
                              <div>
                                <FormLabel className="text-sm font-medium text-neutral-900">Email tracking</FormLabel>
                                <FormDescription className="mt-0.5 text-xs">Opens and clicks.</FormDescription>
                              </div>
                              <div className="space-y-1.5">
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                  <FormControl>
                                    <SelectTrigger className="h-9">
                                      <SelectValue placeholder="Select tracking mode" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItemWithDescription
                                      value={TrackingMode.ENABLED}
                                      title="Enabled"
                                      description="Track opens and clicks for all emails"
                                    />
                                    <SelectItemWithDescription
                                      value={TrackingMode.DISABLED}
                                      title="Disabled"
                                      description="No tracking for any emails"
                                    />
                                    <SelectItemWithDescription
                                      value={TrackingMode.MARKETING_ONLY}
                                      title="Marketing only"
                                      description="Track only campaigns and workflow emails, not transactional"
                                    />
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </div>
                            </FormItem>
                          )}
                        />
                      )}

                      <FormField
                        control={form.control}
                        name="language"
                        render={({field}) => (
                          <FormItem className="grid gap-x-8 gap-y-1.5 space-y-0 py-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center">
                            <div>
                              <FormLabel className="text-sm font-medium text-neutral-900">Customer language</FormLabel>
                              <FormDescription className="mt-0.5 text-xs">
                                Unsubscribe and preference pages, and email footers.
                              </FormDescription>
                            </div>
                            <div className="space-y-1.5">
                              <Select onValueChange={field.onChange} defaultValue={field.value || 'en'}>
                                <FormControl>
                                  <SelectTrigger className="h-9">
                                    <SelectValue placeholder="Select language" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {SUPPORTED_LANGUAGES.map(lang => (
                                    <SelectItem key={lang.code} value={lang.code}>
                                      <div className="flex items-center gap-2">
                                        <span>{lang.flag}</span>
                                        <span>{lang.nativeName}</span>
                                        <span className="text-neutral-500 text-xs">({lang.name})</span>
                                      </div>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-neutral-200 bg-neutral-50 px-6 py-3">
                      <div className="mr-auto min-w-0 [&>*]:my-0">
                        <StatusMessage success={successMessage} error={errorMessage} />
                      </div>
                      <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
                        {form.formState.isSubmitting ? 'Saving…' : 'Save changes'}
                      </Button>
                    </div>
                  </form>
                </Form>
              </section>

              <ApiKeysSection
                project={activeProject}
                canManage={currentUserRole === 'OWNER' || currentUserRole === 'ADMIN'}
                onProjectChange={project => {
                  updateActiveProject(project);
                  void projectsMutate();
                }}
              />

              <section className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
                <header className="px-6 pt-5 pb-1">
                  <h2 className="text-base font-semibold tracking-tight text-red-700">Danger zone</h2>
                </header>
                <div className="divide-y divide-neutral-100 px-6">
                  <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium text-neutral-900">Reset project data</h3>
                      <p className="mt-0.5 text-sm text-pretty text-neutral-500">
                        Deletes campaigns, contacts, workflows, templates and events. API keys, domains and billing
                        stay.
                      </p>
                    </div>
                    <Button type="button" variant="outline" onClick={() => setDialog({type: 'reset'})} className="shrink-0">
                      Reset data
                    </Button>
                  </div>

                  <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium text-neutral-900">Delete project</h3>
                      <p className="mt-0.5 text-sm text-pretty text-neutral-500">
                        Permanently deletes this project and everything in it. This can&rsquo;t be undone.
                        {activeProject?.subscription && ' Your subscription will be canceled.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDialog({type: 'delete'})}
                      className="shrink-0 text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      Delete project
                    </Button>
                  </div>
                </div>
              </section>
              </div>
            </TabsContent>

            <TabsContent value="billing">
              <BillingSettings
                projectId={activeProject.id}
                subscribed={!!activeProject.subscription}
                pausedReason={billingPause}
                updateRequired={!!billingUpdate?.required}
                busy={isLoadingBilling}
                onStartSubscription={handleStartSubscription}
                onManageBilling={handleManageBilling}
                notice={<StatusMessage success={successMessage} error={errorMessage} />}
              />
            </TabsContent>

            <TabsContent value="team">
              <TeamSettings
                projectId={activeProject.id}
                currentUserRole={currentUserRole}
                currentUserId={user?.id || ''}
              />
            </TabsContent>

            <TabsContent value="security">
              {securityMetrics ? (
                <SecuritySettings projectId={activeProject.id} metrics={securityMetrics} />
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Sending health</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-neutral-500">
                      {isLoadingSecurityMetrics ? 'Loading…' : 'Unable to load security metrics'}
                    </p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="domains">
              <DomainsSettings projectId={activeProject.id} />
            </TabsContent>

            <TabsContent value="smtp">
              <SmtpSettings smtpConfig={smtpConfig} />
            </TabsContent>

            <TabsContent value="data">
              <DataManagementSettings />
            </TabsContent>
          </Tabs>
        </div>

        <ConfirmDialog
          open={dialog.type === 'reset'}
          onOpenChange={open => !open && setDialog({type: 'none'})}
          onConfirm={handleResetProject}
          title="Reset project data?"
          description="Every campaign, contact, workflow, template and event in this project is deleted. Your API keys, domains and billing stay as they are."
          icon={RotateCcw}
          confirmPhrase="RESET"
          confirmText="Reset data"
          loadingText="Resetting…"
          variant="destructive"
        />

        <ConfirmDialog
          open={dialog.type === 'delete'}
          onOpenChange={open => !open && setDialog({type: 'none'})}
          onConfirm={handleDeleteProject}
          title={`Delete ${activeProject.name}?`}
          description={
            activeProject.subscription
              ? 'This permanently deletes the project and everything in it, and cancels its subscription. It cannot be undone.'
              : 'This permanently deletes the project and everything in it. It cannot be undone.'
          }
          confirmPhrase="DELETE"
          confirmText="Delete project"
          loadingText="Deleting…"
          variant="destructive"
        />

      </DashboardLayout>
    </>
  );
}
