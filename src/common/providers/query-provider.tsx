'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type PropsWithChildren } from 'react';
import { toast } from '@/components/ui/sonner';
import { NetworkOfflineError } from '@/common/network/http-client';

// Not imported from the hooks: the provider must not depend on feature modules.
const PLAN_USAGE_KEY = 'subscription-usage';

function createQueryClient() {
  const client: QueryClient = new QueryClient({
    // Creates, deletes, accepted bookings and plan changes all move the plan counts, and some
    // happen outside a hook (the AI panel). Refetching only touches a usage query on screen.
    mutationCache: new MutationCache({
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: [PLAN_USAGE_KEY] });
      },
    }),
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof NetworkOfflineError) {
          toast.error('You are offline', {
            description: 'Reconnect to the internet to refresh live data.',
          });
          return;
        }

        // if (error instanceof RequestTimeoutError) {
        //   toast.error('Network timeout', {
        //     description: 'The network is slow. Please try again in a moment.',
        //   });
        //   return;
        // }

        // toast.error('Something went wrong', {
        //   description: 'We could not load fresh data. Please try again.',
        // });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 300_000,
        retry: 0,
        refetchOnWindowFocus: false,
        networkMode: 'offlineFirst',
      },
      mutations: {
        retry: 0,
        networkMode: 'offlineFirst',
      },
    },
  });
  return client;
}

export function AppQueryProvider({ children }: PropsWithChildren) {
  const [queryClient] = useState(createQueryClient);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
