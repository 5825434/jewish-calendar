/// <reference types="vite/client" />

interface Window {
  desktopAlarm?: {
    notify: (title: string, sound: boolean) => Promise<boolean>;
    startup: (enabled?: boolean) => Promise<boolean | null>;
  };
}

interface Window {
  desktopUpdate?: {
    supported: boolean;
    check: () => Promise<{ installed: string; available: string | null } | null>;
    install: (version: string) => Promise<boolean>;
  };
}
