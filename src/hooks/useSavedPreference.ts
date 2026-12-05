import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";

/**
 * A preference kept in the local database. It is read once on mount: the value is null until the read finishes,
 * or when nothing is saved. Each change shows at once and is written right away. A failed read or write shows a
 * toast with the reason; the value on screen stays as the user set it. `load` and `save` must be stable functions.
 */
export function useSavedPreference<T>(
  load: () => Promise<T | null>,
  save: (value: T) => Promise<void>,
  name: string,
): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    let active = true;
    load()
      .then((saved) => {
        // A change the user made before the read finished wins over the saved value.
        if (active && saved !== null) setValue((current) => current ?? saved);
      })
      .catch((err: unknown) => {
        if (active) toast.error(`Could not read ${name}`, errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [load, name]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      save(next).catch((err: unknown) => toast.error(`Could not save ${name}`, errorMessage(err)));
    },
    [save, name],
  );

  return [value, update];
}
