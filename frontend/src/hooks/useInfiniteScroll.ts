import { useCallback, useEffect, useRef, useState } from "react";

interface UseInfiniteScrollOptions {
    onLoadMore: () => void;
    hasMore: boolean;
    isLoading: boolean;
    enabled?: boolean;
    /** Scroll container; null uses the browser viewport. */
    root?: Element | null;
    rootMargin?: string;
}

/**
 * Observes a marker placed after the list.
 * The caller owns pagination, errors and the loading state, and must set
 * isLoading while fetching. Each loading cycle allows a new request.
 */
export default function useInfiniteScroll({
    onLoadMore,
    hasMore,
    isLoading,
    enabled = true,
    root = null,
    rootMargin = "0px 0px 160px 0px",
}: UseInfiniteScrollOptions) {
    const [sentinel, setSentinel] = useState<Element | null>(null);
    const loadMoreRef = useRef(onLoadMore);

    useEffect(() => {
        loadMoreRef.current = onLoadMore;
    }, [onLoadMore]);

    const sentinelRef = useCallback((node: Element | null) => {
        setSentinel(node);
    }, []);

    useEffect(() => {
        if (!sentinel || !enabled || !hasMore || isLoading ||
            typeof IntersectionObserver === "undefined") {
            return;
        }

        let active = true;
        let requested = false;
        const observer = new IntersectionObserver(entries => {
            if (!active || requested || !entries.some(entry => entry.isIntersecting)) {
                return;
            }

            // Block duplicate notifications before the caller updates isLoading.
            requested = true;
            observer.unobserve(sentinel);
            loadMoreRef.current();
        }, { root, rootMargin, threshold: 0 });

        observer.observe(sentinel);

        return () => {
            active = false;
            observer.disconnect();
        };
    }, [sentinel, enabled, hasMore, isLoading, root, rootMargin]);

    return { sentinelRef };
}
