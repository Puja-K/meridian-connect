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

beforeEach(() => localStorage.removeItem(INTRODUCTION_STORAGE_KEY));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
    expect(await screen.findByText("Request saved", { exact: true })).toBeInTheDocument();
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
    expect(await screen.findByText("Request saved", { exact: true })).toBeInTheDocument();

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
    await screen.findByText("Request saved", { exact: true });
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
    expect(await screen.findByText("Request saved", { exact: true })).toBeInTheDocument();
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
    await screen.findByText("Request saved", { exact: true });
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
