import {useState} from 'react';
import useSWR from 'swr';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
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
  IconSpinner,
  cn,
} from '@plunk/ui';
import {MembershipSchemas} from '@plunk/shared';
import {MoreVertical, Trash2, UserMinus, UserPlus} from 'lucide-react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import type {z} from 'zod';
import {network} from '../lib/network';
import {AccountDialogShell, accountDialogClass} from './AccountSection';
import {StatusMessage} from './StatusMessage';
import {isStepUpCancelled, useStepUp} from './StepUpDialog';

interface Member {
  userId: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
}

interface TeamSettingsProps {
  projectId: string;
  currentUserRole: 'OWNER' | 'ADMIN' | 'MEMBER';
  currentUserId: string;
}

type AddMemberForm = z.infer<typeof MembershipSchemas.addMember>;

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

export function TeamSettings({projectId, currentUserRole, currentUserId}: TeamSettingsProps) {
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<Member | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept apart from the page message so an add failure shows in the dialog, not behind it.
  const [addError, setAddError] = useState<string | null>(null);
  // Team changes need a fresh second factor when the user has one.
  const {run, prompt, prompting} = useStepUp();
  const [success, setSuccess] = useState<string | null>(null);

  const {data, mutate, isLoading} = useSWR<{success: boolean; data: Member[]}>(
    projectId ? `/projects/${projectId}/members` : null,
    {revalidateOnFocus: false},
  );

  const members = data?.data || [];
  const canManageMembers = currentUserRole === 'OWNER' || currentUserRole === 'ADMIN';

  const form = useForm<AddMemberForm>({
    resolver: zodResolver(MembershipSchemas.addMember),
    defaultValues: {
      email: '',
      role: 'MEMBER',
    },
  });

  const handleAddMember = async (values: AddMemberForm) => {
    setIsSubmitting(true);
    setAddError(null);
    setSuccess(null);

    try {
      await run(() =>
        network.fetch<void, typeof MembershipSchemas.addMember>('POST', `/projects/${projectId}/members`, values),
      );
      setSuccess('Member added');
      await mutate();
      form.reset();
      setShowAddDialog(false);

      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      if (isStepUpCancelled(err)) return;
      setAddError(
        err instanceof Error ? err.message : 'Couldn’t add that member. Check the email address and try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove) return;

    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await run(() => network.fetch('DELETE', `/projects/${projectId}/members/${memberToRemove.userId}`));
      setSuccess('Member removed');
      await mutate();
      setMemberToRemove(null);

      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      if (isStepUpCancelled(err)) return;
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Couldn’t remove that member. Try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: 'ADMIN' | 'MEMBER') => {
    setError(null);
    setSuccess(null);

    try {
      await run(() =>
        network.fetch<void, typeof MembershipSchemas.updateRole>('PATCH', `/projects/${projectId}/members/${userId}`, {
          role: newRole,
        }),
      );
      setSuccess('Role updated');
      await mutate();

      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      if (isStepUpCancelled(err)) return;
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Couldn’t change that role. Try again.');
      }
    }
  };

  const getRoleBadgeVariant = (role: Member['role']) => {
    switch (role) {
      case 'OWNER':
        return 'default';
      case 'ADMIN':
        return 'secondary';
      case 'MEMBER':
        return 'outline';
      default:
        return 'outline';
    }
  };

  return (
    <div className="space-y-6">
      <StatusMessage success={success} error={error} />

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Team members</CardTitle>
            </div>
            {canManageMembers && (
              <Button
                onClick={() => {
                  setAddError(null);
                  form.reset();
                  setShowAddDialog(true);
                }}
              >
                <UserPlus className="mr-2 h-4 w-4" />
                Add member
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <IconSpinner />
            </div>
          ) : members.length === 0 ? (
            <div className="py-8 text-center text-sm text-neutral-500">No members found</div>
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
                  const isOwner = member.role === 'OWNER';
                  const canModify = canManageMembers && !isOwner && !isCurrentUser;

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
                            onValueChange={value => handleUpdateRole(member.userId, value as 'ADMIN' | 'MEMBER')}
                          >
                            <SelectTrigger className="w-[120px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="ADMIN">Admin</SelectItem>
                              <SelectItem value="MEMBER">Member</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge className={'capitalize'} variant={getRoleBadgeVariant(member.role)}>
                            {member.role.toLowerCase()}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {canModify && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                className="text-red-600 focus:text-red-600"
                                onClick={() => setMemberToRemove(member)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={showAddDialog}
        onOpenChange={open => {
          if (!open) {
            setAddError(null);
          }
          setShowAddDialog(open);
        }}
      >
        <DialogContent showCloseButton={false} className={cn(accountDialogClass, prompting && 'invisible')}>
          <Form {...form}>
            <AccountDialogShell
              icon={UserPlus}
              title="Add a team member"
              description="They need a Plunk account first. Once added, they see this project when they sign in."
              onSubmit={() => void form.handleSubmit(handleAddMember)()}
              footer={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setAddError(null);
                      setShowAddDialog(false);
                    }}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                    {isSubmitting ? 'Adding…' : 'Add member'}
                  </Button>
                </>
              }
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
                                  ? 'border-neutral-900 bg-neutral-50'
                                  : 'border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50',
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
                {addError && (
                  <p role="alert" className="text-sm text-red-600">
                    {addError}
                  </p>
                )}
              </div>
            </AccountDialogShell>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!memberToRemove}
        onOpenChange={open => !open && setMemberToRemove(null)}
        onConfirm={handleRemoveMember}
        title={`Remove ${memberToRemove?.email}?`}
        description="They lose access to this project immediately. Their Plunk account is not affected."
        icon={UserMinus}
        confirmText="Remove member"
        loadingText="Removing…"
        variant="destructive"
      />
      {prompt}
    </div>
  );
}
