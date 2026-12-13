import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { loginSchema } from "@app/contracts";
import { Button, Container, Field, Input } from "../../../components/ui";
import { safeRedirect, signInErrorMessage } from "../auth-errors";
import { useAuth } from "../auth-context";
import { toFieldErrors } from "../field-errors";

interface LoginState {
  from?: string;
  registered?: boolean;
}

const FIELD_MESSAGES: Record<string, string> = {
  email: "Enter a valid email address.",
  password: "Password must be 8 to 128 characters.",
};

export function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LoginState | null;
  const redirectTo = safeRedirect(state?.from);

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
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const parsed = loginSchema.safeParse({ email, password });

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
      await login(parsed.data);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setServerError(signInErrorMessage(error));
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
            Eventra · Sign in
          </p>

          <h1 className="mt-4 font-display text-[clamp(2.6rem,7vw,4.5rem)] leading-[0.92] uppercase tracking-[-0.06em]">
            Welcome back.
          </h1>

          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-muted">
            Sign in to book tickets, keep your plans together and manage events
            if you are an organizer.
          </p>

          {state?.registered ? (
            <p
              role="status"
              className="mt-6 rounded-lg border border-olive bg-olive/40 px-3 py-2 text-[13px] font-bold text-ink"
            >
              Account created. Sign in to continue.
            </p>
          ) : null}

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

            <Field id="password" label="Password" error={fieldErrors.password}>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "password-error" : undefined}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>

            <Button type="submit" variant="accent" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-[13px] text-muted">
            New here?{" "}
            <Link
              to="/register"
              className="font-bold text-ink underline decoration-orange decoration-2 underline-offset-4"
            >
              Create an account
            </Link>
          </p>
        </div>

        <aside
          aria-hidden="true"
          className="relative hidden overflow-hidden rounded-card border border-line bg-ink md:block"
        >
          <img
            src="/images/catalog/jazz-club.webp"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
          <blockquote className="absolute inset-x-6 bottom-6 text-paper">
            <p className="font-display text-3xl leading-none uppercase tracking-[-0.05em]">
              One place for every night out.
            </p>
            <p className="mt-2 text-[13px] text-paper/75">
              Live music, theatre, art and sport.
            </p>
          </blockquote>
        </aside>
      </section>
    </Container>
  );
}
