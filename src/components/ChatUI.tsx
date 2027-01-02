import {
  useState,
  useRef,
  useEffect,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ChangeEvent,
} from 'react';
import { useT } from '@/i18n/I18nProvider';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Smile,
  Paperclip,
  X,
  ImageIcon,
  FileIcon,
  Check,
  CheckCheck,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage } from '@/common/network/http-client';

export type ChatMessageStatus = 'sent' | 'delivered' | 'read' | 'failed';

export interface ChatMessageAttachment {
  name: string;
  type?: string;
  size?: number;
  url?: string;
}

export interface ChatMessage {
  id: string;
  /** Stable render key; defaults to `id`. Lets an optimistic message keep its bubble when the server id arrives. */
  key?: string;
  sender: 'business' | 'client';
  senderName: string;
  content?: string;
  timestamp: string;
  status?: ChatMessageStatus;
  attachment?: ChatMessageAttachment;
}

export interface ChatSendPayload {
  content: string;
  attachment?: File;
}

interface ChatUIProps {
  messages: ChatMessage[];
  onSendMessage: (payload: ChatSendPayload) => void | Promise<void>;
  clientName?: string;
  isClientOnline?: boolean;
  className?: string;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  typingIndicatorText?: string;
  /**
   * Resolves the link a file opens at. Storage refuses PDFs at their saved URL,
   * so files other than pictures open through a short-lived signed link.
   */
  resolveAttachmentUrl?: (message: ChatMessage) => Promise<string | null>;
}

/** Only https links are opened, so a bad stored value can never run script. */
function safeHttpsUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

const EMOJI_LIST = [
  '😀',
  '😂',
  '😊',
  '🥰',
  '😎',
  '🤩',
  '😇',
  '🤗',
  '👍',
  '👏',
  '🎉',
  '🔥',
  '💯',
  '❤️',
  '✅',
  '⭐',
  '🙏',
  '💪',
  '🤝',
  '👋',
  '📋',
  '🛠️',
  '📞',
  '💬',
  '⏰',
  '📅',
  '✨',
  '🏠',
  '🔧',
  '🎨',
  '🧹',
  '💡',
];

const MessageStatusIcon = ({ status }: { status: ChatMessageStatus }) => {
  const t = useT();
  if (status === 'failed') {
    return (
      <span className='inline-flex items-center gap-0.5 text-destructive'>
        <AlertCircle size={12} className='shrink-0' /> {t('chat.notSent')}
      </span>
    );
  }
  if (status === 'sent') {
    return <Check size={12} className='inline shrink-0 opacity-60' />;
  }
  if (status === 'delivered') {
    return <CheckCheck size={12} className='inline shrink-0 opacity-60' />;
  }
  return <CheckCheck size={12} className='inline shrink-0 text-blue-400' />;
};

const formatFileSize = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const TypingDots = () => (
  <span className='flex items-end gap-[3px]'>
    {[0, 150, 300].map((delay) => (
      <span
        key={delay}
        className='h-1 w-1 rounded-full bg-current animate-bounce'
        style={{ animationDelay: `${delay}ms` }}
      />
    ))}
  </span>
);

