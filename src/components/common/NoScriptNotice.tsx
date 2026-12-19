/** Shown only when JavaScript is disabled or blocked; Octo's app routes are client-rendered. */
export function NoScriptNotice() {
  return (
    <noscript>
      <div
        role="alert"
        style={{ padding: "1rem", textAlign: "center", background: "#fef3c7", color: "#451a03" }}
      >
        Octo needs JavaScript to run. Please enable JavaScript in your browser
        settings and reload this page.
      </div>
    </noscript>
  );
}
