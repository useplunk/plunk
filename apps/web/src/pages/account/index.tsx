import {useState} from 'react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import type {AuthMethod, Role} from '@plunk/db';
import {UserSchemas} from '@plunk/shared';
import type {AccountUser, ProjectWithRole} from '@plunk/types';
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  IconSpinner,
  Input,
  LoadingState,
} from '@plunk/ui';
import {LockKeyhole} from 'lucide-react';
import Link from 'next/link';
import {NextSeo} from 'next-seo';
import {toast} from 'sonner';
import {z} from 'zod';

import {
  AccountDialogShell,
  accountDialogClass,
  accountFieldClass,
  AccountRow,
  AccountRows,
  AccountSection,
} from '../../components/AccountSection';
import {Avatar} from '../../components/Avatar';
import {DashboardLayout} from '../../components/DashboardLayout';
import {FieldMessage} from '../../components/FieldMessage';
import {TwoFactorRows} from '../../components/TwoFactorSettings';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {network} from '../../lib/network';

const SIGN_IN_METHODS: Record<AuthMethod, string> = {
  PASSWORD: 'Email and password',
  GITHUB_OAUTH: 'GitHub',
  GOOGLE_OAUTH: 'Google',
  AUTHENTIK_OAUTH: 'Authentik',
};

const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
};

/**
 * The confirmation field is a client-side guard only, so it lives here rather than in the
 * shared schema the API parses.
 */
const changePasswordForm = UserSchemas.changePassword
  .extend({confirmPassword: z.string()})
  .refine(values => values.newPassword === values.confirmPassword, {
    message: 'Passwords don’t match',
    path: ['confirmPassword'],
  })
  .refine(values => values.newPassword !== values.currentPassword, {
    message: 'Choose a password different from your current one',
    path: ['newPassword'],
  });

type ChangePasswordForm = z.infer<typeof changePasswordForm>;

/**
 * What is standing between this user and account deletion, phrased for the danger zone.
 * The projects list above already names each project and role, so this only has to
 * summarise rather than repeat it.
 */
function blockingSummary(projects: ProjectWithRole[]): string {
  const owned = projects.filter(project => project.role === 'OWNER').length;
  const joined = projects.length - owned;

  const parts: string[] = [];
  if (owned > 0) {
    parts.push(`delete the ${owned === 1 ? 'project you own' : `${owned} projects you own`}`);
  }
  if (joined > 0) {
    parts.push(
      joined === 1
        ? 'ask an owner to remove you from the other one'
        : `ask an owner to remove you from the other ${joined}`,
    );
  }

  return `To delete your account, ${parts.join(', then ')}.`;
}

function IdentityHeader({user}: {user: AccountUser}) {
  const joined = new Date(user.createdAt).toLocaleDateString(undefined, {month: 'long', year: 'numeric'});

  return (
    <div className="flex items-center gap-4 pb-8">
      <Avatar seed={user.email} size={48} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-base font-semibold text-neutral-900">{user.email}</p>
          {user.emailVerificationRequired && <Badge variant="warning">Unverified</Badge>}
        </div>
        <p className="mt-0.5 text-sm text-neutral-500">
          Logs in with {SIGN_IN_METHODS[user.type]} <span className="text-neutral-300">·</span> Joined {joined}
        </p>
      </div>
    </div>
  );
}

