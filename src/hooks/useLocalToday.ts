import { useEffect, useState } from "react";
import { localDayKey, msUntilNextLocalMidnight } from "../utils/serverLogHistory";

/** Read a little after midnight, so the timer never wakes while the old day is still current. */
const MIDNIGHT_MARGIN_MS = 1000;

/**
 * The local calendar day as `YYYY-MM-DD`. It moves on at local midnight while the component is mounted, so
 * anything keyed by "today" (the default day, the day list) follows the change without a reload.
 */
export function useLocalToday(): string {
  const [today, setToday] = useState(() => localDayKey(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleNextDay = () => {
      timer = setTimeout(() => {
        setToday(localDayKey(new Date()));
        scheduleNextDay();
      }, msUntilNextLocalMidnight(new Date()) + MIDNIGHT_MARGIN_MS);
    };
    scheduleNextDay();
    return () => clearTimeout(timer);
  }, []);

  return today;
}
