// Byte's one-liners after each answer.
export const RIGHT = [
  'Packet delivered.',
  'Clean hack.',
  'NULL felt that one.',
  'Zero packet loss. Nice.',
  'You are almost as smart as me.',
  'Signal locked.',
  'Root access: granted.',
  'That is how a netrunner does it.',
]

export const WRONG = [
  'Packet dropped. Try to remember this one.',
  'NULL is laughing. Quietly. Digitally.',
  'Close. In the way the Moon is close.',
  'Corrupted node. It will come back at the end.',
  'Even my firmware winced.',
  'Not quite, runner.',
]

export const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)]
