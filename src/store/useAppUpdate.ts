import { create } from 'zustand';

/** Set once a new web version is installed and only waits for a reload. */
export const useAppUpdate = create<{ ready: boolean }>(() => ({ ready: false }));
