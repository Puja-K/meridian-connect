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

async function renderDemo(path = "/") {
  const queryClient = new QueryClient();
  const root = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <DemoProvider>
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

async function openReview(sponsor: string) {
  const heading = await screen.findByRole("heading", { name: sponsor, level: 3 });
  const card = heading.closest("article");
  if (!card) throw new Error("Expected a sponsor card");
  fireEvent.click(within(card).getByRole("button", { name: "Request introduction" }));
  const dialog = await screen.findByRole("dialog");
  const consent = within(dialog).getByRole("checkbox");
  const confirm = within(dialog).getByRole("button", { name: "Confirm introduction" });
  expect(consent).not.toBeChecked();
  expect(confirm).toBeDisabled();
  return { dialog, consent, confirm };
}

async function saveRequest(sponsor: string) {
  const { dialog, consent, confirm } = await openReview(sponsor);
  fireEvent.click(consent);
  fireEvent.click(confirm);
  expect(await within(dialog).findByRole("status")).toHaveTextContent(
    /demo introduction request saved/i,
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
}

const historyLink = (count: number) =>
  screen.getByRole("link", { name: new RegExp("My introductions\\s*" + count + "$", "i") });

describe("Introduction journeys", () => {
  it("Demo A saves only after consent and keeps the sidebar and history in sync across reload and reset", async () => {
    await renderDemo();
    expect(historyLink(0)).toBeInTheDocument();
    const review = await openReview("Stackline");
    expect(within(review.dialog).getByText("alex.morgan@northstar.example")).toBeInTheDocument();
    fireEvent.click(review.confirm);
    fireEvent.click(within(review.dialog).getByRole("button", { name: "Cancel" }));
    expect(historyLink(0)).toBeInTheDocument();

    await saveRequest("Stackline");
    expect(historyLink(1)).toBeInTheDocument();
    fireEvent.click(historyLink(1));
    expect(await screen.findByText("Demo request saved")).toBeInTheDocument();
    expect(screen.getByText("1 active request")).toBeInTheDocument();

    cleanup();
    await renderDemo("/introductions");
    expect(await screen.findByText("Demo request saved")).toBeInTheDocument();
    expect(historyLink(1)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Reset demo" })[0]!);
    expect(await screen.findByText("No introduction requests yet")).toBeInTheDocument();
    expect(historyLink(0)).toBeInTheDocument();
    expect(localStorage.getItem(INTRODUCTION_STORAGE_KEY)).toBeNull();
  });

  it("Demo C keeps revoked requests in history and starts the next review unchecked", async () => {
    await renderDemo();
    await saveRequest("Stackline");
    const beforeRevocation = await openReview("Stackline");
    fireEvent.click(within(beforeRevocation.dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.click(historyLink(1));
    fireEvent.click(await screen.findByRole("button", { name: "Revoke consent" }));
    expect(await screen.findByText("Consent revoked")).toBeInTheDocument();
    expect(screen.getByText("0 active requests")).toBeInTheDocument();
    expect(historyLink(0)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Sponsor directory" }));
    await saveRequest("Stackline");
    fireEvent.click(historyLink(1));
    expect(await screen.findByText("Demo request saved")).toBeInTheDocument();
    expect(screen.getByText("Consent revoked")).toBeInTheDocument();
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
