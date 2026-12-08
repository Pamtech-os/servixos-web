import { MailCheck, MailWarning } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { RequestEmailStatus } from '@/lib/api-client';

const EmailStatusBadge = ({
  status,
  className,
}: {
  status?: RequestEmailStatus;
  className?: string;
}) => {
  if (!status) return null;
  const confirmed = status === 'confirmed';
  return (
    <Badge
      variant='outline'
      className={cn(
        'gap-1 text-xs font-medium',
        confirmed
          ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
        className
      )}
    >
      {confirmed ? <MailCheck size={12} /> : <MailWarning size={12} />}
      {confirmed ? 'Email confirmed' : 'Email not confirmed'}
    </Badge>
  );
};

export default EmailStatusBadge;
