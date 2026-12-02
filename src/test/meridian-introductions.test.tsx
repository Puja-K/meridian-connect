import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoProvider, useDemo } from "@/features/meridian/context";
import { INTRODUCTION_STORAGE_KEY } from "@/features/meridian/introduction-store";
import { MeridianShell } from "@/features/meridian/shell";
import { Route as DiscoveryRoute } from "@/routes/index";
import { Route as DirectoryRoute } from "@/routes/directory";
import { Route as HistoryRoute } from "@/routes/introductions";
import { Route as SponsorInboxRoute } from "@/routes/sponsor-inbox";
import { explainMatchOnServer } from "@/features/meridian/explanation.functions";

vi.mock("@/features/meridian/explanation.functions", () => ({ explainMatchOnServer: vi.fn() }));

beforeEach(() => localStorage.removeItem(INTRODUCTION_STORAGE_KEY));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.mocked(explainMatchOnServer).mockReset();
});

function AttendeeControls() {
  const { setAttendeeId } = useDemo();
  return (
    <>
      <button onClick={() => setAttendeeId("a1")}>Select Alex Morgan</button>
      <button onClick={() => setAttendeeId("a8")}>Select Jamie Wilson</button>
    </>
  );
}

async function renderDemo(path = "/") {
  const queryClient = new QueryClient();
  const root = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <DemoProvider>
          <AttendeeControls />
          <MeridianShell />
        </DemoProvider>
      </QueryClientProvider>
    ),
  });
  const routes = [
    { path: "/", route: DiscoveryRoute },
    { path: "/directory", route: DirectoryRoute },
    { path: "/introductions", route: HistoryRoute },
    { path: "/sponsor-inbox", route: SponsorInboxRoute },
  ].map(({ path, route }) => {
    const component = route.options.component;
    if (!component) throw new Error("Missing route for " + path);
    return createRoute({ getParentRoute: () => root, path, component });
  });
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
}

async function sponsorCard(sponsor: string) {
  const heading = await screen.findByRole("heading", { name: sponsor, level: 3 });
  const card = heading.closest("article");
  if (!card) throw new Error("Expected a sponsor card");
  return within(card);
}

async function openReview(sponsor: string) {
  const card = await sponsorCard(sponsor);
  const trigger = card.getByRole("button", { name: "Request introduction" });
  expect(trigger).toBeEnabled();
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = await screen.findByRole("dialog");
  const consent = within(dialog).getByRole("checkbox");
  const confirm = within(dialog).getByRole("button", { name: "Confirm introduction" });
  expect(consent).not.toBeChecked();
  expect(confirm).toBeDisabled();
  return { dialog, consent, confirm, trigger };
}

async function confirmRequest(review: Awaited<ReturnType<typeof openReview>>) {
  const { dialog, consent, confirm } = review;
  fireEvent.click(consent);
  expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
  fireEvent.click(confirm);
  expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();

  const status = await within(dialog).findByRole("status");
  const title = within(dialog).getByRole("heading", { name: "Review your introduction" });
  expect(title.nextElementSibling).toBe(status);
  expect(status).toHaveTextContent("Introduction request submitted");
  expect(
    within(dialog).queryByRole("button", { name: "Confirm introduction" }),
  ).not.toBeInTheDocument();
  return status;
}