const ChatUI = ({
  messages,
  onSendMessage,
  clientName,
  isClientOnline = false,
  className = '',
  onTypingStart,
  onTypingStop,
  typingIndicatorText,
  resolveAttachmentUrl,
}: ChatUIProps) => {
  const t = useT();

  const openAttachment = async (event: ReactMouseEvent, message: ChatMessage) => {
    if (!resolveAttachmentUrl || message.attachment?.type?.startsWith('image/')) return;
    event.preventDefault();
    // Opened before the request so the browser does not block it as a pop-up.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const safe = safeHttpsUrl(await resolveAttachmentUrl(message));
      if (!safe) throw new Error('unsafe link');
      if (tab) tab.location.href = safe;
      else window.open(safe, '_blank', 'noopener,noreferrer');
    } catch (error) {
      tab?.close();
      toast.error(getApiErrorMessage(error, t('common.fileOpenFailed')));
    }
  };
  const displayName = clientName ?? t('chat.client');
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typingIndicatorText]);

  useEffect(() => {
    return () => {
      onTypingStop?.();
    };
  }, [onTypingStop]);

  const handleSend = () => {
    const text = input.trim();
    if (!text && !attachment) return;

    const payload = { content: text, attachment: attachment ?? undefined };
    setInput('');
    setAttachment(null);
    onTypingStop?.();
    void Promise.resolve(onSendMessage(payload)).catch(() => {});
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(t('chat.fileTooLarge'), { description: t('chat.maxFileSize') });
        return;
      }
      setAttachment(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const addEmoji = (emoji: string) => {
    setInput((prev) => prev + emoji);
    setEmojiOpen(false);
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    if (value.trim()) onTypingStart?.();
    else onTypingStop?.();
  };

  const sendDisabled = !input.trim() && !attachment;

  return (
    <div
      className={`flex h-full flex-col rounded-xl border border-border bg-card overflow-hidden ${className}`}
    >
      {/* Header */}
      <div className='flex items-center gap-3 border-b border-border px-4 py-3 bg-muted/30'>
        <div className='relative'>
          <Avatar className='h-9 w-9'>
            <AvatarFallback className='gradient-bg text-xs font-bold text-primary-foreground'>
              {displayName
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </AvatarFallback>
          </Avatar>
          <span
            className={`absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-card transition-colors ${
              isClientOnline ? 'bg-emerald-500' : 'bg-muted-foreground/40'
            }`}
          />
        </div>
        <div>
          <p className='text-sm font-semibold'>{displayName}</p>
          <p className={`text-xs ${isClientOnline ? 'text-emerald-500' : 'text-muted-foreground'}`}>
            {isClientOnline ? t('chat.online') : t('chat.offline')}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className='flex-1 overflow-y-auto p-4 space-y-3'>
        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isBusiness = msg.sender === 'business';
            const attachmentSize = formatFileSize(msg.attachment?.size);

            return (
              <motion.div
                key={msg.key ?? msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                className={`flex ${isBusiness ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`group relative max-w-[75%] ${isBusiness ? 'order-2' : ''}`}>
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm transition-shadow hover:shadow-md space-y-2 ${
                      isBusiness
                        ? 'bg-gradient-to-br from-primary to-primary/90 text-primary-foreground rounded-ee-md'
                        : 'bg-muted text-foreground rounded-es-md'
                    }`}
                  >
                    {msg.content && <p className='whitespace-pre-wrap break-words'>{msg.content}</p>}

                    {msg.attachment && (
                      <>
                        {msg.attachment.url ? (
                          <a
                            href={safeHttpsUrl(msg.attachment.url) ?? undefined}
                            target='_blank'
                            rel='noreferrer'
                            onClick={(event) => void openAttachment(event, msg)}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                              isBusiness
                                ? 'border-primary-foreground/30 bg-primary-foreground/10 hover:bg-primary-foreground/20'
                                : 'border-border bg-background/70 hover:bg-background'
                            }`}
                          >
                            {msg.attachment.type?.startsWith('image/') ? (
                              <ImageIcon size={13} className='shrink-0' />
                            ) : (
                              <FileIcon size={13} className='shrink-0' />
                            )}
                            <span className='truncate'>{msg.attachment.name}</span>
                            {attachmentSize && <span className='shrink-0 opacity-75'>{attachmentSize}</span>}
                          </a>
                        ) : (
                          <div
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${
                              isBusiness
                                ? 'border-primary-foreground/30 bg-primary-foreground/10'
                                : 'border-border bg-background/70'
                            }`}
                          >
                            {msg.attachment.type?.startsWith('image/') ? (
                              <ImageIcon size={13} className='shrink-0' />
                            ) : (
                              <FileIcon size={13} className='shrink-0' />
                            )}
                            <span className='truncate'>{msg.attachment.name}</span>
                            {attachmentSize && <span className='shrink-0 opacity-75'>{attachmentSize}</span>}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <div
                    className={`mt-1 flex items-center gap-1 text-[10px] text-muted-foreground ${
                      isBusiness ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <span>{msg.timestamp}</span>
                    {isBusiness && msg.status && <MessageStatusIcon status={msg.status} />}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Typing indicator */}
      <AnimatePresence>
        {typingIndicatorText && (
          <motion.div
            key='typing-indicator'
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.15 }}
            className='overflow-hidden border-t border-border/50'
          >
            <div className='flex items-center gap-1.5 px-4 py-2 text-[11px] text-muted-foreground'>
              <span>{typingIndicatorText}</span>
              <TypingDots />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Attachment preview */}
      {attachment && (
        <div className='mx-3 mb-1 mt-2 flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2'>
          {attachment.type.startsWith('image/') ? (
            <ImageIcon size={14} className='text-primary shrink-0' />
          ) : (
            <FileIcon size={14} className='text-primary shrink-0' />
          )}
          <span className='text-xs truncate flex-1'>{attachment.name}</span>
          <button
            onClick={() => setAttachment(null)}
            aria-label={t('chat.removeAttachment')}
            className='text-muted-foreground hover:text-foreground'
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Input - pinned to bottom */}
      <div className='border-t border-border p-3 mt-auto'>
        <div className='flex items-center gap-2'>
          <input
            ref={fileInputRef}
            type='file'
            className='hidden'
            onChange={handleFileSelect}
            accept='image/*,.pdf,.doc,.docx,.txt'
          />
          <Button
            variant='ghost'
            size='icon'
            className='shrink-0 h-9 w-9 text-muted-foreground hover:text-foreground'
            onClick={() => fileInputRef.current?.click()}
            aria-label={t('chat.attachFile')}
          >
            <Paperclip size={16} />
          </Button>
          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <PopoverTrigger asChild>
              <Button
                variant='ghost'
                size='icon'
                aria-label={t('chat.addEmoji')}
                className='shrink-0 h-9 w-9 text-muted-foreground hover:text-foreground'
              >
                <Smile size={16} />
              </Button>
            </PopoverTrigger>
            <PopoverContent className='w-64 p-2' align='start' side='top'>
              <div className='grid grid-cols-8 gap-1'>
                {EMOJI_LIST.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => addEmoji(emoji)}
                    className='flex h-8 w-8 items-center justify-center rounded-md text-base hover:bg-muted transition-colors'
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Input
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (!input.trim()) onTypingStop?.();
            }}
            placeholder={t('chat.typeMessage')}
            className='flex-1 border-0 bg-muted/50 focus-visible:ring-1'
            maxLength={5000}
          />
          <motion.div whileTap={{ scale: 0.9 }}>
            <Button
              size='icon'
              onClick={() => {
                handleSend();
              }}
              disabled={sendDisabled}
              aria-label={t('chat.send')}
              className='gradient-bg h-9 w-9 rounded-full text-primary-foreground shadow-md transition-shadow hover:shadow-lg'
            >
              <Send size={16} />
            </Button>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default ChatUI;
