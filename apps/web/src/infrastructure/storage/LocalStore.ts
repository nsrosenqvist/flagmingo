import type { KeyValueStore } from '@flags/app';

/** The browser's local storage, under the game's own prefix. Where it is blocked or full, nothing is kept and nothing breaks. */
export class LocalStore implements KeyValueStore {
  public constructor(private readonly storage: () => Storage = () => window.localStorage) {}

  public read(key: string): string | null {
    try {
      return this.storage().getItem(`flags.${key}`);
    } catch {
      return null;
    }
  }

  public write(key: string, value: string): void {
    try {
      this.storage().setItem(`flags.${key}`, value);
    } catch {
      // Private browsing or a full disk: the choice lasts as long as the page.
    }
  }
}
