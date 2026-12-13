import type {ProjectRecord, ProjectWithRole} from '@plunk/types';
import {createContext, type ReactNode, use, useEffect, useState} from 'react';
import {useSWRConfig} from 'swr';

import {getActiveProjectId, pickActiveProject, storeActiveProjectId} from '../activeProject';
import {useProjects} from '../hooks/useProject';
import {clearRecentPages} from '../recentPages';

interface ActiveProjectContextValue {
  activeProject: ProjectWithRole | null;
  setActiveProject: (project: {id: string}) => void;
  /** Puts a saved project into the list, without fetching everything again as a switch does. */
  updateProject: (project: ProjectRecord) => void;
  availableProjects: ProjectWithRole[];
}

const ActiveProjectContext = createContext<ActiveProjectContextValue | undefined>(undefined);

const NO_PROJECTS: ProjectWithRole[] = [];

// What belongs to the user or the instance stays loaded when the project changes. Keys under
// /users/@me that are about one project name it, so keeping them is safe too.
const isAccountKey = (key: unknown) => key === '/config' || (typeof key === 'string' && key.startsWith('/users/@me'));

export function ActiveProjectProvider({children}: {children: ReactNode}) {
  const {data: projects = NO_PROJECTS, mutate: mutateProjects} = useProjects();
  const {mutate} = useSWRConfig();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const choice = pickActiveProject(projects, selectedId ?? getActiveProjectId());
  const activeProject = choice?.project ?? null;
  const unstoredId = choice?.persist ? choice.project.id : null;

  useEffect(() => {
    if (!unstoredId) return;

    storeActiveProjectId(unstoredId);
    // Pages mount and fetch before this effect runs, so on a fresh session (e.g. after signing
    // out and back in) their requests went out without X-Project-Id, or with a stale one, and failed.
    // SWR does not retry errors here, so fetch everything again now that the id is stored.
    void mutate(() => true);
  }, [unstoredId, mutate]);

  const setActiveProject = (project: {id: string}) => {
    storeActiveProjectId(project.id);
    setSelectedId(project.id);
    // Recents point at the previous project's contacts and campaigns, which this one can't open.
    clearRecentPages();

    // Project-scoped keys don't name the project, so what they hold is the previous one's.
    void mutate(key => !isAccountKey(key), undefined, {revalidate: true});
  };

  const updateProject = (project: ProjectRecord) => {
    void mutateProjects(current => current?.map(p => (p.id === project.id ? {...p, ...project} : p)), {
      revalidate: false,
    });
  };

  return (
    <ActiveProjectContext.Provider
      value={{activeProject, setActiveProject, updateProject, availableProjects: projects}}
    >
      {children}
    </ActiveProjectContext.Provider>
  );
}

export function useActiveProject() {
  const context = use(ActiveProjectContext);
  if (context === undefined) {
    throw new Error('useActiveProject must be used within an ActiveProjectProvider');
  }
  return context;
}
