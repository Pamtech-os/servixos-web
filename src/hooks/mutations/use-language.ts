'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/sonner';
import { settings } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { ME_KEY } from '@/hooks/queries/use-me';
import { useI18n } from '@/i18n/I18nProvider';
import type { Language } from '@/i18n/languages';

/**
 * Switches the app to `language` straight away, then saves it on the account
 * so it follows the user to other devices. Switches back if the save fails.
 */
export function useChangeLanguageMutation() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();
  const { language: current, setLanguage, t } = useI18n();

  return useMutation({
    mutationFn: (language: Language) => settings.updateLanguage(businessId, language),
    onMutate: (language) => {
      setLanguage(language);
      return { previous: current };
    },
    onError: (_err, _language, context) => {
      if (context) setLanguage(context.previous);
      toast.error(t('language.failed'));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [ME_KEY] }),
  });
}
