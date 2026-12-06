import { useState } from "react";
import { cloud } from "./client";
export function Account({
  recover,
  onRecovered,
}: {
  recover: boolean;
  onRecovered: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section>
      <h1>
        {recover
          ? "Choose a new password"
          : mode === "signin"
            ? "Sign in"
            : mode === "signup"
              ? "Create an account"
              : "Reset your password"}
      </h1>
      <form
        className="account"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg("");
          try {
            const url = new URL("/library/", location.origin).href;
            if (recover) {
              const { error } = await cloud.auth.updateUser({ password });
              if (error) throw error;
              onRecovered();
            } else if (mode === "reset") {
              const { error } = await cloud.auth.resetPasswordForEmail(email, {
                redirectTo: url,
              });
              if (error) throw error;
              setMsg("Check your email for the reset link.");
            } else if (mode === "signup") {
              const { error } = await cloud.auth.signUp({
                email,
                password,
                options: { emailRedirectTo: url },
              });
              if (error) throw error;
              setMsg("Check your email to confirm your account.");
            } else {
              const { error } = await cloud.auth.signInWithPassword({
                email,
                password,
              });
              if (error) throw error;
            }
          } catch (err) {
            setMsg((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {!recover && (
          <label>
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {(recover || mode !== "reset") && (
          <label>
            Password
            <input
              type="password"
              required
              minLength={recover || mode === "signup" ? 8 : 1}
              autoComplete={
                recover || mode === "signup"
                  ? "new-password"
                  : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}
        <button disabled={busy}>
          {recover
            ? "Save password"
            : mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : "Send reset link"}
        </button>
      </form>
      {!recover && (
        <div className="controls">
          {(["signin", "signup", "reset"] as const)
            .filter((v) => v !== mode)
            .map((v) => (
              <button
                key={v}
                onClick={() => {
                  setMode(v);
                  setMsg("");
                }}
              >
                {v === "signup"
                  ? "Create account"
                  : v === "reset"
                    ? "Forgot password?"
                    : "Sign in"}
              </button>
            ))}
        </div>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
