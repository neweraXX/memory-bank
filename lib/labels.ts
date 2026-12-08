// Case ids (KF-102) are internal keys. Readers see "Case 102".
export const caseLabel = (id: string) => id.replace(/^[A-Z]+-(\d+)$/, "Case $1");
