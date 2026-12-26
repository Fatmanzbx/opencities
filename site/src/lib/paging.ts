/** How many people one page of the contributors page or its leaderboard shows. */
export const EACH = 12;
export const pagesIn = (total: number) => Math.ceil(total / EACH);
/** The page an address such as `?page=2` asks for, counted from 0. Anything that isn't a page gives the first or the last one. */
export const pageAsked = (asked: string | null, total: number) => Math.min(Math.max(/^\d+$/.test(asked ?? "") ? Number(asked) - 1 : 0, 0), Math.max(pagesIn(total) - 1, 0));
/** The address of a page. The first one keeps the short address. */
export const pageAddress = (path: string, page: number) => (page ? `${path}?page=${page + 1}` : path);
