import { createContext, useContext, useState, type ReactNode } from "react";
import { attendees } from "./data";
import type { Attendee } from "./types";
interface DemoContextValue {
  attendee: Attendee;
  setAttendeeId: (id: string) => void;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  reset: () => void;
  resetVersion: number;
}
const DemoContext = createContext<DemoContextValue | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const [attendeeId, setAttendeeId] = useState("a1");
  const [enabled, setEnabled] = useState(true);
  const [resetVersion, setResetVersion] = useState(0);
  const attendee = attendees.find((a) => a.id === attendeeId) ?? attendees[0];
  if (!attendee) return null;
  return (
    <DemoContext.Provider
      value={{
        attendee,
        setAttendeeId,
        enabled,
        setEnabled,
        resetVersion,
        reset: () => {
          setAttendeeId("a1");
          setEnabled(true);
          setResetVersion((v) => v + 1);
        },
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
