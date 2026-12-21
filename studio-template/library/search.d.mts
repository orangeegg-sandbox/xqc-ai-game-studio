export function search<
  T extends {
    id: string;
    title: string;
    category: string;
    summary: string;
    body: string;
  },
>(entries: readonly T[], query: string): T[];
