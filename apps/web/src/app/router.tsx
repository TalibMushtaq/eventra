import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { HomePage } from "./pages/home-page";
import { NotFoundPage } from "./pages/not-found-page";
import { PlaceholderPage } from "./pages/placeholder-page";
import { RootLayout } from "./root-layout";

/**
 * The route table is exported on its own so tests can mount it with
 * `createMemoryRouter` instead of touching the real browser history.
 */
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: "events",
        element: (
          <PlaceholderPage
            title="Discover events"
            description="The searchable catalogue lands in the discovery phase. Until then, this screen is just a marker."
          />
        ),
      },
      {
        path: "bookings",
        element: (
          <PlaceholderPage
            title="Your bookings"
            description="Ticket history and cancellations arrive with the booking phase. Until then, this screen is just a marker."
          />
        ),
      },
      {
        path: "admin",
        element: (
          <PlaceholderPage
            title="Admin"
            description="Event management arrives with the admin phase and stays behind the server-enforced admin role. Until then, this screen is just a marker."
          />
        ),
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

/**
 * In React Router 7 the public `Router` type is the legacy `<Router>`
 * component, not a data-router instance, so the instance is named from the
 * factory that creates it.
 */
export type AppRouter = ReturnType<typeof createBrowserRouter>;

export function createAppRouter(): AppRouter {
  return createBrowserRouter(routes);
}
