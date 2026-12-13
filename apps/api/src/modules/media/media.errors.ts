export class UnsupportedImageTypeError extends Error {
  constructor() {
    super("Upload a JPEG, PNG or WebP image.");
    this.name = "UnsupportedImageTypeError";
  }
}

export class InvalidImageTypeError extends Error {
  constructor() {
    super("The file contents do not match the declared image type.");
    this.name = "InvalidImageTypeError";
  }
}

export class MediaNotFoundError extends Error {
  constructor() {
    super("Image not found.");
    this.name = "MediaNotFoundError";
  }
}
