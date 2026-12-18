// #884: budget math renders exact stroop arithmetic, including int64-scale values.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { toStroops } from "@/lib/brands";
import { BudgetMeter } from "./BudgetMeter";

function bar() {
  return document.querySelector<HTMLElement>("[class*='rounded-full bg-danger'], [class*='rounded-full bg-burgundy']");
}

describe("BudgetMeter", () => {
  it("renders a placeholder when no daily budget is set", () => {
    render(<BudgetMeter spentTodayStroops={toStroops("1000")} dailyBudgetStroops={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText(/spent/)).not.toBeInTheDocument();
  });

  it("treats a zero budget as unset", () => {
    render(<BudgetMeter spentTodayStroops={toStroops("0")} dailyBudgetStroops={toStroops("0")} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText(/remaining/)).not.toBeInTheDocument();
  });

  it("shows zero spent and the full budget remaining before any spend", () => {
    render(<BudgetMeter spentTodayStroops={toStroops("0")} dailyBudgetStroops={toStroops("50000000")} />);
    expect(screen.getByText("5 XLM")).toBeInTheDocument();
    expect(screen.getByText("0 XLM spent")).toBeInTheDocument();
    expect(screen.getByText("5 XLM remaining")).toBeInTheDocument();
    expect(bar()!.style.width).toBe("0%");
  });

  it("computes the remaining budget exactly, including int64-scale stroops", () => {
    const budget = "9223372036854775806";
    const half = "4611686018427387903";
    render(<BudgetMeter spentTodayStroops={toStroops(half)} dailyBudgetStroops={toStroops(budget)} />);
    expect(screen.getByText("922337203685.4775806 XLM")).toBeInTheDocument();
    expect(screen.getByText("461168601842.7387903 XLM spent")).toBeInTheDocument();
    expect(screen.getByText("461168601842.7387903 XLM remaining")).toBeInTheDocument();
    expect(bar()!.style.width).toBe("50%");
  });

  it("clamps the meter at 100% and reports zero remaining when the budget is exhausted", () => {
    render(
      <BudgetMeter spentTodayStroops={toStroops("50000001")} dailyBudgetStroops={toStroops("50000000")} />,
    );
    expect(screen.getByText("0 XLM remaining")).toBeInTheDocument();
    expect(bar()!.style.width).toBe("100%");
    expect(bar()!.className).toContain("bg-danger");
  });

  it("clamps the meter at 100% when spending exceeds the budget", () => {
    render(
      <BudgetMeter
        spentTodayStroops={toStroops("9223372036854775807")}
        dailyBudgetStroops={toStroops("100")}
      />,
    );
    expect(bar()!.style.width).toBe("100%");
  });
});
