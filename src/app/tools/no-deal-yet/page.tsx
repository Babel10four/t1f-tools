import type { Metadata } from "next";
import { NoDealAssistant } from "./no-deal-assistant";

export const metadata: Metadata = {
  title: "No Deal Yet",
  description: "Talk through a borrower’s questions and prepare a follow-up before there’s a property to quote.",
};

export default function NoDealPage() {
  return <NoDealAssistant />;
}
