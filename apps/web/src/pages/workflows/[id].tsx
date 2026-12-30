import type {Workflow, WorkflowStep} from '@plunk/db';
import type {WorkflowSchemas} from '@plunk/shared';
import type {WorkflowWithDetails} from '@plunk/types';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingState,
} from '@plunk/ui';
import {AlertTriangle, Info, Power, PowerOff, Settings, Trash2} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import {useRouter} from 'next/router';
import {useCallback, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {DashboardLayout} from '../../components/DashboardLayout';
import {DeleteDialog} from '../../components/DeleteDialogs';
import {PageHeader} from '../../components/PageHeader';
import {WorkflowBuilder} from '../../components/workflows/builder/WorkflowBuilder';
import {ProblemList, setWorkflowEnabled} from '../../components/workflows/setWorkflowEnabled';
import {EditStepDialog} from '../../components/workflows/steps/EditStepDialog';
import {WorkflowExecutions} from '../../components/workflows/WorkflowExecutions';
import {WorkflowFormDialog, type WorkflowFormValues} from '../../components/workflows/WorkflowFormDialog';
import {WorkflowStatusBadge} from '../../components/workflows/WorkflowStatusBadge';
import {useActiveExecutionCount} from '../../lib/hooks/useWorkflowExecutions';
import {errorText, network} from '../../lib/network';
import {workflowProblems} from '../../lib/workflowGraph';

const TABS = [
  {value: 'builder', label: 'Workflow builder'},
  {value: 'executions', label: 'Executions'},
] as const;

type OpenDialog = {type: 'settings'} | {type: 'delete'} | {type: 'step'; stepId: string};

export default function WorkflowPage() {
  const router = useRouter();
  const id = router.query.id as string | undefined;
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['value']>('builder');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);

  const {data: workflow, mutate} = useSWR<WorkflowWithDetails>(id ? `/workflows/${id}` : null, {
    revalidateOnFocus: false,
  });
  const activeCount = useActiveExecutionCount(id);

  // The trigger is part of the workflow's own settings.
  const editStep = useCallback(
    (step: Pick<WorkflowStep, 'id' | 'type'>) =>
      setDialog(step.type === 'TRIGGER' ? {type: 'settings'} : {type: 'step', stepId: step.id}),
    [],
  );

  if (!workflow) {
    return (
      <DashboardLayout>
        <LoadingState className="min-h-[400px]" />
      </DashboardLayout>
    );
  }

  const problems = workflowProblems(workflow.steps);
  const editedStep = dialog?.type === 'step' && workflow.steps.find(step => step.id === dialog.stepId);

  const toggleEnabled = async () => {
    await setWorkflowEnabled(workflow.id, !workflow.enabled);
    void mutate();
  };

  const saveSettings = async ({eventName, ...values}: WorkflowFormValues) => {
    const trigger = workflow.triggerConfig as {eventName?: string} | null;
    try {
      await network.fetch<Workflow, typeof WorkflowSchemas.update>('PATCH', `/workflows/${workflow.id}`, {
        ...values,
        // While contacts are in the workflow the API refuses a new trigger but allows the rest
        ...(eventName !== trigger?.eventName && {triggerConfig: {eventName}}),
      });
      toast.success('Workflow updated');
      void mutate();
      closeDialog();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t save the workflow. Try again.'));
    }
  };

  return (
    <DashboardLayout>
      <NextSeo title={workflow.name} />
      <div className="space-y-6">
        <PageHeader
          title={workflow.name}
          badge={<WorkflowStatusBadge enabled={workflow.enabled} />}
          description={workflow.description}
          backHref="/workflows"
        >
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <Button variant="ghost" size="icon" onClick={() => setDialog({type: 'settings'})} aria-label="Settings">
              <Settings />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDialog({type: 'delete'})}
              aria-label="Delete workflow"
              className="text-neutral-400 hover:text-red-600 hover:bg-red-50"
            >
              <Trash2 />
            </Button>
            <div className="h-5 w-px bg-neutral-200 mx-1" />
            <Button variant={workflow.enabled ? 'outline' : 'default'} onClick={toggleEnabled}>
              {workflow.enabled ? <PowerOff /> : <Power />}
              {workflow.enabled ? 'Disable' : 'Enable'}
            </Button>
          </div>
        </PageHeader>

        {activeCount > 0 && (
          <Alert>
            <Info className="h-4 w-4" />
            <AlertTitle>
              {workflow.enabled ? 'Workflow is active with running executions' : 'Workflow has active executions'}
            </AlertTitle>
            <AlertDescription>
              <p>
                <strong>{activeCount}</strong> contact{activeCount !== 1 ? 's are' : ' is'} part way through this
                workflow
                {!workflow.enabled && ', and disabling it does not stop them'}. Until they finish, you can&apos;t:
              </p>
              <ul className="list-disc list-inside space-y-1 mt-2">
                <li>Delete steps or transitions</li>
                <li>Change step settings, such as templates or conditions</li>
                <li>Change the trigger</li>
              </ul>
              <p className="mt-2">
                Renaming and repositioning steps still works. To change anything else, wait them out or cancel them from
                the Executions tab.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {!workflow.enabled &&
          (problems.length > 0 ? (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Workflow has validation errors</AlertTitle>
              <AlertDescription>
                <p className="mb-2">Fix the following issues before enabling this workflow:</p>
                <ProblemList problems={problems} className="space-y-1" />
              </AlertDescription>
            </Alert>
          ) : (
            <Alert>
              <Power className="h-4 w-4" />
              <AlertTitle>Workflow is disabled</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-4">
                <span>Contacts won&apos;t be processed until this workflow is enabled.</span>
                <Button size="sm" onClick={toggleEnabled} className="shrink-0">
                  <Power />
                  Enable
                </Button>
              </AlertDescription>
            </Alert>
          ))}

        <div className="border-b border-neutral-200">
          <nav className="-mb-px flex space-x-8">
            {TABS.map(tab => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={`py-2 px-1 border-b-2 font-medium text-sm rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  activeTab === tab.value
                    ? 'border-neutral-900 text-neutral-900'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {activeTab === 'builder' ? (
          <Card>
            <CardHeader>
              <CardTitle>Workflow builder</CardTitle>
              <CardDescription>
                Click the <strong>+</strong> buttons to add and connect steps to your workflow.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <WorkflowBuilder
                workflowId={workflow.id}
                steps={workflow.steps}
                onUpdate={() => mutate()}
                onEditStep={editStep}
              />
            </CardContent>
          </Card>
        ) : (
          <WorkflowExecutions workflowId={workflow.id} activeCount={activeCount} />
        )}
      </div>

      <WorkflowFormDialog
        workflow={workflow}
        open={dialog?.type === 'settings'}
        onOpenChange={open => !open && closeDialog()}
        onSubmit={saveSettings}
      />
      {editedStep && (
        <EditStepDialog step={editedStep} workflow={workflow} onClose={closeDialog} onSaved={() => void mutate()} />
      )}
      <DeleteDialog
        kind="workflow"
        item={dialog?.type === 'delete' ? {id: workflow.id, label: workflow.name} : null}
        onClose={closeDialog}
        onDeleted={() => void router.push('/workflows')}
      />
    </DashboardLayout>
  );
}
