import { useState, useEffect } from 'react';
import { useT } from '@/i18n/I18nProvider';
import { Moon, Sun } from 'lucide-react';
import { motion } from 'framer-motion';

const ThemeToggle = () => {
  const t = useT();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('theme');
    if (
      stored === 'dark' ||
      (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches)
    ) {
      setDark(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggle = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  };

  return (
    <motion.button
      onClick={toggle}
      whileTap={{ scale: 0.9 }}
      className='absolute end-4 top-4 z-20 rounded-full border border-border bg-card/80 p-2.5 text-muted-foreground shadow-md backdrop-blur-sm transition-colors hover:text-foreground'
      title={dark ? t('theme.toLight') : t('theme.toDark')}
      aria-label={dark ? t('theme.toLight') : t('theme.toDark')}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </motion.button>
  );
};

export default ThemeToggle;
