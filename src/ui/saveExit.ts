import { signal } from '@preact/signals';

/** Only the pending attempt may leave the port. A late commit after timeout
 * still saves the game, but cannot take the player out of the recovery dialog. */
export function saveExit() {
  const state = signal<'saving' | 'failed' | 'timeout' | null>(null);
  let request = 0;
  let timer: ReturnType<typeof setTimeout>;
  function cancel() {
    clearTimeout(timer);
    state.value = null;
  }
  return {
    state,
    cancel,
    begin(send: (id: number) => void) {
      if (state.value === 'saving') return;
      state.value = 'saving';
      timer = setTimeout(() => {
        state.value = 'timeout';
      }, 3000);
      send(++request);
    },
    finish(id: number, ok: boolean, leave: () => void) {
      if (id !== request || state.value !== 'saving') return;
      clearTimeout(timer);
      if (ok) leave();
      else state.value = 'failed';
    },
  };
}

export const exitSave = saveExit();
