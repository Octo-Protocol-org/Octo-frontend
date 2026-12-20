import { render } from "@testing-library/react";
import { describe, it } from "vitest";
import { OtpInput } from "@/components/auth/OtpInput";
import IdleLock from "@/components/dashboard/IdleLock";
import { ConfirmModal, CopyField, Modal } from "@/components/dashboard/Modal";
import { expectNoA11yViolations } from "./axe";

describe("accessibility (axe)", () => {
  it("Modal has no violations", async () => {
    const { baseElement } = render(
      <Modal title="Example" onClose={() => {}}>
        <p>Body</p>
      </Modal>,
    );
    await expectNoA11yViolations(baseElement);
  });

  it("ConfirmModal has no violations", async () => {
    const { baseElement } = render(
      <ConfirmModal title="Delete?" message="This cannot be undone." onConfirm={() => {}} onClose={() => {}} />,
    );
    await expectNoA11yViolations(baseElement);
  });

  it("OtpInput has no violations", async () => {
    const { container } = render(<OtpInput value="123" onChange={() => {}} />);
    await expectNoA11yViolations(container);
  });

  it("CopyField has no violations", async () => {
    const { container } = render(<CopyField label="Address" value="GABC123" />);
    await expectNoA11yViolations(container);
  });

  it("IdleLock (idle) has no violations", async () => {
    const { container } = render(<IdleLock warnSeconds={10} timeoutSeconds={20} onIdle={() => {}} />);
    await expectNoA11yViolations(container);
  });
});
