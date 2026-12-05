"use client";

import { useEffect, useState } from "react";
import { Icon } from "./ui.tsx";

const REQUEST_STEPS = [
  "Request ready",
  "Comparison requested",
  "Waiting for the comparison",
];
export function RequestLoader() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step === REQUEST_STEPS.length - 1) return;
    const timer = setTimeout(() => setStep((s) => s + 1), 900);
    return () => clearTimeout(timer);
  }, [step]);
  return (
    <div
      className="request-loader"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <ol>
        {REQUEST_STEPS.map((text, i) => (
          <li
            key={text}
            className={`loader-step ${i === step ? "loader-current" : ""} ${i < step ? "loader-done" : ""}`}
          >
            <span className="loader-tick">
              {i < step ? <Icon name="check" /> : i + 1}
            </span>
            <span>{text}</span>
            {i === step && <span className="sr-only"> — current step</span>}
          </li>
        ))}
      </ol>
      <p className="small muted">
        The service does not report live progress. Waiting for a result or
        error.
      </p>
    </div>
  );
}
