import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { attendees } from "./data";
import { createIntroductionStore } from "./introduction-store";
import type { Attendee, Introduction } from "./types";

type Store = ReturnType<typeof createIntroductionStore>;
interface DemoContextValue {
  attendee: Attendee;
  history: Introduction[];
  setAttendeeId: Store["setAttendeeId"];
  enabled: boolean;
  setEnabled: Store["setEnabled"];
  reset: Store["reset"];
  resetVersion: number;
  introductions: Store["services"];
  sponsorId: string;
  sponsorRevision: number;
  inbox: ReturnType<Store["getSnapshot"]>["inbox"];
  setSponsorId: Store["setSponsorId"];
  sponsorInbox: Store["sponsorInbox"];
  authorize: Store["authorize"];
  cancelAuthorization: Store["cancelAuthorization"];
}
const DemoContext = createContext<DemoContextValue | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createIntroductionStore);
  const { attendeeId, history, enabled, resetVersion, sponsorId, inbox, sponsorRevision } =
    useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => store.connect(), [store]);
  const attendee = attendees.find((a) => a.id === attendeeId);
  if (!attendee) return null;
  return (
    <DemoContext.Provider
      value={{
        attendee,
        history,
        setAttendeeId: store.setAttendeeId,
        enabled,
        setEnabled: store.setEnabled,
        resetVersion,
        reset: store.reset,
        introductions: store.services,
        sponsorId,
        sponsorRevision,
        inbox,
        setSponsorId: store.setSponsorId,
        sponsorInbox: store.sponsorInbox,
        authorize: store.authorize,
        cancelAuthorization: store.cancelAuthorization,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}
export function useDemo() {
  const value = useContext(DemoContext);
  if (!value) throw new Error("DemoProvider is required");
  return value;
}
