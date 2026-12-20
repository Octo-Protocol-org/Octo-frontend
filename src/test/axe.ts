import axe from "axe-core";

/**
 * Runs axe-core against a rendered container and throws a readable error listing each violation.
 * Usage: `await expectNoA11yViolations(container)`.
 */
export async function expectNoA11yViolations(container: Element = document.body) {
  // color-contrast needs real layout/painting, which happy-dom does not provide.
  const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
  if (results.violations.length > 0) {
    const report = results.violations
      .map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help}\n` +
          v.nodes.map((n) => `  - ${n.target.join(" ")}`).join("\n"),
      )
      .join("\n\n");
    throw new Error(`Found ${results.violations.length} accessibility violation(s):\n\n${report}`);
  }
}
