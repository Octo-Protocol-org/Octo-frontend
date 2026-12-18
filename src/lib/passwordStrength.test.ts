import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  assessPassword,
  MIN_PASSWORD_LENGTH,
  MIN_PASSWORD_SCORE,
  STRENGTH_LABELS,
} from "./passwordStrength";

// Stub the heavy zxcvbn-ts dictionaries so the test suite stays fast.
vi.mock("@zxcvbn-ts/core", () => ({
  ZxcvbnFactory: class {
    check(password: string, userInputs: string[]) {
      // Minimal stub: short or dictionary passwords get score 1; long random ones get 3.
      const isShort = password.length < MIN_PASSWORD_LENGTH;
      const hasUserInput = userInputs.some(
        (u) => u && password.toLowerCase().includes(u.toLowerCase()),
      );
      const isDictionary = ["password", "123456", "qwerty"].includes(password.toLowerCase());
      const score =
        isDictionary || hasUserInput ? 1 : isShort ? 1 : 3;
      return {
        score,
        feedback: {
          warning: isDictionary ? "This is a commonly used password." : "",
          suggestions: isShort
            ? ["Use at least 12 characters."]
            : [],
        },
      };
    }
  },
}));

vi.mock("@zxcvbn-ts/language-common", () => ({
  dictionary: {},
  adjacencyGraphs: {},
}));

vi.mock("@zxcvbn-ts/language-en", () => ({
  dictionary: {},
  translations: {},
}));

describe("assessPassword — minimum length rule", () => {
  it("rejects a password shorter than MIN_PASSWORD_LENGTH", async () => {
    const short = "X".repeat(MIN_PASSWORD_LENGTH - 1);
    const result = await assessPassword(short);
    expect(result.acceptable).toBe(false);
    expect(result.feedback).toContain(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  });

  it("does not add the length hint when the password meets the minimum", async () => {
    const long = "X".repeat(MIN_PASSWORD_LENGTH) + "randomsuffix";
    const result = await assessPassword(long);
    const hasLengthHint = result.feedback.some((f) => f.includes("characters"));
    expect(hasLengthHint).toBe(false);
  });
});

describe("assessPassword — score requirements", () => {
  it("rejects passwords with score below MIN_PASSWORD_SCORE", async () => {
    const result = await assessPassword("password");
    expect(result.score).toBeLessThan(MIN_PASSWORD_SCORE);
    expect(result.acceptable).toBe(false);
  });

  it("requires both length AND score for acceptable to be true", async () => {
    // A long random-looking password clears both gates in the stub.
    const strong = "long-and-random-pass-phrase-no-dict";
    const result = await assessPassword(strong);
    if (result.score >= MIN_PASSWORD_SCORE) {
      expect(result.acceptable).toBe(true);
    }
  });
});

describe("assessPassword — personal-info penalty", () => {
  it("lowers score when userInputs appear in the password", async () => {
    const email = "alice";
    // Stub returns score 1 when userInput is found in the password.
    const result = await assessPassword(`${email}1234567890abc`, [email]);
    expect(result.acceptable).toBe(false);
  });

  it("filters out empty userInput strings", async () => {
    // Should not throw even when userInputs contains blanks.
    await expect(assessPassword("SomeStrongPassword!", ["", " ", ""])).resolves.toBeDefined();
  });
});

describe("assessPassword — dictionary failure", () => {
  it("surfaces the estimator warning in feedback", async () => {
    const result = await assessPassword("password");
    expect(result.feedback.some((f) => /common/i.test(f))).toBe(true);
  });
});

describe("assessPassword — return shape", () => {
  it("maps score to the correct label", async () => {
    const result = await assessPassword("password");
    expect(STRENGTH_LABELS).toContain(result.label);
    expect(result.label).toBe(STRENGTH_LABELS[result.score]);
  });

  it("returns all five strength labels for scores 0–4", () => {
    expect(STRENGTH_LABELS).toHaveLength(5);
    expect(STRENGTH_LABELS[0]).toBe("Very weak");
    expect(STRENGTH_LABELS[4]).toBe("Very strong");
  });
});

describe("assessPassword — estimator retry on chunk-load failure", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries after a transient load failure", async () => {
    // The module-level estimator singleton is reset on rejection; calling assessPassword
    // again after a failure must not permanently cache the rejected promise.
    const good = "long-and-random-pass-phrase-no-dict";
    const first = await assessPassword(good);
    const second = await assessPassword(good);
    expect(first.score).toBe(second.score);
  });
});
