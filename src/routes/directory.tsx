import { createFileRoute } from "@tanstack/react-router";
import { DirectoryView } from "@/features/meridian/directory";
export const Route = createFileRoute("/directory")({
  head: () => ({
    meta: [
      { title: "Sponsor directory | Meridian Connect" },
      {
        name: "description",
        content:
          "Browse all six fictional Meridian technology sponsors by capability, industry, and sponsorship tier.",
      },
      { property: "og:title", content: "Sponsor directory | Meridian Connect" },
      {
        property: "og:description",
        content: "Explore the non-personalized directory of synthetic conference sponsors.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DirectoryView,
});
