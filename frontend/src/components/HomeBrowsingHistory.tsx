import { useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

import { OfferSmall as OfferModel } from "../models/offerSmall";
import * as OffersApi from "../network/offers_api";
import {
    BrowsingHistoryEntry,
    BROWSING_HISTORY_KEY,
    BROWSING_HISTORY_EVENT,
    readBrowsingHistory,
} from "../utils/browsingHistory";

import OfferCard from "./OfferSmall";
import carouselStyle from "../styles/HomeCategories.module.css";
import style from "../styles/HomeBrowsingHistory.module.css";

const PAGE_SIZE = 5;

const HomeBrowsingHistory = () => {
    const [entries, setEntries] = useState<BrowsingHistoryEntry[]>([]);
    const [offers, setOffers] = useState<OfferModel[]>([]);
    const [loading, setLoading] = useState(false);
    const [hadFailures, setHadFailures] = useState(false);
    const [page, setPage] = useState(0);

    // İlk açılışta geçmişi oku; aynı sekme ve diğer sekmelerdeki
    // geçmiş değişikliklerini dinle.
    useEffect(() => {
        const refreshHistory = () => {
            setEntries(readBrowsingHistory());
        };

        const handleStorage = (event: StorageEvent) => {
            if (
                event.key === BROWSING_HISTORY_KEY ||
                event.key === null
            ) {
                refreshHistory();
            }
        };

        refreshHistory();

        window.addEventListener(
            BROWSING_HISTORY_EVENT,
            refreshHistory
        );
        window.addEventListener("storage", handleStorage);

        return () => {
            window.removeEventListener(
                BROWSING_HISTORY_EVENT,
                refreshHistory
            );
            window.removeEventListener("storage", handleStorage);
        };
    }, []);

    // Saklanan kimliklerle ilanların güncel bilgilerini getir.
    useEffect(() => {
        let active = true;

        setPage(0);
        setOffers([]);
        setHadFailures(false);

        if (entries.length === 0) {
            setLoading(false);
            return;
        }

        setLoading(true);

        async function loadOffers() {
            const results = await Promise.allSettled(
                entries.map(entry => (
                    OffersApi.fetchOffer(
                        entry.serviceName,
                        entry.offerId
                    )
                ))
            );

            if (!active) return;

            const availableOffers: OfferModel[] = [];
            let failed = false;

            // Promise.allSettled sonuçları giriş sırasını korur.
            // Böylece en son görüntülenen ilan en başta kalır.
            for (const result of results) {
                if (result.status === "rejected") {
                    failed = true;
                    continue;
                }

                const offer = result.value;

                if (offer && offer.active === true) {
                    availableOffers.push(offer);
                }
            }

            setOffers(availableOffers);
            setHadFailures(failed);
            setLoading(false);
        }

        void loadOffers();

        return () => {
            active = false;
        };
    }, [entries]);

    const pageCount = Math.ceil(offers.length / PAGE_SIZE);

    const visibleOffers = offers.slice(
        page * PAGE_SIZE,
        (page + 1) * PAGE_SIZE
    );

    // Geçmiş boşsa veya yüklenen ilanların hepsi pasifse gizle.
    if (
        entries.length === 0 ||
        (!loading && offers.length === 0 && !hadFailures)
    ) {
        return null;
    }

    return (
        <section
            className={carouselStyle.section}
            aria-labelledby="home-history-title"
            aria-roledescription="carousel"
        >
            <div className={carouselStyle.header}>
                <h2
                    id="home-history-title"
                    className={carouselStyle.title}
                >
                    Browsing History
                </h2>

                {pageCount > 1 && (
                    <div className={carouselStyle.controls}>
                        <button
                            type="button"
                            className={carouselStyle.arrowButton}
                            aria-label="Previous browsing history"
                            aria-controls="home-history-grid"
                            disabled={page === 0}
                            onClick={() => {
                                setPage(value => Math.max(0, value - 1));
                            }}
                        >
                            <FiChevronLeft aria-hidden="true" />
                        </button>

                        <span
                            className={carouselStyle.pageNumber}
                            aria-live="polite"
                        >
                            {page + 1} / {pageCount}
                        </span>

                        <button
                            type="button"
                            className={carouselStyle.arrowButton}
                            aria-label="Next browsing history"
                            aria-controls="home-history-grid"
                            disabled={page === pageCount - 1}
                            onClick={() => {
                                setPage(value => (
                                    Math.min(pageCount - 1, value + 1)
                                ));
                            }}
                        >
                            <FiChevronRight aria-hidden="true" />
                        </button>
                    </div>
                )}
            </div>

            {loading ? (
                <p role="status">Loading browsing history...</p>
            ) : offers.length === 0 ? (
                <div>
                    <p role="status">
                        Previously viewed offers are currently unavailable.
                    </p>

                    <Button
                        variant="outline-secondary"
                        onClick={() => {
                            setEntries(readBrowsingHistory());
                        }}
                    >
                        Retry
                    </Button>
                </div>
            ) : (
                <>
                    <div
                        key={page}
                        id="home-history-grid"
                        className={`${carouselStyle.gridPage} ${style.grid}`}
                    >
                        {visibleOffers.map(offer => (
                            <div
                                key={`${offer.serviceName}:${offer._id}`}
                                className={style.offerSlot}
                            >
                                <OfferCard offerSmall={offer} />
                            </div>
                        ))}
                    </div>

                    {hadFailures && (
                        <p className={style.note} role="status">
                            Some previously viewed offers could not be loaded.
                        </p>
                    )}
                </>
            )}
        </section>
    );
};

export default HomeBrowsingHistory;
