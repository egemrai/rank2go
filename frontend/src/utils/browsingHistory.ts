export interface BrowsingHistoryEntry {
    offerId: string;
    serviceName: string;
    viewedAt: number;
}

export const BROWSING_HISTORY_KEY = "rank2go:browsing-history:v1";
export const BROWSING_HISTORY_EVENT = "rank2go:browsing-history-updated";

const MAX_ITEMS = 20;

function isHistoryEntry(value: unknown): value is BrowsingHistoryEntry {
    if (typeof value !== "object" || value === null) return false;

    const entry = value as Partial<BrowsingHistoryEntry>;

    return (
        typeof entry.offerId === "string" &&
        /^[a-f\d]{24}$/i.test(entry.offerId) &&
        typeof entry.serviceName === "string" &&
        entry.serviceName.trim().length > 0 &&
        typeof entry.viewedAt === "number" &&
        Number.isFinite(entry.viewedAt) &&
        entry.viewedAt > 0
    );
}

export function readBrowsingHistory(): BrowsingHistoryEntry[] {
    if (typeof window === "undefined") return [];

    try {
        const saved: unknown = JSON.parse(
            window.localStorage.getItem(BROWSING_HISTORY_KEY) ?? "[]"
        );

        if (!Array.isArray(saved)) return [];

        const seen = new Set<string>();

        return saved
            .filter(isHistoryEntry)
            .sort((a, b) => b.viewedAt - a.viewedAt)
            .filter(entry => {
                const key = `${entry.serviceName}:${entry.offerId.toLowerCase()}`;

                if (seen.has(key)) return false;

                seen.add(key);
                return true;
            })
            .slice(0, MAX_ITEMS);
    } catch {
        return [];
    }
}

export function recordOfferView(
    offerId: string,
    serviceName: string
): void {
    if (typeof window === "undefined") return;

    const entry: BrowsingHistoryEntry = {
        offerId: offerId.toLowerCase(),
        serviceName: serviceName.trim(),
        viewedAt: Date.now(),
    };

    if (!isHistoryEntry(entry)) return;

    const previous = readBrowsingHistory().filter(item => (
        item.offerId.toLowerCase() !== entry.offerId ||
        item.serviceName !== entry.serviceName
    ));

    const history = [entry, ...previous].slice(0, MAX_ITEMS);

    try {
        window.localStorage.setItem(
            BROWSING_HISTORY_KEY,
            JSON.stringify(history)
        );

        window.dispatchEvent(new Event(BROWSING_HISTORY_EVENT));
    } catch {
        // Geçmiş kaydedilemese de ilan sayfası çalışmaya devam eder.
    }
}
