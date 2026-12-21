import { useEffect, useState } from "react";
import { getDistributionChannel } from "../services/distribution";
import type { DistributionChannel } from "../utils/distribution";

/**
 * How this build was installed, for the screen that shows it. Null until the channel is read (the read is cached
 * for the session, so later calls are instant). A failed read reads as direct.
 */
export function useDistributionChannel(): DistributionChannel | null {
  const [channel, setChannel] = useState<DistributionChannel | null>(null);

  useEffect(() => {
    let active = true;
    void getDistributionChannel().then((value) => {
      if (active) setChannel(value);
    });
    return () => {
      active = false;
    };
  }, []);

  return channel;
}
