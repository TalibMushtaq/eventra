import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { LoginPage } from "../features/auth/pages/login-page";
import { RegisterPage } from "../features/auth/pages/register-page";
import { RequireAdmin, RequireAuth } from "../features/auth/require-auth";
import { DiscoveryPage } from "../features/events/pages/discovery-page";
import { EventDetailPage } from "../features/events/pages/event-detail-page";
import { HomePage } from "../features/events/pages/home-page";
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
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      {
        path: "events",
        element: (
          <RequireAuth>
            <DiscoveryPage />
          </RequireAuth>
        ),
      },
      {
        path: "events/:id",
        element: (
          <RequireAuth>
            <EventDetailPage />
          </RequireAuth>
        ),
      },
      {
        path: "bookings",
        element: (
          <RequireAuth>
            <PlaceholderPage
              title="Your bookings"
              description="Ticket history and cancellation controls arrive in Phase 14. Confirmed bookings are already recorded and will appear here."
            />
          </RequireAuth>
        ),
      },
      {
        path: "admin",
        element: (
          <RequireAdmin>
            <PlaceholderPage
              title="Admin"
              description="Event management arrives with the admin phase. Until then, this screen is just a marker."
            />
          </RequireAdmin>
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
