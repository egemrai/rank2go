export interface AdminServerAction {
    id: string;
    description: string;
    method: "GET" | "POST" | "DELETE";
    path: string;
    body?: Record<string, string>;
    requiresOfferId?: boolean;
    confirmation?: string;
    unavailable?: boolean;
}

export const adminServerActions: AdminServerAction[] = [
    {
        id: "elasticSearchPingTest",
        description: "Check the Elasticsearch connection.",
        method: "GET",
        path: "/api/elasticSearch/ping",
    },
    {
        id: "bulkIndexOffers",
        description: "Index all MongoDB offers in Elasticsearch.",
        method: "POST",
        path: "/api/elasticSearch/bulkIndexOffers",
    },
    {
        id: "bulkIndexUsers",
        description: "Index all MongoDB users in Elasticsearch.",
        method: "POST",
        path: "/api/elasticSearch/bulkIndexUsers",
    },
    {
        id: "getElasticSearchAllOffers",
        description: "Fetch up to 100 offers from Elasticsearch.",
        method: "GET",
        path: "/api/elasticSearch/getElasticSearchAllOffers",
    },
    {
        id: "getElasticSearchAllUsers",
        description: "Fetch up to 100 users from Elasticsearch.",
        method: "GET",
        path: "/api/elasticSearch/getElasticSearchAllUsers",
    },
    {
        id: "getElasticSearchOffersCount",
        description: "Count offers in Elasticsearch.",
        method: "GET",
        path: "/api/elasticSearch/getElasticSearchOffersCount",
    },
    {
        id: "elasticSearchDeleteOffer",
        description: "Remove one offer from Elasticsearch using its MongoDB ObjectId.",
        method: "POST",
        path: "/api/elasticSearch/elasticSearchDeleteOffer",
        requiresOfferId: true,
        confirmation: "Remove this offer from Elasticsearch? Its MongoDB record will be kept.",
    },
    {
        id: "ESDeleteIndex",
        description: "Index deletion is not implemented in this endpoint; it currently returns the offers count.",
        method: "GET",
        path: "/api/elasticSearch/ESDeleteIndex",
        unavailable: true,
    },
    {
        id: "getDLQJobs",
        description: "Write failed offer queue jobs to the server logs.",
        method: "POST",
        path: "/api/redis/getDLQJobs",
        body: { queueName: "offer" },
    },
    {
        id: "setSoldOffersToComplited",
        description: "Mark eligible confirmed orders as completed.",
        method: "POST",
        path: "/api/offers/setSoldOffersToComplited",
        confirmation: "Mark all eligible confirmed orders as completed?",
    },
    {
        id: "deleteAllBoughtOffers",
        description: "Delete all order records, including sold and bought orders.",
        method: "DELETE",
        path: "/api/offers/deleteAllBoughtOffers",
        confirmation: "Permanently delete every sold and bought order record? This cannot be undone.",
    },
    {
        id: "deleteAllConversationsAndMessages",
        description: "Delete all conversations and messages.",
        method: "DELETE",
        path: "/api/chat/deleteAllConversationsAndMessages",
        confirmation: "Permanently delete all conversations and messages? This cannot be undone.",
    },
];

export async function runAdminServerAction(actionId: string, offerId?: string): Promise<string> {
    const action = adminServerActions.find(item => item.id === actionId);
    if (!action || action.unavailable) throw new Error("This action is unavailable.");

    const trimmedOfferId = offerId?.trim();
    if (action.requiresOfferId && !/^[a-f\d]{24}$/i.test(trimmedOfferId ?? "")) {
        throw new Error("Enter a valid 24-character offer ObjectId.");
    }

    const body = action.requiresOfferId ? { offerId: trimmedOfferId } : action.body;
    const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}${action.path}`, {
        method: action.method,
        credentials: "include",
        ...(body ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        } : {}),
    });

    const text = await response.text();
    let result: unknown = text;
    if (text) {
        try {
            result = JSON.parse(text);
        } catch {
            // Some existing admin endpoints return plain text.
        }
    }

    if (!response.ok) {
        const error = typeof result === "object" && result !== null && "error" in result
            ? String(result.error)
            : text || `Request failed (${response.status}).`;
        throw new Error(error);
    }

    return typeof result === "string"
        ? result || "Request completed with no response body."
        : JSON.stringify(result, null, 2);
}
