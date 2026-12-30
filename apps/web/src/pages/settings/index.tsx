import {LoadingState, Tabs, TabsContent, TabsList, TabsTrigger} from '@plunk/ui';
import {CreditCard, Database, Globe, Server, Settings as SettingsIcon, Shield, Users} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import {useRouter} from 'next/router';

import {DashboardLayout} from '../../components/DashboardLayout';
import {PageHeader} from '../../components/PageHeader';
import {ApiKeysSection} from '../../components/settings/ApiKeysSection';
import {BillingSettings} from '../../components/settings/BillingSettings';
import {DangerZone} from '../../components/settings/DangerZone';
import {DataSettings} from '../../components/settings/DataSettings';
import {DomainsSettings} from '../../components/settings/DomainsSettings';
import {ProjectSettings} from '../../components/settings/ProjectSettings';
import {SecuritySettings} from '../../components/settings/SecuritySettings';
import {SmtpSettings} from '../../components/settings/SmtpSettings';
import {TeamSettings} from '../../components/settings/TeamSettings';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useConfig} from '../../lib/hooks/useConfig';
import {canManageProject} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';

export default function Settings() {
  const router = useRouter();
  const {activeProject: project, updateProject} = useActiveProject();
  const {data: config, isLoading} = useConfig();
  const {data: user} = useUser();

  if (!project || isLoading || !router.isReady) {
    return (
      <DashboardLayout>
        <NextSeo title="Settings" />
        <LoadingState />
      </DashboardLayout>
    );
  }

  const canManage = canManageProject(project);
  const smtp = config?.features.smtp;

  const tabs = [
    {
      id: 'general',
      label: 'General',
      icon: SettingsIcon,
      content: (
        <div className="space-y-6">
          <ProjectSettings project={project} />
          <ApiKeysSection project={project} canManage={canManage} onProjectChange={updateProject} />
          <DangerZone project={project} />
        </div>
      ),
    },
    {
      id: 'team',
      label: 'Team',
      icon: Users,
      content: <TeamSettings projectId={project.id} canManage={canManage} currentUserId={user?.id} />,
    },
    {id: 'security', label: 'Security', icon: Shield, content: <SecuritySettings projectId={project.id} />},
    config?.features.billing.enabled && {
      id: 'billing',
      label: 'Billing',
      icon: CreditCard,
      content: <BillingSettings project={project} />,
    },
    {id: 'domains', label: 'Domains', icon: Globe, content: <DomainsSettings projectId={project.id} />},
    smtp?.enabled && {id: 'smtp', label: 'SMTP', icon: Server, content: <SmtpSettings smtp={smtp} />},
    {id: 'data', label: 'Data', icon: Database, content: <DataSettings />},
  ].filter(tab => !!tab);

  const current = tabs.find(tab => tab.id === router.query.tab) ?? tabs[0]!;

  return (
    <DashboardLayout>
      <NextSeo title="Settings" />
      <div className="space-y-8">
        <PageHeader title="Settings" description="Settings for this project." />

        <Tabs
          value={current.id}
          onValueChange={tab => void router.push(`/settings?tab=${tab}`, undefined, {shallow: true})}
          className="max-w-4xl"
        >
          <TabsList>
            {tabs.map(({id, label, icon: Icon}) => (
              <TabsTrigger key={id} value={id} className="flex items-center gap-2" title={label}>
                <Icon className="h-4 w-4" />
                <span className="hidden md:inline">{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map(({id, content}) => (
            <TabsContent key={id} value={id}>
              {content}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
