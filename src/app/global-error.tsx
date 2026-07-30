"use client";

/**
 * Last-resort boundary: catches failures in the root layout itself, so it has
 * to render its own <html> and cannot rely on the app's fonts or CSS.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          backgroundColor: "#0a0b0d",
          color: "#f4f5f7",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          padding: "1.5rem",
        }}
      >
        <div style={{ maxWidth: "26rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.35rem", fontWeight: 600, letterSpacing: "-0.02em" }}>
            SmartFit failed to start
          </h1>
          <p style={{ marginTop: "0.75rem", fontSize: "0.875rem", color: "#9ba1ac", lineHeight: 1.6 }}>
            {error.message || "An unexpected error occurred before the app could render."}
          </p>
          <button
            onClick={reset}
            style={{
              marginTop: "1.5rem",
              height: "2.75rem",
              padding: "0 1.25rem",
              borderRadius: "0.75rem",
              border: "none",
              backgroundColor: "#c6f24e",
              color: "#0b0f02",
              fontSize: "0.875rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