async function saveRequest(sponsor: string) {
  const review = await openReview(sponsor);
  await confirmRequest(review);
  fireEvent.click(within(review.dialog).getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const card = await sponsorCard(sponsor);
  expect(card.getByRole("button", { name: "Introduction requested" })).toBeDisabled();
  await waitFor(() => expect(card.getByRole("heading", { name: sponsor })).toHaveFocus());
}

const historyLink = (count: number) =>
  screen.getByRole("link", { name: new RegExp("My introductions\\s*" + count + "$", "i") });

describe("Introduction journeys", () => {
  it("Demo A saves only after consent and keeps the sidebar and history in sync across reload and reset", async () => {
    await renderDemo();
    expect(historyLink(0)).toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveTextContent(/Chicago, Illinois.*December 8–10/);
    const review = await openReview("Stackline");
    expect(within(review.dialog).getByText("alex.morgan@northstar.example")).toBeInTheDocument();
    expect(
      within(review.dialog).queryByText(/synthetic request in this browser/i),
    ).not.toBeInTheDocument();
    fireEvent.click(review.confirm);
    fireEvent.click(within(review.dialog).getByRole("button", { name: "Cancel" }));
    expect(historyLink(0)).toBeInTheDocument();

    const saving = await openReview("Stackline");
    const status = await confirmRequest(saving);
    expect(saving.trigger).toBeDisabled();
    expect(saving.trigger).toHaveTextContent("Introduction requested");
    expect(status).toHaveTextContent(
      "Your introduction request for Stackline has been saved. You can review it in My Introductions.",
    );
    fireEvent.click(within(saving.dialog).getByRole("link", { name: "View My Introductions" }));
    expect(await screen.findByText("Request submitted", { exact: true })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(historyLink(1)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^1\s*Active introduction request$/);
    expect(screen.queryByText(/Browser-local demo history/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Introduction request saved ·/i)).toBeInTheDocument();
    expect(screen.getByText("Authorized contact details", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("View contact details")).toBeInTheDocument();

    cleanup();
    await renderDemo();
    const reloaded = await sponsorCard("Stackline");
    expect(reloaded.getByRole("button", { name: "Introduction requested" })).toBeDisabled();
    fireEvent.click(historyLink(1));
    expect(await screen.findByText("Request submitted", { exact: true })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Reset demo" })[0]!);
    expect(await screen.findByText("No introduction requests yet")).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("link", {
        name: "Discover sponsors",
      }),
    );
    const reset = await sponsorCard("Stackline");
    expect(reset.getByRole("button", { name: "Request introduction" })).toBeEnabled();
    expect(historyLink(0)).toBeInTheDocument();
    expect(localStorage.getItem(INTRODUCTION_STORAGE_KEY)).toBeNull();
  });

  it("Demo C keeps revoked requests in history and starts the next review unchecked", async () => {
    await renderDemo();
    await saveRequest("Stackline");
    fireEvent.click(historyLink(1));
    await screen.findByText("Request submitted", { exact: true });
    fireEvent.click(screen.getByRole("link", { name: "Discover sponsors" }));
    const card = await sponsorCard("Stackline");
    const requested = card.getByRole("button", { name: "Introduction requested" });
    expect(requested).toBeDisabled();
    fireEvent.click(requested);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(historyLink(1));
    fireEvent.click(await screen.findByRole("button", { name: "Revoke consent" }));
    expect(await screen.findByText("Consent revoked")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^0\s*Active introduction requests$/);
    expect(screen.getByText("Previously authorized contact details")).toBeInTheDocument();
    expect(screen.getByText("View contact details")).toBeInTheDocument();
    expect(historyLink(0)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Discover sponsors" }));
    await saveRequest("Stackline");
    fireEvent.click(historyLink(1));
    expect(await screen.findByText("Request submitted", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Consent revoked")).toBeInTheDocument();
  });

  it("tracks a featured sponsor’s active request independently for each attendee", async () => {
    await renderDemo();
    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));
    expect(await screen.findByText("FEATURED PLATINUM SPONSOR")).toBeInTheDocument();
    await saveRequest("Nexora");

    fireEvent.click(screen.getByRole("link", { name: "Sponsor directory" }));
    const directory = await sponsorCard("Nexora");
    expect(directory.getByRole("button", { name: "Introduction requested" })).toBeDisabled();
    fireEvent.click(screen.getByRole("link", { name: "Discover sponsors" }));
    await screen.findByText("FEATURED PLATINUM SPONSOR");
    const featured = await sponsorCard("Nexora");
    expect(featured.getByRole("button", { name: "Introduction requested" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Select Alex Morgan" }));
    const organic = screen.getByRole("region", { name: "Organic sponsor recommendations" });
    expect(await within(organic).findByRole("heading", { name: "Nexora" })).toBeInTheDocument();
    expect(
      (await sponsorCard("Nexora")).getByRole("button", { name: "Request introduction" }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));
    await screen.findByText("FEATURED PLATINUM SPONSOR");
    expect(
      (await sponsorCard("Nexora")).getByRole("button", { name: "Introduction requested" }),
    ).toBeDisabled();
  });

  it("starts at zero and uses the plural label when two requests are active", async () => {
    await renderDemo("/introductions");
    expect(screen.getByRole("status")).toHaveTextContent(/^0\s*Active introduction requests$/);
    fireEvent.click(screen.getByRole("link", { name: "Sponsor directory" }));
    await saveRequest("Stackline");
    await saveRequest("Nexora");
    fireEvent.click(historyLink(2));
    await screen.findByText("Active introduction requests");
    expect(screen.getByRole("status")).toHaveTextContent(/^2\s*Active introduction requests$/);
  });

  it("shows a failed-save alert below the title and allows a retry with no duplicate request", async () => {
    await renderDemo();
    const { dialog, consent, confirm } = await openReview("Stackline");
    fireEvent.click(consent);
    const failingWrite = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage unavailable");
    });
    fireEvent.click(confirm);
    const alert = await within(dialog).findByRole("alert");
    expect(
      within(dialog).getByRole("heading", { name: "Review your introduction" }).nextElementSibling,
    ).toBe(alert);
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
    expect(consent).toBeChecked();
    expect(confirm).toBeEnabled();
    expect(localStorage.getItem(INTRODUCTION_STORAGE_KEY)).toBeNull();
    failingWrite.mockRestore();

    fireEvent.click(confirm);
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "Introduction request submitted",
    );
    fireEvent.click(within(dialog).getByRole("link", { name: "View My Introductions" }));
    await screen.findByText("Request submitted", { exact: true });
    expect(screen.getByRole("status")).toHaveTextContent(/^1\s*Active introduction request$/);
  });

  it("disables creation while keeping the directory and navigation available", async () => {
    await renderDemo();
    await screen.findByRole("heading", { name: "Nexora" });
    fireEvent.click(screen.getByRole("switch", { name: "Personalized discovery" }));
    expect(await screen.findByText(/personalized discovery is off/i)).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Request introduction" });
    expect(buttons).toHaveLength(6);
    for (const button of buttons) expect(button).toBeDisabled();
    expect(historyLink(0)).toBeInTheDocument();
  });

  it("server-rendered counts avoid storage access and hydrate to saved history", async () => {
    await renderDemo();
    await saveRequest("Stackline");
    cleanup();

    function Count() {
      const { history } = useDemo();
      return <output>{history.length}</output>;
    }
    const tree = (
      <DemoProvider>
        <Count />
      </DemoProvider>
    );
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    const container = document.createElement("div");
    container.innerHTML = renderToString(tree);
    expect(container.textContent).toBe("0");
    expect(getItem).not.toHaveBeenCalled();

    const onRecoverableError = vi.fn();
    render(tree, { hydrate: true, container, onRecoverableError });
    await waitFor(() => expect(container.textContent).toBe("1"));
    expect(getItem).toHaveBeenCalledWith(INTRODUCTION_STORAGE_KEY);
    expect(onRecoverableError).not.toHaveBeenCalled();
  });
});

describe("Sponsor Inbox journey", () => {
  const inboxLink = () => screen.getByRole("link", { name: "Sponsor Inbox" });
  const chooseSponsor = (id: string) =>
    fireEvent.change(screen.getByLabelText("Demo sponsor"), { target: { value: id } });
  const feedbackGroup = () =>
    screen.getByRole("radiogroup", {
      name: "How relevant is this introduction to your business?",
    });

  it("counts each current consent-active rating once and refreshes the summary for the selected sponsor", async () => {
    await renderDemo();
    await saveRequest("Stackline");
    fireEvent.click(screen.getByRole("button", { name: "Select Jamie Wilson" }));
    await saveRequest("Stackline");
    fireEvent.click(inboxLink());
    await screen.findByLabelText("Demo sponsor");
    chooseSponsor("s1");
    const alex = within(screen.getByRole("heading", { name: /^Alex Morgan$/ }).closest("article")!);
    const jamie = within(
      screen.getByRole("heading", { name: /^Jamie Wilson$/ }).closest("article")!,
    );
    expect(screen.getByText("No feedback yet.")).toBeInTheDocument();

    fireEvent.click(alex.getByRole("radio", { name: "Highly relevant" }));
    expect(await alex.findByText("Feedback saved.")).toBeInTheDocument();
    expect(alex.getByRole("radio", { name: "Highly relevant" })).toBeChecked();
    expect(screen.getByText("1 of 1 rated introduction")).toBeInTheDocument();
    fireEvent.click(jamie.getByRole("button", { name: "Decline" }));
    expect(await jamie.findByText("Introduction declined.")).toBeInTheDocument();
    expect(jamie.getByRole("radio", { name: "Not relevant" })).not.toBeChecked();
    expect(screen.getByText("1 of 1 rated introduction")).toBeInTheDocument();
    fireEvent.click(jamie.getByRole("radio", { name: "Not relevant" }));
    expect(await screen.findByText("1 of 2 rated introductions")).toBeInTheDocument();

    fireEvent.click(alex.getByRole("button", { name: "Accept introduction" }));
    expect(await alex.findByText("Introduction accepted.")).toBeInTheDocument();
    expect(alex.getByRole("radio", { name: "Highly relevant" })).toBeChecked();
    fireEvent.click(alex.getByRole("radio", { name: "Somewhat relevant" }));
    expect(await screen.findByText("0 of 2 rated introductions")).toBeInTheDocument();
    expect(alex.getByRole("radio", { name: "Somewhat relevant" })).toBeChecked();

    chooseSponsor("s2");
    expect(screen.getByText("No feedback yet.")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    chooseSponsor("s1");
    expect(screen.getByText("0 of 2 rated introductions")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Select Alex Morgan" }));
    fireEvent.click(historyLink(1));
    fireEvent.click(await screen.findByRole("button", { name: "Revoke consent" }));
    await screen.findByText("Consent revoked", { exact: true });
    fireEvent.click(inboxLink());
    await screen.findByRole("heading", { name: "Sponsor Inbox" });
    expect(screen.getByText("0 of 1 rated introduction")).toBeInTheDocument();
    const revoked = within(
      screen.getByRole("heading", { name: "Introduction request" }).closest("article")!,
    );
    expect(revoked.queryByRole("radio")).not.toBeInTheDocument();
    expect(revoked.queryByText("alex.morgan@northstar.example")).not.toBeInTheDocument();
  });

  it("shows a save error and preserves the saved selection and metric", async () => {
    await renderDemo();
    await saveRequest("Stackline");
    fireEvent.click(inboxLink());
    await screen.findByLabelText("Demo sponsor");
    chooseSponsor("s1");
    const group = within(feedbackGroup());
    fireEvent.click(group.getByRole("radio", { name: "Highly relevant" }));
    await screen.findByText("Feedback saved.");
    const before = localStorage.getItem(INTRODUCTION_STORAGE_KEY);

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    fireEvent.click(group.getByRole("radio", { name: "Somewhat relevant" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No change was saved.");
    expect(screen.queryByText("Feedback saved.")).not.toBeInTheDocument();
    expect(group.getByRole("radio", { name: "Highly relevant" })).toBeChecked();
    expect(group.getByRole("radio", { name: "Somewhat relevant" })).not.toBeChecked();
    expect(screen.getByText("1 of 1 rated introduction")).toBeInTheDocument();
    expect(localStorage.getItem(INTRODUCTION_STORAGE_KEY)).toBe(before);
  });

  it("starts empty, accepts a recorded request without waiting for AI and shares status with the attendee", async () => {
    await renderDemo("/sponsor-inbox");
    chooseSponsor("s1");
    expect(screen.getByText("No introduction requests yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Discover sponsors" }));
    await saveRequest("Stackline");
    fireEvent.click(inboxLink());
    await screen.findByRole("heading", { name: "Sponsor Inbox" });
    expect(await screen.findByRole("heading", { name: "Alex Morgan" })).toBeInTheDocument();
    expect(screen.getByText("alex.morgan@northstar.example")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Why this opportunity?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept introduction" }));
    expect(await screen.findByText("Introduction accepted.")).toBeInTheDocument();
    expect(screen.getByText("Accepted introductions").nextElementSibling).toHaveTextContent("1");
    expect(screen.queryByRole("button", { name: "Decline" })).not.toBeInTheDocument();
    chooseSponsor("s2");
    expect(screen.getByText("No introduction requests yet.")).toBeInTheDocument();
    expect(screen.queryByText("alex.morgan@northstar.example")).not.toBeInTheDocument();
    fireEvent.click(historyLink(1));
    expect(await screen.findByText("Accepted", { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Discover sponsors" }));
    expect(
      (await sponsorCard("Stackline")).getByRole("button", { name: "Introduction requested" }),
    ).toBeDisabled();
  });

  it("loads opportunity text automatically and discards a response arriving after revocation", async () => {
    const summary =
      "Cloud infrastructure could give your team a way to explore the attendee’s scaling needs.";
    const explanation = {
      source: "llm" as const,
      summary,
      matchedNeeds: [],
      relevantCapabilities: [],
      evidenceIds: [],
    };
    const reply = { state: "success" as const, mode: "live" as const, data: explanation };
    let finish!: () => void;
    const deferred = new Promise<typeof reply>((resolve) => {
      finish = () => resolve(reply);
    });
    const rpc = vi.mocked(explainMatchOnServer);
    rpc.mockImplementation(async ({ data }) =>
      data && "opportunity" in data
        ? deferred
        : {
            state: "error",
            code: "TEST",
            message: "Unavailable.",
          },
    );

    await renderDemo();
    await saveRequest("Stackline");
    fireEvent.click(inboxLink());
    await screen.findByLabelText("Demo sponsor");
    chooseSponsor("s1");
    await waitFor(() =>
      expect(
        rpc.mock.calls.some(([options]) => options?.data && "opportunity" in options.data),
      ).toBe(true),
    );
    const data = rpc.mock.calls.find(
      ([options]) => options?.data && "opportunity" in options.data,
    )?.[0]?.data;
    expect(JSON.stringify(data)).not.toMatch(/Alex Morgan|northstar|request-|consent|Platinum/i);

    fireEvent.click(historyLink(1));
    fireEvent.click(await screen.findByRole("button", { name: "Revoke consent" }));
    await screen.findByText("Consent revoked", { exact: true });
    await act(async () => finish());
    fireEvent.click(inboxLink());
    await screen.findByText("Consent revoked", { exact: true });
    expect(screen.queryByText(summary)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Why this opportunity?" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("alex.morgan@northstar.example")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accept introduction" })).not.toBeInTheDocument();
    expect(screen.getByText("Awaiting response").nextElementSibling).toHaveTextContent("0");
    expect(
      rpc.mock.calls.filter(([options]) => options?.data && "opportunity" in options.data),
    ).toHaveLength(1);
  });
});