const PASSWORD_FIELDS = [
  {name: 'currentPassword', label: 'Current password', autoComplete: 'current-password'},
  {name: 'newPassword', label: 'New password', autoComplete: 'new-password', hint: 'At least 6 characters.'},
  {name: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password'},
] as const;

function ChangePasswordDialog({open, onOpenChange}: {open: boolean; onOpenChange: (open: boolean) => void}) {
  const form = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordForm),
    defaultValues: {currentPassword: '', newPassword: '', confirmPassword: ''},
  });
  const submitting = form.formState.isSubmitting;

  const close = () => {
    form.reset();
    onOpenChange(false);
  };

  const onSubmit = async (values: ChangePasswordForm) => {
    try {
      await network.fetch<{success: boolean}, typeof UserSchemas.changePassword>('POST', '/users/@me/password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success('Password changed');
      close();
    } catch (error) {
      // Almost always a wrong current password, so the answer goes under that field.
      form.setError('currentPassword', {
        message: error instanceof Error ? error.message : 'Couldn’t change your password. Try again.',
      });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next && !submitting) close();
      }}
    >
      <DialogContent showCloseButton={false} className={accountDialogClass}>
        <Form {...form}>
          <AccountDialogShell
            icon={LockKeyhole}
            title="Change your password"
            description="You stay logged in on this and your other devices."
            onSubmit={() => void form.handleSubmit(onSubmit)()}
            footer={
              <>
                <Button type="button" variant="outline" onClick={close} disabled={submitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                  {submitting ? 'Saving…' : 'Change password'}
                </Button>
              </>
            }
          >
            <div className="grid gap-2">
              {PASSWORD_FIELDS.map(({name, label, autoComplete, ...rest}, index) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({field, fieldState}) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="flex h-5 items-center">{label}</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          autoComplete={autoComplete}
                          autoFocus={index === 0}
                          className={accountFieldClass}
                          {...field}
                          aria-invalid={!!fieldState.error}
                        />
                      </FormControl>
                      <FieldMessage error={fieldState.error?.message} hint={'hint' in rest ? rest.hint : undefined} />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </AccountDialogShell>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function Account() {
  const {data: user, mutate: mutateUser} = useUser();
  const {data: projects} = useProjects();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    setIsDeleting(true);

    try {
      await network.fetch('DELETE', '/users/@me');
      localStorage.removeItem('token');
      localStorage.removeItem('activeProjectId');
      await mutateUser(null, false);
      // A hard navigation, so no SWR state survives into the login page.
      window.location.href = '/auth/login';
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Couldn’t delete your account. Try again.');
      setShowDeleteDialog(false);
      setIsDeleting(false);
    }
  };

  if (!user || !projects) {
    return (
      <DashboardLayout>
        <LoadingState message="Loading your account…" />
      </DashboardLayout>
    );
  }

  const canDelete = projects.length === 0;
  const sortedProjects = [...projects].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <NextSeo title="Account" />
      <DashboardLayout>
        <div className="space-y-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900">Account</h1>
            <p className="text-neutral-500 mt-2">Your personal account, separate from any project</p>
          </div>

          <div className="max-w-4xl">
            <IdentityHeader user={user} />

            {/* Also the list the delete section refers to, which is why it carries the role. */}
            <AccountSection title="Projects" description="Projects you’re a member of, and your role in each.">
              <AccountRows>
                {sortedProjects.length > 0 ? (
                  sortedProjects.map(project => (
                    <AccountRow
                      key={project.id}
                      leading={
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-xs font-medium text-neutral-700">
                          {project.name.charAt(0).toUpperCase()}
                        </div>
                      }
                      title={project.name}
                      action={<span className="text-[13px] text-neutral-500">{ROLE_LABELS[project.role]}</span>}
                    />
                  ))
                ) : (
                  <AccountRow
                    title="No projects yet"
                    detail="Create one, or ask a teammate to invite you to theirs."
                    action={
                      <Button asChild variant="outline" size="sm">
                        <Link href="/projects/create">Create a project</Link>
                      </Button>
                    }
                  />
                )}
              </AccountRows>
            </AccountSection>

            {user.type === 'PASSWORD' && (
              <AccountSection title="Security" description="How you log in with your email address.">
                <AccountRows>
                  <AccountRow
                    title="Password"
                    detail="Changing it keeps you logged in on your devices."
                    action={
                      <Button type="button" variant="outline" size="sm" onClick={() => setShowPasswordDialog(true)}>
                        Change password
                      </Button>
                    }
                  />
                  <TwoFactorRows email={user.email} />
                </AccountRows>
              </AccountSection>
            )}

            <AccountSection title="Danger zone" description="Actions here can’t be undone.">
              <AccountRows>
                <AccountRow
                  title="Delete account"
                  detail={
                    canDelete ? 'You aren’t in any project, so nothing else is affected.' : blockingSummary(projects)
                  }
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canDelete}
                      onClick={() => setShowDeleteDialog(true)}
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                      Delete
                    </Button>
                  }
                />
              </AccountRows>
            </AccountSection>
          </div>
        </div>

        <ChangePasswordDialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog} />
        <ConfirmDialog
          open={showDeleteDialog}
          onOpenChange={setShowDeleteDialog}
          onConfirm={handleDeleteAccount}
          title="Delete your account?"
          description={`This permanently deletes ${user.email}. It can’t be undone, and you’d need to sign up again to use Plunk.`}
          confirmPhrase="DELETE"
          confirmText="Delete account"
          loadingText="Deleting…"
          variant="destructive"
          status={isDeleting ? 'loading' : 'idle'}
        />
      </DashboardLayout>
    </>
  );
}
