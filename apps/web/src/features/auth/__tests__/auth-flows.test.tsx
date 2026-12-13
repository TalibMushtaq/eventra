import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicUser } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { renderAppAt } from "../../../test/render-app";

const baseUser: PublicUser = {
  id: "123e4567-e89b-42d3-a456-426614174000",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "USER",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function mockAnonymous() {
  vi.spyOn(api.auth, "me").mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
  );
}

function mockSession(user: PublicUser) {
  vi.spyOn(api.auth, "me").mockResolvedValue({ user });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("authentication flows", () => {
  it("restores an existing session into the signed-in navigation", async () => {
    mockSession(baseUser);
    renderAppAt("/");

    expect(
      await screen.findByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bookings" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("redirects anonymous visitors from a protected route and returns them after login", async () => {
    mockAnonymous();
    const login = vi.spyOn(api.auth, "login").mockResolvedValue({ user: baseUser });
    vi.spyOn(api.bookings, "mine").mockResolvedValue({ bookings: [] });

    renderAppAt("/bookings");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Welcome back." }),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(login).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: "correct horse battery",
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "My bookings" }),
    ).toBeInTheDocument();
  });

  it("shows a generic message for invalid credentials", async () => {
    mockAnonymous();
    vi.spyOn(api.auth, "login").mockRejectedValue(
      new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password."),
    );

    renderAppAt("/login");
    await screen.findByRole("heading", { level: 1, name: "Welcome back." });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email or password is incorrect.",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Welcome back." }),
    ).toBeInTheDocument();
  });

  it("normalizes registration input and sends the visitor to sign in", async () => {
    mockAnonymous();
    const register = vi
      .spyOn(api.auth, "register")
      .mockResolvedValue({ user: baseUser });

    renderAppAt("/register");
    await screen.findByRole("heading", {
      level: 1,
      name: "Make it a night out.",
    });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "  Ada Lovelace  ");
    await user.type(screen.getByLabelText("Email"), "  Ada@Example.COM ");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(register).toHaveBeenCalledWith({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct horse battery",
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Welcome back." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Account created. Sign in to continue.",
    );
  });

  it("signs out and returns to the public navigation", async () => {
    mockSession(baseUser);
    const logout = vi.spyOn(api.auth, "logout").mockResolvedValue();

    renderAppAt("/");
    const signOut = await screen.findByRole("button", { name: "Sign out" });

    const user = userEvent.setup();
    await user.click(signOut);

    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("shows the admin link only for the current ADMIN role", async () => {
    mockSession({ ...baseUser, role: "ADMIN" });
    renderAppAt("/");

    expect(await screen.findByRole("link", { name: "Admin" })).toHaveAttribute(
      "href",
      "/admin",
    );
  });

  it("keeps ordinary users out of the admin route", async () => {
    mockSession(baseUser);
    renderAppAt("/admin");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Admins only" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You do not have access to this page",
    );
  });
});
