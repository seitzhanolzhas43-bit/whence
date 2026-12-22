export const EXAMPLE_QUESTIONS = [
  { id: "march", question: "Why did sales fall in March?" },
  { id: "customers", question: "Which regular customers are we losing, and why?" },
  { id: "reorder", question: "What do we need to reorder this week?" },
  { id: "discounts", question: "Do our discount codes pay off?" },
  { id: "delivery", question: "Are customers happy with our delivery?" },
] as const;

export type ExampleId = (typeof EXAMPLE_QUESTIONS)[number]["id"];
