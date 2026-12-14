import type { Metadata } from "next";
import { SubmissionAssistant } from "./submission-assistant";

export const metadata: Metadata = {
  title: "Borrower Submission Assistant",
  description: "Review borrower file items and prepare a follow-up or loan expert handoff.",
};

export default function BorrowerSubmissionPage() {
  return <SubmissionAssistant />;
}
