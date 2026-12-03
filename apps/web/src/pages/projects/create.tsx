import {zodResolver} from '@hookform/resolvers/zod';
import type {Project} from '@plunk/db';
import {ProjectSchemas} from '@plunk/shared';
import {Button, Form, FormControl, FormField, FormItem, FormLabel, IconSpinner, Input} from '@plunk/ui';
import {NextSeo} from 'next-seo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useState} from 'react';
import {useForm} from 'react-hook-form';
import type {z} from 'zod';

import {AuthFieldRow, authInputClassName, AuthLayout, quietLinkClassName} from '../../components/auth/AuthLayout';
import {FieldMessage} from '../../components/FieldMessage';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useLogout} from '../../lib/hooks/useLogout';
import {useProjects} from '../../lib/hooks/useProject';
import {network} from '../../lib/network';

type CreateValues = z.infer<typeof ProjectSchemas.create>;

export default function CreateProject() {
  const {data: projects, mutate: projectsMutate} = useProjects();
  const {setActiveProject} = useActiveProject();
  const router = useRouter();
  const logout = useLogout();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const form = useForm<CreateValues>({
    resolver: zodResolver(ProjectSchemas.create),
    defaultValues: {name: ''},
  });

  async function onSubmit(values: CreateValues) {
    try {
      const newProject = await network.fetch<Project, typeof ProjectSchemas.create>(
        'POST',
        '/users/@me/projects',
        values,
      );
      await projectsMutate();
      setActiveProject(newProject);
      await router.push('/onboarding');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    }
  }

  const hasProjects = (projects?.length ?? 0) > 0;

  return (
    <>
      <NextSeo title="Create project" />
      <AuthLayout
        title={hasProjects ? 'Create a project' : 'Create your first project'}
        description="A project has its own contacts, templates and campaigns. Most teams need only one."
        footer={
          // Without a project the sidebar never renders, so this is a zero-project user's only
          // route to their account or to logging out.
          <nav className="flex items-center gap-3 text-sm">
            {hasProjects && (
              <>
                <Link href="/" className={quietLinkClassName}>
                  Back to dashboard
                </Link>
                <span aria-hidden className="text-neutral-300">
                  ·
                </span>
              </>
            )}
            <Link href="/account" className={quietLinkClassName}>
              Account
            </Link>
            <span aria-hidden className="text-neutral-300">
              ·
            </span>
            <button type="button" onClick={() => void logout()} className={quietLinkClassName}>
              Log out
            </button>
          </nav>
        }
      >
        <Form {...form}>
          <form
            noValidate
            onSubmit={e => {
              e.preventDefault();
              void form.handleSubmit(onSubmit)(e);
            }}
          >
            <FormField
              control={form.control}
              name="name"
              render={({field, fieldState}) => (
                <FormItem className="space-y-1.5">
                  <AuthFieldRow label={<FormLabel>Project name</FormLabel>} />
                  <FormControl>
                    <Input
                      placeholder="Northwind Coffee"
                      autoComplete="off"
                      className={authInputClassName}
                      autoFocus
                      {...field}
                      onChange={e => {
                        field.onChange(e);
                        setErrorMessage(null);
                      }}
                      aria-invalid={!!fieldState.error || errorMessage !== null}
                    />
                  </FormControl>
                  <FieldMessage
                    error={
                      fieldState.error
                        ? field.value
                          ? (fieldState.error.message ?? 'Use a shorter name')
                          : 'Give your project a name'
                        : errorMessage
                    }
                    hint="Usually your company or product. You can change it later."
                  />
                </FormItem>
              )}
            />

            <Button type="submit" className="mt-3 h-10 w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <>
                  <IconSpinner size="sm" />
                  Creating…
                </>
              ) : (
                'Create project'
              )}
            </Button>
          </form>
        </Form>

        <p className="mt-6 text-center text-sm text-balance text-neutral-500">
          Joining a team instead? Ask an admin to invite you from Settings → Team.
        </p>
      </AuthLayout>
    </>
  );
}
