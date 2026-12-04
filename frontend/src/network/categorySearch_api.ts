export interface CategorySearchItem {
    _id: string;
    categoryName: string;
    serviceName: string;
}

interface CategorySearchPage {
    items: CategorySearchItem[];
    nextCursor: string | null;
}

export async function searchServices(
    query: string,
    cursor: string | null,
    signal: AbortSignal,
): Promise<CategorySearchPage> {
    const params = new URLSearchParams({ q: query, limit: "12" });
    if (cursor) params.set("cursor", cursor);

    const response = await fetch(
        `${process.env.REACT_APP_BACKEND_URL}/api/category/search?${params}`,
        { credentials: "include", signal },
    );
    if (!response.ok) {
        throw new Error(response.status === 429
            ? "Too many searches. Please wait and try again."
            : "Search could not be loaded. Please try again.");
    }
    return response.json();
}
