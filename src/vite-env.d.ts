/// <reference types="vite/client" />

interface Window {
  desktopAlarm?: {
    notify: (title: string, sound: boolean) => Promise<boolean>;
    startup: (enabled?: boolean) => Promise<boolean | null>;
  };
}
