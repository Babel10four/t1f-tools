/** Call only after validating the tool's event allowlist. */
export function postEngagement(data: object): void {
  try {
    void fetch("/api/deal/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Best effort: navigation, quoting and copies never wait on telemetry.
  }
}
