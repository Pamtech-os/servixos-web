'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import EmployeesTab from '@/components/teams/EmployeesTab';
import SchedulingTab from '@/components/teams/SchedulingTab';
import TimeTrackingTab from '@/components/teams/TimeTrackingTab';
import TasksTab from '@/components/teams/TasksTab';
import CommunicationsTab from '@/components/teams/CommunicationsTab';
import { useAccess } from '@/hooks/permissions/use-access';

type TabDef = {
  value: string;
  label: string;
  visibleKey: keyof ReturnType<typeof useAccess>;
};

const TAB_DEFS: TabDef[] = [
  { value: 'employees', label: 'Employees', visibleKey: 'canViewEmployees' },
  { value: 'scheduling', label: 'Scheduling', visibleKey: 'canViewSchedules' },
  { value: 'time-tracking', label: 'Time Tracking', visibleKey: 'canViewTimeTracking' },
  { value: 'tasks', label: 'Tasks', visibleKey: 'canViewTasks' },
  { value: 'communications', label: 'Communications', visibleKey: 'canViewCommunications' },
];

const Teams = () => {
  const access = useAccess();

  // Only show tabs the user actually has access to — never show all while resolving
  const visibleTabs = TAB_DEFS.filter((t) => !!access[t.visibleKey]);

  // Default to the first visible tab; update when the visible set is first known
  const [activeTab, setActiveTab] = useState('');
  // Deep links such as /teams?tab=time-tracking (Back from a clock history) or
  // /teams?tab=tasks&task=<id>. Read through the router: on a client-side
  // navigation window.location still holds the previous page's URL while this renders.
  const searchParams = useSearchParams();
  const deepLink = { tab: searchParams.get('tab'), task: searchParams.get('task') };

  // Permissions refetch on focus, so a revoked tab must hand over to one still visible.
  const visibleKey = visibleTabs.map((t) => t.value).join(',');
  useEffect(() => {
    if (access.isResolving || visibleTabs.length === 0) return;
    setActiveTab((prev) => {
      const wanted = prev || deepLink.tab;
      const stillVisible = visibleTabs.some((t) => t.value === wanted);
      return stillVisible && wanted ? wanted : visibleTabs[0].value;
    });
  }, [access.isResolving, visibleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // A link to another tab while Teams is already open switches to it.
  useEffect(() => {
    if (!deepLink.tab || access.isResolving) return;
    if (visibleTabs.some((t) => t.value === deepLink.tab)) setActiveTab(deepLink.tab);
  }, [deepLink.tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the open tab in the URL so Back from a sub-page (or a reload) lands on it again.
  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    url.searchParams.delete('task');
    window.history.replaceState(null, '', url);
  };

  return (
    <div className='space-y-4 sm:space-y-6'>
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='font-display text-xl font-bold sm:text-2xl'>Teams</h1>
          <p className='text-sm text-muted-foreground'>
            Manage your team, schedules, tasks, and communications.
          </p>
        </div>
        {/* Conference Call button hidden for now; the call hooks and /calls page stay for its return. */}
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        {access.isResolving ? (
          <div className='space-y-4'>
            <div className='flex gap-2'>
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className='h-9 w-24 rounded-md' />
              ))}
            </div>
            <Skeleton className='h-64 w-full rounded-xl' />
          </div>
        ) : (
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className='w-full justify-start overflow-x-auto whitespace-nowrap [&::-webkit-scrollbar]:hidden [scrollbar-width:none]'>
              {visibleTabs.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value} className='shrink-0'>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value='employees'>
              <EmployeesTab />
            </TabsContent>
            <TabsContent value='scheduling'>
              <SchedulingTab />
            </TabsContent>
            <TabsContent value='time-tracking'>
              <TimeTrackingTab />
            </TabsContent>
            <TabsContent value='tasks'>
              <TasksTab initialTaskId={deepLink.task} />
            </TabsContent>
            <TabsContent value='communications'>
              <CommunicationsTab />
            </TabsContent>
          </Tabs>
        )}
      </motion.div>
    </div>
  );
};

export default Teams;
