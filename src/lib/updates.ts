export type UpdateSection = {
  date: string;
  items: string[];
};

export function parseUpdateLog(markdown: string): UpdateSection[] {
  const sections: UpdateSection[] = [];
  let current: UpdateSection | null = null;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const dateMatch = line.match(/^##\s+(\d{4}-\d{2}-\d{2})\s*$/);
    if (dateMatch) {
      current = { date: dateMatch[1]!, items: [] };
      sections.push(current);
      continue;
    }
    if (!current) continue;
    const bulletMatch = line.match(/^-\s+(.*)$/);
    if (bulletMatch) {
      current.items.push(bulletMatch[1]!.trim());
      continue;
    }
    if (line.trim() && current.items.length > 0 && /^\s{2,}/.test(rawLine)) {
      current.items[current.items.length - 1] += ` ${line.trim()}`;
    }
  }

  return sections
    .filter((section) => section.items.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}
