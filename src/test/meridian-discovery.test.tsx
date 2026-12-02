import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoProvider, useDemo } from "@/features/meridian/context";
import { explainDisplayedMatch } from "@/features/meridian/explanation.server";
import {
  getExplanationContext,
  getExplanationEvidenceVersion,
  sponsorServices,
} from "@/features/meridian/services";
import { Route as DiscoveryRoute } from "@/routes/index";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function DemoControls() {
  const { setAttendeeId, setEnabled } = useDemo();
  return (
    <>
      <button onClick={() => setAttendeeId("a8")}>Select Jamie Wilson</button>
      <button onClick={() => setEnabled(false)}>Disable discovery</button>
      <Link to="/">Discovery</Link>
      <Link to="/directory">Directory</Link>
    </>
  );
}

async function renderDiscovery(queryClient = new QueryClient()) {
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
  const directory = createRoute({
    getParentRoute: () => rootRoute,
    path: "/directory",
    component: () => <h1>Sponsor directory page</h1>,
  });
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
    const explanations = vi.spyOn(sponsorServices, "generateMatchExplanation");
    await renderDiscovery();
    await screen.findByRole("heading", { name: "Nexora" });
    organic.mockClear();
    featured.mockClear();
    explanations.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Disable discovery" }));
    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));

    expect(screen.getByText(/personalized discovery is off/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Request introduction" })).toHaveLength(6);
    expect(organic).not.toHaveBeenCalled();
    expect(featured).not.toHaveBeenCalled();
    expect(explanations).not.toHaveBeenCalled();
  });

  it("requests every displayed explanation automatically, then reuses them after navigation", async () => {
    const results = vi
      .spyOn(sponsorServices, "generateMatchExplanation")
      .mockImplementation(async (attendeeId, sponsorId) => {
        const context = await getExplanationContext(attendeeId, sponsorId);
        if (context.state !== "success") return context;
        return {
          state: "success",
          mode: "live",
          data: {
            ...context.data.fallback,
            source: "llm",
            summary: `Validated explanation for ${attendeeId} / ${sponsorId}`,
          },
        };
      });
    await renderDiscovery();
    await screen.findByRole("heading", { name: "Nexora" });
    await waitFor(() => expect(results).toHaveBeenCalledTimes(3));
    results.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));
    expect(await screen.findByText("Validated explanation for a8 / s2")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByText(/Validated explanation for a8/)).toHaveLength(4),
    );
    expect(screen.getAllByText("Why this match?")).toHaveLength(4);
    expect(screen.queryByText(/^(AI explanation|Evidence preview)$/i)).not.toBeInTheDocument();
    expect(
      results.mock.calls.map(([attendeeId, sponsorId]) => [attendeeId, sponsorId]).sort(),
    ).toEqual([
      ["a8", "s1"],
      ["a8", "s2"],
      ["a8", "s4"],
      ["a8", "s5"],
    ]);
    expect(
      screen.queryByRole("button", { name: /generate ai explanation/i }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Directory" }));
    await screen.findByRole("heading", { name: "Sponsor directory page" });
    fireEvent.click(screen.getByRole("link", { name: "Discovery" }));
    expect(await screen.findByText("Validated explanation for a8 / s2")).toBeInTheDocument();
    expect(results).toHaveBeenCalledTimes(4);
  });

  it("requests the current explanation instead of displaying a revision 3 cache entry", async () => {
    const queryClient = new QueryClient();
    const context = await getExplanationContext("a1", "s1");
    if (context.state !== "success") throw new Error("Expected Stackline to be recommended");
    const old = "The sponsor's cloud infrastructure may be relevant to the attendee’s priority.";
    queryClient.setQueryData(
      ["match-explanation", "a1", "s1", getExplanationEvidenceVersion("a1", "s1"), "3"],
      {
        state: "success",
        mode: "live",
        data: { ...context.data.fallback, source: "llm", summary: old },
      },
    );
    const response = {
      state: "success",
      mode: "synthetic-preview",
      data: context.data.fallback,
    } as const;
    const service = vi
      .spyOn(sponsorServices, "generateMatchExplanation")
      .mockResolvedValue(response);
    await renderDiscovery(queryClient);
    await waitFor(() => expect(service).toHaveBeenCalledWith("a1", "s1"));
    expect(screen.queryByText(old)).not.toBeInTheDocument();
  });

  it("shows the new attendee's preview while the previous request is still pending", async () => {
    let finishAlex: (() => void) | undefined;
    let finishJamie: (() => void) | undefined;
    vi.spyOn(sponsorServices, "generateMatchExplanation").mockImplementation(
      async (attendeeId, sponsorId) => {
        const context = await getExplanationContext(attendeeId, sponsorId);
        if (context.state !== "success") return context;
        if (sponsorId === "s1") {
          await new Promise<void>((resolve) => {
            if (attendeeId === "a1") finishAlex = resolve;
            else finishJamie = resolve;
          });
        }
        return {
          state: "success",
          mode: "live",
          data: {
            ...context.data.fallback,
            source: "llm",
            summary: `Explanation for ${attendeeId} / ${sponsorId}`,
          },
        };
      },
    );
    await renderDiscovery();
    await waitFor(() => expect(finishAlex).toBeTypeOf("function"));
    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));
    await waitFor(() => expect(finishJamie).toBeTypeOf("function"));
    const card = (await screen.findByRole("heading", { name: "Stackline" })).closest("article")!;
    expect(within(card).getByText("Why this match?")).toBeInTheDocument();
    await act(async () => finishAlex?.());
    expect(screen.queryByText("Explanation for a1 / s1")).not.toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Request introduction" })).toBeEnabled();
    await act(async () => finishJamie?.());
    expect(await within(card).findByText("Explanation for a8 / s1")).toBeInTheDocument();
    expect(within(card).getByText("Why this match?")).toBeInTheDocument();
  });

  it("retains the evidence preview when an automatic request returns a fabricated claim", async () => {
    vi.stubEnv("OPENAI_API_KEY", "mock-test-key");
    const fabricated = "This sponsor guarantees compliance and counts NASA among its clients.";
    const openai = vi.fn(async () =>
      Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify({
                priorityId: "attendee-need-1",
                capabilityId: "sponsor-capability-1",
                summary: fabricated,
              }),
            },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", openai);
    const explain = vi
      .spyOn(sponsorServices, "generateMatchExplanation")
      .mockImplementation(explainDisplayedMatch);
    await renderDiscovery();
    const card = (await screen.findByRole("heading", { name: "Stackline" })).closest("article")!;
    await waitFor(() => expect(openai).toHaveBeenCalledTimes(3));
    const results = await Promise.all(explain.mock.results.map(({ value }) => value));
    expect(results).toHaveLength(3);
    for (const result of results) {
      expect(result).toMatchObject({
        state: "success",
        data: { source: "deterministic-fallback" },
      });
    }
    expect(within(card).getByText("Why this match?")).toBeInTheDocument();
    expect(screen.queryByText(fabricated)).not.toBeInTheDocument();
    expect(screen.queryByText(/^(AI explanation|Evidence preview)$/i)).not.toBeInTheDocument();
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
