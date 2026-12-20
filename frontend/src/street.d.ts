import type { State, Donation, Assignment } from "./model";
export function mount(
  host: HTMLElement,
  failed: (message: string) => void,
): {
  update: (
    s: State,
    d: Donation | undefined,
    a: Assignment | undefined,
    choose: (key: string) => void,
  ) => void;
  destroy: () => void;
};
