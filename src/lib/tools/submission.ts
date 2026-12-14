/** Document categories only. Internal cross-checks are never borrower requests. */
export const DOCUMENTS = {
  application: "Borrower application",
  formation: "Entity formation documents",
  agreement: "Operating agreement",
  bank: "Bank statements",
  experience: "Experience documentation",
} as const;

export type DocumentKey = keyof typeof DOCUMENTS;
