"use client";

import { formatFriendlyError } from "@/lib/errors";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const info = formatFriendlyError(error, "ERR_INTERNAL_500");

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          backgroundColor: "#F7F5EF",
          color: "#292F2D",
          fontFamily: "system-ui, -apple-system, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "520px",
            width: "100%",
            backgroundColor: "#FFFFFF",
            border: "1px solid #DFDDD5",
            borderRadius: "20px",
            padding: "32px",
            boxShadow: "0 12px 32px rgba(23, 76, 69, 0.08)",
            textAlign: "center",
          }}
        >
          <p
            style={{
              fontFamily: "monospace",
              fontSize: "12px",
              color: "#174C45",
              backgroundColor: "#E4ECE5",
              display: "inline-block",
              padding: "6px 12px",
              borderRadius: "999px",
              margin: "0 0 16px 0",
            }}
          >
            {info.code} · {info.requestId || `HTTP ${info.status}`}
          </p>
          <h1 style={{ fontSize: "24px", margin: "0 0 10px 0", color: "#174C45" }}>
            {info.title}
          </h1>
          <p style={{ fontSize: "15px", color: "#58605C", margin: "0 0 24px 0", lineHeight: 1.5 }}>
            {info.patientMessage}
          </p>
          <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                backgroundColor: "#174C45",
                color: "#FFFFFF",
                border: "none",
                borderRadius: "999px",
                padding: "14px 24px",
                fontSize: "15px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try Again Safely
            </button>
            <a
              href="/patient"
              style={{
                backgroundColor: "#F7F5EF",
                color: "#174C45",
                border: "1px solid #DFDDD5",
                borderRadius: "999px",
                padding: "14px 24px",
                fontSize: "15px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Take Me Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
