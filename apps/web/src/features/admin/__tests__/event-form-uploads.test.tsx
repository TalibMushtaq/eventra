import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ImageUploadResponse, PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { CreateEventButton, EditEventButton } from "../components/event-form";

const storedEvent: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-JAZZ-01",
  name: "Jazz Night",
  venue: "The Blue Room, Mumbai",
  category: "Concert",
  startsAt: "2026-12-19T20:00:00.000+05:30",
  ticketPriceMinor: 125_050,
  capacity: 120,
  seatsAvailable: 42,
  description: "An intimate evening of standards.",
  coverImageUrl: "/images/catalog/jazz-club.webp",
  galleryImageUrls: ["/images/galleries/theatre/one.webp"],
  latitude: 19.076,
  longitude: 72.8777,
};

const uploadedUrl = "/api/media/6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f.png";

function renderCreate(): void {
  render(
    <MemoryRouter>
      <CreateEventButton onSaved={vi.fn()} />
    </MemoryRouter>,
  );
}

function renderEdit(event: PublicEvent = storedEvent): void {
  render(
    <MemoryRouter>
      <EditEventButton event={event} onSaved={vi.fn()} />
    </MemoryRouter>,
  );
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /Create event|Edit/ }));
  return screen.getByRole("dialog");
}

function imageFile(name = "cover.png", type = "image/png"): File {
  return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type });
}

function pngUpload(url = uploadedUrl): ImageUploadResponse {
  return { image: { url } };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("admin image uploads", () => {
  it("shows progress and fills the cover URL after a successful upload", async () => {
    let resolveUpload!: (value: ImageUploadResponse) => void;
    const upload = vi.spyOn(api.media, "upload").mockImplementation(
      (_file, options) => {
        options?.onProgress?.({ loaded: 50, total: 100, percent: 50 });
        return new Promise<ImageUploadResponse>((resolve) => {
          resolveUpload = resolve;
        });
      },
    );
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    fireEvent.change(within(dialog).getByLabelText("Choose cover image"), {
      target: { files: [imageFile()] },
    });

    expect(
      await within(dialog).findByText("Uploading 1 of 1… 50%"),
    ).toBeInTheDocument();
    expect(upload).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveUpload(pngUpload());
    });

    expect(within(dialog).getByLabelText("Cover image URL")).toHaveValue(
      uploadedUrl,
    );
    expect(
      dialog.querySelector(`img[src="${uploadedUrl}"]`),
    ).not.toBeNull();
  });

  it("appends every gallery upload, including identical filenames", async () => {
    let sequence = 0;
    const upload = vi
      .spyOn(api.media, "upload")
      .mockImplementation(async () => {
        sequence += 1;
        return pngUpload(
          `/api/media/0f5c2d1e-3a4b-4c5d-8e9f-a0b1c2d3e4f${sequence}.png`,
        );
      });
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    fireEvent.change(within(dialog).getByLabelText("Choose gallery images"), {
      target: {
        files: [imageFile("same.png"), imageFile("same.png")],
      },
    });

    await waitFor(() =>
      expect(
        within(dialog).getAllByRole("button", { name: /^Remove image/ }),
      ).toHaveLength(2),
    );
    expect(upload).toHaveBeenCalledTimes(2);
    expect(
      within(dialog).getByText(
        "/api/media/0f5c2d1e-3a4b-4c5d-8e9f-a0b1c2d3e4f1.png",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "/api/media/0f5c2d1e-3a4b-4c5d-8e9f-a0b1c2d3e4f2.png",
      ),
    ).toBeInTheDocument();
  });

  it("uses the server message for an unsupported file", async () => {
    vi.spyOn(api.media, "upload").mockRejectedValue(
      new ApiError(415, "UNSUPPORTED_FILE_TYPE", "Upload a supported image."),
    );
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    fireEvent.change(within(dialog).getByLabelText("Choose cover image"), {
      target: { files: [imageFile("logo.svg", "image/svg+xml")] },
    });

    expect(
      await within(dialog).findByRole("alert"),
    ).toHaveTextContent("Use a JPEG, PNG or WebP image.");
    expect(
      within(dialog).queryByText(/Uploading 1 of 1/),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Cover image URL")).toHaveValue("");
  });

  it("reports an oversized image and storage failures", async () => {
    const upload = vi
      .spyOn(api.media, "upload")
      .mockRejectedValueOnce(
        new ApiError(413, "FILE_TOO_LARGE", "Too large."),
      )
      .mockRejectedValueOnce(
        new ApiError(502, "STORAGE_UNAVAILABLE", "Storage down."),
      );
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    const input = within(dialog).getByLabelText("Choose cover image");

    fireEvent.change(input, { target: { files: [imageFile()] } });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Images must be 5 MB or smaller.",
    );

    fireEvent.change(input, { target: { files: [imageFile()] } });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Image storage is unavailable. Try again.",
    );
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it("offers a fresh sign-in when the session ends during an upload", async () => {
    vi.spyOn(api.media, "upload").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
    );
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    fireEvent.change(within(dialog).getByLabelText("Choose cover image"), {
      target: { files: [imageFile()] },
    });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Your session has ended. Sign in again to upload images.",
    );
    expect(
      within(dialog).getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");
  });

  it("clears a cover and keeps the URL input usable", async () => {
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    await user.click(within(dialog).getByRole("button", { name: "Clear cover" }));
    expect(within(dialog).getByLabelText("Cover image URL")).toHaveValue("");

    await user.type(
      within(dialog).getByLabelText("Cover image URL"),
      "/images/catalog/live-concert.webp",
    );
    expect(
      dialog.querySelector('img[src="/images/catalog/live-concert.webp"]'),
    ).not.toBeNull();
  });

  it("hides gallery uploads once the maximum is reached", async () => {
    renderEdit({
      ...storedEvent,
      galleryImageUrls: Array.from(
        { length: 8 },
        (_unused, index) => `/images/galleries/theatre/${index}.webp`,
      ),
    });
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    expect(
      within(dialog).queryByLabelText("Choose gallery images"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByText("Maximum of 8 images reached."),
    ).toBeInTheDocument();
  });
});
