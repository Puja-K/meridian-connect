import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoProvider, useDemo } from "@/features/meridian/context";
import { sponsorServices } from "@/features/meridian/services";
import { Route as DiscoveryRoute } from "@/routes/index";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function DemoControls() {
  const { setAttendeeId, setEnabled } = useDemo();
  return (
    <>
      <button onClick={() => setAttendeeId("a8")}>Select Jamie Wilson</button>
      <button onClick={() => setEnabled(false)}>Disable discovery</button>
    </>
  );
}

async function renderDiscovery() {
  const queryClient = new QueryClient();
  const component = DiscoveryRoute.options.component;
  if (!component) throw new Error("Expected a discovery route component");
  const rootRoute = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <DemoProvider>
          <DemoControls />
          <Outlet />
        </DemoProvider>
      </QueryClientProvider>
    ),
  });
  const discovery = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component,
  });
  const directory = createRoute({ getParentRoute: () => rootRoute, path: "/directory" });
  const router = createRouter({
    routeTree: rootRoute.addChildren([discovery, directory]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
}

describe("Discovery route", () => {
  it("shows organic recommendations and adds a distinct featured sponsor for Jamie", async () => {
    await renderDiscovery();
    await screen.findByRole("heading", { name: "Nexora" });
    expect(screen.queryByText("FEATURED PLATINUM SPONSOR")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));
    await screen.findByText("FEATURED PLATINUM SPONSOR");
    const organic = screen.getByRole("region", { name: "Organic sponsor recommendations" });
    expect(
      within(organic)
        .getAllByRole("heading", { level: 3 })
        .map((node) => node.textContent),
    ).toEqual(["Relayworks", "Dataloom", "Stackline"]);
    expect(within(organic).queryByRole("heading", { name: "Nexora" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nexora" })).toBeInTheDocument();
  });

  it("opens the directory and skips recommendation calls after personalization is off", async () => {
    const organic = vi.spyOn(sponsorServices, "getSponsorRecommendations");
    const featured = vi.spyOn(sponsorServices, "getFeaturedPlatinumSponsor");
    await renderDiscovery();
    await screen.findByRole("heading", { name: "Nexora" });
    organic.mockClear();
    featured.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Disable discovery" }));
    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));

    expect(screen.getByText(/personalized discovery is off/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Request introduction" })).toHaveLength(6);
    expect(organic).not.toHaveBeenCalled();
    expect(featured).not.toHaveBeenCalled();
  });

  it("shows an unavailable state and directory link if the vectors cannot be loaded", async () => {
    const unavailable = {
      state: "error",
      code: "EMBEDDINGS_UNAVAILABLE",
      message: "Personalized recommendations are unavailable.",
    } as const;
    vi.spyOn(sponsorServices, "getSponsorRecommendations").mockResolvedValue(unavailable);
    vi.spyOn(sponsorServices, "getFeaturedPlatinumSponsor").mockResolvedValue(unavailable);
    await renderDiscovery();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(unavailable.message);
    expect(within(alert).getByRole("link", { name: "Open the sponsor directory" })).toHaveAttribute(
      "href",
      "/directory",
    );
    expect(screen.queryByText("Organic recommendation #1")).not.toBeInTheDocument();
  });
});
