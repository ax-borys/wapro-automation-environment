/** Tinted backgrounds with a readable text, for what a colour stands for. */
export const tones = {
   danger: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
   warning:
      'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
   info: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
   success: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
} as const;

export type Tone = keyof typeof tones;
