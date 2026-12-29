import { create } from 'zustand';

const STORAGE_KEY = 'recall-study-options';

interface StudyOptions {
  /** Read each prompt aloud when it appears. */
  autoSpeak: boolean;
  /** After a miss, type the right answer once before moving on. */
  retype: boolean;
}

function load(): StudyOptions {
  const defaults: StudyOptions = { autoSpeak: false, retype: true };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<StudyOptions> | null;
    return {
      autoSpeak: typeof saved?.autoSpeak === 'boolean' ? saved.autoSpeak : defaults.autoSpeak,
      retype: typeof saved?.retype === 'boolean' ? saved.retype : defaults.retype
    };
  } catch {
    return defaults;
  }
}

/** Study preferences for this device. */
export const useStudyOptions = create<StudyOptions & { setOption: (key: keyof StudyOptions, value: boolean) => void }>((set, get) => ({
  ...load(),
  setOption: (key, value) => {
    set({ [key]: value });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ autoSpeak: get().autoSpeak, retype: get().retype }));
    } catch {
      // The choice still applies until the app closes.
    }
  }
}));
