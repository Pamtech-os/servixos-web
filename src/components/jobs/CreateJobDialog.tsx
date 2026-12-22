'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PriceInput } from '@/components/ui/price-input';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage, isPlanLimitReached } from '@/common/network/http-client';
import { useCreateJob } from '@/hooks/mutations/use-jobs';
import { useMoney } from '@/hooks/use-money';
import type { Client } from '@/lib/api-client';

import { useT } from '@/i18n/I18nProvider';
interface CreateJobDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientList: Client[];
}

export default function CreateJobDialog({ open, onOpenChange, clientList }: CreateJobDialogProps) {
  const money = useMoney();
  const t = useT();
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formClientId, setFormClientId] = useState('');
  const [formDate, setFormDate] = useState<Date>(new Date());
  const [formPrice, setFormPrice] = useState(0);
  const [formLocation, setFormLocation] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const createJob = useCreateJob();

  const resetForm = () => {
    setFormTitle('');
    setFormDescription('');
    setFormClientId('');
    setFormDate(new Date());
    setFormPrice(0);
    setFormLocation('');
    setFormNotes('');
  };

  const handleCreate = () => {
    if (!formTitle.trim() || !formClientId) {
      toast.error(t('createJob.validation'), { description: t('createJob.required') });
      return;
    }
    createJob.mutate(
      {
        clientId: formClientId,
        title: formTitle,
        description: formDescription || undefined,
        scheduledDate: formDate.toISOString(),
        location: formLocation || undefined,
        price: formPrice || undefined,
        notes: formNotes || undefined,
      },
      {
        onSuccess: () => {
          toast.success(t('createJob.created'), {
            description: t('createJob.createdDescription', { title: formTitle }),
          });
          onOpenChange(false);
          resetForm();
        },
        onError: (err) => {
          if (isPlanLimitReached(err)) return;
          toast.error(t('createJob.failed'), { description: getApiErrorMessage(err) });
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) resetForm();
      }}
    >
      <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{t('createJob.title')}</DialogTitle>
          <DialogDescription>{t('createJob.description')}</DialogDescription>
        </DialogHeader>
        <div className='space-y-4 py-2'>
          <div className='space-y-1.5'>
            <Label>{t('createJob.titleLabel')}</Label>
            <Input
              placeholder={t('createJob.titlePlaceholder')}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label>{t('createJob.client')}</Label>
            <Select value={formClientId} onValueChange={setFormClientId}>
              <SelectTrigger>
                <SelectValue placeholder={t('createJob.selectClient')} />
              </SelectTrigger>
              <SelectContent>
                {clientList.map((c) => (
                  <SelectItem key={c._id} value={c._id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className='space-y-1.5'>
            <Label>{t('createJob.descriptionLabel')}</Label>
            <Textarea
              placeholder={t('createJob.descriptionPlaceholder')}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
            />
          </div>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label>{t('createJob.date')}</Label>
              <DatePicker value={formDate} onChange={(d) => d && setFormDate(d)} />
            </div>
            <div className='space-y-1.5'>
              <Label>{t('createJob.price', { symbol: money.symbol })}</Label>
              <PriceInput value={formPrice} onChange={setFormPrice} placeholder='0' />
            </div>
          </div>
          <div className='space-y-1.5'>
            <Label>{t('createJob.location')}</Label>
            <Input
              placeholder={t('createJob.locationPlaceholder')}
              value={formLocation}
              onChange={(e) => setFormLocation(e.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label>{t('createJob.notes')}</Label>
            <Textarea
              placeholder={t('createJob.notesPlaceholder')}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => {
              onOpenChange(false);
              resetForm();
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button onClick={handleCreate} disabled={createJob.isPending}>
            {createJob.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
            {t('createJob.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
