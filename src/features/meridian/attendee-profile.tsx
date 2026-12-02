import { Check, UserRound, Tags, BriefcaseBusiness } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { attendees } from "./data";
import { useDemo } from "./context";
import { initials } from "./shell";
export function AttendeeProfile() {
  const { attendee, setAttendeeId } = useDemo();
  return (
    <section className="attendee-panel" aria-label="Selected attendee profile">
      <div className="attendee-top">
        <div className="attendee-identity">
          <span className="avatar">{initials(attendee.name)}</span>
          <div>
            <div className="section-caption !mb-1">Your attendee profile</div>
            <h2 className="attendee-name">{attendee.name}</h2>
            <div className="attendee-role">
              {attendee.role} <span className="mx-1">·</span> {attendee.company}
              <span className="hidden sm:inline">
                {" "}
                <span className="mx-1">·</span> {attendee.industry}
              </span>
              <span className="block sm:hidden">{attendee.industry}</span>
            </div>
          </div>
        </div>
        <div className="w-full sm:w-[205px] shrink-0">
          <Select value={attendee.id} onValueChange={setAttendeeId}>
            <SelectTrigger aria-label="Choose attendee" className="gap-2">
              <UserRound size={14} className="shrink-0" />
              <span className="flex-1 text-left">
                <SelectValue />
              </span>
            </SelectTrigger>
            <SelectContent>
              {attendees.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="profile-details">
        <div>
          <div className="section-caption">
            <Tags size={13} />
            Technology interests
          </div>
          <div className="chips">
            {attendee.interests.map((i) => (
              <span key={i} className="chip interest-chip">
                {i}
              </span>
            ))}
          </div>
        </div>
        <div>
          <div className="section-caption">
            <BriefcaseBusiness size={13} />
            What you’re working on
          </div>
          <ul className="needs-list">
            {attendee.needs.map((n) => (
              <li key={n}>
                <Check size={13} />
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
