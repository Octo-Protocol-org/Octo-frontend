import { describe, expect, it } from "vitest";
import { CheckCircleIcon, LockIcon, WalletIcon } from "./index";

describe("shared SVG icon components", () => {
  it("exports LockIcon, WalletIcon, and CheckCircleIcon", () => {
    expect(typeof LockIcon).toBe("function");
    expect(typeof WalletIcon).toBe("function");
    expect(typeof CheckCircleIcon).toBe("function");
  });
});
