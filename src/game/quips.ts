import { t } from '../i18n'

// Byte's one-liners after each answer.
export const RIGHT = [
  t('Packet delivered.'),
  t('Clean hack.'),
  t('NULL felt that one.'),
  t('Zero packet loss. Nice.'),
  t('You are almost as smart as me.'),
  t('Signal locked.'),
  t('Root access: granted.'),
  t('That is how a netrunner does it.'),
]

export const WRONG = [
  t('Packet dropped. Try to remember this one.'),
  t('NULL is laughing. Quietly. Digitally.'),
  t('Close. In the way the Moon is close.'),
  t('Corrupted node. It will come back at the end.'),
  t('Even my firmware winced.'),
  t('Not quite, runner.'),
]

export const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)]
