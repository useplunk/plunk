import {zodResolver} from '@hookform/resolvers/zod';
import {MembershipSchemas} from '@plunk/shared';
import type {MemberWithEmail} from '@plunk/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Form,
  FormControl,
  FormDialog,
  FormDialogBody,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  LoadingState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@plunk/ui';
import {UserMinus, UserPlus} from 'lucide-react';
import {useState} from 'react';
import {useForm} from 'react-hook-form';
import {toast} from 'sonner';
import type {z} from 'zod';

import {useProjectMembers} from '../../lib/hooks/useProjectMembers';
import {errorText, network} from '../../lib/network';
import {FieldMessage} from '../FieldMessage';
import {isStepUpCancelled, useStepUp} from '../StepUp';
import {useRequest} from '../useRequest';

type AddMemberInput = z.input<typeof MembershipSchemas.addMember>;
type AddMemberValues = z.output<typeof MembershipSchemas.addMember>;

const ROLE_CHOICES = [
  {
    value: 'MEMBER',
    title: 'Member',
    description: 'Works with contacts, campaigns, workflows and templates.',
  },
  {
    value: 'ADMIN',
    title: 'Admin',
    description: 'Also manages project settings, API keys, domains, billing and the team.',
  },
] as const;

const ROLE_BADGE = {OWNER: 'default', ADMIN: 'secondary', MEMBER: 'outline'} as const;

/** Settings → Team: who is in the project, and what they may do. */
export function TeamSettings({
  projectId,
  canManage,
  currentUserId,
}: {
  projectId: string;
  canManage: boolean;
  currentUserId: string | undefined;
}) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<MemberWithEmail | null>(null);
  const {confirmIdentity, isPrompting} = useStepUp();
  const {members, mutate, isLoading} = useProjectMembers(projectId);
  const refresh = () => void mutate();

  const changeRole = async (userId: string, role: 'ADMIN' | 'MEMBER') => {
    try {
      await confirmIdentity(() =>
        network.fetch<void, typeof MembershipSchemas.updateRole>('PATCH', `/projects/${projectId}/members/${userId}`, {
          role,
        }),
      );
      toast.success('Role updated');
      refresh();
    } catch (error) {
      if (!isStepUpCancelled(error)) toast.error(errorText(error, 'Couldn’t change that role. Try again.'));
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Team members</CardTitle>
          {canManage && (
            <Button onClick={() => setAdding(true)}>
              <UserPlus />
              Add member
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingState />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="w-[50px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map(member => {
                const isCurrentUser = member.userId === currentUserId;
                const canModify = canManage && member.role !== 'OWNER' && !isCurrentUser;

                return (
                  <TableRow key={member.userId}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {member.email}
                        {isCurrentUser && (
                          <Badge variant="outline" className="text-xs">
                            You
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {canModify ? (
                        <Select
                          value={member.role}
                          onValueChange={(role: 'ADMIN' | 'MEMBER') => void changeRole(member.userId, role)}
                        >
                          <SelectTrigger className="w-[120px]" aria-label={`Role of ${member.email}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ADMIN">Admin</SelectItem>
                            <SelectItem value="MEMBER">Member</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge className="capitalize" variant={ROLE_BADGE[member.role]}>
                          {member.role.toLowerCase()}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {canModify && (
                        <Button
                          variant="destructiveGhost"
                          size="sm"
                          aria-label={`Remove ${member.email}`}
                          onClick={() => setRemoving(member)}
                        >
                          <UserMinus />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <FormDialog open={adding} onClose={() => setAdding(false)} hidden={isPrompting}>
        <AddMemberForm
          projectId={projectId}
          onAdded={() => {
            setAdding(false);
            refresh();
          }}
        />
      </FormDialog>
      <FormDialog open={removing !== null} onClose={() => setRemoving(null)} hidden={isPrompting}>
        {removing && (
          <RemoveMemberForm
            projectId={projectId}
            member={removing}
            onRemoved={() => {
              setRemoving(null);
              refresh();
            }}
          />
        )}
      </FormDialog>
    </Card>
  );
}

function RemoveMemberForm({
  projectId,
  member,
  onRemoved,
}: {
  projectId: string;
  member: MemberWithEmail;
  onRemoved: () => void;
}) {
  const request = useRequest();

  const remove = () =>
    request.send(async () => {
      await network.fetch('DELETE', `/projects/${projectId}/members/${member.userId}`);
      toast.success('Member removed');
      onRemoved();
    }, 'Couldn’t remove that member. Try again.');

  return (
    <FormDialogBody
      icon={UserMinus}
      variant="destructive"
      title={`Remove ${member.email}?`}
      description="They lose access to this project immediately. Their Plunk account is not affected."
      onSubmit={remove}
      submitText="Remove member"
      busyText="Removing…"
      busy={request.isBusy}
    >
      {request.error && <FieldMessage error={request.error} />}
    </FormDialogBody>
  );
}

function AddMemberForm({projectId, onAdded}: {projectId: string; onAdded: () => void}) {
  const request = useRequest();
  const form = useForm<AddMemberInput, unknown, AddMemberValues>({
    resolver: zodResolver(MembershipSchemas.addMember),
    defaultValues: {email: '', role: 'MEMBER'},
  });

  const add = form.handleSubmit(async values => {
    await request.send(async () => {
      await network.fetch<void, typeof MembershipSchemas.addMember>('POST', `/projects/${projectId}/members`, values);
      toast.success('Member added');
      onAdded();
    }, 'Couldn’t add that member. Check the email address and try again.');
  });

  return (
    <Form {...form}>
      <FormDialogBody
        icon={UserPlus}
        title="Add a team member"
        description="They need a Plunk account first. Once added, they see this project when they sign in."
        onSubmit={add}
        submitText="Add member"
        busyText="Adding…"
        busy={request.isBusy}
      >
        <div className="grid gap-6">
          <FormField
            control={form.control}
            name="email"
            render={({field}) => (
              <FormItem className="space-y-1.5">
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoFocus
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="name@company.com"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="role"
            render={({field}) => (
              <FormItem className="space-y-1.5">
                <FormLabel asChild>
                  <span>Role</span>
                </FormLabel>
                <div role="radiogroup" aria-label="Role" className="grid gap-2">
                  {ROLE_CHOICES.map(choice => {
                    const selected = field.value === choice.value;
                    return (
                      <label
                        key={choice.value}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-neutral-900',
                          selected
                            ? 'border-neutral-900 bg-hover'
                            : 'border-neutral-200 hover:border-neutral-300 hover:bg-hover',
                        )}
                      >
                        <input
                          type="radio"
                          name={field.name}
                          value={choice.value}
                          checked={selected}
                          onChange={() => field.onChange(choice.value)}
                          className="sr-only"
                        />
                        <span
                          aria-hidden
                          className={cn(
                            'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                            selected ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-300 bg-white',
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full bg-white', !selected && 'hidden')} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-neutral-900">{choice.title}</span>
                          <span className="mt-0.5 block text-[13px] text-pretty text-neutral-500">
                            {choice.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          {request.error && <FieldMessage error={request.error} />}
        </div>
      </FormDialogBody>
    </Form>
  );
}
