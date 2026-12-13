import { render } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { routes } from "../app/router";
import { AuthProvider } from "../features/auth/auth-provider";

/**
 * Mount the real route table with a memory history so behaviour tests exercise
 * the same layout, guards and pages as the browser.
 */
export function renderAppAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );

  return router;
}
