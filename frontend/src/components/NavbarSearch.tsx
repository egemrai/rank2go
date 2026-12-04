import { KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiSearch, FiX } from "react-icons/fi";
import useInfiniteScroll from "../hooks/useInfiniteScroll";
import { CategorySearchItem, searchServices } from "../network/categorySearch_api";
import style from "../styles/NavbarSearch.module.css";

const NavbarSearch = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const id = useId();
    const listId = `${id}-results`;
    const wrapperRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const controllerRef = useRef<AbortController>();
    const busyRef = useRef(false);
    const [query, setQuery] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const [items, setItems] = useState<CategorySearchItem[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [activeIndex, setActiveIndex] = useState(-1);
    const [resultsRoot, setResultsRoot] = useState<HTMLDivElement | null>(null);
    const term = query.trim().replace(/\s+/g, " ");
    const showResults = isOpen && term.length >= 2;

    const requestPage = useCallback(async (search: string, cursor: string | null, signal: AbortSignal) => {
        if (signal.aborted || busyRef.current) return;
        busyRef.current = true;
        setIsLoading(true);
        setError("");
        try {
            const page = await searchServices(search, cursor, signal);
            if (signal.aborted) return;
            setItems(current => cursor
                ? Array.from(new Map([...current, ...page.items].map(item => [item._id, item])).values())
                : page.items);
            setNextCursor(page.nextCursor);
        } catch (failure) {
            if (!signal.aborted) {
                setError(failure instanceof Error ? failure.message : "Search could not be loaded.");
            }
        } finally {
            if (!signal.aborted) {
                busyRef.current = false;
                setIsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        controllerRef.current = controller;
        busyRef.current = false;
        setItems([]);
        setNextCursor(null);
        setError("");
        setActiveIndex(-1);
        const search = query.trim().replace(/\s+/g, " ");
        const shouldSearch = isOpen && search.length >= 2;
        setIsLoading(shouldSearch);
        const timer = shouldSearch ? window.setTimeout(() => {
            void requestPage(search, null, controller.signal);
        }, 300) : undefined;

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, isOpen, requestPage]);

    useEffect(() => {
        setIsOpen(false);
        setQuery("");
    }, [location.key]);

    useEffect(() => {
        const closeOutside = (event: PointerEvent) => {
            if (event.target instanceof Node && !wrapperRef.current?.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("pointerdown", closeOutside);
        return () => document.removeEventListener("pointerdown", closeOutside);
    }, []);

    useEffect(() => {
        if (activeIndex >= 0) {
            optionRefs.current[activeIndex]?.scrollIntoView?.({ block: "nearest" });
        }
    }, [activeIndex]);

    const loadNextPage = () => {
        const controller = controllerRef.current;
        if (!controller || !nextCursor || error) return;
        void requestPage(term, nextCursor, controller.signal);
    };

    const { sentinelRef } = useInfiniteScroll({
        root: resultsRoot,
        enabled: showResults && !error,
        hasMore: nextCursor !== null,
        isLoading,
        onLoadMore: loadNextPage,
        rootMargin: "0px 0px 48px 0px",
    });

    const choose = (item: CategorySearchItem) => {
        setIsOpen(false);
        setQuery("");
        navigate(`/category/${encodeURIComponent(item.categoryName)}/${encodeURIComponent(item.serviceName)}`);
    };

    const handleKeys = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
            event.preventDefault();
            setIsOpen(false);
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setIsOpen(true);
            if (!items.length) return;
            if (event.key === "ArrowDown") {
                setActiveIndex(index => Math.min(index + 1, items.length - 1));
                if (activeIndex === items.length - 1 && !isLoading) loadNextPage();
            } else {
                setActiveIndex(index => index < 0 ? items.length - 1 : Math.max(0, index - 1));
            }
        } else if (event.key === "Enter" && showResults && items.length) {
            event.preventDefault();
            choose(items[Math.max(0, activeIndex)]);
        } else if (event.key === "Tab") {
            setIsOpen(false);
        }
    };

    return (
        <div className={style.wrapper} ref={wrapperRef}>
            <div className={style.inputWrap}>
                <FiSearch className={style.searchIcon} aria-hidden="true" />
                <input
                    ref={inputRef}
                    className={style.input}
                    type="text"
                    role="combobox"
                    aria-label="Search games and services"
                    aria-autocomplete="list"
                    aria-expanded={showResults}
                    aria-controls={showResults ? listId : undefined}
                    aria-activedescendant={showResults && items[activeIndex] ? `${id}-${items[activeIndex]._id}` : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={80}
                    placeholder="Search games or services"
                    value={query}
                    onChange={event => {
                        controllerRef.current?.abort();
                        setQuery(event.target.value);
                        setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleKeys}
                />
                {query && <button
                    type="button"
                    className={style.clear}
                    aria-label="Clear search"
                    onClick={() => { setQuery(""); inputRef.current?.focus(); }}
                ><FiX aria-hidden="true" /></button>}
            </div>

            {showResults && <div className={style.dropdown}>
                <div ref={setResultsRoot} className={style.results}>
                    <div id={listId} role="listbox" aria-label="Games and services" aria-busy={isLoading}>
                        {items.map((item, index) => (
                            <button
                                key={item._id}
                                id={`${id}-${item._id}`}
                                ref={node => { optionRefs.current[index] = node; }}
                                type="button"
                                role="option"
                                tabIndex={-1}
                                aria-selected={activeIndex === index}
                                className={`${style.result} ${activeIndex === index ? style.active : ""}`}
                                onMouseDown={event => event.preventDefault()}
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => choose(item)}
                            >
                                <span className={style.category}>{item.categoryName}</span>
                                <span className={style.service}>{item.serviceName}</span>
                            </button>
                        ))}
                    </div>
                    {isLoading && <p className={style.status} role="status">Searching…</p>}
                    {!isLoading && !error && !items.length && <p className={style.status} role="status">No results found.</p>}
                    {error && <div className={style.status}>
                        <p role="alert">{error}</p>
                        <button type="button" className={style.retry} onClick={() => {
                            const controller = controllerRef.current;
                            if (controller) void requestPage(term, nextCursor, controller.signal);
                        }}>Retry</button>
                    </div>}
                    <div ref={sentinelRef} className={style.sentinel} aria-hidden="true" />
                    {!isLoading && !error && nextCursor && <button
                        type="button" className={style.more} onClick={loadNextPage}
                    >Show more</button>}
                </div>
            </div>}
        </div>
    );
};

export default NavbarSearch;
