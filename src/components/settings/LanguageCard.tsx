'use client';

import { Languages, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useChangeLanguageMutation } from '@/hooks/mutations/use-language';
import { useI18n } from '@/i18n/I18nProvider';
import { isLanguage, LANGUAGES } from '@/i18n/languages';

/** Per-user language picker: the whole app switches as soon as one is chosen. */
const LanguageCard = () => {
  const { language, t } = useI18n();
  const changeLanguage = useChangeLanguageMutation();

  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <Languages size={18} /> {t('language.title')}
        </CardTitle>
        <CardDescription>{t('language.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className='max-w-xs space-y-2'>
          <Label htmlFor='app-language'>{t('language.label')}</Label>
          <div className='flex items-center gap-2'>
            <Select
              value={language}
              onValueChange={(value) => {
                if (isLanguage(value) && value !== language) changeLanguage.mutate(value);
              }}
              disabled={changeLanguage.isPending}
            >
              <SelectTrigger id='app-language'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((option) => (
                  // Each name in its own language, so anyone can find theirs
                  <SelectItem
                    key={option.code}
                    value={option.code}
                    lang={option.code}
                    dir={option.dir}
                  >
                    {option.nativeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {changeLanguage.isPending && (
              <Loader2 size={16} className='animate-spin text-muted-foreground' />
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default LanguageCard;
