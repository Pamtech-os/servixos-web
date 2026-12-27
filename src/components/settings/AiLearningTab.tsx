'use client';

import type { TranslationKey } from '@/i18n/translate';
import { useT } from '@/i18n/I18nProvider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import LearningModeSwitch from '@/components/learning/LearningModeSwitch';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useLearningPreferences } from '@/hooks/queries/use-learning';
import { useUpdateLearningPreferences } from '@/hooks/mutations/use-learning';
import type { BusinessExperience } from '@/lib/api-client';

const PREFER_NOT_TO_SAY = 'unset';

const EXPERIENCE_OPTIONS: { value: BusinessExperience; label: TranslationKey }[] = [
  { value: 'new', label: 'learn.expNew' },
  { value: 'growing', label: 'learn.expGrowing' },
  { value: 'experienced', label: 'learn.expExperienced' },
];

const AiLearningTab = () => {
  const t = useT();
  const { data, isLoading } = useLearningPreferences();
  const update = useUpdateLearningPreferences();

  const handleExperienceChange = (value: string) => {
    const experience = value === PREFER_NOT_TO_SAY ? null : (value as BusinessExperience);
    update.mutate(
      { experience },
      {
        onError: (err) =>
          toast.error(t('learn.prefFailed'), { description: getApiErrorMessage(err) }),
      }
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('learn.settingsTitle')}</CardTitle>
        <CardDescription>
          {t('learn.settingsBody')}
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-6'>
        <div className='space-y-2'>
          <Label>{t('learn.howHelp')}</Label>
          {isLoading ? <Skeleton className='h-8 w-72 rounded-full' /> : <LearningModeSwitch showHelper />}
        </div>

        <Separator />

        <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='space-y-0.5'>
            <Label htmlFor='learning-experience'>{t('learn.aboutYou')}</Label>
            <p className='text-sm text-muted-foreground'>
              {t('learn.aboutYouHelp')}
            </p>
          </div>
          {isLoading ? (
            <Skeleton className='h-10 w-full sm:w-64' />
          ) : (
            <Select
              value={data?.experience ?? PREFER_NOT_TO_SAY}
              onValueChange={handleExperienceChange}
            >
              <SelectTrigger id='learning-experience' className='w-full sm:w-64'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPERIENCE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {t(option.label)}
                  </SelectItem>
                ))}
                <SelectItem value={PREFER_NOT_TO_SAY}>{t('learn.preferNot')}</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default AiLearningTab;
