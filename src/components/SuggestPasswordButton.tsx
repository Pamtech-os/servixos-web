'use client';

import { useT } from '@/i18n/I18nProvider';
import { Wand2 } from 'lucide-react';

import { toast } from '@/components/ui/sonner';
import { generateStrongPassword } from '@/lib/password-generator';
import { cn } from '@/lib/utils';

type SuggestPasswordButtonProps = {
  onSuggest: (password: string) => void;
  disabled?: boolean;
  className?: string;
};

const SuggestPasswordButton = ({ onSuggest, disabled, className }: SuggestPasswordButtonProps) => {
  const t = useT();
  const handleClick = async () => {
    const password = generateStrongPassword();
    onSuggest(password);
    try {
      await navigator.clipboard.writeText(password);
      toast.success(t('twoFactor.suggestedCopied'), {
        description: t('twoFactor.saveInManager'),
      });
    } catch {
      toast.success(t('twoFactor.suggested'), {
        description: t('twoFactor.copyAndSave'),
      });
    }
  };

  return (
    <button
      type='button'
      onClick={handleClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:pointer-events-none disabled:opacity-50',
        className
      )}
    >
      <Wand2 size={12} /> {t('twoFactor.suggest')}
    </button>
  );
};

export default SuggestPasswordButton;
