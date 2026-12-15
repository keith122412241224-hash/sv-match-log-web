export const memberReportsPath = "/environment/reports";

// Older bookmarks and article links can carry a dashboard selection. It never filters the articles.
export function memberReportLinks(params: Record<string, string | string[] | undefined> = {}) {
  const filters = new URLSearchParams();
  for (const key of ["environment", "period", "ranks", "rank"]) {
    const value = params[key];
    if (typeof value === "string") filters.set(key, value);
  }
  return {
    archive: memberReportsPath + (filters.size ? "?" + filters : ""),
    articleQuery: "?tab=reports" + (filters.size ? "&" + filters : ""),
    dashboard: filters.size ? "/environment?" + filters : null,
  };
}
