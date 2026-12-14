import type { Topic } from "@/lib/tools/no-deal";

export type Guide = { ask: string; respond: string; close: string };

export const GUIDES: Record<Topic, Guide> = {
  noDeal: {
    ask: "When you find a property you like, how quickly do you usually need to make an offer?",
    respond: "We can start with your borrower application while you’re looking. That gives us a chance to work through questions before you’re up against a deadline.",
    close: "Would you like me to send the application today so we can get started?",
  },
  later: {
    ask: "Are you taking a break from looking, or would you still move on the right property?",
    respond: "That makes sense. We can start reviewing your application now, even if you’re still looking for a property.",
    close: "Would you prefer to get the application now, or pick a day for me to check back?",
  },
  lender: {
    ask: "What does your lender do really well, and when would a second option help?",
    respond: "If that relationship works, keep it. We can talk through what you’d want from a backup before you need one.",
    close: "Would it be useful to look at what it takes to set up a second option?",
  },
  info: {
    ask: "What would you like me to cover in the email so it’s useful to you?",
    respond: "I’ll keep it short. I can explain what we can review now and what we’d need once you find a property.",
    close: "After you’ve had a chance to read it, when would be a good time to compare notes?",
  },
  hesitant: {
    ask: "What would you want to know before deciding whether to apply?",
    respond: "We can start with your questions. You don’t have to make a decision on this call.",
    close: "Would it help to talk through the first step, or should we check back another day?",
  },
  proof: {
    ask: "What does the seller or agent need to see, and when is your offer due?",
    respond: "I can ask our loan expert to review the request and tell us what’s possible. I can’t promise a letter, amount or timing.",
    close: "Can I confirm the details with you and take the request to our loan expert for review?",
  },
};
