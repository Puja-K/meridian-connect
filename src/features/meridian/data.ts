import type { Attendee, Sponsor, Recommendation, Introduction } from "./types";
export const attendees: Attendee[] = [
  {
    id: "a1",
    name: "Alex Morgan",
    email: "alex.morgan@northstar.example",
    role: "VP of Engineering",
    company: "Northstar Financial",
    industry: "Financial services",
    interests: ["Cloud infrastructure", "AI & machine learning", "Data security"],
    needs: [
      "Scale our cloud infrastructure without increasing operational overhead.",
      "Bring AI into our data workflows while meeting compliance requirements.",
    ],
  },
  {
    id: "a2",
    name: "Priya Shah",
    email: "priya.shah@helix.example",
    role: "Head of Data",
    company: "Helix Health",
    industry: "Healthcare",
    interests: ["Data platforms", "AI & machine learning", "Data security"],
    needs: ["Unify fragmented clinical data.", "Deploy privacy-aware analytics across care teams."],
  },
  {
    id: "a3",
    name: "Jordan Lee",
    email: "jordan.lee@cartwell.example",
    role: "CTO",
    company: "Cartwell",
    industry: "Retail",
    interests: ["Cloud infrastructure", "Workflow automation"],
    needs: ["Handle seasonal traffic spikes.", "Automate fulfillment operations."],
  },
  {
    id: "a4",
    name: "Sam Rivera",
    email: "sam.rivera@ironvale.example",
    role: "IT Director",
    company: "Ironvale Manufacturing",
    industry: "Manufacturing",
    interests: ["Data security", "Workflow automation"],
    needs: ["Secure distributed factory systems.", "Reduce repetitive IT service tasks."],
  },
  {
    id: "a5",
    name: "Taylor Chen",
    email: "taylor.chen@orbit.example",
    role: "Platform Lead",
    company: "Orbit Software",
    industry: "Technology",
    interests: ["Cloud infrastructure", "Developer tools"],
    needs: ["Standardize developer environments.", "Improve service reliability."],
  },
  {
    id: "a6",
    name: "Casey Brooks",
    email: "casey.brooks@clearpath.example",
    role: "CISO",
    company: "Clearpath Bank",
    industry: "Financial services",
    interests: ["Data security", "Cloud infrastructure"],
    needs: ["Improve cloud governance.", "Consolidate access controls."],
  },
  {
    id: "a7",
    name: "Riley Patel",
    email: "riley.patel@verdant.example",
    role: "Innovation Director",
    company: "Verdant Energy",
    industry: "Energy",
    interests: ["AI & machine learning", "Data platforms"],
    needs: ["Predict equipment maintenance.", "Connect operational data sources."],
  },
  {
    id: "a8",
    name: "Jamie Wilson",
    email: "jamie.wilson@waypoint.example",
    role: "COO",
    company: "Waypoint Logistics",
    industry: "Logistics",
    interests: ["Workflow automation", "Data platforms"],
    needs: ["Automate shipment exception handling.", "Make delivery performance visible."],
  },
  {
    id: "a9",
    name: "Drew Okafor",
    email: "drew.okafor@lumen.example",
    role: "Engineering Director",
    company: "Lumen Learning",
    industry: "Education",
    interests: ["Cloud infrastructure", "Data security"],
    needs: ["Scale online learning systems.", "Protect student information."],
  },
  {
    id: "a10",
    name: "Avery Kim",
    email: "avery.kim@signal.example",
    role: "AI Lead",
    company: "Signal Media",
    industry: "Media",
    interests: ["AI & machine learning", "Data platforms"],
    needs: ["Improve content discovery.", "Build reliable model data pipelines."],
  },
  {
    id: "a11",
    name: "Morgan Ellis",
    email: "morgan.ellis@civic.example",
    role: "Digital Transformation Lead",
    company: "Civic Works",
    industry: "Public sector",
    interests: ["Workflow automation", "Data security"],
    needs: ["Modernize service approvals.", "Improve citizen data protection."],
  },
  {
    id: "a12",
    name: "Quinn Davis",
    email: "quinn.davis@forge.example",
    role: "DevOps Lead",
    company: "Forge Labs",
    industry: "Technology",
    interests: ["Developer tools", "Cloud infrastructure"],
    needs: ["Reduce deployment lead times.", "Control infrastructure costs."],
  },
];
export const sponsors: Sponsor[] = [
  {
    id: "s1",
    name: "Stackline",
    tagline: "Infrastructure, without the overhead.",
    description:
      "A unified cloud platform for teams building at scale. Simplify infrastructure and keep your engineers focused on what matters.",
    tier: "Platinum",
    capabilities: ["Cloud infrastructure", "Platform engineering", "Cost optimization"],
    targetRoles: ["VP of Engineering", "CTO", "Platform Lead", "DevOps Lead"],
    industries: ["Financial services", "Technology", "Retail", "Education"],
    approvalStatus: "approved",
    featuredEligible: true,
    mark: "layers",
  },
  {
    id: "s2",
    name: "Nexora",
    tagline: "Make your data work smarter.",
    description:
      "Enterprise-ready AI and connected data platforms that turn complex information into confident decisions.",
    tier: "Platinum",
    capabilities: ["AI & machine learning", "Data platforms", "Enterprise analytics"],
    targetRoles: ["VP of Engineering", "Head of Data", "AI Lead", "Innovation Director"],
    industries: ["Financial services", "Healthcare", "Energy", "Media"],
    approvalStatus: "approved",
    featuredEligible: true,
    mark: "network",
  },
  {
    id: "s3",
    name: "Sentinel",
    tagline: "Confidence at every layer.",
    description:
      "Cloud-native security and governance for organizations that need to move quickly without compromising trust.",
    tier: "Gold",
    capabilities: ["Data security", "Cloud governance", "Compliance"],
    targetRoles: ["CISO", "VP of Engineering", "IT Director"],
    industries: ["Financial services", "Healthcare", "Manufacturing", "Public sector"],
    approvalStatus: "approved",
    featuredEligible: false,
    mark: "shield",
  },
  {
    id: "s4",
    name: "Dataloom",
    tagline: "One connected view of your data.",
    description:
      "Bring scattered data together with reliable pipelines, real-time insights, and a platform built for growing teams.",
    tier: "Silver",
    capabilities: ["Data platforms", "Data integration", "Real-time analytics"],
    targetRoles: ["Head of Data", "VP of Engineering", "AI Lead", "COO"],
    industries: ["Financial services", "Healthcare", "Logistics", "Media"],
    approvalStatus: "approved",
    featuredEligible: false,
    mark: "database",
  },
  {
    id: "s5",
    name: "Relayworks",
    tagline: "Less busywork. More momentum.",
    description:
      "Connect people and systems with adaptable workflows that remove bottlenecks from everyday operations.",
    tier: "Gold",
    capabilities: ["Workflow automation", "Systems integration", "Process orchestration"],
    targetRoles: ["COO", "IT Director", "Digital Transformation Lead"],
    industries: ["Retail", "Manufacturing", "Logistics", "Public sector"],
    approvalStatus: "approved",
    featuredEligible: false,
    mark: "workflow",
  },
  {
    id: "s6",
    name: "Cloudhaven",
    tagline: "A better path from code to cloud.",
    description:
      "Developer environments and delivery tools designed to make reliable releases a team habit.",
    tier: "Silver",
    capabilities: ["Developer tools", "Cloud infrastructure", "Deployment automation"],
    targetRoles: ["CTO", "Platform Lead", "DevOps Lead"],
    industries: ["Technology", "Retail", "Education"],
    approvalStatus: "approved",
    featuredEligible: false,
    mark: "cloud",
  },
];
// Hand-authored assessment fixtures, not a matching or ranking algorithm.
const fixtureOrders: Record<string, string[]> = {
  a1: ["s1", "s3", "s4"],
  a2: ["s2", "s4", "s3"],
  a3: ["s1", "s5", "s6"],
  a4: ["s3", "s5", "s4"],
  a5: ["s6", "s1", "s3"],
  a6: ["s3", "s1", "s4"],
  a7: ["s2", "s4", "s5"],
  a8: ["s5", "s4", "s6"],
  a9: ["s1", "s3", "s6"],
  a10: ["s2", "s4", "s6"],
  a11: ["s5", "s3", "s4"],
  a12: ["s6", "s1", "s4"],
};
const explanations: Record<string, string> = {
  s1: "Your focus on scalable cloud infrastructure aligns with Stackline’s managed platform and cost optimization capabilities.",
  s2: "Nexora’s enterprise AI and data capabilities align with your interest in bringing intelligence into business workflows.",
  s3: "Sentinel’s security and governance capabilities address your need to protect data and meet compliance requirements.",
  s4: "Dataloom’s connected data platform supports your need for reliable data workflows and clearer operational insights.",
  s5: "Relayworks’ workflow automation supports your goal of reducing manual work and connecting business processes.",
  s6: "Cloudhaven’s developer tools support your need for more reliable infrastructure and streamlined delivery.",
};
export function previewRecommendations(attendeeId: string): Recommendation[] {
  return (fixtureOrders[attendeeId] ?? []).map((sponsorId) => ({
    sponsorId,
    explanation: explanations[sponsorId] ?? "",
  }));
}
export function previewFeatured(attendeeId: string): Recommendation | null {
  const organic = previewRecommendations(attendeeId);
  if (!organic.length) return null;
  const sponsor = sponsors.find(
    (s) =>
      s.tier === "Platinum" &&
      s.approvalStatus === "approved" &&
      s.featuredEligible &&
      !organic.some((r) => r.sponsorId === s.id),
  );
  return sponsor ? { sponsorId: sponsor.id, explanation: explanations[sponsor.id] ?? "" } : null;
}
export function contactFields(attendee: Attendee) {
  return {
    name: attendee.name,
    email: attendee.email,
    role: attendee.role,
    company: attendee.company,
  };
}
export function previewHistory(attendeeId: string): Introduction[] {
  const attendee = attendees.find((a) => a.id === attendeeId);
  if (!attendee || attendeeId !== "a1") return [];
  return [
    {
      id: "demo-1",
      attendeeId,
      sponsorId: "s5",
      status: "requested",
      requestedAt: "2026-12-01T10:00:00Z",
      sharedFields: contactFields(attendee),
      synthetic: true,
    },
    {
      id: "demo-2",
      attendeeId,
      sponsorId: "s6",
      status: "revoked",
      requestedAt: "2026-11-30T15:00:00Z",
      sharedFields: contactFields(attendee),
      synthetic: true,
    },
  ];
}
