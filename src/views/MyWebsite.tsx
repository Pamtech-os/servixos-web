'use client';

import { useI18n, useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { rich } from '@/i18n/rich';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Globe,
  Edit3,
  Eye,
  Palette,
  Type,
  Layout,
  Sparkles,
  Save,
  ExternalLink,
  FileText,
  CalendarIcon,
  User,
  Mail,
  Phone,
  Wrench,
  ClipboardList,
  Loader2,
  Upload,
  ImageIcon,
  Images,
  ChevronDown,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/sonner';
import ConfirmModal from '@/components/ConfirmModal';
import WebsitePhotosEditor from '@/components/website/WebsitePhotosEditor';
import WebsiteSavedNotice, { type SavedNotice } from '@/components/website/WebsiteSavedNotice';
import BookingServiceOptionsEditor, {
  serviceOptionsProblem,
} from '@/components/website/BookingServiceOptionsEditor';
import { useAuth } from '@/contexts/AuthContext';
import { useWebsiteConfig } from '@/hooks/queries/use-website';
import {
  useSaveBookingFormMutation,
  useSaveDesignMutation,
  useSaveContentMutation,
  usePublishWebsiteMutation,
  useUploadLogoMutation,
  useCreatePreviewLinkMutation,
  WEBSITE_SAVE_KEY,
} from '@/hooks/mutations/use-website';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { getApiErrorMessage } from '@/common/network/http-client';
import type {
  WebsiteBookingFieldKey,
  WebsiteAiContent,
  WebsiteBookingServiceOption,
} from '@/lib/api-client';
import type { LucideIcon } from 'lucide-react';
import { SITE_TEMPLATES, resolveTemplate, type SiteTemplate } from '@/lib/website/site-templates';
import { nameKey } from '@/lib/website/site-images';

// ─── Types ────────────────────────────────────────────────────────────────────

interface BookingField {
  id: WebsiteBookingFieldKey;
  label: string;
  type: 'text' | 'email' | 'tel' | 'textarea' | 'date' | 'select';
  placeholder: string;
  required: boolean;
  icon: LucideIcon;
}

interface SectionContents {
  hero: { headline: string; subheadline: string; ctaText: string };
  services: string; // comma-separated names
  about: { title: string; body: string };
  contact: string; // callToAction text
}

// ─── Constants ────────────────────────────────────────────────────────────────

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'servixos.com';
/** Longest Preview waits for a save in flight; past it the preview opens anyway. */
const PREVIEW_SAVE_WAIT_MS = 15_000;

const FIELD_META: Record<WebsiteBookingFieldKey, { type: BookingField['type']; icon: LucideIcon }> = {
  clientName: { type: 'text', icon: User },
  clientEmail: { type: 'email', icon: Mail },
  clientPhone: { type: 'tel', icon: Phone },
  service: { type: 'select', icon: Wrench },
  requestedDate: { type: 'date', icon: CalendarIcon },
  requestedEndDate: { type: 'date', icon: CalendarIcon },
  message: { type: 'textarea', icon: ClipboardList },
};

const DEFAULT_BOOKING_FIELDS: BookingField[] = [
  { id: 'clientName', label: 'Full Name', type: 'text', placeholder: 'John Doe', required: true, icon: User },
  { id: 'clientEmail', label: 'Email Address', type: 'email', placeholder: 'john@example.com', required: true, icon: Mail },
  { id: 'clientPhone', label: 'Phone Number', type: 'tel', placeholder: '+1 (555) 000-0000', required: false, icon: Phone },
  { id: 'service', label: 'Service Required', type: 'select', placeholder: 'Select a service', required: true, icon: Wrench },
  { id: 'requestedDate', label: 'Start Date', type: 'date', placeholder: 'Select start date', required: true, icon: CalendarIcon },
  { id: 'requestedEndDate', label: 'End Date', type: 'date', placeholder: 'Select end date', required: false, icon: CalendarIcon },
  { id: 'message', label: 'Job Details', type: 'textarea', placeholder: 'Describe what you need done...', required: false, icon: ClipboardList },
];

const websiteSections: Array<{ id: keyof SectionContents; label: TranslationKey; icon: LucideIcon }> = [
  { id: 'hero', label: 'website.secHero', icon: Layout },
  { id: 'services', label: 'website.secServices', icon: FileText },
  { id: 'about', label: 'website.secAbout', icon: Edit3 },
  { id: 'contact', label: 'website.secContact', icon: Globe },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildSectionContents(aiContent?: WebsiteAiContent): SectionContents {
  return {
    hero: {
      headline: aiContent?.hero.headline ?? '',
      subheadline: aiContent?.hero.subheadline ?? '',
      ctaText: aiContent?.hero.ctaText ?? 'Book a Service',
    },
    services: aiContent?.services?.map((s) => s.name).join(', ') ?? '',
    about: {
      title: aiContent?.about.title ?? '',
      body: aiContent?.about.body ?? '',
    },
    contact: aiContent?.contact.callToAction ?? '',
  };
}

function getSectionDisplayText(
  id: keyof SectionContents,
  contents: SectionContents,
  t: ReturnType<typeof useT>
): string {
  switch (id) {
    case 'hero':
      return contents.hero.headline
        ? `${contents.hero.headline} — ${contents.hero.subheadline}`
        : t('website.heroEmpty');
    case 'services':
      return contents.services || t('website.servicesEmpty');
    case 'about':
      return contents.about.body || t('website.aboutEmpty');
    case 'contact':
      return contents.contact || t('website.contactEmpty');
  }
}

function parseServiceNames(csv: string): string[] {
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Service photos the API will delete because their service is no longer in `nextNames`. O(n + m). */
function servicePhotosToDrop(photoServiceNames: string[], nextNames: string[]): string[] {
  const kept = new Set(nextNames.map(nameKey));
  return photoServiceNames.filter((name) => !kept.has(nameKey(name)));
}

function buildBookingFields(
  apiFields?: Array<{ key: WebsiteBookingFieldKey; label: string; placeholder?: string; required: boolean }>,
): BookingField[] {
  if (!apiFields?.length) return DEFAULT_BOOKING_FIELDS;
  return apiFields.map((f) => ({
    id: f.key,
    label: f.label,
    type: FIELD_META[f.key].type,
    placeholder: f.placeholder ?? '',
    required: f.required,
    icon: FIELD_META[f.key].icon,
  }));
}

// ─── Component ────────────────────────────────────────────────────────────────

const MyWebsite = () => {
  const { t, language } = useI18n();
  const { auth } = useAuth();
  const { data: websiteData, isLoading, isError } = useWebsiteConfig();
  const saveBookingForm = useSaveBookingFormMutation();
  const saveDesign = useSaveDesignMutation();
  const saveContent = useSaveContentMutation();
  const publishWebsite = usePublishWebsiteMutation();
  const uploadLogo = useUploadLogoMutation();
  const createPreviewLink = useCreatePreviewLinkMutation();
  const queryClient = useQueryClient();

  const [savedNotice, setSavedNotice] = useState<SavedNotice | null>(null);
  const announceSaved = (title: string) => setSavedNotice({ title, at: Date.now() });
  const websiteUrl = websiteData?.subdomain
    ? `${websiteData.subdomain}.${ROOT_DOMAIN}`
    : auth.user?.subdomain
      ? `${auth.user.subdomain}.${ROOT_DOMAIN}`
      : null;

  const [initialized, setInitialized] = useState(false);
  const [editingSection, setEditingSection] = useState<keyof SectionContents | null>(null);
  const [sectionContents, setSectionContents] = useState<SectionContents>(buildSectionContents());
  const [primaryColor, setPrimaryColor] = useState('#3B82F6');
  const [secondaryColor, setSecondaryColor] = useState('#8B5CF6');
  const [fontFamily, setFontFamily] = useState('Inter');
  const [template, setTemplate] = useState<SiteTemplate>('classic');
  const [logoUrl, setLogoUrl] = useState<string | undefined>(undefined);
  const [photosAtRisk, setPhotosAtRisk] = useState<string[]>([]);

  const [bookingFields, setBookingFields] = useState<BookingField[]>(DEFAULT_BOOKING_FIELDS);
  const [serviceOptions, setServiceOptions] = useState<WebsiteBookingServiceOption[]>([]);
  const [bookingTitle, setBookingTitle] = useState('Book a Service');
  const [bookingDescription, setBookingDescription] = useState(
    "Fill out the form below to request a service. We'll get back to you within 24 hours.",
  );

  useEffect(() => {
    if (!websiteData || initialized) return;
    setPrimaryColor(websiteData.colorPrimary);
    setSecondaryColor(websiteData.colorSecondary);
    setFontFamily(websiteData.font);
    setTemplate(resolveTemplate(websiteData.template));
    setLogoUrl(websiteData.logoUrl);
    setSectionContents(buildSectionContents(websiteData.aiContent));
    if (websiteData.bookingForm) {
      setBookingTitle(websiteData.bookingForm.title);
      setBookingDescription(websiteData.bookingForm.description ?? '');
    }
    setBookingFields(buildBookingFields(websiteData.bookingForm?.fields));
    // Until the owner saves a list, the site offers the services from business setup.
    setServiceOptions(
      websiteData.bookingForm?.serviceOptions ??
        (websiteData.setupServices ?? []).map((name) => ({ name, enabled: true, sourceName: name }))
    );
    setInitialized(true);
  }, [websiteData, initialized]);

  // Preload all font options so the picker buttons render in their own typeface
  useEffect(() => {
    const fonts = ['Poppins', 'DM+Sans', 'Space+Grotesk', 'Nunito', 'Montserrat', 'Playfair+Display', 'Lato', 'Raleway'];
    const id = 'my-website-font-preload';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${fonts.map((f) => `family=${f}:wght@400;500;600;700`).join('&')}&display=swap`;
    document.head.appendChild(link);
  }, []);

  const handleSaveSection = async (sectionId: keyof SectionContents, confirmed = false) => {
    if (sectionId === 'services' && !confirmed) {
      const atRisk = servicePhotosToDrop(
        (websiteData?.photos?.services ?? []).map((p) => p.serviceName),
        parseServiceNames(sectionContents.services),
      );
      if (atRisk.length) {
        setPhotosAtRisk(atRisk);
        return;
      }
    }
    try {
      switch (sectionId) {
        case 'hero':
          await saveContent.mutateAsync({ hero: sectionContents.hero });
          break;
        case 'services':
          await saveContent.mutateAsync({
            services: parseServiceNames(sectionContents.services).map((name) => ({ name, description: '' })),
          });
          break;
        case 'about':
          await saveContent.mutateAsync({ about: sectionContents.about });
          break;
        case 'contact':
          await saveContent.mutateAsync({ contact: { callToAction: sectionContents.contact } });
          break;
      }
      setEditingSection(null);
      announceSaved(t('website.sectionSaved'));
    } catch (err) {
      toast.error(t('website.saveFailed'), { description: getApiErrorMessage(err) });
    }
  };

  // Leaving a section without saving puts its saved text back, so the page never shows edits
  // the live site and the preview don't have.
  const toggleSection = (sectionId: keyof SectionContents) => {
    if (editingSection) {
      const left = editingSection;
      const saved = buildSectionContents(websiteData?.aiContent);
      setSectionContents((prev) => ({ ...prev, [left]: saved[left] }));
    }
    setEditingSection(editingSection === sectionId ? null : sectionId);
  };

  const savingCount = useIsMutating({ mutationKey: [WEBSITE_SAVE_KEY] });
  const waitForSaves = async () => {
    const deadline = Date.now() + PREVIEW_SAVE_WAIT_MS;
    while (
      queryClient.isMutating({ mutationKey: [WEBSITE_SAVE_KEY] }) > 0 &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  };

  // Drafts 404 on the bare subdomain (the owner's cookie isn't sent there), so open a signed link.
  const handlePreview = async () => {
    if (!websiteUrl) {
      toast.error(t('website.noUrl'));
      return;
    }
    // An open editor holds edits that aren't saved yet, so the preview couldn't show them.
    if (editingSection) {
      toast.info(t('website.saveBeforePreview'));
      return;
    }
    // Open the tab inside the click; one opened after the await would be pop-up blocked.
    const tab = window.open('', '_blank');
    if (!tab) {
      toast.error(t('website.popupBlocked'));
      return;
    }
    tab.opener = null;
    try {
      // A save still on its way would land after the preview loads: wait for it first.
      await waitForSaves();
      const { url } = await createPreviewLink.mutateAsync();
      tab.location.href = url;
    } catch (err) {
      tab.close();
      toast.error(t('website.previewFailed'), {
        description: getApiErrorMessage(err),
      });
    }
  };

  const handlePublish = async () => {
    try {
      const result = await publishWebsite.mutateAsync();
      toast.success(t('website.published'), {
        description: t('website.liveAt', { url: result.url }),
      });
    } catch (err) {
      toast.error(t('website.publishFailed'), { description: getApiErrorMessage(err) });
    }
  };

  const handleSaveBookingForm = async () => {
    const problem = serviceOptionsProblem(serviceOptions);
    if (problem) {
      toast.error(t('website.saveFailed'), {
        description:
          problem === 'empty'
            ? t('website.serviceOptionNameRequired')
            : problem === 'duplicate'
              ? t('website.serviceOptionDuplicate')
              : t('website.serviceOptionNoneEnabled'),
      });
      return;
    }
    try {
      await saveBookingForm.mutateAsync({
        title: bookingTitle,
        description: bookingDescription || undefined,
        fields: bookingFields.map((f) => ({
          key: f.id,
          label: f.label,
          placeholder: f.placeholder || undefined,
          required: f.required,
        })),
        serviceOptions: serviceOptions.map((option) => ({
          name: option.name.trim(),
          enabled: option.enabled,
          sourceName: option.sourceName,
        })),
      });
      announceSaved(t('website.formSaved'));
    } catch (err) {
      toast.error(t('website.saveFailed'), { description: getApiErrorMessage(err) });
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await uploadLogo.mutateAsync(file);
      setLogoUrl(result.logoUrl);
      announceSaved(t('website.logoUpdated'));
    } catch (err) {
      toast.error(t('website.uploadFailed'), { description: getApiErrorMessage(err) });
    }
    e.target.value = '';
  };

  const handleSaveDesign = async () => {
    try {
      const result = await saveDesign.mutateAsync({
        colorPrimary: primaryColor,
        colorSecondary: secondaryColor,
        font: fontFamily,
        template,
      });
      setPrimaryColor(result.colorPrimary);
      setSecondaryColor(result.colorSecondary);
      setFontFamily(result.font);
      setTemplate(resolveTemplate(result.template ?? template));
      announceSaved(t('website.designSaved'));
    } catch (err) {
      toast.error(t('website.saveFailed'), { description: getApiErrorMessage(err) });
    }
  };

  const handleUpdateFieldLabel = (fieldId: string, newLabel: string) => {
    setBookingFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, label: newLabel } : f)),
    );
  };

  const handleUpdateFieldPlaceholder = (fieldId: string, newPlaceholder: string) => {
    setBookingFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, placeholder: newPlaceholder } : f)),
    );
  };

  const handleToggleRequired = (fieldId: string) => {
    setBookingFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, required: !f.required } : f)),
    );
  };

  const isPublished = websiteData?.isPublished ?? false;

  return (
    <div className='space-y-6'>
      {savedNotice && (
        <WebsiteSavedNotice
          notice={savedNotice}
          isPublished={isPublished}
          websiteUrl={websiteUrl}
          onDismiss={() => setSavedNotice(null)}
        />
      )}
      <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='font-display text-2xl font-bold md:text-3xl'>{t('website.title')}</h1>
          <p className='text-sm text-muted-foreground'>
            {t('website.subtitle')}
          </p>
        </div>
        <div className='flex items-center gap-2'>
          {isLoading ? (
            <Loader2 size={16} className='animate-spin text-muted-foreground' />
          ) : (
            <Badge
              variant={isPublished ? 'default' : 'secondary'}
              className={
                isPublished ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600' : ''
              }
            >
              {isPublished
                ? t('website.stPublished')
                : isError
                  ? t('website.stNotGenerated')
                  : t('website.stDraft')}
            </Badge>
          )}
          <Button
            variant='outline'
            size='sm'
            className='gap-1.5'
            disabled={!websiteUrl || createPreviewLink.isPending || savingCount > 0}
            onClick={handlePreview}
          >
            {createPreviewLink.isPending ? <Loader2 size={14} className='animate-spin' /> : <Eye size={14} />}{' '}
            {t('website.preview')}
          </Button>
          {!isLoading && !isPublished && (
            <Button
              size='sm'
              className='gradient-bg gap-1.5 text-primary-foreground'
              disabled={publishWebsite.isPending}
              onClick={handlePublish}
            >
              {publishWebsite.isPending ? (
                <Loader2 size={14} className='animate-spin' />
              ) : (
                <ExternalLink size={14} />
              )}{' '}
              {t('website.publish')}
            </Button>
          )}
        </div>
      </div>

      {/* Website URL */}
      <Card>
        <CardContent className='flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <p className='text-xs font-medium text-muted-foreground'>{t('website.url')}</p>
            {isLoading ? (
              <div className='mt-1 h-4 w-48 animate-pulse rounded bg-muted' />
            ) : websiteUrl ? (
              <a
                href={`https://${websiteUrl}`}
                target='_blank'
                rel='noreferrer'
                className='font-mono text-sm font-bold text-primary hover:underline'
              >
                {websiteUrl}
              </a>
            ) : (
              <p className='text-sm text-muted-foreground'>{t('website.noSite')}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue='content' className='space-y-4'>
        <TabsList>
          <TabsTrigger value='content' className='gap-1.5'>
            <Edit3 size={14} /> {t('website.tabContent')}
          </TabsTrigger>
          <TabsTrigger value='photos' className='gap-1.5'>
            <Images size={14} /> {t('website.tabPhotos')}
          </TabsTrigger>
          <TabsTrigger value='bookings' className='gap-1.5'>
            <ClipboardList size={14} /> {t('website.tabBookings')}
          </TabsTrigger>
          <TabsTrigger value='design' className='gap-1.5'>
            <Palette size={14} /> {t('website.tabDesign')}
          </TabsTrigger>
        </TabsList>

        {/* Content Tab */}
        <TabsContent value='content' className='space-y-4'>
          {websiteSections.map((section) => (
            <motion.div
              key={section.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Card>
                <CardHeader className='flex flex-row items-center justify-between pb-2'>
                  <div className='flex items-center gap-2'>
                    <section.icon size={16} className='text-primary' />
                    <CardTitle className='text-sm'>{t(section.label)}</CardTitle>
                  </div>
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 gap-1 text-xs'
                    onClick={() => toggleSection(section.id)}
                  >
                    <Edit3 size={12} /> {editingSection === section.id ? t('website.cancel') : t('website.edit')}
                  </Button>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className='h-4 w-3/4 animate-pulse rounded bg-muted' />
                  ) : editingSection === section.id ? (
                    <div className='space-y-3'>
                      <SectionEditor
                        sectionId={section.id}
                        contents={sectionContents}
                        onChange={setSectionContents}
                      />
                      <div className='flex gap-2'>
                        <Button
                          size='sm'
                          className='gap-1.5'
                          disabled={saveContent.isPending}
                          onClick={() => handleSaveSection(section.id)}
                        >
                          {saveContent.isPending ? (
                            <Loader2 size={12} className='animate-spin' />
                          ) : (
                            <Save size={12} />
                          )}{' '}
                          {t('website.save')}
                        </Button>
                        <Button
                          size='sm'
                          variant='outline'
                          className='gap-1.5'
                          onClick={() => toast.info(t('website.aiUpdating'))}
                        >
                          <Sparkles size={12} /> {t('website.aiRewrite')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className='text-sm text-muted-foreground'>
                      {getSectionDisplayText(section.id, sectionContents, t)}
                    </p>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </TabsContent>

        {/* Photos Tab */}
        <TabsContent value='photos'>
          <WebsitePhotosEditor config={websiteData} isLoading={isLoading} />
        </TabsContent>

        {/* Bookings Tab */}
        <TabsContent value='bookings' className='space-y-4'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <ClipboardList size={18} className='text-primary' /> {t('website.formSetup')}
              </CardTitle>
              <CardDescription>
                {t('website.formSetupBody')}
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-5'>
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label className='text-xs'>{t('website.formTitle')}</Label>
                  <Input value={bookingTitle} onChange={(e) => setBookingTitle(e.target.value)} />
                </div>
                <div className='space-y-1.5'>
                  <Label className='text-xs'>{t('website.formDescription')}</Label>
                  <Input
                    value={bookingDescription}
                    onChange={(e) => setBookingDescription(e.target.value)}
                  />
                </div>
              </div>

              <Separator />

              <div className='space-y-3'>
                <p className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  {t('website.formFields')}
                </p>
                {bookingFields.map((field) => (
                  <motion.div
                    key={field.id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className='space-y-2 rounded-lg border border-border p-3'
                  >
                    <div className='flex items-center justify-between'>
                      <div className='flex items-center gap-2'>
                        <field.icon size={14} className='text-primary' />
                        <span className='text-xs font-semibold'>{field.label}</span>
                        <Badge variant='outline' className='px-1.5 text-[9px]'>
                          {field.type}
                        </Badge>
                      </div>
                      <div className='flex items-center gap-2'>
                        <Label className='text-[10px] text-muted-foreground'>{t('website.required')}</Label>
                        <Switch
                          checked={field.required}
                          onCheckedChange={() => handleToggleRequired(field.id)}
                          className='scale-75'
                        />
                      </div>
                    </div>
                    <div className='grid grid-cols-2 gap-2'>
                      <div className='space-y-1'>
                        <Label className='text-[10px] text-muted-foreground'>{t('website.label')}</Label>
                        <Input
                          value={field.label}
                          onChange={(e) => handleUpdateFieldLabel(field.id, e.target.value)}
                          className='h-7 text-xs'
                        />
                      </div>
                      <div className='space-y-1'>
                        <Label className='text-[10px] text-muted-foreground'>{t('website.placeholder')}</Label>
                        <Input
                          value={field.placeholder}
                          onChange={(e) =>
                            handleUpdateFieldPlaceholder(field.id, e.target.value)
                          }
                          className='h-7 text-xs'
                        />
                      </div>
                    </div>
                    {field.id === 'service' && (
                      <BookingServiceOptionsEditor
                        options={serviceOptions}
                        onChange={setServiceOptions}
                      />
                    )}
                  </motion.div>
                ))}
              </div>

              <div className='flex justify-end gap-2'>
                <Button
                  size='sm'
                  className='gap-1.5'
                  disabled={saveBookingForm.isPending}
                  onClick={handleSaveBookingForm}
                >
                  {saveBookingForm.isPending ? (
                    <Loader2 size={12} className='animate-spin' />
                  ) : (
                    <Save size={14} />
                  )}{' '}
                  {t('website.saveForm')}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Preview */}
          <Card>
            <CardHeader>
              <CardTitle className='text-base'>{t('website.formPreview')}</CardTitle>
              <CardDescription>
                {t('website.formPreviewBody')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className='space-y-4 rounded-xl border border-border bg-muted/20 p-5'>
                <div className='space-y-1 text-center'>
                  <h3 className='font-display text-lg font-bold'>{bookingTitle}</h3>
                  <p className='text-xs text-muted-foreground'>{bookingDescription}</p>
                </div>
                <div className='space-y-3'>
                  {bookingFields.map((field) => (
                    <div key={field.id} className='space-y-1'>
                      <Label className='flex items-center gap-1.5 text-xs'>
                        <field.icon size={10} />
                        {field.label}{' '}
                        {field.required && <span className='text-destructive'>*</span>}
                      </Label>
                      {field.type === 'textarea' ? (
                        <Textarea
                          placeholder={field.placeholder}
                          className='text-xs'
                          rows={2}
                          disabled
                        />
                      ) : field.type === 'select' ? (
                        <div className='flex w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-xs text-muted-foreground opacity-70'>
                          {field.placeholder || 'Select an option'}
                          <ChevronDown size={12} />
                        </div>
                      ) : field.type === 'date' ? (
                        // Mirrors the site's calendar picker rather than the browser's date box.
                        <div className='flex w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-xs text-muted-foreground opacity-70'>
                          {field.placeholder || 'Pick a date'}
                          <CalendarIcon size={12} />
                        </div>
                      ) : (
                        <Input
                          type={field.type}
                          placeholder={field.placeholder}
                          className='text-xs'
                          disabled
                        />
                      )}
                    </div>
                  ))}
                </div>
                <Button className='gradient-bg w-full text-primary-foreground' disabled>
                  Submit Booking
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Design Tab */}
        <TabsContent value='design' className='space-y-4'>
          {!isPublished && !isLoading && (
            <div className='flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400'>
              <Globe size={15} className='mt-0.5 shrink-0' />
              <span>
                {rich(t('website.publishFirst'), {
                  publish: <strong>{t('website.publish')}</strong>,
                })}
              </span>
            </div>
          )}
          <Card>
            <CardHeader>
              <CardTitle className='text-base'>{t('website.brand')}</CardTitle>
              <CardDescription>{t('website.brandBody')}</CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              <Separator />

              {/* Logo upload */}
              <div className='space-y-2'>
                <Label className='flex items-center gap-1.5 text-xs'>
                  <ImageIcon size={12} /> {t('website.logo')}
                </Label>
                <div className='flex items-center gap-4'>
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt={t('website.logoAlt')} className='h-14 w-auto rounded-lg border border-border object-contain p-1' />
                  ) : (
                    <div className='flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-border bg-muted/30'>
                      <ImageIcon size={20} className='text-muted-foreground' />
                    </div>
                  )}
                  <div>
                    <Label
                      htmlFor='logo-upload'
                      className='inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted'
                    >
                      {uploadLogo.isPending ? (
                        <Loader2 size={12} className='animate-spin' />
                      ) : (
                        <Upload size={12} />
                      )}
                      {logoUrl ? t('website.replaceLogo') : t('website.uploadLogo')}
                    </Label>
                    <input
                      id='logo-upload'
                      type='file'
                      accept='image/jpeg,image/jpg,image/png'
                      className='sr-only'
                      disabled={uploadLogo.isPending}
                      onChange={handleLogoUpload}
                    />
                    <p className='mt-1 text-[10px] text-muted-foreground'>{t('website.logoHint')}</p>
                  </div>
                </div>
              </div>

              <Separator />

              <div className='space-y-2'>
                <Label className='flex items-center gap-1.5 text-xs'>
                  <Layout size={12} /> {t('website.template')}
                </Label>
                <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
                  {SITE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type='button'
                      onClick={() => setTemplate(tpl.id)}
                      aria-pressed={template === tpl.id}
                      className={`group overflow-hidden rounded-xl border text-start transition-all hover:-translate-y-0.5 hover:shadow-md ${
                        template === tpl.id ? 'border-primary ring-2 ring-primary/40' : 'border-border'
                      }`}
                    >
                      <TemplateThumb template={tpl.id} primary={primaryColor} secondary={secondaryColor} />
                      <span className='block p-3'>
                        <span className='block text-sm font-semibold'>{tpl.name}</span>
                        <span className='mt-0.5 block text-[11px] leading-snug text-muted-foreground'>{t(`website.tpl_${tpl.id}`)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <Separator />

              <div className='grid grid-cols-2 gap-4'>
                <div className='space-y-2'>
                  <Label className='flex items-center gap-1.5 text-xs'>
                    <Palette size={12} /> {t('website.primaryColor')}
                  </Label>
                  <div className='flex items-center gap-2'>
                    <input
                      type='color'
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className='h-8 w-8 cursor-pointer rounded border border-border'
                    />
                    <Input
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className='flex-1 font-mono text-xs'
                    />
                  </div>
                </div>
                <div className='space-y-2'>
                  <Label className='flex items-center gap-1.5 text-xs'>
                    <Palette size={12} /> {t('website.secondaryColor')}
                  </Label>
                  <div className='flex items-center gap-2'>
                    <input
                      type='color'
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className='h-8 w-8 cursor-pointer rounded border border-border'
                    />
                    <Input
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className='flex-1 font-mono text-xs'
                    />
                  </div>
                </div>
              </div>

              <div className='space-y-2'>
                <Label className='flex items-center gap-1.5 text-xs'>
                  <Type size={12} /> {t('website.font')}
                </Label>
                <div className='flex flex-wrap gap-2'>
                  {['Inter', 'Poppins', 'DM Sans', 'Space Grotesk', 'Nunito', 'Montserrat', 'Georgia', 'Playfair Display', 'Lato', 'Raleway'].map((f) => (
                    <Button
                      key={f}
                      variant={fontFamily === f ? 'default' : 'outline'}
                      size='sm'
                      className='text-xs'
                      style={{ fontFamily: f }}
                      onClick={() => setFontFamily(f)}
                    >
                      {f}
                    </Button>
                  ))}
                </div>
              </div>

              <div className='flex justify-end'>
                <Button
                  className='gap-1.5'
                  disabled={saveDesign.isPending}
                  onClick={handleSaveDesign}
                >
                  {saveDesign.isPending ? (
                    <Loader2 size={14} className='animate-spin' />
                  ) : (
                    <Save size={14} />
                  )}{' '}
                  {t('website.saveDesign')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmModal
        open={photosAtRisk.length > 0}
        onOpenChange={(open) => !open && setPhotosAtRisk([])}
        title={t('website.photosTitle')}
        description={t(
          photosAtRisk.length === 1 ? 'website.photosBodyOne' : 'website.photosBodyOther',
          {
            services: new Intl.ListFormat(language, { type: 'conjunction' }).format(photosAtRisk),
          }
        )}
        confirmLabel={t('website.saveAnyway')}
        onConfirm={() => {
          setPhotosAtRisk([]);
          void handleSaveSection('services', true);
        }}
      />
    </div>
  );
};

// ─── Template Thumbnail ───────────────────────────────────────────────────────

/** A tiny animated sketch of each template, tinted with the current brand colours. */
function TemplateThumb({ template, primary, secondary }: { template: SiteTemplate; primary: string; secondary: string }) {
  const gradient = `linear-gradient(135deg, ${primary}, ${secondary})`;
  switch (template) {
    case 'bubbles':
      return (
        <span className='relative block h-24 overflow-hidden' style={{ background: `${primary}14` }}>
          {[
            [12, 14, 0],
            [38, 22, 0.6],
            [64, 10, 1.2],
            [82, 18, 0.3],
          ].map(([left, size, delay]) => (
            <span
              key={left}
              className='absolute bottom-2 animate-bounce rounded-full border bg-white/60'
              style={{ left: `${left}%`, width: size, height: size, borderColor: primary, animationDelay: `${delay}s` }}
            />
          ))}
          <span className='absolute start-3 top-3 h-2 w-16 rounded-full' style={{ background: gradient }} />
          <span className='absolute start-3 top-7 h-4 w-12 rounded-full bg-white shadow' />
        </span>
      );
    case 'aurora':
      return (
        <span className='relative block h-24 overflow-hidden bg-[#06060c]'>
          <span className='absolute -start-4 -top-6 h-20 w-28 animate-pulse rounded-full opacity-70 blur-xl' style={{ background: gradient }} />
          <span className='absolute -end-4 bottom-0 h-14 w-20 animate-pulse rounded-full bg-cyan-400/40 blur-xl [animation-delay:1s]' />
          <span className='absolute start-3 top-4 h-2 w-20 rounded-full bg-white/80' />
          <span className='absolute bottom-3 start-3 h-6 w-14 rounded-md border border-white/20 bg-white/10' />
          <span className='absolute bottom-3 start-20 h-6 w-14 rounded-md border border-white/20 bg-white/10' />
        </span>
      );
    case 'kinetic':
      return (
        <span className='relative block h-24 overflow-hidden bg-[#f6f4ef]'>
          <span className='absolute start-3 top-3 text-lg font-black uppercase leading-none tracking-tighter text-[#0b0b0f]'>BIG</span>
          <span className='absolute start-3 top-8 text-lg font-black uppercase italic leading-none tracking-tighter' style={{ color: primary }}>
            TYPE
          </span>
          <span className='absolute bottom-3 start-0 end-0 -rotate-3 py-1 text-[9px] font-black uppercase tracking-widest text-white' style={{ background: primary }}>
            <span className='inline-block animate-pulse px-2'>Services • Booking • Services • Booking</span>
          </span>
          <span className='absolute end-3 top-3 h-8 w-8 animate-spin rounded-full border-2 border-dashed border-[#0b0b0f] [animation-duration:6s]' />
        </span>
      );
    default:
      return (
        <span className='relative block h-24 overflow-hidden bg-white'>
          <span className='absolute -start-4 -top-4 h-16 w-16 rounded-full opacity-25 blur-lg' style={{ background: primary }} />
          <span className='absolute left-1/2 top-4 h-2 w-20 -translate-x-1/2 rounded-full bg-gray-800' />
          <span className='absolute left-1/2 top-8 h-2 w-14 -translate-x-1/2 rounded-full' style={{ background: gradient }} />
          <span className='absolute bottom-3 left-1/2 h-5 w-16 -translate-x-1/2 rounded-md' style={{ background: gradient }} />
        </span>
      );
  }
}

// ─── Section Editor ───────────────────────────────────────────────────────────

function SectionEditor({
  sectionId,
  contents,
  onChange,
}: {
  sectionId: keyof SectionContents;
  contents: SectionContents;
  onChange: React.Dispatch<React.SetStateAction<SectionContents>>;
}) {
  const t = useT();
  switch (sectionId) {
    case 'hero':
      return (
        <div className='space-y-2'>
          <Input
            placeholder={t('website.phHeadline')}
            value={contents.hero.headline}
            onChange={(e) =>
              onChange((p) => ({ ...p, hero: { ...p.hero, headline: e.target.value } }))
            }
          />
          <Input
            placeholder={t('website.phSubheadline')}
            value={contents.hero.subheadline}
            onChange={(e) =>
              onChange((p) => ({ ...p, hero: { ...p.hero, subheadline: e.target.value } }))
            }
          />
          <Input
            placeholder={t('website.phCta')}
            value={contents.hero.ctaText}
            onChange={(e) =>
              onChange((p) => ({ ...p, hero: { ...p.hero, ctaText: e.target.value } }))
            }
          />
        </div>
      );
    case 'services':
      return (
        <Textarea
          placeholder={t('website.phServices')}
          value={contents.services}
          onChange={(e) => onChange((p) => ({ ...p, services: e.target.value }))}
          rows={2}
        />
      );
    case 'about':
      return (
        <div className='space-y-2'>
          <Input
            placeholder={t('website.phAboutTitle')}
            value={contents.about.title}
            onChange={(e) =>
              onChange((p) => ({ ...p, about: { ...p.about, title: e.target.value } }))
            }
          />
          <Textarea
            placeholder={t('website.phAboutBody')}
            value={contents.about.body}
            onChange={(e) =>
              onChange((p) => ({ ...p, about: { ...p.about, body: e.target.value } }))
            }
            rows={3}
          />
        </div>
      );
    case 'contact':
      return (
        <Input
          placeholder={t('website.phContact')}
          value={contents.contact}
          onChange={(e) => onChange((p) => ({ ...p, contact: e.target.value }))}
        />
      );
  }
}

export default MyWebsite;
