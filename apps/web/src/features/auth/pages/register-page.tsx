import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { registerSchema } from "@app/contracts";
import { ApiError } from "../../../lib/api";
import { Button, Container, Field, Input } from "../../../components/ui";
import { registerErrorMessage } from "../auth-errors";
import { useAuth } from "../auth-context";
import { toFieldErrors } from "../field-errors";

const FIELD_MESSAGES: Record<string, string> = {
  name: "Enter your name.",
  email: "Enter a valid email address.",
  password: "Password must be 8 to 128 characters.",
};

export function RegisterPage() {
  const { status, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const hasErrors = Object.keys(fieldErrors).length > 0;

  useEffect(() => {
    if (serverError || hasErrors) {
      summaryRef.current?.focus();
    }
  }, [serverError, hasErrors]);

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const parsed = registerSchema.safeParse({ name, email, password });

    if (!parsed.success) {
      const errors = toFieldErrors(parsed.error.issues);

      for (const key of Object.keys(errors)) {
        errors[key] = FIELD_MESSAGES[key] ?? errors[key];
      }

      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await register(parsed.data);
      // Sign-up does not create a session, so continue on the login screen.
      navigate("/login", { replace: true, state: { registered: true } });
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 409 || error.code === "EMAIL_IN_USE")
      ) {
        setFieldErrors({
          email: "An account with that email already exists.",
        });
      } else {
        setServerError(registerErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container className="py-12 md:py-20">
      <section className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:items-stretch">
        <div className="max-w-md">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            <span aria-hidden="true" className="size-[9px] rounded-full bg-orange" />
            Eventra · Create account
          </p>

          <h1 className="mt-4 font-display text-[clamp(2.5rem,7vw,4.25rem)] leading-[0.92] uppercase tracking-[-0.06em]">
            Make it a night out.
          </h1>

          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-muted">
            One account for bookings across music, theatre, art and sport.
          </p>

          <form
            noValidate
            aria-busy={submitting}
            onSubmit={handleSubmit}
            className="mt-8 grid gap-5"
          >
            {serverError || hasErrors ? (
              <div
                ref={summaryRef}
                tabIndex={-1}
                role="alert"
                className="rounded-lg border border-burnt/40 bg-[#fff6f2] px-3 py-2 text-[13px] font-bold text-burnt"
              >
                {serverError ?? "Check the highlighted fields and try again."}
              </div>
            ) : null}

            <Field id="name" label="Name" error={fieldErrors.name}>
              <Input
                id="name"
                name="name"
                autoComplete="name"
                value={name}
                invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "name-error" : undefined}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>

            <Field id="email" label="Email" error={fieldErrors.email}>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>

            <Field
              id="password"
              label="Password"
              hint="At least 8 characters."
              error={fieldErrors.password}
            >
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? "password-error" : "password-hint"
                }
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>

            <Button type="submit" variant="accent" disabled={submitting}>
              {submitting ? "Creating account…" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-[13px] text-muted">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-bold text-ink underline decoration-orange decoration-2 underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        </div>

        <aside
          aria-hidden="true"
          className="relative hidden overflow-hidden rounded-card border border-line bg-ink md:block"
        >
          <img
            src="/images/galleries/theatre/cover-wide-stage.webp"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
          <blockquote className="absolute inset-x-6 bottom-6 text-paper">
            <p className="font-display text-3xl leading-none uppercase tracking-[-0.05em]">
              Your next good story starts here.
            </p>
            <p className="mt-2 text-[13px] text-paper/75">
              Book in seconds. Cancel when plans change.
            </p>
          </blockquote>
        </aside>
      </section>
    </Container>
  );
}
